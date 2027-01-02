import {startPin,newInvitation} from './wifi-pair.mjs?v=drag-resume-1';
import {createWifiOffer,copyWifiText} from './projection-wifi.mjs?v=drag-resume-1';
import {partyChannel} from './party-channel.mjs';

const $=id=>document.getElementById(id);
export function projectionPeers({getState,incoming,changed,ready,removed,buttons,status}){
 const all=new Set(),field=$('screenPin'),list=$('projectPeers'),info=$('projectWifiStatus');
 let local=null,manual=null,serial=0;
 const connected=()=>[...all].filter(p=>p.port);
 function notice(text){info.textContent=text;info.hidden=!text}
 function draw(){
  const n=connected().length;
  $('projectPanel').dataset.connection=n?'connected':all.size?'pending':'idle';
  $('projectConnectionLabel').lastChild.textContent=n?' '+n+(n===1?' pantalla conectada':' pantallas conectadas'):all.size?' Conectando…':' Sin conexión';
  $('projectStop').disabled=!all.size;$('projectStop').textContent='Cerrar todas';
  $('projectStart').disabled=!!local;$('wifiManual').disabled=!!manual;
  $('projectWifiStart').disabled=field.value.length!==6;
  list.replaceChildren();
  for(const p of all){
   const row=document.createElement('div'),label=document.createElement('span'),close=document.createElement('button');
   const name=p.name||((p===local?'Local':'Pantalla '+p.num)+(p.port?' · Invitado':''));
   label.textContent=name+(p.port?'':' · '+p.state);
   close.type='button';close.textContent=p.port?'Desconectar':'Cancelar';
   close.setAttribute('aria-label',close.textContent+' '+name);
   close.onclick=()=>drop(p);row.append(label,close);list.append(row);
  }
  buttons();
 }
 function send(p,data){
  if(!p.port)return;
  try{p.port.postMessage(data)}catch{drop(p)}
 }
 function create(){
  const p={num:++serial,state:'Conectando…',player:'',campaign:'',attempt:0,port:null};
  p.party=partyChannel(getState,data=>{
   if(!p.port)return;
   send(p,data);
   if(!p.port)return;
   if(data.error){if(!p.frame)changed(p);return}
   const id=data.player?.id||'',cid=data.cid||'';
   const refresh=p.player!==id||p.campaign!==cid||data.picked||data.denied;
   p.name=data.player?.name||'';p.player=id;p.campaign=cid;
   draw();
   if(refresh)changed(p);
  });
  all.add(p);return p;
 }
 function endManual(p){
  if(manual!==p)return;
  manual=null;$('projectWifiPair').hidden=true;$('projectWifiLink').value='';$('projectWifiAnswer').value='';
 }
 function drop(p){
  if(!all.delete(p))return;
  p.attempt++;endManual(p);if(p===local)local=null;
  const port=p.port;p.port=null;p.party.reset();removed(p);
  p.wake?.close();p.session?.close();port?.close();p.popup?.close();
  draw();
 }
 function attach(p,port){
  const old=p.port;p.port=port;old?.close();
  endManual(p);p.state='';p.pin='';p.control=null;p.frame='';
  port.onmessage=e=>{if(p.port===port)incoming(p,e.data)};
  const pick=p.campaign===getState().campaign?.id?p.player:'';
  p.player=p.campaign='';
  p.party.resume();p.party.exchange(pick?{action:'pick',id:pick}:undefined);
  draw();ready(p);
 }
 function popupReady(p){
  if(!p?.popup||p.popup.closed||p!==local)return;
  const channel=new MessageChannel();
  attach(p,channel.port1);
  p.popup.postMessage({type:'forja-player-connect',nonce:p.nonce},location.origin,[channel.port2]);
 }
 window.addEventListener('message',e=>{
  if(local&&e.origin===location.origin&&e.source===local.popup&&e.data?.type==='forja-player-ready'&&e.data.nonce===local.nonce)popupReady(local);
 });
 function openLocal(){
  if(local)return true;
  const p=local=create();p.nonce=crypto.randomUUID();
  p.popup=window.open('./forja-player-preview.html?v=wifi-1#'+p.nonce,'_blank','popup');
  if(!p.popup){drop(p);status('Permite ventanas emergentes para abrir la proyección.');return false}
  if(window.BroadcastChannel){
   p.wake=new BroadcastChannel('forja-popup-'+p.nonce);
   p.wake.onmessage=e=>{if(e.data==='ready')popupReady(p)};
  }
  draw();return true;
 }
 async function connect(p,pin,resume=false){
  const attempt=++p.attempt,valid=()=>all.has(p)&&attempt===p.attempt;
  let nextKey='';
  p.state=resume?'Reconectando…':'Conectando…';draw();
  function fail(reason){
   if(!valid())return;
   const retry=nextKey&&p.port;
   p.attempt++;p.port=null;p.session?.cancelPair?.();p.session=null;
   if(retry){
    removed(p);p.party.suspend();void connect(p,nextKey,true);
   }else{drop(p);notice('Pantalla '+p.num+' · '+(reason||'Conexión cerrada.'))}
  }
  const callbacks={assisted:!!pin,onClose:fail,
   onStatus(text){if(valid()&&!p.port&&!resume){p.state=text;draw()}},
   onOpen(port){
    if(!valid()){port.close();return}
    if(pin){nextKey=newInvitation();port.postMessage({type:'resume-key',key:nextKey})}
    attach(p,port);
   }};
  try{
   const session=pin?await startPin(pin,createWifiOffer,callbacks):await createWifiOffer(callbacks);
   if(!valid()){session.close();return}
   p.session=session;
   if(!pin&&manual===p){
    const address=new URL('./forja-player-preview.html?v=wifi-1',location.href);
    address.hash='wifi='+session.code;
    $('projectWifiLink').value=address.href;$('projectWifiCopy').disabled=false;
    p.state='Esperando respuesta';draw();
   }
  }catch(e){fail(e.message)}
 }
 function add(){
  const pin=field.value;if(!/^\d{6}$/.test(pin))return;
  field.value='';$('projectWifiStart').disabled=true;notice('');
  if([...all].some(p=>p.pin===pin)){notice('Ese código ya se está conectando.');return}
  const p=create();p.pin=pin;void connect(p,pin);
 }
 field.oninput=()=>{field.value=field.value.replace(/\D/g,'').slice(0,6);if(field.value.length===6)add()};
 field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add()}};
 $('projectWifiStart').onclick=add;$('projectStart').onclick=openLocal;
 $('wifiManual').onclick=()=>{
  if(manual)return;
  manual=create();$('projectWifiPair').hidden=false;$('projectWifiCopy').disabled=$('projectWifiConnect').disabled=true;
  void connect(manual,'');
 };
 const answer=$('projectWifiAnswer');
 answer.oninput=()=>{answer.value=answer.value.replace(/\D/g,'').slice(0,6);$('projectWifiConnect').disabled=answer.value.length!==6};
 answer.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('projectWifiConnect').click()}};
 $('projectWifiCopy').onclick=async()=>notice(await copyWifiText($('projectWifiLink'))?'Enlace copiado.':'Copia el enlace seleccionado.');
 $('projectWifiConnect').onclick=async()=>{
  const p=manual;if(!p?.session)return;
  $('projectWifiConnect').disabled=true;
  try{await p.session.answer(answer.value.trim())}catch(e){if(manual===p){$('projectWifiConnect').disabled=false;notice(e.message)}}
 };
 function tick(active){
  if(local?.popup?.closed)drop(local);
  for(const p of connected()){p.party.exchange();send(p,{type:'heartbeat',active})}
 }
 function stop(){for(const p of [...all])drop(p);notice('')}
 return {connected,send,stop,tick,ensure:()=>all.size>0||openLocal(),empty:()=>!all.size};
}
