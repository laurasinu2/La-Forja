import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicTokens,publicHeader,movementRequest,visiblePixel,markerVisiblePixel,publicMarkers,redactPixels} from '../src/projection-model.mjs';
const c=()=>({id:'c',gameCalendar:{currentDay:1},forjaAtlas:{tokens:[{id:'a',name:'A',visibility:'visible',sceneId:'s',x:.1,y:.2,color:'#abcdef',secret:'private'},{id:'b',name:'B',visibility:'dm',sceneId:'s',x:.2,y:.3,color:'#abcdef'},{id:'z',name:'Z',visibility:'visible',sceneId:'other',x:.3,y:.4,color:'#abcdef'}]},secret:'private',world:{characters:[{secret:'private'}]}});
test('projection default deny for tokens',()=>assert.deepEqual(publicTokens(c(),'s',[]),[]));
test('only allowlisted tokens of selected scene, no private fields',()=>{const out=publicTokens(c(),'s',['a','z']);assert.deepEqual(out,[{id:'a',name:'A',x:.1,y:.2,color:'#abcdef'}]);assert.equal(JSON.stringify(out).includes('private'),false);});
test('clock hidden unless explicitly selected',()=>{assert.equal(publicHeader(c(),false),'');assert.equal(publicHeader(c(),true),'Día 1 · 08:00');});
test('request cannot move unapproved token or stale frame',()=>{const v=c();assert.throws(()=>movementRequest(v,'s',null,{x:.5,y:.5},'f','f'));assert.throws(()=>movementRequest(v,'s','z',{x:.5,y:.5},'f','f'));assert.throws(()=>movementRequest(v,'s','a',{x:.5,y:.5},'old','new'));});
test('movement is a proposed operation and not a mutation',()=>{const v=c(),op=movementRequest(v,'s','a',{x:.5,y:.6},'f','f');assert.equal(op.type,'token');assert.equal(op.token.x,.5);assert.equal(v.forjaAtlas.tokens[0].x,.1);assert.throws(()=>movementRequest(v,'s','a',{x:2,y:.5},'f','f'));});
test('any fog coverage or strong darkness excludes pixels',()=>{assert.equal(visiblePixel(0,0),true);assert.equal(visiblePixel(0,1),false);assert.equal(visiblePixel(240,0),false);assert.equal(visiblePixel(166,0),true);});
test('redaction destroys RGB rather than making it transparent',()=>{const d=new Uint8ClampedArray([80,90,100,255,200,130,80,255,1,2,3,200]),l=new Uint8ClampedArray([0,0,0,240,0,0,0,0,0,0,0,20]),f=new Uint8ClampedArray([0,0,0,0,0,0,0,1,0,0,0,0]);assert.deepEqual([...redactPixels(d,l,f)],[0,0,0,255,0,0,0,255,1,2,3,255]);assert.throws(()=>redactPixels(d,l,new Uint8ClampedArray(0)));});

test('presentation only includes current-campaign illustrations and excludes scene backgrounds across campaigns',async()=>{
 const {presentationChoices}=await import('../src/projection-model.mjs');
 const p={campaigns:[{id:'a',entries:[{id:'portrait',name:'Retrato',imageId:'im'},{id:'map',imageId:'map1'},{id:'otherMap',imageId:'map2'}],atlas:{scenes:[{id:'s',imageId:'map1'}],markerSheets:[{id:'m',imageId:'sheet'}]}},{id:'b',entries:[{id:'other',imageId:'secret'}],atlas:{scenes:[{id:'s',imageId:'map2'}]}}]};
 const rows=presentationChoices(p,'a');assert.deepEqual(rows.map(x=>x.imageId).sort(),['im','sheet']);
 assert.deepEqual(presentationChoices(p,'missing'),[]);
});

test('conditional visibility uses actual illumination above 40% and respects fog',()=>{
 const m={visibility:'lit'};assert.equal(markerVisiblePixel(m,102,0,.4),true);assert.equal(markerVisiblePixel(m,103,0,.402),false);assert.equal(markerVisiblePixel(m,135,0,.53),false);assert.equal(markerVisiblePixel(m,110,0,.53),true);assert.equal(markerVisiblePixel(m,0,1,.53),false);assert.equal(markerVisiblePixel(m,180,0,.9),false);assert.equal(markerVisiblePixel({},135,0,.53),true);
});
test('conditional tokens and markers preserve the visibility mode for rendering',()=>{
 const campaign=c();campaign.forjaAtlas.tokens[0].visibility='lit';assert.equal(publicTokens(campaign,'s')[0].visibility,'lit');assert.equal(publicTokens(campaign,'s').length,1);const scene={id:'s',markers:[{id:'m',name:'M',x:.4,y:.4,visibility:'lit'},{id:'p',name:'P',x:.5,y:.5,visibility:'dm'}]};const out=publicMarkers(campaign,scene);assert.equal(out.length,1);assert.equal(out[0].visibility,'lit');
});
