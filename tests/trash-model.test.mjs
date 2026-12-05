import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planTrash,trashReferencePaths,restorableTrash} from '../src/trash-model.mjs';
import {splitProfile,joinProfile,imageRefs} from '../src/forja-db.mjs';
const source=()=>({id:'c',entries:[{id:'one',name:'One'},{id:'target-ficha',name:'Target',imageId:'im',unknown:{secret:7},vendorItems:[{id:'row-001',name:'Rope'}]},{id:'three',name:'Three'}],world:{characters:[],creatures:[],creatureCategories:[],organisations:[]},trash:[{id:'legacy',kind:'old',label:'Old',payload:{keep:7}}]});
const archive={action:'archive',kind:'entries',id:'target-ficha',trashId:'archived'};
test('archive preserves exact record, image reference, legacy trash and original order on restore',()=>{
 const c=source(),a=planTrash(c,archive,'now').campaign;
 assert.deepEqual(a.entries.map(x=>x.id),['one','three']);assert.deepEqual(a.trash[0],c.trash[0]);assert.deepEqual(a.trash[1].record,c.entries[1]);assert.ok(restorableTrash(a.trash[1]));assert.ok(imageRefs(a).has('im'));
 const p={activeCampaignId:'c',campaigns:[a]};assert.deepEqual(joinProfile(splitProfile(p)),p);
 assert.deepEqual(planTrash(a,{action:'restore',trashId:'archived'},'later').campaign,c);
});
test('incoming references block removal without altering input',()=>{
 for(const patch of [{parentId:'target-ficha'},{connections:[{targetId:'target-ficha'}]},{unknown:{pointer:'target-ficha'}},{unknown:{pointer:'s::target-ficha'}},{unknown:{pointer:'row-001'}}]){
  const c=source();Object.assign(c.entries[2],patch);const original=structuredClone(c);assert.ok(trashReferencePaths(c,'entries','target-ficha').length);assert.throws(()=>planTrash(c,archive,'now'));assert.deepEqual(c,original);
 }
});
test('typed relations and keys are detected even if a field is unfamiliar',()=>{
 const c=source();c.forjaEntities={relations:[{from:{campaignId:'c',kind:'entries',id:'target-ficha'}}]};
 assert.throws(()=>planTrash(c,archive,'now'));delete c.forjaEntities;c.futureMap={'["c","entries","","target-ficha"]':true};assert.throws(()=>planTrash(c,archive,'now'));
});
test('archived outbound links protect live target from removal',()=>{
 const c=source();c.entries[1].parentId='one';const a=planTrash(c,archive,'now').campaign;
 assert.throws(()=>planTrash(a,{action:'archive',kind:'entries',id:'one',trashId:'other'},'now'));
});
test('restore rejects reused identity and legacy entries without changes',()=>{
 const a=planTrash(source(),archive,'now').campaign;assert.throws(()=>planTrash(a,{action:'restore',trashId:'legacy'},'now'));
 a.entries.push({id:'target-ficha',name:'Replacement'});assert.throws(()=>planTrash(a,{action:'restore',trashId:'archived'},'now'));assert.equal(a.trash.length,2);
});
test('organisation with child records cannot be removed by leaf writer',()=>{
 const c=source();c.world.organisations.push({id:'org',members:[{id:'m'}]});assert.throws(()=>planTrash(c,{action:'archive',kind:'organisations',id:'org',trashId:'archived'},'now'));
});
