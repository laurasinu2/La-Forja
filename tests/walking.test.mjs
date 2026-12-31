import test from 'node:test';
import assert from 'node:assert/strict';
import {setRoute,routePoints} from '../src/daily-routes.mjs';
import {publicMarkers} from '../src/projection-model.mjs';
import {defaultClock} from '../src/campaign-clock.mjs';
const m={id:'npc',category:'npc',name:'Ada',x:.1,y:.3,visibility:'visible',imageId:'face'};
const scenes=[{id:'home',name:'Casa',markers:[m]},{id:'bar',name:'Taberna',markers:[]}];
const world={atlas:{scenes},forjaTime:defaultClock({})};
const walk={minutes:10,aspect:2,via:[{x:.3,y:.3}],returnHome:true};
const leg={start:480,end:510,sceneId:'home',x:.3,y:.7,note:'Secreto',walk};
const locate=(c,min,scene=scenes[0])=>publicMarkers(c,scene,true,min*60)[0];
test('constant map distance, pause, final point and return',()=>{
 const c=setRoute(world,'home','npc',[leg]);
 for(const [min,x,y] of [[480,.1,.3],[482.5,.2,.3],[485,.3,.3],[487.5,.3,.5],[490,.3,.7],[510,.3,.7],[515,.3,.3],[520,.1,.3]]){
  const pos=locate(c,min);
  assert.ok(Math.abs(pos.x-x)<1e-6&&Math.abs(pos.y-y)<1e-6);
  assert.doesNotMatch(JSON.stringify(pos),/Secreto|walk|via/);
  const dm=routePoints(c,scenes[0],true,min*60).filter(m=>!m.daily.away);
  assert.equal(dm.length,1);assert.equal(dm[0].x,pos.x);
 }
});
test('never walk across scenes, allow successive stops within the second map',()=>{
 const c=setRoute(world,'home','npc',[{...leg,sceneId:'bar'},{...leg,start:510,end:600,x:.5,y:.3,sceneId:'bar'}]);
 assert.equal(locate(c,480,scenes[1]).x,.3);
 assert.equal(locate(c,510,scenes[1]).y,.7);
 assert.equal(locate(c,520,scenes[1]).x,.5);
 assert.equal(locate(c,600).x,.1);
});
test('midnight and validation',()=>{
 const c=setRoute(world,'home','npc',[{...leg,start:1435,end:30}]);
 assert.ok(Math.abs(locate(c,1440).x-.3)<1e-6);
 assert.throws(()=>setRoute(world,'home','npc',[{...leg,walk:{...walk,minutes:32}}]));
 assert.throws(()=>setRoute(world,'home','npc',[{...leg,walk:{...walk,via:[{x:-1,y:0}]}}]));
});
