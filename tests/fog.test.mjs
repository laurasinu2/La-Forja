import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planFog,fogSegment} from '../src/atlas-model.mjs';
const c=()=>({id:'c',atlas:{scenes:[{id:'s',imageId:'im',fogBase:'covered',fogOpacity:.7,fogStrokes:[{mode:'reveal',x:.2,y:.3,radius:.1,extra:true}],fogZones:[{id:'a',name:'A',x:.1,y:.1,width:.2,height:.3,revealed:false,extra:true}],markers:[{id:'m'}]}]}});
const scene=v=>v.atlas.scenes[0];
test('fog brush preserves all existing records and source',()=>{const v=c(),n=planFog(v,'s',{action:'stroke',mode:'hide',position:{x:.5,y:.6},radius:.1});assert.deepEqual(scene(n).fogStrokes[0],scene(v).fogStrokes[0]);assert.equal(scene(n).fogStrokes.length,2);assert.equal(scene(v).fogStrokes.length,1);assert.equal(scene(n).imageId,'im');assert.deepEqual(scene(n).markers,scene(v).markers);});
test('zone normalization and toggle preserve unknown fields',()=>{const v=c(),n=planFog(v,'s',{action:'zone',id:'b',name:'B',a:{x:.8,y:.7},b:{x:.2,y:.1}});assert.equal(scene(n).fogZones[1].x,.2);assert.ok(Math.abs(scene(n).fogZones[1].width-.6)<1e-8);const t=planFog(n,'s',{action:'toggleZone',id:'a',revealed:true});assert.equal(scene(t).fogZones[0].extra,true);assert.equal(scene(t).fogZones[0].revealed,true);});
test('reset preserves zone definitions and opacity',()=>{const n=scene(planFog(c(),'s',{action:'reset',base:'revealed'}));assert.deepEqual(n.fogStrokes,[]);assert.equal(n.fogZones[0].revealed,true);assert.equal(n.fogZones[0].extra,true);assert.equal(n.fogOpacity,.7);});
test('invalid brush and duplicate zone rejected',()=>{assert.throws(()=>planFog(c(),'s',{action:'stroke',mode:'hide',position:{x:2,y:.6},radius:.1}));assert.throws(()=>planFog(c(),'s',{action:'zone',id:'a',name:'B',a:{x:.8,y:.7},b:{x:.2,y:.1}}));});

test('brush interpolates in aspect-correct coordinates without gaps',()=>{
 const points=fogSegment({x:.1,y:.3},{x:.9,y:.3},.1,1000,500);
 assert.ok(points.length>50);assert.ok(Math.abs(points.at(-1).x-.9)<1e-10);
 let prev=.1;for(const p of points){assert.ok((p.x-prev)*1000<=14.0000001);assert.equal(p.y,.3);prev=p.x;}
});
test('click remains a single point; over-limit gesture is rejected',()=>{
 assert.deepEqual(fogSegment({x:.1,y:.2},{x:.1,y:.2},.1,100,100),[]);
 assert.throws(()=>fogSegment({x:0,y:0},{x:1,y:1},.005,100,100,2));
});
test('entire gesture appended atomically and invalid points rejected',()=>{
 const v=c(),points=[{x:.2,y:.4},{x:.3,y:.4}],n=planFog(v,'s',{action:'brush',points,mode:'hide',radius:.1});
 assert.equal(scene(n).fogStrokes.length,3);assert.equal(scene(v).fogStrokes.length,1);
 assert.throws(()=>planFog(v,'s',{action:'brush',points:[...points,{x:2,y:0}],mode:'hide',radius:.1}));
 scene(v).fogStrokes=Array.from({length:7999},()=>({mode:'hide',x:.2,y:.2,radius:.1}));
 assert.throws(()=>planFog(v,'s',{action:'brush',points,mode:'hide',radius:.1}));assert.equal(scene(v).fogStrokes.length,7999);
});
test('DM opacity updates only fogOpacity',()=>{
 const v=c(),n=planFog(v,'s',{action:'opacity',value:.2});assert.deepEqual(scene(n),{...scene(v),fogOpacity:.2});
 assert.throws(()=>planFog(v,'s',{action:'opacity',value:1.1}));
});
