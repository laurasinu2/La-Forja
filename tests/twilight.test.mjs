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
test('night-only lamps keep existing campaign time boundaries',()=>{
 const d={...lightingFor({}),lights:[{x:.4,y:.4,enabled:true,color:'#ffffff',radius:.1,intensity:1,when:'night'}]};
 for(const [h,n] of [[5.9,1],[6,0],[19.9,0],[20,1]])assert.equal(resolvedLights(clock(),{},{...d,liveSeconds:h*3600}).length,n);
});
