/* Local Wi-Fi projection via an explicitly paired, encrypted WebRTC data channel.
   Only the assisted mode uses external discovery and STUN. */
const LABEL='forja-projection-v1',CHUNK=16*1024,MAX=12*1024*1024,LOW=128*1024,HIGH=256*1024;
const encoder=new TextEncoder(),decoder=new TextDecoder();
function b64(bytes){let s='';for(let i=0;i<bytes.length;i+=0x4000)s+=String.fromCharCode(...bytes.subarray(i,i+0x4000));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
export function encodeWifiSignal(description){
 if(!description||!['offer','answer'].includes(description.type)||typeof description.sdp!=='string'||description.sdp.length>64000)throw Error('Datos de conexión inválidos.');
 return b64(encoder.encode(JSON.stringify({type:description.type,sdp:description.sdp})));
}
export function decodeWifiSignal(code,type){
 try{
  code=String(code||'').trim();if(code.includes('#wifi='))code=code.split('#wifi=').at(-1);
  if(!code||code.length>100000||!/^[A-Za-z0-9_-]+$/.test(code))throw Error();
  const raw=atob(code.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(code.length/4)*4,'='));
  const d=JSON.parse(decoder.decode(Uint8Array.from(raw,c=>c.charCodeAt(0))));
  if(d.type!==type||typeof d.sdp!=='string'||d.sdp.length>64000||!d.sdp.startsWith('v=0'))throw Error();
  return {type:d.type,sdp:d.sdp};
 }catch{throw Error('El código de conexión no es válido. Copia el código completo.');}
}
export function waitIce(pc){
 if(pc.iceGatheringState==='complete')return Promise.resolve();
 return new Promise((resolve,reject)=>{
  let grace;
  const finish=error=>{
   clearTimeout(deadline);clearTimeout(grace);
   pc.removeEventListener('icegatheringstatechange',changed);
   pc.removeEventListener('icecandidate',changed);
   error?reject(error):resolve();
  };
  const hasRoute=()=>pc.localDescription?.sdp?.includes('a=candidate:');
  const changed=()=>{
   if(pc.iceGatheringState==='complete')return finish();
   // A slow or unreachable STUN service must not discard local LAN routes.
   if(!grace&&hasRoute())grace=setTimeout(()=>finish(),2500);
  };
  const deadline=setTimeout(()=>finish(hasRoute()?null:Error('Sin direcciones de red. Comprueba los permisos de red local de La Forja.')),12000);
  pc.addEventListener('icecandidate',changed);pc.addEventListener('icegatheringstatechange',changed);changed();
 });
}
/* MessagePort-like adapter. An image is chunked to avoid SCTP message-size
   limits. Only the newest unsent frame is queued; clear abandons partial
   frames. The receiver never gets the original map or the campaign. */
export function wifiPort(channel,role,onClose=()=>{}){
 let hud='';
 let closed=false,epoch=0,latest=null,pumping=false,receiving=null,waiter=null;
 channel.binaryType='arraybuffer';channel.bufferedAmountLowThreshold=LOW;
 const port={onmessage:null,postMessage,close};
 function emit(data){port.onmessage?.({data});}
 function close(message){
  if(closed)return;closed=true;epoch++;latest=null;receiving=null;waiter?.();waiter=null;
  try{channel.close();}catch{}onClose(typeof message==='string'?message:'');
 }
 const json=value=>{if(!closed&&channel.readyState==='open')channel.send(JSON.stringify(value));};
 const direct=data=>json({kind:'control',data});
 channel.onclose=()=>close('Conexión Wi-Fi cerrada.');
 channel.onerror=()=>close('Error de conexión Wi-Fi.');
 channel.onbufferedamountlow=()=>{const f=waiter;waiter=null;f?.();};
 function room(){return channel.bufferedAmount<=HIGH?Promise.resolve():new Promise(resolve=>{waiter=resolve;if(channel.bufferedAmount<=LOW){waiter=null;resolve();}});}
 function validMeta(m){return m&&typeof m.id==='string'&&m.id.length<=200&&typeof m.time==='string'&&m.time.length<=200&&typeof m.canMove==='boolean';}
 function postMessage(data){
  if(closed||channel.readyState!=='open'||!data)return;
  try{
   if(role==='player'){if(data.type==='move-preview'||data.type==='move'||data.type==='party-action')direct(data);return;}
   if(data.type==='party'){
    const text=JSON.stringify(data);
    for(let i=0;i<text.length;i+=1000)json({kind:'hud',start:i===0,end:i+1000>=text.length,part:text.slice(i,i+1000)});
    return;
   }
   if(data.type==='clear'){epoch++;latest=null;direct({type:'clear'});return;}
   if(data.type==='resume-key'){direct(data);return}
   if(data.type==='move-error'){direct({type:'move-error',id:data.id,message:data.message});return}
   if(data.type==='heartbeat'){direct({type:'heartbeat',active:data.active===true});return;}
   if(data.type==='frame'&&data.image instanceof Blob&&data.image.type==='image/png'&&data.image.size<=MAX&&data.image.size>0){
    latest={blob:data.image,meta:{type:'frame',id:data.id,time:data.time||'',canMove:!!data.canMove,piece:data.piece||null,...(Number.isInteger(data.weather)?{weather:data.weather}:{})}};
   }else if(data.type==='merchant'){
    const blob=new Blob([JSON.stringify(data.catalogue)],{type:'application/json'});if(blob.size>MAX)throw Error('Catálogo demasiado grande.');
    latest={blob,meta:{type:'merchant'}};
   }else return;
   void pump();
  }catch{close('No se pudo enviar la proyección Wi-Fi.');}
 }
 async function pump(){
  if(pumping||closed)return;pumping=true;
  try{
   while(latest&&!closed){
    const item=latest;latest=null;const stamp=epoch,bytes=new Uint8Array(await item.blob.arrayBuffer());
    if(stamp!==epoch||closed)continue;
    await room();if(stamp!==epoch||closed)continue;
    json({kind:'start',size:bytes.length,meta:item.meta});
    for(let i=0;i<bytes.length&&stamp===epoch&&!closed;i+=CHUNK){
     await room();if(stamp!==epoch||closed)break;
     channel.send(bytes.slice(i,Math.min(i+CHUNK,bytes.length)).buffer);
    }
    if(stamp===epoch&&!closed)json({kind:'end'});
   }
  }catch{close('No se pudo transferir la imagen.');}
  finally{pumping=false;if(latest&&!closed)void pump();}
 }
 channel.onmessage=e=>{
  try{
   if(typeof e.data==='string'){
    if(e.data.length>8192)return;
    const msg=JSON.parse(e.data);
    if(role==='player'&&msg.kind==='hud'&&typeof msg.part==='string'){
     if(msg.start)hud='';
     hud+=msg.part;
     if(hud.length>MAX){hud='';return}
     if(msg.end){const data=JSON.parse(hud);hud='';if(data.type==='party')emit(data)}
     return;
    }
    if(msg.kind==='control'){
     if(role==='dm'){if(msg.data?.type==='move-preview'||msg.data?.type==='move'||msg.data?.type==='party-action')emit(msg.data);return;}
     if(msg.data?.type==='clear'){receiving=null;emit({type:'clear'});}
     else if(msg.data?.type==='resume-key'||msg.data?.type==='move-error')emit(msg.data);
     else if(msg.data?.type==='heartbeat')emit({type:'heartbeat',active:msg.data.active===true});
     return;
    }
    if(role!=='player')return;
    if(msg.kind==='start'){
     const meta=msg.meta;if(!Number.isInteger(msg.size)||msg.size<1||msg.size>MAX||!(meta?.type==='merchant'||meta?.type==='frame'&&validMeta(meta))){receiving=null;return;}
     receiving={bytes:new Uint8Array(msg.size),at:0,meta};return;
    }
    if(msg.kind==='end'){
     const r=receiving;receiving=null;if(!r||r.at!==r.bytes.length)return;
     if(r.meta.type==='frame')emit({...r.meta,image:new Blob([r.bytes],{type:'image/png'})});
     else emit({type:'merchant',catalogue:JSON.parse(decoder.decode(r.bytes))});
    }
   }else if(role==='player'&&receiving&&e.data instanceof ArrayBuffer){
    const r=receiving;if(e.data.byteLength>CHUNK||r.at+e.data.byteLength>r.bytes.length){receiving=null;return;}
    r.bytes.set(new Uint8Array(e.data),r.at);r.at+=e.data.byteLength;
   }
  }catch{receiving=null;}
 };
 return port;
}
function peer(role,{onOpen,onClose,assisted=false}={}){
 if(typeof RTCPeerConnection!=='function')throw Error('Este navegador no admite conexión Wi-Fi directa.');
 // Manual pairing stays local. Assisted pairing can also discover a public address.
 const pc=new RTCPeerConnection({iceServers:assisted?[{urls:'stun:stun.cloudflare.com:3478'}]:[]});let port=null,closed=false,connectTimer=0;
 function close(reason=''){
  if(closed)return;closed=true;clearTimeout(connectTimer);try{port?.close();}catch{}try{pc.close();}catch{}onClose?.(reason);
 }
 function attach(channel){
  if(channel.label!==LABEL){channel.close();return;}
  const ready=()=>{if(closed||port)return;clearTimeout(connectTimer);port=wifiPort(channel,role,reason=>close(reason));onOpen?.(port);};
  channel.onopen=ready;channel.onclose=()=>close('Conexión Wi-Fi cerrada.');channel.onerror=()=>close('No se pudo conectar por Wi-Fi.');
  if(channel.readyState==='open')ready();
 }
 function expectConnection(){if(closed||port)return;clearTimeout(connectTimer);connectTimer=setTimeout(()=>close('No se pudo conectar. Verifica que ambos dispositivos estén en la misma red Wi-Fi y que la red permita comunicación entre dispositivos.'),45000);}
 pc.addEventListener('connectionstatechange',()=>{if(pc.connectionState==='failed'||pc.connectionState==='closed')close('Conexión Wi-Fi perdida. Comprueba que la red no sea de invitados y permite el acceso a la red local.');});
 return {pc,attach,close,expectConnection};
}
export async function createWifiOffer(callbacks={}){
 const link=peer('dm',callbacks);
 try{
  link.attach(link.pc.createDataChannel(LABEL,{ordered:true}));
  await link.pc.setLocalDescription(await link.pc.createOffer());await waitIce(link.pc);
  if(!link.pc.localDescription.sdp.includes('a=candidate:'))throw Error('No hay direcciones WebRTC disponibles. Revisa los permisos de red local del navegador.');
  const code=encodeWifiSignal(link.pc.localDescription);let answered=false;
  return {code,close:link.close,async answer(value){if(answered)throw Error('Esta invitación ya se ha usado.');const answer=decodeWifiSignal(value,'answer');await link.pc.setRemoteDescription(answer);answered=true;link.expectConnection();}};
 }catch(e){link.close(e.message);throw e;}
}
export async function acceptWifiOffer(code,callbacks={}){
 const offer=decodeWifiSignal(code,'offer'),link=peer('player',callbacks);
 try{
  link.pc.addEventListener('datachannel',e=>link.attach(e.channel));
  await link.pc.setRemoteDescription(offer);await link.pc.setLocalDescription(await link.pc.createAnswer());await waitIce(link.pc);
  if(!link.pc.localDescription.sdp.includes('a=candidate:'))throw Error('No hay direcciones WebRTC disponibles. Revisa los permisos de red local del navegador.');
  return {code:encodeWifiSignal(link.pc.localDescription),close:link.close};
 }catch(e){link.close(e.message);throw e;}
}
export async function copyWifiText(element){
 const value=element.value;if(!value)return false;
 try{await navigator.clipboard.writeText(value);return true;}catch{element.focus();element.select();try{return document.execCommand('copy');}catch{return false;}}
}
