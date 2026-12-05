import test from 'node:test';
import assert from 'node:assert/strict';
import {blankCampaign,campaignName,newCampaignProfile} from '../src/campaign-management.mjs';
import {splitProfile,joinProfile,imageRefs} from '../src/forja-db.mjs';
import {defaultClock} from '../src/campaign-clock.mjs';
test('blank campaign is isolated, starts with an empty map and roundtrips without media',()=>{
 const c=blankCampaign('a','s','  Nueva  ','now'),p=newCampaignProfile(c);
 assert.equal(c.campaignName,'Nueva');assert.equal(p.activeCampaignId,'a');
 assert.equal(c.atlas.scenes[0].id,'s');assert.equal(c.atlas.scenes[0].fogBase,'covered');
 assert.deepEqual(joinProfile(splitProfile(p)),p);assert.equal(imageRefs(p).size,0);
 assert.equal(defaultClock(c).seconds,28800);
 p.campaigns[0].entries.push({id:'e'});assert.equal(c.entries.length,0);
 assert.throws(()=>blankCampaign('a','a','Campaña','now'));assert.throws(()=>campaignName(' '));assert.throws(()=>campaignName('x'.repeat(101)));
});
