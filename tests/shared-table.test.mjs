import test from 'node:test';
import assert from 'node:assert/strict';
import {hostTable,joinTable,startPin,packet,unpack} from '../src/wifi-pair.mjs';

// In-memory MQTT relay. Use the actual discovery, invitation and reply paths.
test('one table accepts concurrent screens once each and ignores a different PIN',async t=>{
 const clients=new Set(),sessions=[],answers=[],invites=new Set();
 const original=globalThis.WebSocket;
 globalThis.WebSocket=class{
  constructor(){clients.add(this);this.readyState=1;queueMicrotask(()=>this.onopen())}
  close(){clients.delete(this);this.readyState=3}
  receive(buf){queueMicrotask(()=>this.onmessage({data:buf}))}
  send(buf){
   unpack((type,body)=>{
    if(type===16)this.receive(packet(32,[0,0]));
    if(type===130){
     this.topic=new TextDecoder().decode(body.slice(4,-1));this.receive(packet(144,[0,1,0]));
    }
    if(type===48){
     const topic=new TextDecoder().decode(body.slice(2,2+body[0]*256+body[1]));
     for(const c of clients)if(c.topic===topic)c.receive(buf);
    }
   })(buf);
  }
 };
 const intervals=globalThis.setInterval;
 globalThis.setInterval=(fn,ms)=>intervals(fn,ms===3000?250:ms);
 t.after(()=>{for(const s of sessions)s.close();globalThis.WebSocket=original;globalThis.setInterval=intervals});
 const fail=reason=>assert.fail(reason);
 const join=async key=>{
  assert(!invites.has(key));invites.add(key);
  sessions.push(await startPin(key,async()=>({code:key,answer:async code=>{assert.equal(code,key);answers.push(code)},close(){}}),{onStatus(){},onClose:fail}));
 };
 sessions.push(await hostTable('000249',{ready(){},join,error:fail}));
 for(const pin of ['000249','000249','000248']){
  const accept=async code=>{assert.equal(pin,'000249');return {code,close(){}}};
  sessions.push(await joinTable(pin,accept,{ready(){},connecting(){},onClose:fail}));
 }
 const end=Date.now()+14000;
 while(answers.length<2&&Date.now()<end)await new Promise(r=>setTimeout(r,100));
 assert.equal(invites.size,2);assert.equal(new Set(answers).size,2);
});
