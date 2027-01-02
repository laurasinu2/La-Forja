import {playerLobby} from './player-lobby.mjs';
import {weatherLayer} from './world-weather.mjs';
import {mountPiece} from './player-piece.mjs?v=drag-resume-1';
import {hostTable,joinTable,joinScreen,listenPin,newPin,startPin} from './wifi-pair.mjs?v=drag-resume-1';
import {trackActivity,idleCurtain} from './projection-activity.mjs';
import {mountHud} from './player-hud.mjs?v=lobby-1';
import {createWifiOffer,acceptWifiOffer,copyWifiText} from './projection-wifi.mjs?v=drag-resume-1';
const $=id=>document.getElementById(id),img=$('playerMap');
const weather=weatherLayer(img);
let port=null,url=null,frameId='',pendingURL=null,decodeGeneration=0;
const nonce=location.hash.slice(1),pairKey=nonce.startsWith('pair=')?nonce.slice(5):'',wifiCode=nonce.startsWith('wifi=')?nonce.slice(5):'';let wifiSession=null;
let local=null;
const lobby=nonce?null:playerLobby(data=>port?.postMessage(data));
const piece=mountPiece(img,$('playerMove'),data=>port?.postMessage(data));
const hud=mountHud(data=>{if(data.action==='pick')piece.select('');if(port)port.postMessage(data);else local?.exchange(data)});
const topbar=document.querySelector('header');
new ResizeObserver(()=>document.documentElement.style.setProperty('--hud-top',topbar.offsetHeight+'px')).observe(topbar);
if(!nonce){
 (async()=>{
  const [{partyChannel},{openForjaDB}]=await Promise.all([import('./party-channel.mjs'),import('./forja-db.mjs')]);
  const db=await openForjaDB();
  local=partyChannel(()=>({db}),data=>{if(!port)lobby.receive(data,false)});
  if(!port)local.exchange();
  const timer=setInterval(()=>{if(!port)local.exchange()},2000);
  window.addEventListener('pagehide',()=>{clearInterval(timer);db.close()});
 })().catch(()=>{});
}
function clear(message='Esperando al Director de juego.'){weather(0);decodeGeneration++;if(pendingURL){URL.revokeObjectURL(pendingURL);pendingURL=null;}$('playerMerchant').hidden=true;$('playerMerchant').replaceChildren();frameId='';piece.reset();img.hidden=true;img.removeAttribute('src');if(url)URL.revokeObjectURL(url);url=null;$('publicTime').textContent='';$('playerMove').hidden=true;$('playerStatus').hidden=false;$('playerStatus').textContent=message;}
const curtain=document.createElement('div');
curtain.hidden=true;curtain.textContent='Proyección en pausa · Mueve el ratón o toca la pantalla para volver';
curtain.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#090909;color:#e0c18c;text-align:center;padding:45vh 1rem 0';
document.body.append(curtain);
const idle=idleCurtain(curtain);
trackActivity(window,idle.wake);
function receive(data){
 if(data?.type==='party'){lobby?.receive(data,true);if(!data.error)piece.select(data.player?.id||'');hud.receive(data);return}
 if(data?.type==='move-error'){piece.error(data);return}
 if(data?.type==='heartbeat'){if(data.active===true)idle.wake();return;}
 if(data?.type==='clear'){idle.wake();clear();return;}
 if(data?.type==='merchant'){const c=data.catalogue;if(!c||!Array.isArray(c.items))return;clear();const host=$('playerMerchant'),title=document.createElement('h1');title.textContent=String(c.title||'Comercio');host.append(title);const table=document.createElement('table'),head=document.createElement('thead'),tr=document.createElement('tr');for(const t of ['Artículo','Precio','Descripción']){const th=document.createElement('th');th.textContent=t;tr.append(th);}head.append(tr);table.append(head);const body=document.createElement('tbody');for(const item of c.items.slice(0,500)){const row=document.createElement('tr');for(const value of [item.name,item.amount+' '+item.currency,item.description]){const cell=document.createElement('td');cell.textContent=String(value??'');row.append(cell);}body.append(row);}table.append(body);host.append(table);host.hidden=false;$('playerStatus').hidden=true;return;}
 if(data?.type!=='frame'||!(data.image instanceof Blob)||data.image.type!=='image/png'||typeof data.id!=='string')return;
 if(!img.hidden){
  // Decode a replacement authorised map before swapping. A clear message
  // still hides it immediately (scene changes, private edits, disconnects).
  if(data.id!==frameId){piece.reset();}
  const g=++decodeGeneration;if(pendingURL)URL.revokeObjectURL(pendingURL);const next=URL.createObjectURL(data.image);pendingURL=next;const preloader=new Image();
  preloader.onload=()=>{if(g!==decodeGeneration||pendingURL!==next)return;pendingURL=null;const old=url;url=next;frameId=data.id;img.src=next;if(old)URL.revokeObjectURL(old);weather(data.weather);piece.update(data);$('publicTime').textContent=typeof data.time==='string'?data.time:'';};
  preloader.onerror=()=>{if(pendingURL===next){pendingURL=null;URL.revokeObjectURL(next);}};preloader.src=next;
  if(data.canMove!==true){piece.reset();}return;
 }
 clear();frameId=data.id;url=URL.createObjectURL(data.image);img.src=url;img.hidden=false;$('playerStatus').hidden=true;$('publicTime').textContent=typeof data.time==='string'?data.time:'';weather(data.weather);piece.update(data);
}
window.addEventListener('message',e=>{
 if(!nonce||pairKey||wifiCode||port||e.origin!==location.origin||(window.opener&&e.source!==window.opener)||e.data?.type!=='forja-player-connect'||e.data.nonce!==nonce||!e.ports[0])return;
 port=e.ports[0];port.onmessage=e=>receive(e.data);idle.wake();window.opener=null;clear('Conectado. Esperando mapa autorizado.');
});
if(nonce&&!pairKey&&!wifiCode&&!window.opener&&window.BroadcastChannel){
 const wake=new BroadcastChannel('forja-popup-'+nonce);wake.postMessage('ready');wake.close();
}
if(!nonce){
 const panel=$('pinPanel'),number=$('pinNumber'),message=$('pinMessage'),renew=$('renewPin');
 const storage='forja.table.v1';
 let generation=0,active,waiting=false,refresh;
 function remember(){
  try{sessionStorage.setItem(storage,JSON.stringify(active))}catch{}
 }
 function recover(){
  try{
   const saved=JSON.parse(sessionStorage.getItem(storage));
   if(saved?.expires>Date.now()&&/^\d{6}$/.test(saved.pin)&&/^[a-f0-9]{32}$/.test(saved.key))return saved;
  }catch{}
 }
 function promptPin(text){
  generation++;clearTimeout(refresh);waiting=false;
  wifiSession?.close();wifiSession=null;active=null;remember();
  number.disabled=false;renew.textContent='Conectar';renew.disabled=number.value.length!==6;
  panel.hidden=false;$('playerStatus').hidden=true;message.textContent=text;
 }
 async function start(saved){
  const key=saved?.key,pin=saved?.pin||number.value;
  if(!/^\d{6}$/.test(pin)||port)return;
  const current=++generation;
  clearTimeout(refresh);wifiSession?.close();wifiSession=null;
  active=saved||{pin};waiting=true;
  panel.hidden=false;$('playerStatus').hidden=true;number.value=pin;number.disabled=true;
  renew.disabled=false;renew.textContent='Cancelar';
  message.textContent=key?'Recuperando tu conexión…':'Buscando la mesa…';
  function failed(reason){
   if(current!==generation)return;
   const retry=port&&active?.key;
   generation++;clearTimeout(refresh);port=null;hud.reset();local?.reset();lobby.reset();idle.wake();
   clear();
   if(retry){active.expires=Date.now()+295000;remember();void start(active);return}
   promptPin(key?'No se pudo recuperar la conexión. Comprueba el código y pulsa Conectar.':reason||'La conexión se ha cerrado.');
  }
  try{
   const next=await (key?listenPin:joinTable)(key||pin,acceptWifiOffer,{
    ready(){
     if(current!==generation)return;
     if(key)refresh=setTimeout(()=>failed(),24000);
     else message.textContent='Buscando al DM…';
    },
    unavailable(){failed('El equipo del DM no ha podido iniciar la conexión directa.')},
    connecting(){if(current!==generation)return;clearTimeout(refresh);message.textContent='Mesa encontrada. Conectando…'},
    onOpen(remote){
     if(current!==generation){remote.close();return}
     clearTimeout(refresh);waiting=false;idle.wake();hud.reset();port=remote;
     remote.onmessage=e=>{
      if(port!==remote)return;
      if(e.data?.type==='resume-key'&&/^[a-f0-9]{32}$/.test(e.data.key)){
       active.key=e.data.key;active.expires=Date.now()+295000;remember();return;
      }
      receive(e.data);
     };
     panel.hidden=true;clear('Conectado. Esperando el mapa del DM.');
    },
    onClose:failed
   });
   if(current===generation)wifiSession=next;else next.close();
  }catch(e){failed(e.message)}
 }
 renew.onclick=()=>waiting?promptPin('Introduce el código de mesa del DM.'):start();
 number.oninput=()=>{
  number.value=number.value.replace(/\D/g,'').slice(0,6);renew.disabled=number.value.length!==6;
  if(!renew.disabled&&!waiting)void start();
 };
 number.onkeydown=e=>{if(e.key==='Enter'&&!waiting)void start()};
 window.addEventListener('pagehide',()=>{generation++;clearTimeout(refresh);if(port&&active){active.expires=Date.now()+295000;remember()}});
 const saved=recover();
 if(saved)void start(saved);else promptPin('Introduce las seis cifras que te ha dado el DM.');
}else if(pairKey){
 const panel=$('playerWifiPair'),info=$('playerWifiStatus'),copy=$('playerWifiCopy'),answer=$('playerWifiAnswer');
 panel.hidden=false;clear('Invitación de La Forja');answer.parentElement.hidden=true;
 info.textContent='Se usará Internet para emparejar con EMQX y Cloudflare. La partida se transmite directamente al jugador. Abre solo invitaciones de tu DM.';
 copy.textContent='Obtener código de 6 cifras';copy.disabled=false;
 copy.onclick=async()=>{
  copy.disabled=true;info.textContent='Buscando al DM…';
  let connected=false;
  function failed(reason){idle.wake();port=null;hud.reset();panel.hidden=false;answer.parentElement.hidden=true;copy.hidden=false;copy.disabled=false;copy.textContent='Reintentar';info.textContent=reason||'La conexión se ha cerrado. Pide otra invitación.';clear('Sin conexión')}
  try{
   wifiSession=await joinScreen(pairKey,acceptWifiOffer,{
    showPin(pin){
     answer.parentElement.hidden=false;answer.value=pin;answer.rows=1;
     answer.style.cssText='display:block;width:100%;font:bold 2rem monospace;text-align:center;letter-spacing:.24em;resize:none;box-sizing:border-box;color:var(--gold)';
     copy.hidden=true;info.textContent='Dile estas seis cifras al DM para que confirme la conexión.';
    },
    onOpen(remote){connected=true;port=remote;port.onmessage=e=>receive(e.data);idle.wake();panel.hidden=true;clear('Conectado por Wi-Fi. Esperando mapa autorizado.');},
    onClose(reason){if(connected){copy.onclick=()=>location.reload()}failed(reason)}
   });
  }catch(e){failed(e.message)}
 };
}else if(wifiCode){
 const panel=$('playerWifiPair'),info=$('playerWifiStatus'),answer=$('playerWifiAnswer'),copy=$('playerWifiCopy');panel.hidden=false;clear('Preparando conexión Wi-Fi…');info.textContent='Preparando código de confirmación…';
 copy.onclick=async()=>{info.textContent=await copyWifiText(answer)?'Código copiado. Envíalo al DM.':'Copia manualmente el código seleccionado.';};
 void acceptWifiOffer(wifiCode,{
  onOpen(remote){port=remote;port.onmessage=e=>receive(e.data);idle.wake();panel.hidden=true;clear('Conectado por Wi-Fi. Esperando mapa autorizado.');},
  onClose(reason){idle.wake();port=null;hud.reset();panel.hidden=true;clear(reason||'Conexión Wi-Fi cerrada. Solicita otra invitación al DM.');}
 }).then(session=>{wifiSession=session;answer.value=session.code;copy.disabled=false;info.textContent='Envía este código al DM y espera a que confirme la conexión.';}).catch(e=>{panel.hidden=true;clear(e.message);});
}else if(window.opener&&nonce)window.opener.postMessage({type:'forja-player-ready',nonce},location.origin);
$('playerFit').onclick=()=>{img.dataset.full=String(img.dataset.full!=='true');};
$('playerFull').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{}};
// Background tabs may throttle timers. Never destroy the channel for a late heartbeat.
setInterval(()=>{if(port)idle.check()},5000);
window.addEventListener('pagehide',()=>{clear();port?.close();wifiSession?.close();});

// A round-trip through the same signalling and RTC paths, without a campaign.
async function testScreenConnection(){
 const button=$('testPair'),result=$('testResult');
 const pin=newPin();
 let host,table,screen,finished=false;
 button.disabled=true;
 const timer=setTimeout(()=>end('Tiempo agotado. Revisa la conexión a Internet.'),75000);
 function end(message){
  if(finished)return;
  finished=true;clearTimeout(timer);table?.close();host?.close();screen?.close();
  result.textContent=message;button.disabled=false;
 }
 const fail=reason=>end(reason||'Prueba interrumpida.');
 result.textContent='1/3 · Contactando con el servicio…';
 try{
  table=await hostTable(pin,{
   ready(){if(!finished)result.textContent='2/3 · Comprobando el código de mesa…'},
   error:fail,
   async join(secret){
    if(finished)return;
    try{
     host=await startPin(secret,createWifiOffer,{
      onStatus(message){if(!finished)result.textContent=message},
      onClose:fail,onOpen(remote){remote.postMessage({type:'heartbeat',active:true})}
     });
     if(finished)host.close();
    }catch(e){fail(e.message)}
   }
  });
  if(finished){table.close();return}
  screen=await joinTable(pin,acceptWifiOffer,{
   ready(){},
   connecting(){result.textContent='3/3 · Probando el canal directo…'},
   onOpen(remote){remote.onmessage=({data})=>{if(data.type==='heartbeat')end('Prueba correcta en este navegador. El servicio y el canal de prueba funcionan.')}},onClose:fail
  });
  if(finished)screen.close();
 }catch(e){fail(e.message)}
}
if(!nonce)$('testPair').onclick=testScreenConnection;
