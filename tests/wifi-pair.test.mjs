import test from 'node:test';
import assert from 'node:assert/strict';
import {signalBox,inviteScreen,joinScreen,packet,unpack,newInvitation} from '../src/wifi-pair.mjs';
test('Mensajes MQTT fragmentados y agrupados',()=>{
 const found=[],read=unpack((type,b)=>found.push([type,b.length]));
 const large=packet(48,new Uint8Array(65000));
 read(large.slice(0,2));read(large.slice(2,300));
 read(new Uint8Array([...large.slice(300),...packet(208)]));
 assert.deepEqual(found,[[48,65000],[208,0]]);
});
test('Una invitación distinta no puede abrir la señal',async()=>{
 const secret=newInvitation(),a=await signalBox(secret,'dm'),b=await signalBox(secret,'player'),other=await signalBox(newInvitation(),'player');
 const text={kind:'offer',code:'example'},cipher=await a.seal(text);
 assert.equal(a.outgoing,b.incoming);
 assert.deepEqual(await b.open(cipher),text);
 await assert.rejects(other.open(cipher));
});
test('Emparejamiento con seis cifras desde dos pantallas simuladas',async t=>{
 const old=globalThis.WebSocket,channels=new Map();
 t.after(()=>{globalThis.WebSocket=old});
 class Broker{
  readyState=1;
  constructor(){setImmediate(()=>this.onopen())}
  reply(a){setImmediate(()=>this.onmessage({data:a.buffer}))}
  send(data){
   unpack((type,b)=>{
    if(type===16)this.reply(packet(32,[0,0]));
    if(type===130){this.topic=new TextDecoder().decode(b.slice(4,-1));channels.set(this.topic,this);this.reply(packet(144,[0,1,0]))}
    if(type===48)channels.get(new TextDecoder().decode(b.slice(2,2+b[0]*256+b[1])))?.reply(data);
   })(data)
  }
  close(){channels.delete(this.topic);this.readyState=3}
 }
 globalThis.WebSocket=Broker;
 let resolveReady,resolveAnswer,pin,confirmed;
 const ready=new Promise(r=>resolveReady=r),received=new Promise(r=>resolveAnswer=r);
 const host=await inviteScreen({code:'offer',answer:v=>confirmed=v,close(){}},{ready:resolveReady,received:resolveAnswer});
 t.after(()=>host.close());await ready;
 const player=await joinScreen(host.secret,async offer=>{assert.equal(offer,'offer');return {code:'response',close(){}}},{showPin:p=>pin=p,onClose:assert.fail});
 t.after(()=>player.close());
 await received;assert.match(pin,/^[0-9]{6}$/);
 await assert.rejects(host.answer(pin==='000000'?'111111':'000000'),/coinciden/);
 assert.equal(confirmed,undefined);
 await host.answer(pin);assert.equal(confirmed,'response');
 await assert.rejects(host.answer(pin),/usado/);
});
