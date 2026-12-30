import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutPack,packMembers} from '../src/variant-pack.mjs';
import {planAtlasCreate} from '../src/atlas-authoring.mjs';
import {splitProfile,validateAtlasAppend,appendAtlasRecord,undoAtlas} from '../src/forja-db.mjs';
import {participantFromMarker} from '../src/session-battle-model.mjs';
import {target} from '../src/level-rewards.mjs';

const origin={x:.5,y:.5,r:21};
test('pack placement keeps gaps on wide, tall and crowded maps including edges',()=>{
 for(const [w,h] of [[1200,650],[640,1350]])for(const x of [0,.5,.99])for(const y of [.01,.5,1]){
  const center={x,y,r:42},occupied=[center,{x:.52,y:.35,r:52},{x:.08,y:.08,r:31}];
  const spots=layoutPack(center,12,w,h,occupied,30);
  assert.equal(spots.length,12);
  for(const p of spots){
   assert.ok(p.x*w>=34&&p.y*h>=34&&(1-p.x)*w>=34&&(1-p.y)*h>=34);
   for(const a of occupied)assert.ok(Math.hypot((a.x-p.x)*w,(a.y-p.y)*h)>=a.r+30+11.99);
   occupied.push({...p,r:30});
  }
 }
});
test('small map never forces an overlap or outside position',()=>{
 assert.equal(layoutPack(origin,3,100,100,[],21).length,0);
 assert.equal(layoutPack(origin,51,1000,1000,[],21).length,0);
});
const marker={id:'w',name:'Lobo',worldRefType:'creature',worldRefId:'wolf',x:.5,y:.5,category:'creature'};
const campaign={id:'c',players:[{id:'p',level:5}],world:{creatures:[{id:'wolf',name:'Lobo',stats:{hp:3,maxhp:3,ac:10,xp:2},type:'Bestia'}]},atlas:{scenes:[{id:'s',markers:[marker]}]},forjaEntities:{version:1,details:[],relations:[],appearances:[]}};
const profile={activeCampaignId:'c',campaigns:[campaign]};
const pack=packMembers(['Lobo · 2'],'Lobo',layoutPack(origin,6,800,550,[],21));
const op={id:pack[0].id,type:'duplicateMarker',variant:true,pack,sceneId:'s',sourceId:'w'};
const make=difficulty=>planAtlasCreate(profile,'c',{...op,difficulty},'now');
test('six distinct temporary copies share lineage, honor difficulty per enemy, and preserve the original',()=>{
 let last=0;
 for(const difficulty of ['low','moderate','high','challenge']){
  const {profile:after,ref}=make(difficulty),c=after.campaigns[0],pins=c.atlas.scenes[0].markers;
  assert.equal(pins.length,7);assert.equal(pins[1].name,'Lobo · 3');assert.deepEqual(pins[0],marker);
  assert.equal(new Set(pins.map(m=>m.id)).size,7);
  assert.equal(c.forjaEntities.appearances.length,6);
  for(const m of pins.slice(1)){
   const unit=participantFromMarker(c,m);
   assert.equal(unit.xpOverride,target(c.players,{difficulty}).xp);assert.equal(m.visibility,'dm');
   assert.equal(m.worldCreatureOverrides.type,'Bestia');assert.equal(m.worldCreatureOverrides.difficultyKey,difficulty);
   assert.equal(unit.hp,unit.maxHp);
  }
  assert.ok(pins[1].worldCreatureOverrides.stats.hp>last);last=pins[1].worldCreatureOverrides.stats.hp;
  const a=splitProfile(profile),b=splitProfile(after);
  assert.equal(validateAtlasAppend(a.campaigns[0],a.records,b.campaigns[0],b.records,ref).addedRecords.length,6);
 }
 assert.equal(campaign.atlas.scenes[0].markers.length,1);
});
test('a rejected pack leaves the original alone',()=>{
 assert.throws(()=>planAtlasCreate(profile,'c',{...op,pack:[...pack,pack[0]]},'now'));
 assert.equal(campaign.atlas.scenes[0].markers.length,1);
});
test('one revision adds the complete pack and a single undo restores all previous records',async()=>{
 const parts=splitProfile(profile),before=parts.campaigns[0];
 const records=new Map(parts.records.map(r=>[JSON.stringify(r.key),r])),history=new Map(),meta=new Map([['head',{revision:1}]]),campaigns=new Map([['c',before]]);
 const req=result=>{let r={result};queueMicrotask(()=>r.onsuccess());return r};
 const store=name=>{const data=({records,revisions:history,meta,campaigns})[name];const key=o=>name==='records'?JSON.stringify(o.key):name==='campaigns'?o.id:o.revision;
  return {get:id=>req(data.get(id)),index:()=>({getAll:()=>req([...records.values()])}),delete:id=>data.delete(JSON.stringify(id)),put:o=>data.set(name==='meta'?'head':key(o),o),add:o=>data.set(key(o),o)}};
 const db={transaction(){const tx={objectStore:store};setImmediate(()=>tx.oncomplete());return tx}};
 const {profile:next,ref}=make('high');
 assert.equal(await appendAtlasRecord(db,'c',1,next.campaigns[0],ref),2);
 assert.equal(history.get(2).addedKeys.length,6);
 assert.equal(await undoAtlas(db,'c',2),3);
 assert.deepEqual([...records.values()],parts.records);assert.deepEqual(campaigns.get('c'),before);
});
