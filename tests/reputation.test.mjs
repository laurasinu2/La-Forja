import test from 'node:test';
import assert from 'node:assert/strict';
import {lastChangeText,reputationColor,changeReputation,reputation,reputationKey} from '../src/reputation.mjs';
import {splitProfile,joinProfile} from '../src/forja-db.mjs';
import {publicTokens} from '../src/projection-model.mjs';

test('single signed balance, zero crossing, limits and invalid amounts',()=>{
 let c={};
 const key='player:p';
 assert.equal(reputation(c,key),0);
 for(const [delta,expected] of [[20,20],[-10,10],[-10,0],[-10,-10],[5,-5],[15,10],[200,100],[-200,-100],[-1,-100]]){
  c=changeReputation(c,key,delta);
  assert.equal(reputation(c,key),expected);
 }
 for(const v of [0,NaN,Infinity,'10',1.5,201])assert.throws(()=>changeReputation(c,key,v));
});
test('reputation follows a character through saves, never projected',()=>{
 const player={id:'p',name:'Gael'},token={id:'a',playerId:'p',tokenType:'player',sceneId:'s',x:.1,y:.3,name:'Gael',visibility:'visible'};
 const original={id:'c',players:[player],forjaAtlas:{tokens:[token]}};
 const key=reputationKey(token,player);
 const c=changeReputation(original,key,-71);
 const restored=joinProfile(splitProfile({activeCampaignId:'c',campaigns:[c]})).campaigns[0];
 assert.equal(reputation(restored,reputationKey({id:'b'},player)),-71);
 assert.equal(reputation(restored,reputationKey(token,{id:'q'})),0);
 assert.equal(reputation(original,key),0);
 assert.deepEqual(restored.players,original.players);
 assert.equal(publicTokens(restored,'s').length,1);
 assert.deepEqual(publicTokens(restored,'s'),publicTokens(original,'s'));
});

test('reputation dot fades through white and clamps at each end',()=>{
 assert.deepEqual([-100,-50,0,50,100].map(reputationColor),[
  'rgb(255,48,48)','rgb(255,152,152)','rgb(255,255,255)','rgb(128,230,170)','rgb(0,205,85)'
 ]);
 for(const n of [-100,100])assert.equal(reputationColor(2*n),reputationColor(n));
});

test('dot shows actual last change and never attributes an earlier reason',()=>{
 const key='player:p';
 let c=changeReputation({},key,95,'Rescate',1);
 c=changeReputation(c,key,10,'Pacto',2);
 assert.equal(lastChangeText(c.forjaReputationLog[key].at(-1)),'+5 · Pacto');
 c=changeReputation(c,key,-10,'',3);
 assert.equal(lastChangeText(c.forjaReputationLog[key].at(-1)),'-10 · Sin motivo indicado');
 assert.equal(lastChangeText(),'Sin cambios registrados');
});
