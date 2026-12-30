import test from 'node:test';
import assert from 'node:assert/strict';
import {setRoute,routePoints,routineSignature,routeFor,activity} from '../src/daily-routes.mjs';
import {publicMarkers} from '../src/projection-model.mjs';
import {defaultClock} from '../src/campaign-clock.mjs';
import {routineText} from '../src/routine-editor.mjs';
const m={id:'npc',category:'npc',name:'Ada',x:.1,y:.3,visibility:'visible',imageId:'face'};
const scenes=[{id:'home',name:'Casa',markers:[m]},{id:'bar',name:'Taberna',markers:[]}];
const c={id:'c',atlas:{scenes},forjaTime:defaultClock({})};
const job={sceneId:'bar',start:480,end:1020,x:.3,y:.8,note:'Atiende al capitán'};
const late={...job,start:1320,end:120,x:.6,note:'Guarda un secreto'};
const at=t=>({...setRoute(c,'home','npc',[late,job]),forjaTime:{...c.forjaTime,seconds:t*60}});
test('one visible NPC across scenes, ghosts only for the DM, correct half-open and overnight intervals',()=>{
 for(const [t,x] of [[0,.6],[120,.1],[479,.1],[480,.3],[1019,.3],[1020,.1],[1320,.6],[1439,.6]]){
  const world=at(t);
  const pts=scenes.flatMap(s=>routePoints(world,s,true));
  assert.equal(pts.length,3);assert.deepEqual(pts.filter(p=>!p.daily.away).map(p=>p.x),[x]);
  const shown=scenes.flatMap(s=>publicMarkers(world,s,true));
  assert.deepEqual(shown.map(p=>p.x),[x]);assert.equal(shown[0].portraitId,'face');
  assert.doesNotMatch(JSON.stringify(shown),/Atiende|secreto|daily|note/);
 }
 assert.match(routineText(at(480),routePoints(at(480),scenes[0],true)[0]),/Taberna · 08:00 – 17:00\nAtiende al capitán/);
 assert.notDeepEqual(routineSignature(at(479),'bar'),routineSignature(at(480),'bar'));
});
test('editing, repeated locations, conflicts and missing destinations',()=>{
 const d=setRoute(c,'home','npc',[job,{...late,x:.3}]);
 assert.equal(routePoints(d,scenes[1],true).length,1);
 assert.throws(()=>setRoute(c,'home','npc',[late,{...job,start:119}]),/solapa/);
 assert.throws(()=>setRoute(c,'home','npc',[{...job,x:2}]),/punto/);
 assert.throws(()=>setRoute(c,'home','npc',[{...job,start:1020}]),/hora/);
 assert.equal(routeFor(setRoute(d,'home','npc',[]),'home','npc').length,0);
 assert.equal(activity({...d,atlas:{scenes:[scenes[0]]}},d.forjaDailyRoutes[0]).sceneId,'home');
 assert.equal(c.forjaDailyRoutes,undefined);
});
test('private or locked source never appears remotely',()=>{
 for(const patch of [{visibility:'dm'},{unlockEventId:'secret'}]){
  const world={...at(480),atlas:{scenes:[{...scenes[0],markers:[{...m,...patch}]},scenes[1]]}};
  assert.deepEqual(publicMarkers(world,scenes[1]),[]);
 }
});
test('live projection follows the next minute before the clock checkpoint',()=>{
 const world=at(479);
 assert.deepEqual(publicMarkers(world,scenes[0],false,480*60),[]);
 assert.deepEqual(publicMarkers(world,scenes[1],true,480*60).map(p=>p.x),[.3]);
 assert.equal(world.forjaTime.seconds,479*60);
});
