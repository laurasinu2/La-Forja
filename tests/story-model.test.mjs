import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planStory,requirementsMet,historyGraph,historyPosition} from '../src/story-model.mjs';
import {splitProfile,validateStoryAppend} from '../src/forja-db.mjs';
import {emptyNarrative,saveRuleDraft} from '../src/narrative-engine.mjs';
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
