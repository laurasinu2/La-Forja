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

import {floatingBox} from '../src/marker-wheel.mjs';
test('reputation controls and hints avoid the token and both arcs',()=>{
 const box=(x,y,r)=>({left:x-r,top:y-r,right:x+r,bottom:y+r});
 const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
 for(const [w,h] of [[1440,900],[390,740],[740,390]]){
  for(const x of [18,w/2,w-18])for(const y of [18,h/2,h-18]){
   const g=geometry(x,y,w,h,5),center=box(x,y,30);
   assert.equal(g.repRadius,g.outer);
   const buttons=(radius,n,t)=>Array.from({length:n},(_,i)=>{
    const p=g.point(radius,i,n,t);return box(p.x,p.y,g.size/2);
   });
   const arcs=[...buttons(g.inner,5),...buttons(g.repRadius,4,g.point(g.inner,1,5).theta)];
   const panel=floatingBox(center,186,61,w,h,arcs,26);
   const safe=(p,others)=>{
    assert.ok(p.left>=5&&p.top>=5&&p.right<=w-5&&p.bottom<=h-5);
    assert.ok(!others.some(r=>overlaps(r,p)),JSON.stringify({x,y,w,h,p}));
   };
   safe(panel,[center,...arcs]);
   for(const anchor of arcs){
    const others=[center,...arcs,panel];
    safe(floatingBox(anchor,136,24,w,h,others,6),others);
   }
  }
 }
});

import {lifeBox} from '../src/marker-wheel.mjs';
test('health is opposite the options and stays onscreen at the corners',()=>{
 for(const x of [300,700]){
  const box=lifeBox(x,300,38,140,24,1000,700,[]);
  assert.equal(x===300?box.right:box.left,x+(x===300?-48:48));
 }
 for(const x of [16,344])for(const y of [16,624]){
  const g=geometry(x,y,360,640,5);
  const avoid=[g.inner,g.outer].flatMap(radius=>Array.from({length:5},(_,i)=>{
   const p=g.point(radius,i,5);return {left:p.x-15,right:p.x+15,top:p.y-15,bottom:p.y+15};
  }));
  const box=lifeBox(x,y,38,140,24,360,640,avoid);
  assert.ok(box.left>=5&&box.right<=355&&box.top>=5&&box.bottom<=635);
  assert.ok(avoid.every(a=>a.right<=box.left||a.left>=box.right||a.bottom<=box.top||a.top>=box.bottom));
 }
});
