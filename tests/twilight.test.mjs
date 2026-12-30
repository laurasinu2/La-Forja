import {publicLights} from '../src/light-icons.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ambient,lightingFor,resolvedLights} from '../src/lighting.mjs';
import {defaultClock} from '../src/campaign-clock.mjs';
const clock=()=>({forjaTime:defaultClock({})});
test('new scenes follow the clock, fading within daylight hours',()=>{
 const c=clock(),doc=lightingFor({});
 assert.ok(doc.enabled);assert.equal(doc.mode,'clock');
 for(const [h,m,s,target] of [[5,59,59,.53],[6,0,0,.53],[6,30,0,.265],[7,0,0,0],[12,0,0,0],[19,0,0,0],[19,30,0,.265],[20,0,0,.53],[23,59,59,.53],[0,0,0,.53]]){
  c.forjaTime.seconds=86400+h*3600+m*60+s;
  assert.equal(ambient(c,doc).darkness,target);
 }
});
test('custom hours, light levels, shortened days and in-between frames',()=>{
 const c=clock(),d={...lightingFor({}),dayDarkness:.1,nightDarkness:.9};
 Object.assign(c.forjaTime.settings,{hoursPerDay:26,dawnHour:8,duskHour:25});
 for(const h of [8.5,24.5])assert.equal(ambient(c,{...d,liveSeconds:(26+h)*3600}).darkness,.5);
 assert.equal(ambient(c,d).darkness,.9);
 c.forjaTime.settings.duskHour=9;
 assert.equal(ambient(c,{...d,liveSeconds:8.5*3600}).darkness,.1);
});
test('manual modes and explicitly disabled scenes survive clock changes',()=>{
 for(const [mode,target] of [['cave',.83],['night',.83],['day',.07]]){
  const doc=lightingFor({forjaLighting:{mode,nightDarkness:.83,dayDarkness:.07}});
  for(const h of [0,6.5,12,19.5])assert.equal(ambient(clock(),{...doc,liveSeconds:h*3600}).darkness,target);
 }
 assert.equal(ambient(clock(),lightingFor({forjaLighting:{enabled:false,mode:'night'}})).darkness,0);
});
const lamp={x:.4,y:.4,enabled:true,color:'#ffffff',radius:.1,intensity:.8,when:'night'};
test('fixed and carried lights switch instantly for all legacy schedules',()=>{
 const c=clock(),scene={id:'s'};
 c.forjaAtlas={tokens:[{id:'p',sceneId:'s',x:.1,y:.3}]};
 const lights=[lamp,{...lamp,when:'always',tokenId:'p'},{...lamp,when:'day'}];
 for(const [t,count] of [[6*3600,3],[6.5*3600,3],[7*3600-1,3],[7*3600,0],[19*3600-1,0],[19*3600,3],[19.5*3600,3],[20*3600,3]]){
  const doc={...lightingFor(scene),lights,liveSeconds:t};
  const active=resolvedLights(c,scene,doc);
  assert.equal(active.length,count);
  assert.equal(publicLights(active,c.forjaAtlas.tokens,()=>true).length,count);
  for(const l of active)assert.equal(l.intensity,.8);
 }
});
test('ambient overrides, custom dusk, manual power and zero darkness',()=>{
 const c=clock();Object.assign(c.forjaTime.settings,{dawnHour:8,duskHour:22});
 const d={...lightingFor({}),lights:[lamp,{...lamp,enabled:false},{...lamp,intensity:0},{...lamp,when:'always'}]};
 const count=overrides=>resolvedLights(c,{},{...d,...overrides}).length;
 for(const h of [0,8,12,21.5]){
  for(const mode of ['cave','night'])assert.equal(count({mode,liveSeconds:h*3600}),2);
  assert.equal(count({mode:'day',liveSeconds:h*3600}),0);
 }
 assert.equal(count({liveSeconds:21*3600-1}),0);
 assert.equal(count({liveSeconds:21*3600}),2);
 assert.equal(count({liveSeconds:21*3600,nightDarkness:0}),0);
 assert.equal(count({liveSeconds:9*3600}),0);
 assert.equal(count({liveSeconds:9*3600,dayDarkness:.25}),2);
 assert.equal(count({enabled:false,mode:'cave'}),0);
});
