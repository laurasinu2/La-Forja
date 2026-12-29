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
 let nonce,channel;const moves=[],drafts=[];
 const mocks={window:{addEventListener(k,f){listeners[k]=f},open(url){nonce=url.split('#')[1];return popup}},
  location:{origin:'https://example.org'},document:{querySelectorAll:()=>[],getElementById:id=>elements[id]??=node(),createElement:node},
  MessageChannel:class{constructor(){channel=this.port1}port1={close(){},postMessage:data=>sent.push(data)};port2={}},setInterval:()=>0};
 for(const [k,v] of Object.entries(mocks)){const old=globalThis[k];globalThis[k]=v;t.after(()=>{globalThis[k]=old})}
 const scene={id:'s',imageId:'map',markers:[{id:'m',x:.1,y:.3,visibility:'visible',imageId:'portrait'},{id:'n',x:.4,y:.3,visibility:'dm',imageId:'secret'}]};
 const campaign={id:'c',atlas:{scenes:[scene]},players:[{id:'p',imageId:'player'}],forjaAtlas:{tokens:[{id:'token',sceneId:'s',visibility:'visible',playerId:'p',x:.5,y:.5}]}};
 const state={campaign,scene,imageId:'map',image:{complete:true,naturalWidth:16,naturalHeight:16},snapshot:{revision:1,profile:{campaigns:[campaign]}}};
 const controller=createProjection({paintPlayerDrag:d=>drafts.push(d),getState:()=>state,move:op=>moves.push(op),loadPortrait:id=>{loaded.push(id);return {canvas:{}}}});
 for(const id of ['projectMarkers','projectPortraits'])document.getElementById(id).checked=true;
 controller.showScene();
 listeners.message({origin:location.origin,source:popup,data:{type:'forja-player-ready',nonce}});
 await new Promise(r=>setImmediate(r));
 assert.equal(sent.at(-1)?.type,'frame',elements.projectStatus?.textContent);
 assert.deepEqual(loaded.sort(),['player','portrait']);
 sent.length=0;state.busy=true;controller.beforeWrite();state.snapshot.revision++;state.busy=false;controller.afterWrite();
 await new Promise(r=>setImmediate(r));
 assert.deepEqual(sent.map(x=>x.type),['frame']);
 const request=result=>{const r={result};queueMicrotask(()=>r.onsuccess());return r};
 state.db={transaction(){
  const tx={objectStore:key=>({get:()=>request(key==='campaigns'?{value:campaign}:{revision:2}),
   index:()=>({getAll:()=>request([{value:{id:'p',level:1}},{value:{id:'other',level:1}}])})})};
  queueMicrotask(()=>tx.oncomplete());return tx;
 }};
 document.getElementById('projectControl').value='@selected-player';
 const incoming=data=>channel.onmessage({data});
 incoming({type:'party-action',action:'pick',id:'p'});
 await new Promise(r=>setImmediate(r));
 const frame=sent.at(-1);
 assert.equal(frame.canMove,true);
 assert.deepEqual(frame.piece,{x:.5,y:.5,playerId:'p'});
 const action={type:'move',id:frame.id,playerId:'p',point:{x:.8,y:.7}};
 incoming({...action,playerId:'other'});incoming({...action,id:'stale'});
 assert.equal(moves.length,0);
 const preview={...action,type:'move-preview'};
 incoming({...preview,playerId:'other'});incoming({...preview,id:'stale'});
 assert.equal(drafts.length,0);
 incoming(preview);
 assert.deepEqual(drafts.at(-1),{id:'token',position:action.point});
 incoming({...preview,point:null});assert.equal(drafts.at(-1),null);
 assert.equal(moves.length,0);
 incoming(preview);incoming(action);assert.equal(drafts.at(-1),null);
 assert.equal(moves.length,1);assert.equal(moves[0].token.x,.8);assert.equal(moves[0].token.id,'token');
 listeners.message({origin:location.origin,source:popup,data:{type:'forja-player-ready',nonce}});
 await new Promise(r=>setImmediate(r));
 assert.equal(sent.at(-1).piece?.playerId,'p');
 assert.notEqual(sent.at(-1).id,frame.id);
 incoming({type:'party-action',action:'pick',id:'other'});incoming(action);
 await new Promise(r=>setImmediate(r));
 assert.equal(moves.length,1);assert.equal(sent.at(-1).canMove,false);
 controller.beforeScene();assert.equal(sent.at(-1).type,'clear');
});

import {clearPath,linkedPiece} from '../src/player-movement.mjs';
import {imageBounds,mapPoint} from '../src/player-piece.mjs';
test('Solo se controla una ficha activa, pública y sin recorrido de la escena actual',()=>{
 const token={id:'a',playerId:'hero',x:.1,y:.3,sceneId:'s',visibility:'visible'};
 const scene={id:'s'},campaign={players:[{id:'hero'}],forjaAtlas:{tokens:[token]}};
 assert.equal(linkedPiece(campaign,scene,'hero'),token);
 assert.equal(linkedPiece(campaign,{id:'b'},'hero'),null);
 assert.equal(linkedPiece(campaign,scene,'other'),null);
 token.visibility='dm';assert.equal(linkedPiece(campaign,scene,'hero'),null);
 token.visibility='visible';scene.forjaAnimations=[{targets:[{kind:'token',id:'a'}]}];
 assert.equal(linkedPiece(campaign,scene,'hero'),null);
});
test('Niebla, paredes y puertas cerradas bloquean un trayecto directo',()=>{
 const from={x:.2,y:.5},to={x:.8,y:.5},fog=new Uint8Array(400);
 const door={kind:'door',a:{x:.4,y:0},b:{x:.4,y:1},open:false};
 const valid=()=>clearPath(from,to,{walls:[door]},fog,10,10);
 assert.equal(valid(),false);door.open=true;assert.equal(valid(),true);
 fog[55*4+3]=255;assert.equal(valid(),false);
 fog.fill(0);door.kind='wall';assert.equal(valid(),false);
});
test('Pulsar en el mapa tiene en cuenta márgenes y zoom',()=>{
 const rect=imageBounds({naturalWidth:800,naturalHeight:400,getBoundingClientRect:()=>({left:50,top:50,width:400,height:400})});
 assert.deepEqual(mapPoint(rect,250,250),{x:.5,y:.5});
 assert.equal(mapPoint(rect,200,70),null);
});

import {mountPiece} from '../src/player-piece.mjs';
test('Arrastrar y pulsar destino usan la ficha y las coordenadas del mapa',t=>{
 const nodes=[],sent=[];
 function node(){return {dataset:{},style:{},setAttribute(){},addEventListener(){},setPointerCapture(){},click(){this.onclick()}}}
 const env={document:{body:{append(...els){nodes.push(...els)}},createElement:node},window:node(),ResizeObserver:class{observe(){}}};
 for(const [k,v] of Object.entries(env)){const old=globalThis[k];globalThis[k]=v;t.after(()=>{globalThis[k]=old})}
 const image=node(),button=node();
 image.naturalWidth=400;image.naturalHeight=400;image.parentElement=node();
 image.parentElement.getBoundingClientRect=image.getBoundingClientRect=()=>({left:0,top:0,width:400,height:400,right:400,bottom:400});
 const controller=mountPiece(image,button,m=>sent.push(m)),ring=nodes[0];
 controller.select('p');
 const frame={canMove:true,id:'first',piece:{playerId:'p',x:.5,y:.5}};
 controller.update(frame);assert.equal(ring.hidden,false);
 ring.onpointerdown({button:0,pointerId:1,clientX:200,clientY:200,preventDefault(){}});
 const e={pointerId:1,clientX:300,clientY:100};
 ring.onpointermove(e);
 assert.deepEqual(sent.shift(),{type:'move-preview',playerId:'p',id:'first',point:{x:.75,y:.25}});
 ring.onpointercancel();assert.equal(sent.shift().point,null);
 ring.onpointerdown({button:0,pointerId:1,clientX:200,clientY:200,preventDefault(){}});
 ring.onpointermove(e);assert.equal(sent.shift().type,'move-preview');ring.onpointerup(e);
 assert.deepEqual(sent[0],{type:'move',playerId:'p',id:'first',point:{x:.75,y:.25}});
 controller.update({...frame,id:'second'});button.click();image.onclick({clientX:120,clientY:160});
 assert.deepEqual(sent[1].point,{x:.3,y:.4});
 controller.select('other');controller.update(frame);assert.equal(ring.hidden,true);assert.equal(button.hidden,true);
});
