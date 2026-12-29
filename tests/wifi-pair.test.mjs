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

import {connectPin,listenPin,startPin} from '../src/wifi-pair.mjs';
test('Solo se conecta la pantalla cuyo PIN introduce el DM, sin intercambiar enlaces',{timeout:9000},async t=>{
 const old=globalThis.WebSocket,channels=new Set(),sent=[];
 t.after(()=>{globalThis.WebSocket=old});
 globalThis.WebSocket=class{
  readyState=1;
  constructor(){channels.add(this);setImmediate(()=>this.onopen())}
  reply(a){setImmediate(()=>this.onmessage({data:a.buffer}))}
  send(data){
   unpack((type,b)=>{
    if(type===16)this.reply(packet(32,[0,0]));
    if(type===130){this.topic=new TextDecoder().decode(b.slice(4,-1));this.reply(packet(144,[0,1,0]))}
    if(type===48){
     sent.push(Buffer.from(b));
     const topic=new TextDecoder().decode(b.slice(2,2+b[0]*256+b[1]));
     for(const c of channels)if(c.topic===topic)c.reply(data);
    }
   })(data)
  }
  close(){channels.delete(this);this.readyState=3}
 };
 let open,resolveAnswer,showFailure;
 const failedDM=new Promise(r=>showFailure=r);
 const accepted=[],answer=new Promise(r=>resolveAnswer=r);
 for(const pin of ['001245','999888']){
  let ready;
  const waiting=new Promise(r=>ready=r);
  const player=await listenPin(pin,async(code,handlers)=>{
   accepted.push([pin,code]);open=handlers.onOpen;
   return {code:'test-answer',close(){}};
  },{ready,unavailable(){showFailure(pin)},connecting(){},onOpen(){},onClose:assert.fail});
  t.after(()=>player.close());await waiting;
 }
 let error;
 const failed=await startPin('001245',async callbacks=>{
  callbacks.onClose('Sin direcciones');throw Error('Sin direcciones');
 },{onStatus(){},onClose:message=>error=message});
 t.after(()=>failed.close());
 assert.equal(await failedDM,'001245');
 assert.match(error,/Equipo DM.*Sin direcciones/);
 const dm=await connectPin('001245',{code:'test-offer',answer:resolveAnswer,close(){}},()=>{});
 t.after(()=>dm.close());
 assert.equal(await answer,'test-answer');
 open({});
 assert.deepEqual(accepted,[['001245','test-offer']]);
 for(const bytes of sent)for(const text of ['001245','999888','test-offer','test-answer'])assert.ok(!bytes.includes(text));
 assert.equal(channels.size,1);
 const secret=newInvitation();
 let resume;
 const resumed=new Promise(r=>resume=r);
 const screen=await listenPin(secret,async code=>{
  assert.equal(code,'resume-offer');return {code:'resume-answer',close(){}};
 },{ready(){},connecting(){},onClose:assert.fail});
 t.after(()=>screen.close());
 const host=await connectPin(secret,{code:'resume-offer',answer:resume,close(){}},()=>{});
 t.after(()=>host.close());
 assert.equal(await resumed,'resume-answer');
 for(const bytes of sent)for(const text of [secret,'resume-offer','resume-answer'])assert.ok(!bytes.includes(text));
});

import {waitIce} from '../src/projection-wifi.mjs';
test('Se conservan las direcciones LAN cuando STUN no responde',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const pc=Object.assign(new EventTarget(),{iceGatheringState:'gathering',localDescription:{sdp:'v=0\r\na=candidate:1 1 UDP 1234 device.local 5000 typ host'}});
 const waiting=waitIce(pc);t.mock.timers.tick(2501);
 await waiting;
 pc.localDescription.sdp='v=0';
 const failed=waitIce(pc);t.mock.timers.tick(12001);
 await assert.rejects(failed,/Sin direcciones/);
});
