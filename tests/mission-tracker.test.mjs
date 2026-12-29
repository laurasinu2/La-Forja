import test from 'node:test';
import assert from 'node:assert/strict';
import {planTracking,markerMissions,nextStep,missionList} from '../src/mission-tracker.mjs';
function campaign(){
 return {id:'c',diary:{missions:['a','b','c','d','e'].map(id=>({id,title:id,status:id==='e'?'active':'available',milestones:[{id:'one',status:'pending'},{id:'two',status:'pending'}]}))}};
}
const follow=(c,id,pinned=true)=>planTracking(c,{type:'follow',id,pinned});
const tick=(c,step)=>planTracking(c,{type:'tick',id:'a',step});
test('recognise Atlas mission links once and respect campaign and scene',()=>{
 const c=campaign(),[a,b,d]=c.diary.missions;
 a.atlasMarkerIds=['M'];b.milestones[0].atlasMarkerId='M';b.milestones[0].atlasSceneId='other';
 d.entryId='book';
 assert.deepEqual(markerMissions(c,{id:'M',diaryRefs:[{missionId:'a'}],primaryEntryId:'book',appearanceRef:{kind:'missions',id:'e',campaignId:'other'}},'here'),[a,d]);
 assert.deepEqual(markerMissions(c,{id:'X',diaryRefs:[{missionId:'b'}]},'here'),[b]);
});
test('last three in the corner, more in campaign list, promote and unpin',()=>{
 let c=campaign();
 for(const id of 'abcd')c=follow(c,id);
 assert.deepEqual(missionList(c).followed.slice(0,3).map(q=>q.id),['d','c','b']);
 assert.equal(missionList(c).all.length,5);
 c=follow(c,'a');assert.equal(missionList(c).followed[0].id,'a');
 c=follow(c,'a',false);assert.equal(missionList(c).all.length,5);
 assert.equal(c.diary.missions[0].status,'active');
});
test('advance only expected milestone, then explicitly finish',()=>{
 let c=follow(campaign(),'a');
 c=tick(c,'one');assert.throws(()=>tick(c,'one'),/cambiado/);
 assert.equal(nextStep(c.diary.missions[0]).id,'two');
 c=tick(c,'two');assert.equal(c.diary.missions[0].status,'active');
 c=tick(c,null);assert.equal(c.diary.missions[0].status,'completed');
 assert.equal(missionList(c).followed.length,0);
 assert.throws(()=>follow(c,'a'));
});
test('story guards preserve progress at both milestone and mission boundaries',()=>{
 let c=campaign();c.diary.missions[0].continueRequirements=['m:b'];
 assert.throws(()=>follow(c,'a'),/continuación/);
 c=follow(campaign(),'a');c.diary.missions[0].milestones[0].requirements=['m:b'];
 assert.throws(()=>tick(c,'one'),/hito/);
 c.diary.missions[0].milestones=[];c.diary.missions[0].completeRequirements=['m:b'];
 assert.throws(()=>tick(c,null),/pendientes/);
});
test('resume the active step, skip resolved steps',()=>{
 const q={milestones:[{id:'f',status:'failed'},{id:'p',status:'pending'},{id:'a',status:'active'}]};
 assert.equal(nextStep(q).id,'a');q.milestones[2].status='completed';assert.equal(nextStep(q).id,'p');
});
