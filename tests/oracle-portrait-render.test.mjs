import test from 'node:test';
import assert from 'node:assert/strict';
import {portraitSources,resolvePortrait,createMediaURLCache,portraitRenderKey} from '../src/oracle-portrait-render.mjs';
import {PORTRAITS,portraitChoice} from '../src/oracle-portraits.mjs';
import {emptyDraft} from '../src/oracle-model.mjs';
const catalog=portraitChoice(PORTRAITS.find(p=>p.lineageId==='1'&&p.vocationId==='2'));
function make(portrait=catalog){return {...emptyDraft('npc'),name:'Loran',cards:[{deck:'lineage',cardId:'1'},{deck:'vocation',cardId:'2'}],portrait};}
const loadImage=async url=>({url,naturalWidth:340,naturalHeight:510});
const resolveAsset=file=>'asset:'+file;
test('catalog source selects the correct cropped tile',async()=>{
 const result=await resolvePortrait(make(),{loadImage,resolveAsset});
 assert.equal(result.fallback,false);assert.equal(result.source.choice.catalogId,catalog.catalogId);assert.equal(result.source.index,4);
});
test('existing valid portrait is preferred over any catalog image',async()=>{
 const d=make({kind:'existing',imageId:'saved',catalogId:catalog.catalogId});
 const result=await resolvePortrait(d,{loadImage,resolveAsset,getMediaURL:async()=> 'blob:saved'});
 assert.equal(result.image.url,'blob:saved');assert.equal(result.fallback,false);
});
test('missing saved media restores its own catalog image without changing data',async()=>{
 const d=make({kind:'existing',imageId:'missing',catalogId:catalog.catalogId});const before=structuredClone(d);
 const result=await resolvePortrait(d,{loadImage,resolveAsset,getMediaURL:async()=>null});
 assert.equal(result.fallback,true);assert.equal(result.source.choice.catalogId,catalog.catalogId);assert.deepEqual(d,before);
});
test('legacy saved portrait missing from another device uses best matching fallback',async()=>{
 const d=make({kind:'existing',imageId:'legacy'});const result=await resolvePortrait(d,{loadImage,resolveAsset,getMediaURL:async()=>null});
 assert.equal(result.fallback,true);assert.equal(result.source.choice.catalogId,catalog.catalogId);assert.equal(d.portrait.imageId,'legacy');
});
test('corrupt saved blob is rejected and an alternative image rendered',async()=>{
 let forgotten=[];const d=make({kind:'existing',imageId:'corrupt'});
 const result=await resolvePortrait(d,{loadImage:async url=>{if(url==='blob:corrupt')throw Error('decode');return loadImage(url)},resolveAsset,getMediaURL:async()=> 'blob:corrupt',forgetMedia:id=>forgotten.push(id)});
 assert.equal(result.fallback,true);assert.deepEqual(forgotten,['corrupt']);
});
test('failed catalog sheet tries other artwork; each source is deduplicated',async()=>{
 const d=make();const primary=portraitSources(d)[0].file;
 const result=await resolvePortrait(d,{resolveAsset,loadImage:async url=>{if(url==='asset:'+primary)throw Error('offline');return loadImage(url)}});
 assert.equal(result.fallback,true);assert.notEqual(result.source.file,primary);
});
test('valid uploaded image is preferred to generated portraits',async()=>{
 const url='data:image/png;base64,abc';const result=await resolvePortrait(make({kind:'upload',data:url}),{resolveAsset,loadImage});
 assert.equal(result.source.kind,'image');assert.equal(result.image.url,url);assert.equal(result.fallback,false);
});
test('all unavailable returns an explicit empty result rather than throwing',async()=>{
 const result=await resolvePortrait(make(),{resolveAsset,loadImage:async()=>{throw Error('offline')}});
 assert.equal(result,null);
});
test('stale preview load is stopped',async()=>{
 let current=true;const result=await resolvePortrait(make(),{resolveAsset,isCurrent:()=>current,loadImage:async url=>{current=false;return loadImage(url)}});
 assert.equal(result,null);
});
test('missing media is not cached; successful lookup retries and preserves MIME type',async()=>{
 let count=0;const cache=createMediaURLCache(async()=>++count===1?undefined:{blob:new Blob(['valid']),index:{type:'image/webp'}},{create:blob=>'type:'+blob.type,revoke:()=>{}});
 assert.equal(await cache.get('media'),null);assert.equal(await cache.get('media'),'type:image/webp');assert.equal(await cache.get('media'),'type:image/webp');assert.equal(count,2);
});
test('media cache disposal revokes URLs exactly once and later lookup works',async()=>{
 let count=0;const revoked=[];const cache=createMediaURLCache(async()=>({blob:new Blob(['image'],{type:'image/png'})}),{create:()=> 'blob:'+ ++count,revoke:url=>revoked.push(url)});
 assert.equal(await cache.get('m'),'blob:1');cache.dispose();await Promise.resolve();assert.deepEqual(revoked,['blob:1']);assert.equal(await cache.get('m'),'blob:2');
});
test('editing name, story, and combat stats does not restart image loading',()=>{
 const d=make();const key=portraitRenderKey(d);assert.equal(portraitRenderKey({...d,name:'New',story:'Other',character:{hp:30}}),key);
 assert.notEqual(portraitRenderKey(make(portraitChoice(PORTRAITS[0]))),key);
});
