import test from 'node:test';
import assert from 'node:assert/strict';
import {configure,rewards,rescale,target,attachScale} from '../src/level-rewards.mjs';
import {createOracleCharacter,characterFields,oracleBudget} from '../src/oracle-character.mjs';
import {updateRecord,undoLatest} from '../src/forja-db.mjs';
import {participantFromMarker} from '../src/session-battle-model.mjs';
import {creature,finish,choices} from '../src/creature-model.mjs';
import {planCreature} from '../src/creature-save.mjs';
import {blankCampaign,newCampaignProfile} from '../src/campaign-management.mjs';
const party=n=>[{id:'p',stats:{level:n},active:true}];
const wolf={id:'w',name:'Lobo de las nieves',stats:{hp:20,maxhp:20,ac:13,cr:'0.5',xp:100},actions:'Mordisco: +3 al ataque. Daño 1d4+1 (perforante).',loot:[{id:'m',name:'Carta',quantity:1}]};
const config={difficulty:'low',enabled:true,habitat:'Nieve',treasure:'personal',roll:2};
test('level 2 to 6, repeatable, reversible, wounded or fallen, no story or loot drift',()=>{
 const v=configure(wolf,party(2),config),up=rescale(v,party(6));
 assert.equal(up.stats.maxhp,49);assert.equal(up.stats.xp,450);
 assert.equal(up.actions,'Mordisco: +4 al ataque. Daño 3d4+1 (perforante).');
 assert.deepEqual(up.loot,wolf.loot);assert.equal(rescale(up,party(6)),up);
 assert.deepEqual(rescale(up,party(2)),v);
 v.stats.hp=10;assert.equal(rescale(v,party(6)).stats.hp,25);
 v.stats.hp=0;assert.equal(rescale(v,party(6)).stats.hp,0);
 assert.equal(rescale(wolf,party(6)),wolf);
});
test('all levels and difficulties follow the same budget as creation',()=>{
 for(const difficulty of ['low','moderate','high','challenge']){
  let cr=0,hp=0;
  const settings={...config,difficulty};
  for(let n=1;n<=20;n++){
   const players=party(n),t=target(players,settings);
   assert.equal(t.budget,oracleBudget({players},difficulty));
   const v=rescale(configure(wolf,party(2),settings),players);
   assert.ok(t.cr>=cr&&v.stats.maxhp>=hp);
   cr=t.cr;hp=v.stats.maxhp;
   assert.equal(v.forjaScale.difficulty,difficulty);
  }
 }
});
test('real forge stores reference, combat uses revised stats, manual loot untouched',()=>{
 const campaign=blankCampaign('a','s','Test','2026');campaign.players=party(2);
 const cfg={...config,style:'Natural',playerId:'p',generated:true};
 const a=['Lobo de las nieves'];while(a.length<4)a.push(choices(cfg,a)[0]);
 const p=creature(campaign,cfg,finish(cfg,a)),name=p.name;delete p.name;
 const v=planCreature(newCampaignProfile(campaign),'a','Nieve',name,p,'art',cfg).campaign.world.creatures[0];
 assert.equal(v.forjaScale.playerId,'p');
 assert.equal(rescale(v,[...party(2),{id:'q',level:20}]),v);
 const u=rescale(v,party(6));assert.equal(u.imageId,'art');
 const row=participantFromMarker({world:{creatures:[u]}},{id:'m',worldRefType:'creature',worldRefId:u.id});
 assert.equal(row.xpOverride,450);assert.equal(row.maxHp,u.stats.maxhp);assert.ok(row.damageDice);
});
test('d6 tables are stable, personal and hoard differ, claimed rewards freeze',()=>{
 const v=configure(wolf,party(2),config),rows=rewards(v);
 assert.deepEqual(rows.map(x=>x.face),[1,2,3,4,5,6]);
 assert.deepEqual(rows,rewards(structuredClone(v)));assert.match(rows[1].name,/Colmillo/);
 assert.ok(rewards(configure(v,party(2),{...config,treasure:'hoard'}))[3].gold>rows[3].gold);
 const delivered=configure(v,party(2),{...config,claim:true});
 assert.deepEqual(rescale(delivered,party(18)).forjaScale.claimed,rows[1]);
 assert.ok(rewards(rescale(v,party(18)))[1].gold>rows[1].gold);
});
test('existing encounters preserve class and edits; used, archived and overrides stay fixed',()=>{
 const p=createOracleCharacter({players:party(2)},[],config,()=>.5);
 const v=characterFields({id:'enc',oracleEncounter:{state:'prepared',character:p}},p);
 const u=rescale(v,party(6),party(2));
 assert.equal(u.stats.level,6);assert.equal(u.attack.name,p.attackName);assert.equal(u.oracleEncounter.character.className,p.className);
 assert.equal(u.oracleEncounter.character.xp,u.stats.xp);
 for(const state of ['used','archived']){v.oracleEncounter.state=state;assert.equal(rescale(v,party(6)),v)}
 v.oracleEncounter.state='prepared';p.levelOverride=2;assert.equal(rescale(v,party(6)),v);
});
// Model the IndexedDB stores used by updateRecord and undoLatest.
test('player save and undo have one common revision with every affected creature',async()=>{
 const records=new Map(),history=new Map(),meta=new Map([['head',{revision:1}]]);
 const row=(kind,value)=>({kind,value,campaignId:'a',id:value.id,key:['a',kind,'',value.id]});
 const p=row('players',party(2)[0]),w=row('creatures',attachScale(structuredClone(wolf),party(2),config));
 const key=r=>JSON.stringify(r.key);
 records.set(key(p),p);records.set(key(w),w);
 const req=result=>{let r={result};queueMicrotask(()=>r.onsuccess());return r};
 const store=name=>({get:k=>req(name==='meta'?meta.get(k):name==='records'?records.get(JSON.stringify(k)):history.get(k)),
  index:()=>({getAll:()=>req([...records.values()])}),
  put:o=>name==='meta'?meta.set('head',o):records.set(key(o),o),add:o=>history.set(o.revision,o)});
 const db={transaction(){const tx={objectStore:store};setImmediate(()=>tx.oncomplete());return tx}};
 assert.equal(await updateRecord(db,p.key,1,party(6)[0]),2);
 assert.equal(records.get(key(w)).value.stats.maxhp,49);assert.equal(history.get(2).scaled.length,1);
 assert.equal(await undoLatest(db,'a',2),3);assert.deepEqual(records.get(key(w)),w);assert.deepEqual(records.get(key(p)),p);
});

test('manual gold with the same quantity as generated loot stays fixed',()=>{
 const initial={...wolf,loot:[{id:'coin',name:'gp',quantity:4}]};
 const manual=configure(initial,party(2),config);
 const generated=configure(initial,party(2),{...config,generated:true});
 assert.equal(rescale(manual,party(6)).loot[0].quantity,4);
 assert.equal(rescale(generated,party(6)).loot[0].quantity,18);
 const fixed=configure(generated,party(2),{...config,enabled:false});
 assert.equal(rescale(fixed,party(6)),fixed);
});

test('descriptive adjectives and place names do not override the lineage',()=>{
 const v=configure({...wolf,type:'Constructo · Gólem rocoso',name:'Guardián del Lobo'},party(2),config);
 assert.equal(rewards(v)[2].name,'Núcleo mineral');
});
