import test from 'node:test';
import assert from 'node:assert/strict';
import {idleCurtain,IDLE_MS} from '../src/projection-activity.mjs';
import {wifiPort} from '../src/projection-wifi.mjs';
import {createProjection} from '../src/projection-controller.mjs';

test('La actividad remota despierta la pantalla sin transmitir coordenadas',()=>{
 const a={readyState:'open'},b={readyState:'open'};
 a.send=data=>b.onmessage({data});b.send=data=>a.onmessage({data});
 const host=wifiPort(a,'dm'),screen=wifiPort(b,'player');
 let now=0;
 const cover={hidden:true},idle=idleCurtain(cover,()=>now);
 screen.onmessage=({data})=>{assert.deepEqual(Object.keys(data),['type','active']);if(data.active)idle.wake()};
 now=11000;idle.check();assert.equal(cover.hidden,true);
 now=IDLE_MS-1;host.postMessage({type:'heartbeat',active:false});idle.check();assert.equal(cover.hidden,true);
 now++;idle.check();assert.equal(cover.hidden,false);
 host.postMessage({type:'heartbeat',active:true,x:33});assert.equal(cover.hidden,true);
});

test('El Atlas actualiza sin borrar el mapa y solo dibuja retratos públicos',async t=>{
 const elements={},listeners={},sent=[],loaded=[],popup={postMessage(){}};
 const ctx=new Proxy({getImageData(){return {data:new Uint8ClampedArray(16*16*4)}}},{get:(o,k)=>o[k]??(()=>{})});
 const node=()=>({dataset:{},lastChild:{},value:'',removeAttribute(){},replaceChildren(){},getContext:()=>ctx,toBlob:f=>f(new Blob(['ok'],{type:'image/png'}))});
 let nonce;
 const mocks={window:{addEventListener(k,f){listeners[k]=f},open(url){nonce=url.split('#')[1];return popup}},
  location:{origin:'https://example.org'},document:{querySelectorAll:()=>[],getElementById:id=>elements[id]??=node(),createElement:node},
  MessageChannel:class{port1={postMessage:data=>sent.push(data)};port2={}},setInterval:()=>0};
 for(const [k,v] of Object.entries(mocks)){const old=globalThis[k];globalThis[k]=v;t.after(()=>{globalThis[k]=old})}
 const scene={id:'s',imageId:'map',markers:[{id:'m',x:.1,y:.3,visibility:'visible',imageId:'portrait'},{id:'n',x:.4,y:.3,visibility:'dm',imageId:'secret'}]};
 const campaign={id:'c',atlas:{scenes:[scene]},players:[{id:'p',imageId:'player'}],forjaAtlas:{tokens:[{id:'token',sceneId:'s',visibility:'visible',playerId:'p',x:.5,y:.5}]}};
 const state={campaign,scene,imageId:'map',image:{complete:true,naturalWidth:16,naturalHeight:16},snapshot:{revision:1,profile:{campaigns:[campaign]}}};
 const controller=createProjection({getState:()=>state,loadPortrait:id=>{loaded.push(id);return {canvas:{}}}});
 for(const id of ['projectMarkers','projectPortraits'])document.getElementById(id).checked=true;
 controller.showScene();
 listeners.message({origin:location.origin,source:popup,data:{type:'forja-player-ready',nonce}});
 await new Promise(r=>setImmediate(r));
 assert.equal(sent.at(-1)?.type,'frame',elements.projectStatus?.textContent);
 assert.deepEqual(loaded.sort(),['player','portrait']);
 sent.length=0;state.busy=true;controller.beforeWrite();state.snapshot.revision++;state.busy=false;controller.afterWrite();
 await new Promise(r=>setImmediate(r));
 assert.deepEqual(sent.map(x=>x.type),['frame']);
 controller.beforeScene();assert.equal(sent.at(-1).type,'clear');
});
