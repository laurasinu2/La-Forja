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
export async function pairSignals(secret,role,callbacks){
 return openBus(await signalBox(secret,role),callbacks);
}
function openBus(box,{onSignal,onError,onReady}){
 const ws=new WebSocket('wss://broker.emqx.io:8084/mqtt','mqtt');ws.binaryType='arraybuffer';
 let closed=false,ready=false;
 let deadline;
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
  if(type===32&&body[1]!==0)return fail('El servicio de emparejamiento ha rechazado la conexión.');
  if(type===144&&body[2]===128)return fail('El servicio no admite esta sala de emparejamiento.');
  if(type===32&&body[1]===0)ws.send(packet(130,[0,1],field(box.incoming),[0]));
  if(type===144&&body[2]===0&&!ready){ready=true;clearTimeout(connect);if(box.lifetime!==0)deadline=setTimeout(()=>fail('La sesión de emparejamiento ha caducado. Inténtalo de nuevo.'),box.lifetime||300000);onReady(send)}
  if(type!==48||!ready||body.length<2)return;
  const end=2+body[0]*256+body[1];
  if(dec.decode(body.slice(2,end))!==box.incoming)return;
  box.open(body.slice(end)).then(data=>{if(!closed&&data)onSignal(data,send)},()=>{});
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

// Link-free pairing. Only temporary public keys and sealed messages go to
// discovery topics. The PIN is never a topic, client identifier or payload.
async function discoveryBox(pin,role,room=false){
 const resume=/^[a-f0-9]{32}$/.test(pin);
 if(!resume&&!/^\d{6}$/.test(pin))throw Error('Introduce las seis cifras del jugador.');
 if(!globalThis.crypto?.subtle)throw Error('Abre La Forja mediante HTTPS para conectar las pantallas.');
 const algorithm={name:'ECDH',namedCurve:'P-256'};
 const keys=await crypto.subtle.generateKey(algorithm,false,['deriveBits']);
 const own=new Uint8Array(await crypto.subtle.exportKey('raw',keys.publicKey));
 const contexts=new Map(),other=role==='player'?'dm':'player';
 const prefix=resume?'forja/v2/resume/'+hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(pin))))+'/':room?'forja/v3/table/':'forja/v2/discovery/';
 async function context(peer){
  const key=hex(peer);
  if(!contexts.has(key)){
   if(contexts.size>=12)contexts.delete(contexts.keys().next().value);
   const derive=async()=>{
    const remote=await crypto.subtle.importKey('raw',peer,algorithm,false,[]);
    const shared=await crypto.subtle.deriveBits({name:'ECDH',public:remote},keys.privateKey,256);
    const material=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);
    const secret=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:shared},material,128);
    return signalBox(hex(new Uint8Array(secret)),role);
   };
   contexts.set(key,derive());
  }
  return contexts.get(key);
 }
 return {incoming:prefix+role,outgoing:prefix+other,lifetime:350000,
  async seal({peer,data}){
   if(!peer)return own;
   return join(own,peer,await (await context(peer)).seal(data));
  },
  async open(payload){
   if(payload.length===65&&role==='player'&&payload[0]===4)return {peer:payload,kind:'hello'};
   if(payload.length<159||!own.every((b,i)=>payload[65+i]===b))return null;
   const peer=payload.slice(0,65),data=await (await context(peer)).open(payload.slice(130));
   return {peer,kind:data.kind,code:data.code};
  }
 };
}
export async function startPin(pin,createOffer,callbacks){
 let link,cancelled=false;
 const offer={
  async prepare(){
   link=await createOffer({...callbacks,assisted:true,onClose(reason){
    if(link)callbacks.onClose(reason);
   }});
   if(cancelled){link.close();return}
   offer.code=link.code;
  },
  answer:value=>link.answer(value),
  close(reason){
   if(cancelled)return;
   cancelled=true;
   if(link)link.close(reason);else callbacks.onClose(reason);
  }
 };
 return connectPin(pin,offer,callbacks.onStatus);
}
export async function connectPin(pin,offer,onStatus){
 const box=await discoveryBox(pin,'dm');
 let retry,deadline,selected,done=false;
 function finish(){done=true;clearInterval(retry);clearTimeout(deadline);bus.close()}
 function fail(message){if(!done){finish();offer.close(message)}}
 const bus=openBus(box,{
  onError:fail,
  onReady(send){
   onStatus('Buscando la pantalla · Servicio conectado. Comprobando las cifras…');
   const transmit=()=>send(selected?{peer:selected,data:{kind:'offer',code:offer.code}}:{}).catch(()=>fail('No se pudo enviar la solicitud.'));
   transmit();retry=setInterval(transmit,3000);
   deadline=setTimeout(()=>fail('No se encontró la pantalla. Revisa las seis cifras y vuelve a intentarlo.'),22000);
  },
  async onSignal({peer,kind,code},send){
   if(done)return;
   if(kind==='ready'&&!selected){
    selected=peer;clearInterval(retry);clearTimeout(deadline);
    onStatus('Código confirmado · Preparando la conexión de red…');
    try{await offer.prepare?.()}catch(e){
     if(!done)await send({peer,data:{kind:'dm-unavailable'}}).catch(()=>{});
     fail('Código confirmado · Equipo DM · '+e.message);return;
    }
    if(done)return;
    onStatus('Jugador detectado · Esperando la respuesta de red…');
    retry=setInterval(()=>send({peer,data:{kind:'offer',code:offer.code}}),3000);
    clearTimeout(deadline);deadline=setTimeout(()=>fail('El jugador no ha respondido. Revisa el Wi-Fi.'),30000);
    await send({peer,data:{kind:'offer',code:offer.code}});
   }else if(kind==='player-unavailable'&&selected&&hex(peer)===hex(selected)){
    fail('Código confirmado · El navegador del jugador no pudo iniciar WebRTC. Revisa el aviso en su pantalla.');
   }else if(kind==='answer'&&selected&&hex(peer)===hex(selected)&&typeof code==='string'){
    finish();onStatus('Código confirmado · Abriendo el canal directo entre dispositivos…');
    try{await offer.answer(code)}catch(e){offer.close(e.message)}
   }
  }
 });
 return {cancelPair:finish,close(reason){finish();offer.close(reason)}};
}
export async function listenPin(pin,accept,callbacks){
 const box=await discoveryBox(pin,'player');
 let selected,session,done=false,timeout,connected=false;
 function finish(){done=true;clearTimeout(timeout);bus.close()}
 function fail(reason){if(done)return;finish();session?.close();callbacks.onClose(reason)}
 const bus=openBus(box,{
  onError:fail,onReady:()=>callbacks.ready(),
  async onSignal({peer,kind,code},send){
   if(done)return;
   if(kind==='hello'&&!selected){
    try{await send({peer,data:{kind:'ready'}})}catch{}
    return;
   }
   if(kind==='dm-unavailable'&&!selected){
    callbacks.unavailable?.();return;
   }
   if(kind!=='offer'||typeof code!=='string'||(selected&&hex(selected)!==hex(peer)))return;
   if(!selected){
    selected=peer;callbacks.connecting();
    timeout=setTimeout(()=>fail('No se pudo abrir la conexión directa. Comprueba los permisos de red local.'),45000);
    try{
     session=await accept(code,{assisted:true,onOpen(remote){if(done){remote.close();return}connected=true;finish();callbacks.onOpen(remote)},onClose(reason){
      if(!session&&!connected)return;
      if(done){if(connected)callbacks.onClose(reason);return}
      finish();callbacks.onClose(reason);
     }});
     if(done){if(!connected)session.close();return}
    }catch(e){
     if(!done)await send({peer,data:{kind:'player-unavailable'}}).catch(()=>{});
     fail('Código confirmado · Equipo jugador · '+e.message);return;
    }
   }
   if(session&&!done)await send({peer,data:{kind:'answer',code:session.code}});
  }
 });
 return {close(){finish();session?.close()}};
}


// The shared code only introduces screens. Each screen supplies a fresh,
// private invitation for the existing one-to-one pairing and resume flow.
export async function hostTable(pin,{ready,join,error}){
 const box=await discoveryBox(pin,'dm',true);
 box.lifetime=0;
 const seen=new Set();
 let interval,closed=false;
 function close(){closed=true;clearInterval(interval);bus.close()}
 function fail(reason){if(!closed){close();error(reason)}}
 const bus=openBus(box,{
  onError:fail,
  onReady(send){
   const announce=()=>send({}).catch(()=>fail('No se pudo anunciar la mesa.'));
   interval=setInterval(announce,3000);announce();ready();
  },
  onSignal({peer,kind,code}){
   if(closed||kind!=='join'||typeof code!=='string'||!/^[a-f0-9]{32}$/.test(code))return;
   const id=hex(peer);
   if(seen.has(id)||seen.has(code))return;
   seen.add(id);seen.add(code);join(code);
  }
 });
 return {close};
}

export async function joinTable(pin,accept,callbacks){
 const box=await discoveryBox(pin,'player',true),invitation=newInvitation();
 let bus,screen,deadline,closed=false;
 function leave(){clearTimeout(deadline);bus?.close()}
 function close(){closed=true;leave();screen?.close()}
 function fail(reason){if(closed)return;close();callbacks.onClose(reason)}
 screen=await listenPin(invitation,accept,{
  ...callbacks,
  ready(){
   if(closed)return;
   try{
    bus=openBus(box,{
     onError:fail,
     onReady(){
      callbacks.ready();
      deadline=setTimeout(()=>fail('No se encontró la mesa. Comprueba el código con el DM.'),26000);
     },
     async onSignal({peer,kind},send){
      if(kind!=='hello'||closed)return;
      // A hello is public. Only a response on the private invitation confirms the DM.
      try{await send({peer,data:{kind:'join',code:invitation}})}catch{}
     }
    });
   }catch(e){fail(e.message)}
  },
  connecting(){leave();callbacks.connecting()},
  onOpen(port){leave();if(closed)port.close();else callbacks.onOpen(port)},
  onClose(reason){if(!closed){closed=true;leave();callbacks.onClose(reason)}}
 });
 if(closed)screen.close();
 return {close};
}
