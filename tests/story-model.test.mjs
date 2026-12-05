import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planStory,requirementsMet,historyGraph,historyPosition} from '../src/story-model.mjs';
import {splitProfile,validateStoryAppend} from '../src/forja-db.mjs';
import {emptyNarrative,saveRuleDraft,planSignal,decideApproval} from '../src/narrative-engine.mjs';
const source=()=>({id:'c',entries:[{id:'q',type:'quests',diaryMissionId:'m',status:'notStarted',descriptionHtml:'<b>Preserve</b>'}],history:{chapters:[{id:'ch',title:'Chapter',order:0}],events:[{id:'e',title:'Event',chapterId:'ch',status:'available',requirementIds:[],requirementMode:'all'}]},diary:{missions:[{id:'m',title:'Mission',status:'undiscovered',entryId:'q',appearRequirements:['e:e'],appearMode:'all',continueRequirements:[],completeRequirements:[],milestones:[]}]}});
function validate(c,n){const p=x=>splitProfile({activeCampaignId:'c',campaigns:[x]});const a=p(c),b=p(n.campaign);return validateStoryAppend(a.campaigns[0],a.records,b.campaigns[0],b.records,n.ref);}
test('append chapter, event, mission and milestone without changing existing records',()=>{for(const [kind,more] of [['chapters',{}],['historyEvents',{chapterId:'ch'}],['missions',{chapterId:'ch'}],['milestones',{owner:'m'}]]){const c=source(),n=planStory(c,{action:'create',kind,id:'new',title:'New',...more},'now');assert.equal(validate(c,n).added.id,'new');}});
test('reject invalid owner and unexpected record modifications',()=>{const c=source();assert.throws(()=>planStory(c,{action:'create',kind:'milestones',id:'h',owner:'missing',title:'H'},'now'));const n=planStory(c,{action:'create',kind:'chapters',id:'new',title:'New'},'now');n.campaign.entries[0].status='failed';assert.throws(()=>validate(c,n));});
test('requirements gate status and preserve rich notebook description',()=>{const c=source();assert.equal(requirementsMet(c,['e:e']),false);assert.throws(()=>planStory(c,{action:'status',kind:'missions',id:'m',value:'active'},'now'));const e=planStory(c,{action:'status',kind:'historyEvents',id:'e',value:'occurred'},'now').campaign;const n=planStory(e,{action:'status',kind:'missions',id:'m',value:'active'},'now').campaign;assert.equal(n.entries[0].status,'active');assert.equal(n.entries[0].descriptionHtml,'<b>Preserve</b>');assert.equal(c.entries[0].status,'notStarted');});
test('completion requires mandatory milestones',()=>{let c=source();c.history.events[0].status='occurred';c=planStory(c,{action:'create',kind:'milestones',owner:'m',id:'h',title:'H'},'now').campaign;assert.throws(()=>planStory(c,{action:'status',kind:'missions',id:'m',value:'completed'},'now'));c=planStory(c,{action:'status',kind:'milestones',owner:'m',id:'h',value:'completed'},'now').campaign;assert.equal(planStory(c,{action:'status',kind:'missions',id:'m',value:'completed'},'now').campaign.diary.missions[0].status,'completed');});
test('history prerequisites reject cycles and unknown events',()=>{let c=source();c=planStory(c,{action:'create',kind:'historyEvents',id:'e2',chapterId:'ch',title:'E2'},'now').campaign;c=planStory(c,{action:'edit',kind:'historyEvents',id:'e2',patch:{requirementIds:['e']}},'now').campaign;assert.throws(()=>planStory(c,{action:'edit',kind:'historyEvents',id:'e',patch:{requirementIds:['e2']}},'now'));assert.throws(()=>planStory(c,{action:'edit',kind:'historyEvents',id:'e',patch:{requirementIds:['missing']}},'now'));});
test('manual event transition triggers narrative rule in same plan',()=>{let c=source();c.forjaNarrative=emptyNarrative();const ref={campaignId:'c',kind:'historyEvents',owner:'',id:'e'};c=saveRuleDraft(c,{id:'r',title:'Unlock',enabled:true,once:true,mode:'auto',trigger:{type:'status',ref,value:'occurred'},condition:{op:'all',items:[]},actions:[{type:'flag',key:'opened',value:true}]});const n=planStory(c,{action:'status',kind:'historyEvents',id:'e',value:'occurred',signalKey:'unique'},'now').campaign;assert.equal(n.forjaNarrative.flags[0].value,true);assert.equal(c.history.events[0].status,'available');});

test('graph uses existing positions and separates cross-chapter requirements',()=>{
 const c=source();c.history.events[0].x=110;c.history.events[0].y=220;
 c.history.events.push({id:'other',chapterId:'outside',title:'Outside',requirementIds:[]},{id:'child',chapterId:'ch',title:'Child',requirementIds:['e','other','missing']});
 const g=historyGraph(c,'ch');assert.equal(g.nodes[0].x,110);assert.equal(g.nodes[0].y,220);assert.deepEqual(g.edges,[{from:'e',to:'child'}]);assert.equal(g.external.length,2);assert.equal(c.history.events[2].x,undefined);
});
test('position edit clamps to legacy canvas and preserves other fields',()=>{
 const c=source(),n=planStory(c,{action:'position',kind:'historyEvents',id:'e',x:9999,y:-20},'now').campaign;
 assert.deepEqual(historyPosition(9999,-20),{x:3556,y:24});assert.equal(n.history.events[0].x,3556);assert.equal(n.history.events[0].y,24);assert.equal(n.history.events[0].title,c.history.events[0].title);assert.equal(c.history.events[0].x,undefined);assert.throws(()=>historyPosition(NaN,1));
});
test('history links are scoped and do not change map unlocks',()=>{
 const c=source();c.atlas={scenes:[{id:'s',unlockEventId:'old',markers:[{id:'m',unlockEventId:'old'}]}]};
 const n=planStory(c,{action:'edit',kind:'historyEvents',id:'e',patch:{nodeType:'combat',linkedEntryIds:['q'],linkedSceneIds:['s'],linkedMarkerRefs:['s::m']}},'now').campaign;
 assert.equal(n.history.events[0].nodeType,'combat');assert.deepEqual(n.history.events[0].linkedMarkerRefs,['s::m']);assert.deepEqual(n.atlas,c.atlas);assert.throws(()=>planStory(c,{action:'edit',kind:'historyEvents',id:'e',patch:{linkedMarkerRefs:['other::m']}},'now'));
});
test('legacy history progress and discarded states accepted',()=>{
 const c=source();const n=planStory(c,{action:'status',kind:'historyEvents',id:'e',value:'inProgress'},'now').campaign;
 assert.equal(n.history.events[0].status,'inProgress');assert.equal(planStory(n,{action:'status',kind:'historyEvents',id:'e',value:'discarded'},'now').campaign.history.events[0].status,'discarded');
});

test('actual event transition unlocks dependent event and makes mission available',()=>{
 const c=source();c.history.events.push({id:'child',title:'Child',status:'locked',requirementIds:['e']});
 const n=planStory(c,{action:'status',kind:'historyEvents',id:'e',value:'occurred'},'now').campaign;
 assert.equal(n.history.events[1].status,'available');assert.equal(n.diary.missions[0].status,'available');assert.equal(c.diary.missions[0].status,'undiscovered');assert.equal(n.forjaNarrative.history.filter(h=>h.kind==='automaticStatus').length,2);
});
test('rule cannot complete mission with pending prerequisite or mandatory milestone',()=>{
 const c=source(),ref={campaignId:'c',kind:'missions',owner:'',id:'m'};
 const r={id:'r',title:'Complete',enabled:true,once:false,mode:'auto',trigger:{type:'manual'},condition:{op:'all',items:[]},actions:[{type:'flag',key:'test',value:true},{type:'status',ref,value:'completed'}]};
 let p=saveRuleDraft(c,r);assert.throws(()=>planSignal(p,{type:'manual',ruleId:'r',key:'a'}));assert.deepEqual(p.forjaNarrative.flags,[]);
 p.history.events[0].status='occurred';p.diary.missions[0].milestones=[{id:'h',status:'pending'}];assert.throws(()=>planSignal(p,{type:'manual',ruleId:'r',key:'b'}));
 p.diary.missions[0].milestones[0].status='completed';const n=planSignal(p,{type:'manual',ruleId:'r',key:'c'}).campaign;assert.equal(n.entries[0].status,'completed');assert.equal(n.entries[0].descriptionHtml,'<b>Preserve</b>');
});
test('approval rechecks completion requirements and retains pending approval on failure',()=>{
 const c=source(),ref={campaignId:'c',kind:'missions',owner:'',id:'m'};
 const p=planSignal(saveRuleDraft(c,{id:'r',title:'Approve',enabled:true,once:false,mode:'confirm',trigger:{type:'manual'},condition:{op:'all',items:[]},actions:[{type:'status',ref,value:'completed'}]}),{type:'manual',ruleId:'r',key:'a'}).campaign;
 assert.throws(()=>decideApproval(p,p.forjaNarrative.pending[0].id,true));assert.equal(p.forjaNarrative.pending.length,1);assert.equal(p.diary.missions[0].status,'undiscovered');
});
test('mission and milestone marker links synchronize independently and reject ambiguous IDs',()=>{
 let c=source();c.atlas={scenes:[{id:'s',markers:[{id:'mk',diaryRefs:[{missionId:'other',milestoneId:'',extra:7}]},{id:'amb'}]},{id:'s2',markers:[{id:'amb'}]}]};
 c=planStory(c,{action:'create',kind:'milestones',owner:'m',id:'h',title:'H'},'now').campaign;
 c=planStory(c,{action:'edit',kind:'missions',id:'m',patch:{atlasMarkerIds:['mk'],atlasSceneIds:['s']}},'now').campaign;
 c=planStory(c,{action:'edit',kind:'milestones',owner:'m',id:'h',patch:{atlasMarkerId:'mk',atlasSceneId:'s'}},'now').campaign;
 assert.equal(c.atlas.scenes[0].markers[0].diaryRefs.length,3);
 assert.throws(()=>planStory(c,{action:'edit',kind:'missions',id:'m',patch:{atlasMarkerIds:['amb']}},'now'));
 assert.throws(()=>planStory(c,{action:'edit',kind:'milestones',owner:'m',id:'h',patch:{atlasSceneId:'s2'}},'now'));
 const n=planStory(c,{action:'edit',kind:'missions',id:'m',patch:{atlasMarkerIds:[]}},'now').campaign;
 assert.deepEqual(n.atlas.scenes[0].markers[0].diaryRefs,[{missionId:'other',milestoneId:'',extra:7},{missionId:'m',milestoneId:'h'}]);
});

test('mission dependency cycles rejected across stages and through mandatory milestones',()=>{
 let c=source();c.diary.missions.push({id:'m2',title:'Second',appearRequirements:[],continueRequirements:[],completeRequirements:['m:m'],milestones:[]});
 const edit=(campaign,kind,id,patch,owner)=>planStory(campaign,{action:'edit',kind,id,owner,patch},'now').campaign;
 assert.throws(()=>edit(c,'missions','m',{appearRequirements:['m:m2']}),/Dependencia circular/);
 c=planStory(c,{action:'create',kind:'milestones',owner:'m',id:'h',title:'H'},'now').campaign;
 assert.throws(()=>edit(c,'milestones','h',{requirements:['m:m']},'m'),/Dependencia circular/);
 assert.throws(()=>edit(c,'milestones','h',{requirements:['m:m2']},'m'),/Dependencia circular/);
 const n=edit(c,'milestones','h',{optional:true,requirements:['m:m']},'m');
 assert.equal(n.diary.missions[0].milestones[0].optional,true);
 assert.throws(()=>edit(n,'milestones','h',{optional:false},'m'),/Dependencia circular/);
 assert.deepEqual(c.diary.missions[0].milestones[0].requirements,[]);
});
test('existing cycles can be repaired and do not block independent edits',()=>{
 const c=source();c.diary.missions.push({id:'m2',title:'Second',completeRequirements:['m:m']},{id:'m3',title:'Third',completeRequirements:[]});
 c.diary.missions[0].completeRequirements=['m:m2'];
 const edit=(id,patch)=>planStory(c,{action:'edit',kind:'missions',id,patch},'now').campaign;
 assert.equal(edit('m',{title:'Renamed'}).diary.missions[0].title,'Renamed');
 assert.deepEqual(edit('m3',{completeRequirements:['e:e']}).diary.missions[2].completeRequirements,['e:e']);
 assert.deepEqual(edit('m',{completeRequirements:[]}).diary.missions[0].completeRequirements,[]);
 assert.throws(()=>edit('m3',{completeRequirements:['m:m3']}));
});

test('mission notebook link is reciprocal, preserves descriptions and syncs status',()=>{
 const c=source();c.entries.push({id:'q2',name:'Quest two',type:'quests',status:'failed',descriptionHtml:'<p>Keep</p>',imageId:'im',extra:7});c.history.events[0].status='occurred';c.diary.missions[0].status='active';
 const edit=(campaign,id)=>planStory(campaign,{action:'edit',kind:'missions',id:'m',patch:{entryId:id}},'now').campaign;
 const n=edit(c,'q2');assert.equal(n.entries[0].diaryMissionId,'');assert.equal(n.entries[1].diaryMissionId,'m');assert.equal(n.entries[1].status,'active');assert.equal(n.entries[1].descriptionHtml,'<p>Keep</p>');assert.equal(n.entries[1].extra,7);
 const done=planStory(n,{action:'status',kind:'missions',id:'m',value:'completed'},'now').campaign;assert.equal(done.entries[1].status,'completed');
 const unlinked=edit(done,'');assert.equal(unlinked.entries[1].diaryMissionId,'');assert.equal(unlinked.entries[1].status,'completed');assert.equal(c.entries[0].diaryMissionId,'m');
});
test('linking refuses occupied and invalid notebook entries and preserves manual relations',async()=>{
 const {campaignDocument}=await import('../src/entity-service.mjs'),c=source();c.entries.push({id:'q2',name:'Quest',type:'quests'},{id:'obj',type:'things',name:'Object'});c.forjaEntities=campaignDocument({activeCampaignId:'c',campaigns:[c]},'c').document;
 c.forjaEntities.relations.push({...c.forjaEntities.relations[0],id:'manual'});
 const edit=id=>planStory(c,{action:'edit',kind:'missions',id:'m',patch:{entryId:id}},'now').campaign;
 const n=edit('q2');assert.equal(n.forjaEntities.relations.find(r=>r.type==='ficha de misión'&&r.id!=='manual').to.id,'q2');assert.ok(n.forjaEntities.relations.some(r=>r.id==='manual'));
 assert.throws(()=>edit('obj'));assert.throws(()=>edit('missing'));c.entries[1].diaryMissionId='other';assert.throws(()=>edit('q2'));delete c.entries[1].diaryMissionId;c.diary.missions.push({id:'other',entryId:'q2'});assert.throws(()=>edit('q2'));
});
