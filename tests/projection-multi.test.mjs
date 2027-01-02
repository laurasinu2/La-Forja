import {migrateCandidate} from '../src/forja-db.mjs';
import {blankCampaign,newCampaignProfile} from '../src/campaign-management.mjs';
import test from 'node:test';

import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// Simulate the transport, persistence and rasterizer, keeping real character reservations and routing.
test('one DM projects a shared scene with independent controls and reconnects',async t=>{
globalThis.window=new EventTarget();
const stores={},key=JSON.stringify,clone=structuredClone;
function request(v){let r={result:clone(v)};queueMicrotask(()=>r.onsuccess());return r}
const db={transaction(names){
 const tx={objectStore(n){
 const data=stores[n]??=new Map(),id=v=>key(v[n==='revisions'?'revision':['meta','profiles','records'].includes(n)?'key':'id']);
 const getAll=()=>[...data.values()];
 return {get:k=>request(data.get(key(k))),getKey:k=>request(data.has(key(k))?k:undefined),getAll:()=>request(getAll()),put:v=>data.set(id(v),clone(v)),
 add:v=>{assert(!data.has(id(v)));data.set(id(v),clone(v))},delete:k=>data.delete(key(k)),
 index:name=>({getAll:k=>request(getAll().filter(r=>name==='byCampaign'?r.campaignId===k:r.campaignId===k[0]&&r.kind===k[1]))})}
 },abort(){tx.onabort()}};
 setImmediate(()=>tx.oncomplete());return tx
}};
const c=blankCampaign('camp','map','Prueba','now');
c.world.creatures.push({id:'wolf',name:'Lobo',stats:{maxhp:20,hp:10,ac:12}});
c.world.characters.push({id:'orc',name:'Orco',stats:{maxhp:24,hp:24,ac:15}});
c.players.push({id:'playerOriginal',characterName:'Gael',stats:{level:2,maxhp:18,hp:15}});

globalThis.links=[];
const hooks=registerHooks({load(url,ctx,next){
 if(url.includes('/wifi-pair.mjs'))return {format:'module',shortCircuit:true,source:'export const newPin=()=>"001234";export async function hostTable(pin,opts){globalThis.table=opts;opts.ready();return {close(){}}}export const newInvitation=()=>crypto.randomUUID();export async function startPin(pin,offer,cb){links.push(cb);return {close(){},cancelPair(){}}}'};
 if(url.includes('/projection-render.mjs'))return {format:'module',shortCircuit:true,source:"export const makePresentation=()=>{};export async function makeProjection(){return {frame:new Blob(['ok']),visibleIds:['A','B'],canTravel:(_,p)=>p.y<.8}}"};
 return next(url,ctx)
}});
c.players.push({id:'other',characterName:'Eira',stats:{level:2,maxhp:18,hp:15}});
const scene=c.atlas.scenes[0];
await migrateCandidate(db,newCampaignProfile(c),[]);
scene.imageId='pic';
c.forjaAtlas={tokens:c.players.map(({id},i)=>({id:i?'B':'A',playerId:id,sceneId:scene.id,name:id,visibility:'visible',x:.1,y:.3}))};
const state={db,campaign:c,scene,snapshot:{revision:1,profile:{campaigns:[c]}},imageId:'pic',image:{complete:true,naturalWidth:1200}};
const els={},el=()=>({dataset:{},children:[],value:'',options:[],lastChild:{},append(...a){this.children.push(...a)},replaceChildren(...a){this.children=a;this.options=a;this.value=a[0]?.value||''},setAttribute(){},removeAttribute(){},add(){}});
globalThis.Option=class{constructor(n,v){this.value=v}};
const $=id=>els[id]??=el();
globalThis.document={getElementById:$,createElement:el,querySelectorAll:()=>[]};
globalThis.setInterval=()=>0;
$('projectMarkers').checked=true;
const {createProjection}=await import('../src/projection-controller.mjs');
const wait=async()=>{for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r))};
const results=[];
const ctrl=createProjection({getState:()=>state,move:async op=>{
 assert(!state.busy);state.busy=true;ctrl.beforeWrite({tokenDrop:true});
 await new Promise(r=>setImmediate(r));
 results.push(op.token.id);Object.assign(c.forjaAtlas.tokens.find(t=>t.id===op.token.id),op.token);
 state.snapshot.revision++;ctrl.update();state.busy=false;ctrl.afterWrite();return true;
}});
t.after(()=>{ctrl.stop();hooks.deregister()});
ctrl.update();
function connect(i){
 const p={log:[],postMessage(m){this.log.push(m)},close(){},send(data){this.onmessage({data})},last(t='frame'){return this.log.findLast(v=>v.type===t)}};
 links[i].onOpen(p);return p
}
$('projectPanel').open=true;$('projectPanel').ontoggle();await wait();
assert.equal($('screenPin').textContent,'001234');
table.join('a'.repeat(32));table.join('b'.repeat(32));const a=connect(0),b=connect(1);await wait();
const choose=(p,id)=>p.send({type:'party-action',action:'pick',id});
choose(a,'playerOriginal');choose(b,'other');await wait();
ctrl.showScene();await wait();
assert.equal(a.last()?.piece?.playerId,'playerOriginal',$('projectStatus').textContent);
assert.equal(b.last().piece.playerId,'other');assert.equal(a.last().image,b.last().image);
table.join('c'.repeat(32));const guest=connect(2);await wait();assert(!guest.last().canMove);
choose(guest,'other');await wait();assert(guest.last('party').denied);
const move=(p,id=p.last().piece.playerId,y=.4)=>p.send({type:'move',point:{x:.5,y},id:p.last().id,playerId:id});
move(a,'other');move(b,'other',.9);await wait();assert.equal(results.length,0);
move(a);move(b);await wait();assert.deepEqual(results,['A','B']);
assert.equal(a.last().piece.x,.5);assert.equal(b.last().piece.x,.5);
links[0].onClose();await wait();const back=connect(3);await wait();assert.equal(back.last().piece.playerId,'playerOriginal');
$('projectPeers').children[0].children[1].onclick();assert.equal($('projectPeers').children.length,2);
move(b);await wait();assert.equal(results.length,3);ctrl.stop();
});
