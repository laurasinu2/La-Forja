import test from 'node:test';
import assert from 'node:assert/strict';
import {geometry} from '../src/marker-wheel.mjs';

test('quarter wheel fits each corner, keeps the token clear and leaves a passage between rings',()=>{
 for(const [w,h] of [[1920,1080],[900,500],[360,740],[740,360]]){
  for(const x of [0,20,w/2,w-20,w])for(const y of [0,20,h/2,h-20,h]){
   for(let n=2;n<=6;n++){
    const g=geometry(x,y,w,h,n);
    const inner=Array.from({length:n},(_,i)=>g.point(g.inner,i,n));
    for(const primary of inner){
     const outer=Array.from({length:7},(_,i)=>g.point(g.outer,i,7,primary.theta));
     const points=inner.concat(outer);
     for(const [j,p] of points.entries()){
      assert.ok(p.x>=g.size/2&&p.x<=w-g.size/2&&p.y>=g.size/2&&p.y<=h-g.size/2);
      assert.ok(g.inside(p.x,p.y));
      assert.ok(Math.hypot(p.x-x,p.y-y)>g.size/2+26);
      for(const q of points.slice(j+1))assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>g.size);
     }
    }
   }
  }
 }
});

test('the five player actions sit close to the marker and the second arc',()=>{
 const g=geometry(640,360,1280,720,5);
 assert.ok(g.inner<=90);
 assert.ok(g.outer<=130);
 assert.ok(g.outer-g.inner-g.size>=5);
});
