import {test} from 'node:test';
import assert from 'node:assert/strict';
import {splitProfile,joinProfile,validateGeneratedAppend} from '../src/forja-db.mjs';
import {buildRegistry,entityRef} from '../src/entities.mjs';
import {generateDraft} from '../src/generator-engine.mjs';
import {TEMPLATES} from '../src/generator-templates.mjs';
import {generatorContext,planGenerated} from '../src/generator-model.mjs';
import {generateChain,planChain,reviseChain,CHAIN_TYPES} from '../src/generator-chain.mjs';
const source=()=>({activeCampaignId:'a',campaigns:[{id:'a',entries:[{id:'loc',type:'locations',name:'Puerto'}],world:{characters:[],organisations:[],creatures:[]},diary:{missions:[]},atlas:{scenes:[{id:'map',name:'Mapa',markers:[]}]},untouched:{x:1}},{id:'b',entries:[]}]});
const ctx=p=>generatorContext(buildRegistry(p),'a',{location:entityRef('a','entries','loc'),scene:entityRef('a','scenes','map')});
const parts=p=>splitProfile(p);
function checkAppend(p,n,refs){const a=parts(p),b=parts(n);assert.deepEqual(joinProfile(b),n);return validateGeneratedAppend(a.campaigns[0],a.records.filter(r=>r.campaignId==='a'),b.campaigns[0],b.records.filter(r=>r.campaignId==='a'),refs);}
test('all 31 templates produce valid real records and preserve old records',()=>{assert.equal(Object.keys(TEMPLATES).length,31);for(const t of Object.values(TEMPLATES)){const p=source(),d=generateDraft(t,{seed:'test',context:ctx(p)}),n=planGenerated(p,'a',d,'new','now');assert.equal(checkAppend(p,n.profile,[n.ref]).length,1);assert.deepEqual(n.profile.campaigns[1],p.campaigns[1]);assert.equal(n.profile.campaigns[0].untouched.x,1);}});
test('shop is location child, rumor is private information, mission is diary',()=>{const p=source();for(const [id,type,subtype] of [['shop','locations','shop'],['rumor','things','information']]){const n=planGenerated(p,'a',generateDraft(TEMPLATES[id],{seed:'s',context:ctx(p)}),'new','now').profile.campaigns[0].entries[1];assert.equal(n.type,type);assert.equal(n.subtype,subtype);assert.equal(n.parentId,id==='shop'?'loc':null);}const m=planGenerated(p,'a',generateDraft(TEMPLATES.mission,{seed:'s',context:ctx(p)}),'new','now').profile.campaigns[0].diary.missions[0];assert.equal(m.status,'undiscovered');assert.deepEqual(m.atlasSceneIds,['map']);});
test('chain creates five coherent records atomically or four with existing location',()=>{for(const existing of [false,true]){const p=source();let i=0;const b=generateChain(p,'a',{seed:'s',context:ctx(p),existing},()=> 'n'+(++i),'now'),n=planChain(p,'a',b,'now');assert.equal(n.refs.length,existing?4:5);assert.equal(checkAppend(p,n.profile,n.refs).length,n.refs.length);const c=n.profile.campaigns[0],merchant=c.world.characters[0],shop=c.entries.find(e=>e.subtype==='shop'),rumor=c.entries.find(e=>e.subtype==='information');assert.equal(merchant.tags,'Mercader');assert.ok(rumor.description.includes(merchant.name));assert.ok(c.diary.missions[0].description.includes(merchant.name));assert.ok(c.forjaEntities.relations.some(r=>r.from.id===merchant.id&&r.to.id===shop.id&&r.type==='regenta'));assert.equal(p.campaigns[0].world.characters.length,0);}});
test('batch append rejects existing record tampering and stale references',()=>{const p=source();let i=0;const b=generateChain(p,'a',{seed:'s',context:ctx(p)},()=> 'n'+(++i),'now'),n=planChain(p,'a',b,'now');n.profile.campaigns[0].entries[0].name='Changed';assert.throws(()=>checkAppend(p,n.profile,n.refs));b.links[0].to=entityRef('b','entries','no');assert.throws(()=>planChain(p,'a',b,'now'));});
test('batch names unique even when repeated seed',()=>{const p=source();let i=0;const b=generateChain(p,'a',{seed:'s',context:ctx(p)},()=> 'n'+(++i),'now'),n=planChain(p,'a',b,'now');const next=generateChain(n.profile,'a',{seed:'s',context:ctx(n.profile)},()=> 'n'+(++i),'now');assert.equal(next.steps.length,5);assert.ok(next.steps[0].draft.values.name!==b.steps[0].draft.values.name);});

test('additional locations have correct notebook types and parent',()=>{
 for(const id of ['region','route','castle','temple']){const p=source(),d=generateDraft(TEMPLATES[id],{seed:'new',context:ctx(p)}),n=planGenerated(p,'a',d,'new','now').profile.campaigns[0].entries[1];assert.equal(n.type,'locations');assert.equal(n.parentId,'loc');}
 for(const id of ['weapon','armour','potion','document','puzzle','trap']){const p=source(),d=generateDraft(TEMPLATES[id],{seed:'new',context:ctx(p)}),n=planGenerated(p,'a',d,'new','now').profile.campaigns[0].entries[1];assert.equal(n.type,'things');assert.equal(n.parentId,null);}
});
test('all chain themes are atomic, reproducible and support existing locations',()=>{
 for(const theme of Object.keys(CHAIN_TYPES))for(const existing of [false,true]){
  const p=source(),make=()=>{let i=0;return generateChain(p,'a',{seed:'theme',context:ctx(p),existing,theme},()=> 'n'+(++i),'now');};
  const b=make();assert.deepEqual(b,make());const n=planChain(p,'a',b,'now');assert.equal(n.refs.length,existing?4:5);assert.equal(checkAppend(p,n.profile,n.refs).length,n.refs.length);assert.equal(b.links.length,4);
 }
});
test('editing chain drafts updates downstream labels, retains IDs and rejects invalid or duplicate names',()=>{
 const p=source();let i=0;const b=generateChain(p,'a',{seed:'s',context:ctx(p),theme:'exploration'},()=> 'n'+(++i),'now');
 const first=b.steps[0],second=b.steps[1],next=reviseChain(p,'a',b,{[first.id]:{name:'Región editada'},[second.id]:{description:'Texto del DM'}},'now');
 assert.equal(next.steps[1].draft.context.locationLabel,'Región editada');assert.equal(next.steps[1].draft.values.description,'Texto del DM');assert.deepEqual(next.links,b.links);
 assert.notEqual(b.steps[0].draft.values.name,'Región editada');assert.equal(planChain(p,'a',next,'now').refs.length,5);
 assert.throws(()=>reviseChain(p,'a',b,{[first.id]:{name:'Puerto'}},'now'));assert.throws(()=>reviseChain(p,'a',b,{bad:{name:'X'}},'now'));
});
