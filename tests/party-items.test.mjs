import test from 'node:test';
import assert from 'node:assert/strict';
import {changePlayer,receiveReward,publicPlayer,hpColor} from '../src/party-items.mjs';
import {updateRecord,undoLatest} from '../src/forja-db.mjs';
import {playerOperation} from '../src/party-channel.mjs';
import {wifiPort} from '../src/projection-wifi.mjs';
import {planCombat} from '../src/combat.mjs';
import {configure} from '../src/level-rewards.mjs';
const player={id:'a',name:'Ana',characterName:'Ela',notes:'privado',stats:{hp:15,maxhp:20,level:2},forjaExperience:{current:600,goal:900}};
const wolf={id:'w',name:'Lobo',stats:{cr:1}};
const settings={enabled:true,generated:true,roll:2,difficulty:'low',recipientId:'a'};
const sample=()=>configure(wolf,[player],{...settings,claim:true});
test('four denominations, no player sales, no negative or duplicate payments',()=>{
 const p=receiveReward(player,wolf,sample().forjaScale.claimed);
 const itemId=p.forjaItems[0].id,price={gp:5,ptp:1,cp:2,sp:8},sell={type:'sell',itemId,price};
 assert.throws(()=>changePlayer({},p,sell));
 assert.throws(()=>changePlayer({},p,{...sell,price:{sp:-1}},true));
 assert.throws(()=>changePlayer({},p,{...sell,price:{}},true));
 changePlayer({},p,sell,true);assert.deepEqual(p.forjaCoins,price);
 assert.throws(()=>changePlayer({},p,sell,true));assert.deepEqual(p.forjaCoins,price);
 changePlayer({},p,{type:'add',name:'Espada'},true);
 changePlayer({},p,{type:'remove',itemId:p.forjaItems[0].id});assert.equal(p.forjaItems.length,0);
 assert.deepEqual(p.forjaCoins,price);
 const gold=configure(wolf,[p],{...settings,claim:true,roll:4}).forjaScale.claimed;
 assert.equal(receiveReward(p,wolf,gold).forjaCoins.gp,price.gp+gold.gold);
});
test('public sheet excludes private notes, numerical XP and DM commands',()=>{
 const v=publicPlayer({},player);assert.equal(v.progress,.5);assert.equal(v.name,'Ela');
 assert.ok(!JSON.stringify(v).match(/privado|600|900/));
 for(const action of ['sell','add','xp','coins'])assert.throws(()=>playerOperation({action}));
 assert.throws(()=>playerOperation({action:'hp',delta:Infinity}));
});
test('HP uses active combat, clamps and follows both thresholds',()=>{
 const p=structuredClone(player),unit={playerId:p.id,id:'u',hp:12,maxHp:20,tokenId:null,order:0,name:'Ela',initiative:5,condition:''};
 const c={players:[p],atlas:{scenes:[{id:'s'}]},forjaCombat:{version:1,active:true,round:1,remaining:0,currentId:'u',sceneId:'s',history:[],participants:[unit]}};
 for(const [delta,hp,color] of [[-2,10,'#f89528'],[-8,2,'#e3423d'],[-5,0,'#e3423d'],[30,20,'#26bf68']]){
  changePlayer(c,p,{type:'hp',delta});assert.equal(unit.hp,hp);assert.equal(p.stats.hp,hp);assert.equal(hpColor(publicPlayer(c,p)),color);
 }
 const updated=planCombat(c,{type:'update',id:'u',hp:8});assert.equal(updated.players[0].stats.hp,8);
});
test('Wi-Fi passes chunked player information and requests alongside map data',()=>{
 const a={readyState:'open'},b={readyState:'open'};a.send=data=>b.onmessage({data});b.send=data=>a.onmessage({data});
 const host=wifiPort(a,'dm'),screen=wifiPort(b,'player');let info,op;
 screen.onmessage=e=>info=e.data;host.onmessage=e=>op=e.data;
 const packet={type:'party',player:publicPlayer({},player),photo:'a'.repeat(15000)};
 host.postMessage(packet);assert.deepEqual(info,packet);
 screen.postMessage({type:'party-action',action:'hp',delta:-2});assert.equal(op.delta,-2);
 screen.postMessage({type:'party',action:'sell'});assert.equal(op.delta,-2);
});
test('claim is deposited once in the same revision and undo restores both records',async()=>{
 const records=new Map(),history=new Map(),meta={revision:1};
 const row=(kind,value)=>({kind,value,campaignId:'c',id:value.id,key:['c',kind,'',value.id]});
 const p=row('players',player),w=row('creatures',configure(wolf,[player],settings));
 const key=r=>JSON.stringify(r.key);
 records.set(key(p),p);records.set(key(w),w);
 const req=result=>{let r={result};queueMicrotask(()=>r.onsuccess());return r};
 const store=name=>({get:k=>req(name==='meta'?meta:name==='records'?records.get(JSON.stringify(k)):history.get(k)),
  put:o=>name==='meta'?Object.assign(meta,o):records.set(key(o),o),add:o=>history.set(o.revision,o)});
 const db={transaction(){const tx={objectStore:store};setImmediate(()=>tx.oncomplete());return tx}};
 assert.equal(await updateRecord(db,w.key,1,sample()),2);
 assert.equal(records.get(key(p)).value.forjaItems.length,1);
 assert.equal(records.get(key(w)).value.forjaScale.claimed.recipientName,'Ela');
 await updateRecord(db,w.key,2,records.get(key(w)).value);
 assert.equal(records.get(key(p)).value.forjaItems.length,1);
 assert.equal(history.get(2).scaled[0],p);
 meta.revision=2;await undoLatest(db,'c',2);assert.deepEqual(records.get(key(p)),p);assert.deepEqual(records.get(key(w)),w);
});

test('El DM ajusta saldos absolutos, incluso a cero, sin alterar objetos',()=>{
 const previous={ptp:2,gp:9,sp:5,cp:2},balance={ptp:1,gp:13,sp:0,cp:7};
 const p={id:'a',level:1,forjaCoins:previous,forjaItems:[{id:'ring',name:'Anillo'}]};
 const op={type:'setCoins',previous,balance};
 assert.throws(()=>changePlayer({},p,op),/permitida/);
 assert.throws(()=>playerOperation({action:'setCoins',balance}),/permitida/);
 for(const cp of [-1,0.5,undefined,Number.MAX_SAFE_INTEGER+1]){
  assert.throws(()=>changePlayer({},p,{...op,balance:{...balance,cp}},true),/enteras/);
  assert.equal(p.forjaCoins,previous);
 }
 changePlayer({},p,op,true);
 assert.deepEqual(publicPlayer({},p).coins,balance);
 assert.equal(p.forjaItems[0].id,'ring');
 assert.throws(()=>changePlayer({},p,op,true),/saldo ha cambiado/);
 assert.deepEqual(p.forjaCoins,balance);
});
