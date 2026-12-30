import test from 'node:test';
import assert from 'node:assert/strict';
import {lightIcon,publicLights,drawLightIcon} from '../src/light-icons.mjs';
import {lineages} from '../src/creature-ecology.mjs';
import {resolvedLights,defaultLighting} from '../src/lighting.mjs';
test('four legacy presets, manual override and source tile',()=>{
 const rows=['Antorcha','Hoguera','Farol','Luz fría'].map(name=>({name}));
 assert.deepEqual(rows.map(lightIcon),['torch','fire','lantern','magic']);
 assert.equal(lightIcon({name:'Farol',iconType:'magic'}),'magic');
 const crops=[],ctx=new Proxy({drawImage:(img,...crop)=>crops.push(crop[0])},{get:(target,k)=>target[k]??(()=>{})});
 rows.forEach(l=>drawLightIcon(ctx,{naturalWidth:1200,naturalHeight:1200},l,60,60,12));
 assert.deepEqual(crops,[4,304,604,904]);
});
test('projection excludes off, zero, fogged and private mobile lights',()=>{
 const c={forjaAtlas:{tokens:[{id:'p',sceneId:'s',x:.3,y:.6},{id:'dm',sceneId:'s',x:.4,y:.6}]}};
 const lights=[{},{enabled:false},{intensity:0},{x:.9},{tokenId:'dm'},{tokenId:'p'}].map((l,id)=>({id,x:.2,y:.2,color:'#ffca41',enabled:true,radius:.12,intensity:1,...l}));
 const active=resolvedLights(c,{id:'s'},{...defaultLighting(),enabled:true,mode:'night',lights});
 const result=publicLights(active,[{id:'p'}],l=>l.x<.8);
 assert.deepEqual(result.map(l=>l.id),[0,5]);
 assert.equal(result[1].x,.3);
});
test('twelve distinct portraits in the remaining three rows',()=>{
 const rows=[...lineages.values()].filter(l=>l.art.url.endsWith('creature-lights-wilds.webp'));
 assert.deepEqual(rows.map(l=>l.art.index).sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i+4));
});
