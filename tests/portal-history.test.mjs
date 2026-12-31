import test from 'node:test';
import assert from 'node:assert/strict';
import {planAtlasCreate} from '../src/atlas-authoring.mjs';
import {splitProfile,validateAtlasAppend,joinProfile} from '../src/forja-db.mjs';
import {reputation,changeReputation} from '../src/reputation.mjs';
import {defaultClock} from '../src/campaign-clock.mjs';
import {publicTokens} from '../src/projection-model.mjs';
const a={id:'a',name:'Bosque',markers:[]},b={id:'b',name:'Casa',markers:[{id:'p',x:.5,y:.88}]};
const profile=(...scenes)=>({activeCampaignId:'c',campaigns:[{id:'c',atlas:{scenes}}]});
const op={type:'createMarker',id:'door',name:'Puerta',targetSceneId:'b',sceneId:'a',category:'portal',visibility:'dm',position:{x:.5,y:.5}};
function plan(source,options){
 const {profile:after,ref}=planAtlasCreate(source,'c',options,'2026-12-31T12:00:00Z');
 const old=splitProfile(source),next=splitProfile(after);
 const verify=()=>validateAtlasAppend(old.campaigns[0],old.records,next.campaigns[0],next.records,ref);
 const result=verify();
 assert.deepEqual(joinProfile(next),after);
 return {after,ref,verify,result,next};
}
test('return marker lives in the destination and an existing return is reused',()=>{
 const {after,result,next,verify}=plan(profile(a,b),op);
 assert.equal(result.changed.length,2);assert.equal(result.addedRecords.length,2);
 const back=after.campaigns[0].atlas.scenes[1].markers.at(-1);
 assert.equal(back.targetSceneId,'a');assert.equal(back.visibility,'dm');assert.notEqual(back.x,.5);
 assert.equal(plan(after,{...op,id:'door2'}).result.addedRecords.length,1);
 next.records.find(r=>r.id===back.id).value.targetSceneId='b';
 assert.throws(verify);
});
test('new scene, image metadata and two portals in one undoable change',()=>{
 const newScene={id:'b',name:'Casa',parentId:'a',media:{id:'pic',name:'Casa',type:'image/png',width:1200,height:800}};
 const {result,after}=plan(profile(a),{...op,newScene});
 assert.equal(result.changed.length,1);assert.equal(result.addedRecords.length,3);
 const [first,second]=after.campaigns[0].atlas.scenes;
 assert.equal(first.markers[0].targetSceneId,'b');assert.equal(second.markers[0].targetSceneId,'a');
 assert.equal(second.imageId,'pic');assert.equal(second.parentSceneId,'a');
 assert.equal(a.markers.length,0);
 assert.throws(()=>plan(profile(a),op));
});
test('private journal records campaign day, actual amount and reason after save',()=>{
 const key='player:p',clock=defaultClock({});clock.seconds=4*86400;
 const c={id:'c',players:[{id:'p'}],forjaTime:clock,forjaReputation:{[key]:95}};
 let changed=changeReputation(c,key,10,'  Ayudó al pueblo  ');
 changed=changeReputation(changed,key,-110,'Mentir');
 const saved=joinProfile(splitProfile({activeCampaignId:'c',campaigns:[changed]})).campaigns[0];
 assert.deepEqual(saved.forjaReputationLog[key],[{day:5,delta:5,balance:100,reason:'Ayudó al pueblo'},{day:5,delta:-110,balance:-10,reason:'Mentir'}]);
 assert.equal(reputation(saved,key),-10);assert.deepEqual(saved.players,c.players);assert.deepEqual(publicTokens(saved,'a'),publicTokens(c,'a'));
});
test('persisted entity links include the return and outgoing destinations',async()=>{
 const {campaignDocument}=await import('../src/entity-service.mjs');
 const source=profile(a);
 source.campaigns[0].forjaEntities=campaignDocument(source,'c').document;
 const {after}=plan(source,{...op,newScene:{id:'b',name:'Casa',parentId:'a'}});
 const links=campaignDocument(after,'c').document.relations.filter(r=>r.type==='acceso');
 assert.deepEqual(links.map(l=>l.to.id).sort(),['a','b']);
});
