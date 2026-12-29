import test from 'node:test';
import assert from 'node:assert/strict';
import {previewFrame,paintArea} from '../src/light-area.mjs';

test('La ampliación mantiene dentro del marco el foco incluso en las esquinas',()=>{
 for(const x of [0,.5,1])for(const y of [0,.5,1])for(const detail of [true,false]){
  const frame=previewFrame(600,400,2000,800,{x,y},detail);
  assert.ok(frame.x+x*frame.width>=0&&frame.x+x*frame.width<=600);
  assert.ok(frame.y+y*frame.height>=0&&frame.y+y*frame.height<=400);
 }
});
test('Vista aislada de la luz, radio y degradado con puertas y paredes',()=>{
 const light={id:'a',enabled:true,x:.5,y:.5,color:'#ffbb00',radius:.1,falloff:1,intensity:1,when:'always'};
 const wall={kind:'door',a:{x:.55,y:0},b:{x:.55,y:1},open:false};
 const doc={enabled:false,lights:[],walls:[wall]};
 const paths=[];
 let path=[];
 const ctx=new Proxy({beginPath(){path=[]},lineTo(x){path.push(x)},stroke(){if(path.length)paths.push(Math.round(Math.max(...path)))},createRadialGradient(){return {addColorStop(){}}}},{get:(o,k)=>o[k]??(()=>{})});
 const canvas={clientWidth:500,clientHeight:500,getContext:()=>ctx};
 function draw(){
  paths.length=0;
  paintArea(canvas,{...canvas},{naturalWidth:500,naturalHeight:500},{},{},doc,light,false);
  assert.equal(doc.enabled,false);assert.equal(doc.lights.length,0);
  return paths;
 }
 assert.deepEqual(draw(),[275,275]);
 wall.open=true;assert.deepEqual(draw(),[350,300]);
 light.radius=.2;assert.deepEqual(draw(),[450,350]);
 wall.kind='wall';assert.deepEqual(draw(),[275,275]);
});
