import {cycle} from './world-cycle.mjs';
import {AUTO_PLAYER,linkedPiece} from './player-movement.mjs';
import {startPin,newInvitation} from './wifi-pair.mjs?v=drag-resume-1';
import {trackActivity} from './projection-activity.mjs';
import {partyChannel} from './party-channel.mjs';
import {createWifiOffer,copyWifiText} from './projection-wifi.mjs?v=drag-resume-1';
import {publicHeader,movementRequest,presentationChoices,merchantPresentation} from './projection-model.mjs?v=light-visibility-1';
import {makeProjection,makePresentation} from './projection-render.mjs?v=twilight-1';
import {lightingFor,resolvedLights,flickerLevel} from './lighting.mjs?v=live-drag-1';
import {validPosition,tokenIsPublic} from './atlas-model.mjs?v=light-visibility-1';
import {readCandidateMedia} from './forja-db.mjs';
const $=id=>document.getElementById(id);
export function createProjection({liveSeconds=()=>undefined,getState,move,showTool,getTool,loadPortrait,paintPlayerDrag=()=>{}}){
 let wakeChannel=null,popup=null,port=null,nonce='',scope='',generation=0,frameId='',revision=null,published=false,rendering=false,pending=false,request=null,controlId=null,picture=null,merchantKey=null,previewGeneration=0,previewURL=null;
 let wifiSession=null,wifiOpening=false,wifiAttempt=0;
 let tokenPreview=null,dragDirty=false,dragTimer=0,dragEpoch=0,lastDragFrame=-Infinity;
 let selectedPlayer='',playerCampaign='',canTravel=null;
 let interacted=true;
 trackActivity(window,()=>{interacted=true});
 const key=s=>JSON.stringify([s.campaign?.id,s.scene?.id]);
 let remoteTimer=null;
 function clearRemote(){
  if(remoteTimer===null)return;
  clearTimeout(remoteTimer);remoteTimer=null;paintPlayerDrag(null);
 }
 function resetTokenPreview(){
  clearRemote();
  tokenPreview=null;dragDirty=false;dragEpoch++;
  if(dragTimer){clearTimeout(dragTimer);dragTimer=0;}
 }
 function queueDragFrame(){
  if(!dragDirty||dragTimer||rendering||!port||published!=='map'||!frameId)return;
  // At most one encode at a time; pointer events replace the queued position.
  // Never send a backlog of old frames if a map takes longer to compose.
  dragTimer=setTimeout(()=>{
   dragTimer=0;const s=getState();
   if(!dragDirty||rendering||s.busy||published!=='map'||scope!==key(s)||revision!==s.snapshot?.revision||!frameId)return;
   dragDirty=false;lastDragFrame=performance.now();void publish(true);
  },Math.max(0,90-(performance.now()-lastDragFrame)));
 }
 function previewToken(draft){
  if(draft)clearRemote();
  const s=getState();
  if(draft&&published==='map'&&port&&!s.busy&&scope===key(s)&&validPosition(draft.position)){
   const t=(s.campaign?.forjaAtlas?.tokens||[]).find(t=>t.id===draft.id&&t.sceneId===s.scene?.id);
   if(!t||!tokenIsPublic(t))return false;
   if(tokenPreview?.id!==draft.id){dragEpoch++;clearRequest();}
   tokenPreview={id:draft.id,position:{x:draft.position.x,y:draft.position.y}};
   dragDirty=true;queueDragFrame();return true;
  }
  if(!draft&&tokenPreview){tokenPreview=null;dragEpoch++;dragDirty=true;queueDragFrame();}
  return false;
 }
 const status=s=>{const el=$('projectStatus');if(el.textContent!==s)el.textContent=s;};
 function projectTab(tab){
  for(const b of document.querySelectorAll('[data-project-tab]'))b.setAttribute('aria-pressed',String(b.dataset.projectTab===tab));
  for(const pane of document.querySelectorAll('[data-project-pane]'))pane.hidden=pane.dataset.projectPane!==tab;
 }
 for(const b of document.querySelectorAll('[data-project-tab]'))b.onclick=()=>projectTab(b.dataset.projectTab);
 function syncWifiStatus(){const el=$('projectWifiStatus');el.hidden=!el.textContent||el.textContent==='Sin conexión Wi-Fi'||!!port;}
 function send(data){if(port)try{port.postMessage(data);}catch{const broken=port;port=null;broken.close();stop();}}
 function clearRequest(){request=null;$('projectRequests').replaceChildren();}
 function invalidate(){resetTokenPreview();generation++;frameId='';controlId=null;revision=null;clearRequest();send({type:'clear'});}
 // Keep only the previously authorised pixels until their replacement is ready.
 // A stale frame must never authorise movement after an edit.
 function refreshMap(){
  resetTokenPreview();generation++;controlId=null;revision=null;clearRequest();
 }
 function hide(){published=false;picture=null;merchantKey=null;invalidate();status(port?'Pantalla oculta':'Conecta una pantalla para comenzar.');}
 function clearPreview(){previewGeneration++;if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;$('projectPicturePreview').hidden=true;$('projectPicturePreview').removeAttribute('src');$('projectPicturePublish').disabled=true;}
 function choices(s){return presentationChoices(s.snapshot?.profile,s.campaign?.id);}
 async function previewPicture(){
  clearPreview();const s=getState(),choice=choices(s).find(x=>x.key===$('projectPicture').value),g=previewGeneration;
  if(!choice)return;
  try{const media=await readCandidateMedia(s.db,choice.imageId);if(!media)throw Error('Imagen no disponible');
   const frame=await makePresentation(media.blob);
   if(g!==previewGeneration||scope!==key(getState())||getState().snapshot?.revision!==s.snapshot?.revision)return;
   previewURL=URL.createObjectURL(frame);$('projectPicturePreview').src=previewURL;$('projectPicturePreview').hidden=false;
   $('projectPicturePublish').disabled=!port;
  }catch(e){if(g===previewGeneration)status('Imagen no disponible: '+e.message);}
 }
 function setPlayer(id){
  const cid=getState().campaign?.id||'';
  if(selectedPlayer===id&&playerCampaign===cid)return;
  selectedPlayer=id;playerCampaign=cid;
  if(published==='map'&&$('projectControl').value===AUTO_PLAYER){refreshMap();void publish()}
 }
 const party=partyChannel(getState,data=>{
  send(data);
  if(data.type==='party'&&!data.error)setPlayer(data.player?.id||'');
 });
 function stop(){
  wakeChannel?.close();wakeChannel=null;party.reset();selectedPlayer=playerCampaign='';canTravel=null;
  wifiAttempt++;const session=wifiSession;wifiSession=null;wifiOpening=false;
  hide();if(port){port.close();port=null;}session?.close();if(popup&&!popup.closed)popup.close();popup=null;nonce='';
  $('projectWifiPair').hidden=true;$('projectWifiLink').value='';$('projectWifiAnswer').value='';$('projectWifiStatus').textContent='Sin conexión Wi-Fi';buttons();
 }
 function buttons(){
  $('hideProjectionDirect').disabled=!port&&!published;for(const id of ['projectPublish','projectHide'])$(id).disabled=!port&&!(id==='projectHide'&&published);$('projectPicturePublish').disabled=!port||!previewURL;
  const local=!!popup&&!popup.closed,wifi=wifiOpening||!!wifiSession,active=local||wifi||!!port;
  $('projectStop').disabled=!active;$('projectStart').disabled=active;$('screenPin').disabled=active;$('projectWifiStart').disabled=active||$('screenPin').value.length!==6;$('projectConnectionOptions').hidden=active;$('wifiMethods').hidden=active;
  $('projectPanel').dataset.connection=port?'connected':active?'pending':'idle';
  const label=$('projectConnectionLabel');label.lastChild.textContent=port?(wifi?' Conectada por Wi-Fi':' Conectada · local'):active?(wifi?' Conectando por Wi-Fi':' Abriendo pantalla'):' Sin conexión';
  $('projectStop').textContent=port?'Desconectar':'Cancelar';syncWifiStatus();
 }
 function controlOptions(){
  $('projectControl').replaceChildren(new Option('Personaje elegido · Directo',AUTO_PLAYER),new Option('Sin control',''));
 }
 function options(){
  const s=getState(),next=key(s);
  if(scope!==next){const disabled=$('projectControl').value===''&&$('projectControl').options?.length>0;hide();clearPreview();$('projectPicture').value='';scope=next;$('projectObjects').checked=false;$('projectTokens').replaceChildren();$('projectObserver').replaceChildren(new Option('Visión compartida',''));controlOptions();if(disabled)$('projectControl').value='';}
  const oldPicture=$('projectPicture').value,items=choices(s);$('projectPicture').replaceChildren(new Option('Seleccionar ilustración',''));
  for(const item of items)$('projectPicture').add(new Option(item.label,item.key));if(items.some(x=>x.key===oldPicture))$('projectPicture').value=oldPicture;
  clearPreview();if($('projectPicture').value)previewPicture();
  const ts=(s.campaign?.forjaAtlas?.tokens||[]).filter(t=>t.sceneId===s.scene?.id&&validPosition(t)),obs=$('projectObserver').value,ctrl=$('projectControl').value;
  $('projectTokens').replaceChildren();$('projectObserver').replaceChildren(new Option('Visión compartida',''));controlOptions();
  $('projectTokenCount').textContent=String(ts.length);
  for(const t of ts){
   const label=document.createElement('label'),input=document.createElement('select'),icon=document.createElement('span'),copy=document.createElement('span'),name=document.createElement('strong'),meta=document.createElement('small');
   label.className='atlas-project-token';label.dataset.visibilityMode=t.visibility==='lit'?'lit':tokenIsPublic(t)?'visible':'dm';icon.className='atlas-project-token-icon';icon.textContent='♟';icon.setAttribute('aria-hidden','true');copy.className='atlas-project-token-copy';name.textContent=t.name;input.add(new Option('Solo DM','dm'));input.add(new Option('Visible','visible'));input.add(new Option('Con luz','lit'));input.value=label.dataset.visibilityMode;input.setAttribute('aria-label','Visibilidad de '+t.name);meta.textContent=input.value==='lit'?'Con más del 40 % de oscuridad, requiere luz':input.value==='visible'?'Visible para jugadores':'Solo DM';copy.append(name,meta);
   input.onchange=async()=>{const visibility=input.value;input.disabled=true;if(visibility!=='dm')$('projectMarkers').checked=true;await move({type:'tokenVisibility',id:t.id,visibility});options();};
   label.append(icon,copy,input);$('projectTokens').append(label);$('projectObserver').add(new Option(t.name,t.id));if(tokenIsPublic(t))$('projectControl').add(new Option(t.name,t.id));
  }
  if(!ts.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='No hay fichas móviles en esta escena.';$('projectTokens').append(empty);}
  if(ts.some(t=>t.id===obs))$('projectObserver').value=obs;
  $('projectControl').value=ctrl===AUTO_PLAYER||ts.some(t=>t.id===ctrl&&tokenIsPublic(t))?ctrl:'';
 }
 function settings(){
  const s=getState(),mode=$('projectControl').value;
  const piece=mode===AUTO_PLAYER&&playerCampaign===s.campaign?.id?linkedPiece(s.campaign,s.scene,selectedPlayer):null;
  return {routeTime:s.routeTime,liveSeconds:liveSeconds(),piece,tokens:(s.campaign?.forjaAtlas?.tokens||[]).filter(t=>t.sceneId===s.scene?.id&&tokenIsPublic(t)).map(t=>t.id),observer:$('projectObserver').value,names:$('projectNames').checked,portraits:$('projectPortraits').checked,objects:$('projectObjects').checked,markers:$('projectMarkers').checked,showTime:$('projectTime').checked,control:mode===AUTO_PLAYER?piece?.id:mode};}
 async function publish(refresh=false){
  if(!port||!published)return;
  if(rendering){if(refresh)return;if(published==='map')refreshMap();else invalidate();pending=true;return;}
  const s=getState();if(s.busy)return;const presenting=published==='image',selling=published==='merchant';
  if(scope!==key(s)||!s.snapshot||(!presenting&&!selling&&(!s.scene||!s.image||s.imageId!==s.scene.imageId||!s.image.complete||!s.image.naturalWidth))){hide();return;}
  if(presenting&&(!picture||picture.revision!==s.snapshot.revision||!choices(s).some(x=>x.key===picture.key&&x.imageId===picture.imageId))){hide();return;}
  if(selling){const catalogue=merchantPresentation(s.campaign,merchantKey);if(!catalogue){hide();return;}invalidate();revision=s.snapshot.revision;send({type:'merchant',catalogue});status('Tabla de venta presentada');return;}
  const continuous=refresh&&published==='map'&&revision===s.snapshot.revision&&!!frameId&&!request;if(refresh&&!continuous)return;
  const g=++generation,rev=s.snapshot.revision,config=settings(),chosen=picture,dragSample=tokenPreview,dragStamp=dragEpoch;rendering=true;if(!continuous){clearRequest();controlId=null;if(published!=='map'){frameId='';send({type:'clear'});}}
  try{
   let frame,visibleIds=[],path=null;
   if(presenting){const media=await readCandidateMedia(s.db,chosen.imageId);if(!media)throw Error('Imagen no disponible');frame=await makePresentation(media.blob);}
   else {const mapIds=new Set((s.snapshot.profile.campaigns||[]).flatMap(c=>(c.atlas?.scenes||[]).map(x=>x.imageId)));({frame,visibleIds,canTravel:path}=await makeProjection(s.campaign,s.scene,s.image,config,performance.now(),id=>mapIds.has(id)?null:loadPortrait?.(id),dragSample));}
   const now=getState();if(!published||now.busy||g!==generation||scope!==key(now)||rev!==now.snapshot?.revision){pending=!!published;return;}
   // Ignore in-flight previews after cancellation; the next frame restores the saved position.
   if(continuous&&dragStamp!==dragEpoch){dragDirty=true;return;}
   const nextControl=dragSample&&continuous?controlId:visibleIds.includes(config.control)?config.control:null;if(!continuous||nextControl!==controlId){clearRequest();frameId=crypto.randomUUID();}revision=rev;controlId=nextControl;
   canTravel=path;
   const piece=config.piece&&nextControl===config.piece.id&&!dragSample&&!tokenPreview?{x:config.piece.x,y:config.piece.y,playerId:config.piece.playerId}:null;
   send({type:'frame',id:frameId,image:frame,piece,weather:presenting?0:cycle(s.campaign,s.scene.forjaLighting||{}).weather,time:presenting?'':publicHeader(s.campaign,config.showTime),canMove:!presenting&&!dragSample&&!tokenPreview&&!!controlId});
   status(presenting?'Ilustración proyectada':'Escena proyectada');
  }catch(e){if(g!==generation)return;hide();status('Proyección oculta: '+e.message);}
  finally{rendering=false;if(pending){pending=false;if(published)publish();}else queueDragFrame();}
 }
 function incoming(data){
  if(data?.type==='party-action'&&port){
   if(data.action==='pick'&&$('projectControl').value===AUTO_PLAYER){clearRemote();selectedPlayer='';playerCampaign='';controlId=null;generation++;clearRequest();}
   party.exchange(data);return;
  }
  const preview=data?.type==='move-preview';
  if(!preview&&data?.type!=='move')return;
  if(data.id!==frameId&&preview)return;
  if(preview&&data.point===null){clearRemote();return}
  const s=getState(),direct=$('projectControl').value===AUTO_PLAYER;
  if(preview&&!direct)return;
  const rejectMove=message=>{clearRemote();if(!preview)send({type:'move-error',id:data.id,message})};
  if(published!=='map'||s.busy||tokenPreview||dragDirty||!controlId||!frameId||request||data.id!==frameId||revision!==s.snapshot?.revision||scope!==key(s)){
   rejectMove('El mapa ha cambiado. Vuelve a intentarlo.');return;
  }
  try{
   const op=movementRequest(s.campaign,s.scene.id,controlId,data.point,data.id,frameId);
   if(direct){
    const piece=linkedPiece(s.campaign,s.scene,selectedPlayer);
    if(playerCampaign!==s.campaign.id||piece?.id!==controlId||data.playerId!==selectedPlayer||!$('projectMarkers').checked){rejectMove('Vuelve a elegir tu personaje.');return}
    if(!canTravel?.(piece,data.point)){rejectMove('El trayecto está bloqueado. Elige otro destino.');return}
    if(preview){
     clearTimeout(remoteTimer);remoteTimer=setTimeout(clearRemote,5500);
     paintPlayerDrag({id:controlId,position:{x:op.token.x,y:op.token.y}});return;
    }
    clearRemote();
    void Promise.resolve(move(op)).then(ok=>{if(ok===false)rejectMove('No se pudo mover la ficha. Vuelve a intentarlo.')}).catch(()=>rejectMove('No se pudo guardar el movimiento.'));
    return;
   }
   request={op,frameId,revision};const row=$('projectRequests');row.replaceChildren();
   const msg=document.createElement('p');msg.textContent='Solicitud de movimiento: '+op.token.name+' → '+Math.round(op.token.x*100)+'%, '+Math.round(op.token.y*100)+'%';row.append(msg);
   for(const accept of [true,false]){const b=document.createElement('button');b.type='button';b.textContent=accept?'Autorizar movimiento':'Rechazar';b.onclick=async()=>{const r=request;clearRequest();if(!accept||!r){if(r)rejectMove('El DM ha rechazado el movimiento.');return}const now=getState();if(r.frameId!==frameId||r.revision!==now.snapshot?.revision||scope!==key(now)||now.busy){status('Solicitud caducada.');return;}await move(r.op);};row.append(b);}
  }catch(e){rejectMove('Destino no válido.')}
 }
 window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==popup||e.data?.type!=='forja-player-ready'||e.data.nonce!==nonce||!popup)return;
  connectPopup();
 });
 function connectPopup(){
  if(!popup||popup.closed)return;
  if(port){port.close();port=null;invalidate()}
  const pick=playerCampaign===getState().campaign?.id?selectedPlayer:'';
  selectedPlayer=playerCampaign="";
  const channel=new MessageChannel();port=channel.port1;{const connected=port;port.onmessage=e=>{if(port===connected)incoming(e.data)};party.resume();party.exchange(pick?{action:'pick',id:pick}:undefined);}
  popup.postMessage({type:'forja-player-connect',nonce},location.origin,[channel.port2]);status('Pantalla conectada. Selecciona fichas y pulsa Mostrar escena actual.');buttons();if(published&&(!pick||published!=='map'||$('projectControl').value!==AUTO_PLAYER))publish();
 }
 function openScreen(){if(port||wifiSession||wifiOpening||popup&&!popup.closed)return true;stop();nonce=crypto.randomUUID();popup=window.open('./forja-player-preview.html?v=wifi-1#'+nonce,'_blank','popup');if(!popup){status('Permite ventanas emergentes para abrir la proyección.');return false;}if(window.BroadcastChannel){
   wakeChannel=new BroadcastChannel('forja-popup-'+nonce);
   wakeChannel.onmessage=e=>{if(e.data==='ready')connectPopup()};
  }
  status('Conectando…');buttons();return true;}
 function showScene(){const s=getState();if(s.busy||!s.scene||!s.snapshot)return false;if(!openScreen())return false;if(published==='map'&&scope===key(s))refreshMap();else hide();published='map';scope=key(s);publish();return true;}
 function showImage(presentationKey){const s=getState(),choice=choices(s).find(x=>x.key===presentationKey);if(s.busy||!choice){status('Esta ficha no tiene una imagen autorizable.');return false;}if(!openScreen())return false;hide();picture={...choice,revision:s.snapshot.revision};published='image';scope=key(s);publish();return true;}
 function showMerchant(presentationKey){const s=getState();if(s.busy||!merchantPresentation(s.campaign,presentationKey))return false;if(!openScreen())return false;hide();merchantKey=presentationKey;published='merchant';scope=key(s);publish();return true;}
 async function openWifi(assisted=true,resume=null){
  if(port||popup&&!popup.closed||wifiSession||wifiOpening)return;
  let nextKey='';
  const pin=resume?.key||$('screenPin').value;
  if(assisted&&!resume&&!/^[0-9]{6}$/.test(pin))return;
  const field=$('projectWifiAnswer');
  field.inputMode=assisted?'numeric':'text';field.maxLength=assisted?6:100000;
  field.placeholder=assisted?'000000':'Pega la respuesta larga';
  field.style.letterSpacing=assisted?'.25em':'normal';field.style.fontSize=assisted?'1.25rem':'.86rem';
  const attempt=++wifiAttempt;wifiOpening=true;$('projectWifiPair').hidden=assisted;$('projectWifiLink').value='';$('projectWifiAnswer').value='';$('projectWifiConnect').disabled=true;$('projectWifiCopy').disabled=true;$('projectWifiStatus').textContent=assisted?'Conectando al servicio de emparejamiento…':'Preparando invitación Wi-Fi…';status('Preparando conexión remota…');buttons();
  try{
   const callbacks={assisted,
    onStatus(message){if(resume)message='Recuperando la pantalla del jugador…';if(attempt===wifiAttempt){$('projectWifiStatus').textContent=message;syncWifiStatus()}}, 
    onOpen(remote){
     if(attempt!==wifiAttempt){remote.close();return;}
     const pick=resume?.campaign===getState().campaign?.id?resume?.player:'';
     if(assisted){nextKey=newInvitation();remote.postMessage({type:'resume-key',key:nextKey})}
     $('screenPin').value='';port=remote;{const connected=port;port.onmessage=e=>{if(port===connected)incoming(e.data)};party.resume();party.exchange(pick?{action:"pick",id:pick}:undefined);}wifiOpening=false;$('projectWifiPair').hidden=true;$('projectWifiStatus').textContent='Pantalla Wi-Fi conectada';status('Pantalla remota conectada. Pulsa Mostrar escena actual.');buttons();if(published&&(!pick||published!=='map'||$('projectControl').value!==AUTO_PLAYER))void publish();
    },
    onClose(reason){
     if(attempt!==wifiAttempt)return;
     const retry=nextKey&&port?{key:nextKey,player:selectedPlayer,campaign:playerCampaign}:null;
     nextKey='';
     selectedPlayer=playerCampaign='';if(retry)party.suspend();else party.reset();wifiSession?.cancelPair?.();wifiOpening=false;wifiSession=null;port=null;
     if(retry){
      invalidate();void openWifi(true,retry);return;
     }
     hide();$('projectWifiPair').hidden=true;$('projectWifiStatus').textContent=reason||'Conexión Wi-Fi cerrada';buttons();
    }
   };
   const session=assisted?await startPin(pin,createWifiOffer,callbacks):await createWifiOffer(callbacks);
   if(attempt!==wifiAttempt){session.close();return;}
   if(!assisted){
    const address=new URL('./forja-player-preview.html?v=wifi-1',location.href);
    address.hash='wifi='+session.code;
    $('projectWifiLink').value=address.href;
    $('projectWifiPair').querySelector('.atlas-project-network-hint').textContent='Modo manual sin Internet. Copia la respuesta completa del jugador.';
    $('projectWifiCopy').disabled=false;$('projectWifiConnect').disabled=false;
    $('projectWifiStatus').textContent='Comparte el enlace y pega la respuesta completa del jugador.';
   }
   if(attempt!==wifiAttempt){session.close();return}
   wifiSession=session;wifiOpening=false;status(assisted?'Conectando con el jugador…':'Esperando confirmación del jugador');buttons();
  }catch(e){if(attempt!==wifiAttempt)return;wifiOpening=false;wifiSession=null;if(resume)hide();$('projectWifiPair').hidden=true;$('projectWifiStatus').textContent=e.message;status('No se pudo preparar la conexión Wi-Fi.');buttons();}
 }
 $('screenPin').oninput=e=>{
  const field=e.target;
  field.value=field.value.replace(/[^0-9]/g,'').slice(0,6);
  $('projectWifiStart').disabled=field.value.length!==6;
  if(field.value.length===6)openWifi(true);
 };
 $('screenPin').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('projectWifiStart').click()}};
 $('projectWifiStart').onclick=()=>openWifi(true);
 $('wifiManual').onclick=()=>openWifi(false);
 $('projectWifiAnswer').oninput=e=>{if(e.target.inputMode==='numeric')e.target.value=e.target.value.replace(/[^0-9]/g,'').slice(0,6)};
 $('projectWifiAnswer').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('projectWifiConnect').click()}};
 $('projectWifiCopy').onclick=async()=>{if(await copyWifiText($('projectWifiLink')))$('projectWifiStatus').textContent='Enlace copiado. Ábrelo en el otro dispositivo.';else $('projectWifiStatus').textContent='Copia el enlace seleccionado manualmente.';syncWifiStatus();};
 $('projectWifiConnect').onclick=async()=>{
  if(!wifiSession)return;const session=wifiSession,answer=$('projectWifiAnswer').value.trim();$('projectWifiConnect').disabled=true;
  try{await session.answer(answer);if(wifiSession===session&&!port){$('projectWifiStatus').textContent='Conectando pantallas…';syncWifiStatus();}}
  catch(e){if(wifiSession===session){$('projectWifiStatus').textContent=e.message;syncWifiStatus();$('projectWifiConnect').disabled=false;}}
 };
 $('projectStart').onclick=openScreen;
 $('projectPublish').onclick=showScene;$('showSceneDirect').onclick=showScene;
 $('showImageDirect').onclick=()=>{showTool?.('projectPanel');projectTab('images');};
 $('hideProjectionDirect').onclick=hide;
 $('projectPicture').onchange=()=>{if(published==='image')hide();previewPicture();};
 $('projectPicturePublish').onclick=()=>{const s=getState(),choice=choices(s).find(x=>x.key===$('projectPicture').value);
  if(!port||s.busy||!previewURL||!choice||!confirm('¿Mostrar esta ilustración completa a los jugadores? No se aplica la niebla. Comprueba que no contiene información privada.'))return;
  hide();picture={...choice,revision:s.snapshot.revision};published='image';scope=key(s);publish();
 };
 $('projectHide').onclick=hide;$('projectStop').onclick=stop;
 $('projectOpen').onclick=()=>{if(showTool)showTool(getTool?.()==='projectPanel'?'':'projectPanel');else $('projectPanel').open=!$('projectPanel').open;};
 $('projectPanel').ontoggle=()=>{$('projectOpen').setAttribute('aria-expanded',String($('projectPanel').open));};
 $('projectPanel').onchange=e=>{if(e.target.id==='projectPicture'||e.target.closest('#projectTokens')||e.target.closest('#projectWifi'))return;if(published==='map'){refreshMap();publish();}};
 setInterval(()=>{if(popup?.closed){stop();return;}if(port){party.exchange();send({type:'heartbeat',active:interacted});interacted=false;const s=getState();if(published&&!rendering&&!s.busy&&s.snapshot?.revision!==revision)publish();}},2000);
 // Refresh only a published scene with active flickering lights; skip if an
 // encoder is busy or a player movement request awaits confirmation.
 setInterval(()=>{if(!port||published!=='map'||rendering||request||!frameId||tokenPreview||dragDirty)return;const s=getState();if(s.busy||scope!==key(s)||s.snapshot?.revision!==revision||!s.scene)return;if(resolvedLights(s.campaign,s.scene,lightingFor(s.scene)).some(l=>flickerLevel(l)!=='off'))publish(true);},320);
 window.addEventListener('pagehide',()=>{clearPreview();stop();});
 return {previewToken,refreshLighting(){if(published==='map'&&!tokenPreview&&!dragDirty)void publish(true);},update(){options();if(published)publish();},enableMarkers(){$('projectMarkers').checked=true;},afterWrite(){if(published==='map')publish();},beforeScene(){hide();clearPreview();},beforeWrite(){
  if(published==='map'&&scope===key(getState()))refreshMap();
  else if(published)hide();
  clearPreview();
 },showScene,showImage,showMerchant,stop};
}
