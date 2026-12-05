import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planFog} from '../src/atlas-model.mjs';
const c=()=>({id:'c',atlas:{scenes:[{id:'s',imageId:'im',fogBase:'covered',fogOpacity:.7,fogStrokes:[{mode:'reveal',x:.2,y:.3,radius:.1,extra:true}],fogZones:[{id:'a',name:'A',x:.1,y:.1,width:.2,height:.3,revealed:false,extra:true}],markers:[{id:'m'}]}]}});
const scene=v=>v.atlas.scenes[0];
test('fog brush preserves all existing records and source',()=>{const v=c(),n=planFog(v,'s',{action:'stroke',mode:'hide',position:{x:.5,y:.6},radius:.1});assert.deepEqual(scene(n).fogStrokes[0],scene(v).fogStrokes[0]);assert.equal(scene(n).fogStrokes.length,2);assert.equal(scene(v).fogStrokes.length,1);assert.equal(scene(n).imageId,'im');assert.deepEqual(scene(n).markers,scene(v).markers);});
test('zone normalization and toggle preserve unknown fields',()=>{const v=c(),n=planFog(v,'s',{action:'zone',id:'b',name:'B',a:{x:.8,y:.7},b:{x:.2,y:.1}});assert.equal(scene(n).fogZones[1].x,.2);assert.ok(Math.abs(scene(n).fogZones[1].width-.6)<1e-8);const t=planFog(n,'s',{action:'toggleZone',id:'a',revealed:true});assert.equal(scene(t).fogZones[0].extra,true);assert.equal(scene(t).fogZones[0].revealed,true);});
test('reset preserves zone definitions and opacity',()=>{const n=scene(planFog(c(),'s',{action:'reset',base:'revealed'}));assert.deepEqual(n.fogStrokes,[]);assert.equal(n.fogZones[0].revealed,true);assert.equal(n.fogZones[0].extra,true);assert.equal(n.fogOpacity,.7);});
test('invalid brush and duplicate zone rejected',()=>{assert.throws(()=>planFog(c(),'s',{action:'stroke',mode:'hide',position:{x:2,y:.6},radius:.1}));assert.throws(()=>planFog(c(),'s',{action:'zone',id:'a',name:'B',a:{x:.8,y:.7},b:{x:.2,y:.1}}));});
