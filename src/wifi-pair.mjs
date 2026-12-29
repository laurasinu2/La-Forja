// One temporary MQTT 3.1.1 clean session, QoS 0, no retained messages.
// Only the encrypted WebRTC handshake travels here. Never pass the game port to this module.
const enc=new TextEncoder(),dec=new TextDecoder();
const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
const hex=a=>Array.from(a,n=>n.toString(16).padStart(2,'0')).join('');
export const newInvitation=()=>hex(bytes(16));
export const newPin=()=>String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0');
const join=(...parts)=>{const a=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let i=0;for(const p of parts){a.set(p,i);i+=p.length}return a};
const field=s=>{const a=enc.encode(s);return join([a.length>>8,a.length&255],a)};
export function packet(type,...parts){
 const body=join(...parts),head=[type];let n=body.length;
 do{const b=n%128;n=Math.floor(n/128);head.push(n?b|128:b)}while(n);
 return join(head,body);
}
export function unpack(receive){
 let tail=new Uint8Array();
 return input=>{
  tail=join(tail,input);
  while(tail.length>=2){
   let i=1,n=0,b;
   do{if(i>4)throw Error('Paquete inválido');if(i===tail.length)return;
    b=tail[i];n+=(b&127)*128**(i-1);i++;
   }while(b&128);
   if(n>128000)throw Error('Mensaje demasiado grande');
   if(tail.length<i+n)return;
   const type=tail[0],body=tail.slice(i,i+n);tail=tail.slice(i+n);receive(type,body);
  }
 };
}
export async function signalBox(secret,role){
 if(!/^[a-f0-9]{32}$/.test(secret)||!globalThis.crypto?.subtle)throw Error('Abre una invitación válida desde la versión HTTPS de La Forja.');
 const raw=Uint8Array.from(secret.match(/../g),p=>parseInt(p,16));
 const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
 const topic='forja/v1/'+hex(new Uint8Array(await crypto.subtle.digest('SHA-256',raw))).slice(0,32)+'/';
 const incoming=topic+role,outgoing=topic+(role==='dm'?'player':'dm');
 return {incoming,outgoing,async seal(data){
  const iv=bytes(12);
  return join(iv,new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(outgoing)},key,enc.encode(JSON.stringify(data)))));
 },async open(a){
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:a.slice(0,12),additionalData:enc.encode(incoming)},key,a.slice(12));
  return JSON.parse(dec.decode(plain));
 }};
}
export async function pairSignals(secret,role,{onSignal,onError,onReady}){
 const box=await signalBox(secret,role);
 const ws=new WebSocket('wss://broker.emqx.io:8084/mqtt','mqtt');ws.binaryType='arraybuffer';
 let closed=false,ready=false;
 const deadline=setTimeout(()=>fail('La invitación ha caducado. Crea otra.'),300000);
 const connect=setTimeout(()=>fail('No se pudo contactar con EMQX. Comprueba Internet o usa el modo manual.'),15000);
 const ping=setInterval(()=>{if(ready&&ws.readyState===1)ws.send(packet(192))},20000);
 function close(){if(closed)return;closed=true;clearTimeout(deadline);clearTimeout(connect);clearInterval(ping);ws.close()}
 function fail(message){if(!closed){close();onError(message)}}
 async function send(data){
  const payload=await box.seal(data);
  if(!closed&&ready&&ws.readyState===1)ws.send(packet(48,field(box.outgoing),payload));
 }
 ws.onopen=()=>ws.send(packet(16,field('MQTT'),[4,2,0,90],field('fj'+hex(bytes(10)))));
 const parse=unpack((type,body)=>{
  if(type===32&&body[1]===0)ws.send(packet(130,[0,1],field(box.incoming),[0]));
  if(type===144&&body[2]===0&&!ready){ready=true;clearTimeout(connect);onReady(send)}
  if(type!==48||!ready)return;
  const end=2+body[0]*256+body[1];
  if(dec.decode(body.slice(2,end))!==box.incoming)return;
  box.open(body.slice(end)).then(data=>{if(!closed)onSignal(data,send)},()=>{});
 });
 ws.onmessage=e=>{try{parse(new Uint8Array(e.data))}catch{fail('Respuesta de emparejamiento inválida.')}};
 ws.onclose=ws.onerror=()=>fail('No se pudo mantener el enlace con EMQX. Reintenta o usa el modo manual.');
 return {close};
}

// The invitation secret stays in the URL fragment. The six digits select
// the response from the intended screen, never serving as an encryption key.
export async function inviteScreen(offer,callbacks,signals=pairSignals){
 const secret=newInvitation(),answers=new Map();
 let used=false,tries=0;
 const bus=await signals(secret,'dm',{
  onReady:callbacks.ready,onError:reason=>offer.close(reason),
  onSignal(data,send){
   if(used)return;
   if(data?.kind==='hello')void send({kind:'offer',code:offer.code});
   if(data?.kind==='answer'&&/^\d{6}$/.test(data.pin)&&typeof data.code==='string'&&data.code.length<=100000&&answers.size<8){
    if(!answers.has(data.pin)){answers.set(data.pin,data.code);callbacks.received()}
   }
  }
 });
 return {secret,cancelPair:bus.close,close(reason){bus.close();offer.close(reason)},async answer(pin){
  if(used)throw Error('Esta invitación ya se ha usado.');
  if(!/^\d{6}$/.test(pin))throw Error('Introduce las seis cifras de la pantalla del jugador.');
  if(!answers.size)throw Error('Esperando al jugador. Comprueba que haya abierto el enlace.');
  if(!answers.has(pin)){
   if(++tries>=5){this.close('Demasiados intentos. Crea una invitación nueva.');throw Error('Crea una invitación nueva.')}
   throw Error('Las cifras no coinciden. Revisa la pantalla del jugador.');
  }
  used=true;bus.close();
  try{await offer.answer(answers.get(pin))}catch(e){offer.close(e.message);throw e}finally{answers.clear()}
 }};
}
export async function joinScreen(secret,accept,callbacks,signals=pairSignals){
 const pin=newPin();let session,bus,retry,waiting,ended=false,processing=false;
 function finish(){ended=true;clearTimeout(waiting);clearInterval(retry);bus?.close()}
 function fail(message){if(ended)return;finish();session?.close();callbacks.onClose(message)}
 bus=await signals(secret,'player',{
  onError:fail,
  onReady(send){
   waiting=setTimeout(()=>fail('El DM no responde. Comprueba que la invitación siga abierta o pide otra.'),25000);
   const transmit=()=>{if(!processing)void send({kind:'hello'});else if(session)void send({kind:'answer',pin,code:session.code})};
   transmit();retry=setInterval(transmit,3500);
  },
  async onSignal(data,send){
   if(ended||processing||data?.kind!=='offer'||typeof data.code!=='string')return;
   clearTimeout(waiting);processing=true;
   try{
    session=await accept(data.code,{assisted:true,onOpen(remote){finish();callbacks.onOpen(remote)},onClose(reason){
     if(!ended)finish();callbacks.onClose(reason);
    }});
    if(ended){session.close();return}
    await send({kind:'answer',pin,code:session.code});
    if(!ended)callbacks.showPin(pin);
   }catch(e){fail(e.message)}
  }
 });
 return {close(){finish();session?.close()}};
}
