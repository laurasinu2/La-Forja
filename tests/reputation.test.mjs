import test from 'node:test';
import assert from 'node:assert/strict';
import {changeReputation,reputation,reputationKey} from '../src/reputation.mjs';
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
