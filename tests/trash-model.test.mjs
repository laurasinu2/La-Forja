import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planTrash,trashReferencePaths,trashReferenceReport,restorableTrash} from '../src/trash-model.mjs';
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

const structure=()=>({...source(),atlas:{scenes:[{id:'scene-root',markers:[{id:'marker-one',name:'One',imageId:'im'},{id:'marker-two',name:'Two'}],fogStrokes:[{x:.2,y:.4}]}],markerSheets:[]},diary:{missions:[{id:'mission-root',milestones:[{id:'milestone-one',title:'Hito',extra:7}]}]},history:{chapters:[{id:'chapter-root'}],events:[{id:'event-one',chapterId:'chapter-root'}]},world:{characters:[{id:'person-one'}],organisations:[{id:'org-root',members:[{id:'member-one',characterId:'person-one',levelId:'rank-one'}],hierarchyLevels:[{id:'rank-one',order:0}],objects:[{id:'object-one',imageId:'im',memberIds:['member-one']}]}]}});
function roundtrip(c,kind,id,owner=''){
 const a=planTrash(c,{action:'archive',kind,id,owner,trashId:'archived'},'now').campaign;
 const p={activeCampaignId:'c',campaigns:[a]};
 assert.deepEqual(joinProfile(splitProfile(p)),p);
 assert.deepEqual(planTrash(a,{action:'restore',trashId:'archived'},'later').campaign,c);
 return a;
}
test('whole scene, mission and organisation preserve complete children',()=>{
 const c=structure();
 for(const [kind,id,field,count] of [['scenes','scene-root','markers',2],['missions','mission-root','milestones',1],['organisations','org-root','members',1]]){
  const a=roundtrip(c,kind,id);assert.equal(a.trash.at(-1).record[field].length,count);
 }
});
test('child record restored to exact owner and position',()=>{
 const c=structure();
 for(const [kind,id,owner] of [['markers','marker-one','scene-root'],['milestones','milestone-one','mission-root'],['organisation.objects','object-one','org-root']]){
  const a=roundtrip(c,kind,id,owner);assert.equal(a.trash.at(-1).owner,owner);assert.ok(restorableTrash(a.trash.at(-1)));
 }
});
test('external child reference blocks whole structure; chapter events block chapter',()=>{
 const c=structure();c.forjaBoards={ref:{kind:'markers',owner:'scene-root',id:'marker-one'}};
 assert.throws(()=>planTrash(c,{action:'archive',kind:'scenes',id:'scene-root',trashId:'archived'},'now'));
 assert.throws(()=>planTrash(c,{action:'archive',kind:'chapters',id:'chapter-root',trashId:'archived'},'now'));
 assert.throws(()=>planTrash(c,{action:'archive',kind:'organisation.members',owner:'org-root',id:'member-one',trashId:'archived'},'now'));
 assert.throws(()=>planTrash(c,{action:'archive',kind:'organisation.hierarchyLevels',owner:'org-root',id:'rank-one',trashId:'archived'},'now'));
});
test('archived child prevents archiving its owner, restore requires same owner',()=>{
 const c=structure(),a=planTrash(c,{action:'archive',kind:'markers',owner:'scene-root',id:'marker-one',trashId:'archived'},'now').campaign;
 assert.throws(()=>planTrash(a,{action:'archive',kind:'scenes',id:'scene-root',trashId:'other'},'now'));
 a.atlas.scenes=[];assert.throws(()=>planTrash(a,{action:'restore',trashId:'archived'},'now'));
});
test('history event can be archived individually, then empty chapter',()=>{
 const c=structure();roundtrip(c,'historyEvents','event-one');
 c.history.events=[];roundtrip(c,'chapters','chapter-root');
});

test('reference report navigates to live child, typed extension source and leaves opaque paths read-only',()=>{
 const c=structure();
 c.atlas.scenes[0].markers[0].primaryEntryId='target-ficha';
 c.entries[2].parentId='target-ficha';
 c.forjaEntities={relations:[{from:{campaignId:'c',kind:'entries',owner:'',id:'one'},to:{campaignId:'c',kind:'entries',owner:'',id:'target-ficha'}}]};
 c.trash[0].payload.pointer='target-ficha';c.futureMap={'target-ficha':true};
 const original=structuredClone(c),report=trashReferenceReport(c,'entries','target-ficha');
 assert.deepEqual(report.map(x=>x.path),trashReferencePaths(c,'entries','target-ficha'));
 const at=path=>report.find(x=>x.path===path)?.source;
 assert.deepEqual(at('campaña.atlas.scenes[0].markers[0].primaryEntryId'),{campaignId:'c',kind:'markers',owner:'scene-root',id:'marker-one'});
 assert.deepEqual(at('campaña.entries[2].parentId'),{campaignId:'c',kind:'entries',owner:'',id:'three'});
 assert.deepEqual(at('campaña.forjaEntities.relations[0].to.id'),{campaignId:'c',kind:'entries',owner:'',id:'one'});
 assert.equal(at('campaña.trash[0].payload.pointer'),null);
 assert.equal(at('campaña.futureMap.target-ficha'),null);
 assert.deepEqual(c,original);assert.throws(()=>planTrash(c,archive,'now'));
});
test('reference report keeps every match and does not navigate archived sources',()=>{
 const c=source();c.future=Array.from({length:65},()=>({pointer:'target-ficha'}));
 const report=trashReferenceReport(c,'entries','target-ficha');
 assert.equal(report.length,65);assert.ok(report.every(x=>x.source===null));
});
