import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeWifiSignal,decodeWifiSignal,wifiPort} from '../src/projection-wifi.mjs';
function channels(){
 const a={readyState:'open',bufferedAmount:0,close(){this.readyState='closed';},send(data){queueMicrotask(()=>b.onmessage?.({data}));}};
 const b={readyState:'open',bufferedAmount:0,close(){this.readyState='closed';},send(data){queueMicrotask(()=>a.onmessage?.({data}));}};
 return [a,b];
}
const flush=()=>new Promise(r=>setTimeout(r,20));
const frame=(id,blob)=>({type:'frame',id,image:blob,time:'Día 1',canMove:false});
test('invitation and answer round-trip, reject invalid code',()=>{
 const offer={type:'offer',sdp:'v=0\r\ns=Forja\r\n'};
 const code=encodeWifiSignal(offer);assert.deepEqual(decodeWifiSignal(code,'offer'),offer);
 assert.deepEqual(decodeWifiSignal('https://example.test/player#Wifi'.replace('#Wifi','#wifi='+code),'offer'),offer);
 assert.throws(()=>decodeWifiSignal(code,'answer'));assert.throws(()=>decodeWifiSignal('malformed!','offer'));
});
test('transfer PNG in bounded chunks and keep latest queued frame',async()=>{
 const [a,b]=channels(),dm=wifiPort(a,'dm'),player=wifiPort(b,'player'),received=[];player.onmessage=e=>received.push(e.data);
 const bytes=new Uint8Array(512*1024).fill(123),blob=new Blob([bytes],{type:'image/png'});
 dm.postMessage(frame('first',blob));dm.postMessage(frame('obsolete',blob));dm.postMessage(frame('latest',blob));await flush();
 assert.deepEqual(received.map(x=>x.id),['first','latest']);assert.deepEqual(new Uint8Array(await received.at(-1).image.arrayBuffer()),bytes);
 dm.close();player.close();
});
test('clear cancels pending frame, heartbeat and player move remain supported',async()=>{
 const [a,b]=channels(),dm=wifiPort(a,'dm'),player=wifiPort(b,'player'),received=[],requests=[];player.onmessage=e=>received.push(e.data);dm.onmessage=e=>requests.push(e.data);
 dm.postMessage(frame('cancelled',new Blob([new Uint8Array(200000)],{type:'image/png'})));dm.postMessage({type:'clear'});dm.postMessage({type:'heartbeat'});
 player.postMessage({type:'move',id:'ok',point:{x:.5,y:.6}});await flush();
 assert.deepEqual(received.map(x=>x.type),['clear','heartbeat']);assert.equal(requests[0].type,'move');
 dm.postMessage({type:'merchant',catalogue:{title:'Prueba',items:[{description:'x'.repeat(50000)}]}});await flush();assert.equal(received.at(-1).catalogue.title,'Prueba');
 dm.close();player.close();
});
