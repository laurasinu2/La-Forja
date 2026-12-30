import {publicLights,drawLightIcon} from '../src/light-icons.mjs';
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
test('night lamps and player icons follow both fades without changing the saved intensity',()=>{
 const c=clock(),scene={id:'s'};
 c.forjaAtlas={tokens:[{id:'p',sceneId:'s',x:.1,y:.3}]};
 const d={...lightingFor(scene),lights:[lamp,{...lamp,tokenId:'p'}]};
 for(const [h,f] of [[5,1],[6,1],[6.25,.75],[6.5,.5],[6.75,.25],[7,0],[12,0],[19,0],[19.25,.25],[19.5,.5],[19.75,.75],[20,1],[23,1]]){
  const doc={...d,liveSeconds:h*3600};
  const lights=resolvedLights(c,scene,doc);
  assert.equal(ambient(c,doc).darkness,.53*f);
  const icons=publicLights(lights,c.forjaAtlas.tokens,()=>true);
  assert.equal(icons.length,f?2:0);
  for(const l of icons){
   assert.equal(l.intensity,.8*f);
   const ctx=new Proxy({},{get:(target,k)=>target[k]??(()=>{})});
   drawLightIcon(ctx,null,l,5,5,2);
   assert.equal(ctx.globalAlpha,f);
  }
  assert.equal(lamp.intensity,.8);
 }
});
test('custom clock, stable ambient, manual modes and switched-off lamps',()=>{
 const c=clock();Object.assign(c.forjaTime.settings,{dawnHour:8,duskHour:22});
 const d={...lightingFor({}),dayDarkness:.2,nightDarkness:.2,lights:[lamp,{...lamp,enabled:false},{...lamp,when:'always'}]};
 for(const h of [8.5,21.5])assert.deepEqual(resolvedLights(c,{},{...d,liveSeconds:h*3600}).map(l=>l.intensity),[.4,.8]);
 for(const mode of ['night','cave','day'])assert.deepEqual(resolvedLights(c,{},{...d,mode}).map(l=>l.intensity),mode==='day'?[.8]:[.8,.8]);
 assert.deepEqual(resolvedLights(c,{},{...d,enabled:false}),[]);
});
