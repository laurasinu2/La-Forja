import {projectionPeers} from './projection-peers.mjs';
import {cycle} from './world-cycle.mjs';
import {AUTO_PLAYER,linkedPiece} from './player-movement.mjs';
import {trackActivity} from './projection-activity.mjs';
import {publicHeader,movementRequest,presentationChoices,merchantPresentation} from './projection-model.mjs?v=light-visibility-1';
import {makeProjection,makePresentation} from './projection-render.mjs?v=twilight-1';
import {lightingFor,resolvedLights,flickerLevel} from './lighting.mjs?v=live-drag-1';
import {validPosition,tokenIsPublic} from './atlas-model.mjs?v=light-visibility-1';
import {readCandidateMedia} from './forja-db.mjs';
const $=id=>document.getElementById(id);
export function createProjection({liveSeconds=()=>undefined,getState,move,showTool,getTool,loadPortrait,paintPlayerDrag=()=>{}}){
 let scope='',generation=0,frameId='',revision=null,published=false,rendering=false,pending=false,request=null,picture=null,merchantKey=null,previewGeneration=0,previewURL=null;
 let tokenPreview=null,dragDirty=false,dragTimer=0,dragEpoch=0,lastDragFrame=-Infinity;
 let interacted=true;
 trackActivity(window,()=>{interacted=true});
 const key=s=>JSON.stringify([s.campaign?.id,s.scene?.id]);
 let latest=null,moving=false;
 const peers=projectionPeers({getState,buttons,status:text=>status(text),incoming,
  changed(p){clearRemote(p);p.control=null;p.frame='';p.drop=null;deliver(p)},
  ready(p){if(!published)status('Pantalla conectada. Pulsa Mostrar escena actual.');else if(!deliver(p)&&!rendering)void publish()},
  removed(p){
   clearRemote(p);p.drop=null;p.control=null;p.frame='';
   if(request?.owner===p)clearRequest();
   if(peers.empty())hide();
  }
 });
 const online=()=>peers.connected().length>0;
 function send(data){for(const p of peers.connected())peers.send(p,data)}
 function clearRemote(p){
  if(!p){for(const peer of peers.connected())clearRemote(peer);return}
  clearTimeout(p.timer);if(p.preview)paintPlayerDrag(null,p.preview);p.preview=null;
 }
 function forget(){
  latest=null;
  for(const p of peers.connected()){p.frame='';p.control=null;p.drop=null}
 }
 function resetTokenPreview(){
  clearRemote();
  tokenPreview=null;dragDirty=false;dragEpoch++;
  if(dragTimer){clearTimeout(dragTimer);dragTimer=0;}
 }
 function queueDragFrame(){
  if(!dragDirty||dragTimer||rendering||!online()||published!=='map'||!frameId)return;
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
  if(draft&&published==='map'&&online()&&!s.busy&&scope===key(s)&&validPosition(draft.position)){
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
 function clearRequest(){request=null;$('projectRequests').replaceChildren();}
 function invalidate(){resetTokenPreview();generation++;frameId='';forget();revision=null;clearRequest();send({type:'clear'});}
 // Keep only the previously authorised pixels until their replacement is ready.
 // A stale frame must never authorise movement after an edit.
 function refreshMap(){
  resetTokenPreview();generation++;forget();revision=null;clearRequest();
 }
 function hide(){published=false;picture=null;merchantKey=null;invalidate();status(online()?'Pantalla oculta':'Conecta una pantalla para comenzar.');}
 function clearPreview(){previewGeneration++;if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;$('projectPicturePreview').hidden=true;$('projectPicturePreview').removeAttribute('src');$('projectPicturePublish').disabled=true;}
 function choices(s){return presentationChoices(s.snapshot?.profile,s.campaign?.id);}
 async function previewPicture(){
  clearPreview();const s=getState(),choice=choices(s).find(x=>x.key===$('projectPicture').value),g=previewGeneration;
  if(!choice)return;
  try{const media=await readCandidateMedia(s.db,choice.imageId);if(!media)throw Error('Imagen no disponible');
   const frame=await makePresentation(media.blob);
   if(g!==previewGeneration||scope!==key(getState())||getState().snapshot?.revision!==s.snapshot?.revision)return;
   previewURL=URL.createObjectURL(frame);$('projectPicturePreview').src=previewURL;$('projectPicturePreview').hidden=false;
   $('projectPicturePublish').disabled=!online();
  }catch(e){if(g===previewGeneration)status('Imagen no disponible: '+e.message);}
 }
 function stop(){hide();peers.stop();buttons()}
 function buttons(){
  const connected=online();
  $('hideProjectionDirect').disabled=!connected&&!published;
  $('projectPublish').disabled=!connected;$('projectHide').disabled=!connected&&!published;
  $('projectPicturePublish').disabled=!connected||!previewURL;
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
  return {routeTime:s.routeTime,liveSeconds:liveSeconds(),tokens:(s.campaign?.forjaAtlas?.tokens||[]).filter(t=>t.sceneId===s.scene?.id&&tokenIsPublic(t)).map(t=>t.id),observer:$('projectObserver').value,names:$('projectNames').checked,portraits:$('projectPortraits').checked,objects:$('projectObjects').checked,markers:$('projectMarkers').checked,showTime:$('projectTime').checked,control:mode};}
 async function publish(refresh=false){
  if(!online()||!published)return;
  if(rendering){if(!refresh)pending=true;return;}
  const s=getState();if(s.busy)return;const presenting=published==='image',selling=published==='merchant';
  if(scope!==key(s)||!s.snapshot||(!presenting&&!selling&&(!s.scene||!s.image||s.imageId!==s.scene.imageId||!s.image.complete||!s.image.naturalWidth))){hide();return;}
  if(presenting&&(!picture||picture.revision!==s.snapshot.revision||!choices(s).some(x=>x.key===picture.key&&x.imageId===picture.imageId))){hide();return;}
  if(selling){const catalogue=merchantPresentation(s.campaign,merchantKey);if(!catalogue){hide();return;}invalidate();revision=s.snapshot.revision;latest={type:'merchant',catalogue};send(latest);status('Tabla de venta presentada');return;}
  const continuous=refresh&&published==='map'&&revision===s.snapshot.revision&&!!frameId&&!request;if(refresh&&!continuous)return;
  const g=++generation,rev=s.snapshot.revision,config=settings(),chosen=picture,dragSample=tokenPreview,dragStamp=dragEpoch;rendering=true;if(!continuous){clearRequest();if(published!=='map'){frameId='';send({type:'clear'});}}
  try{
   let frame,visibleIds=[],path=null;
   if(presenting){const media=await readCandidateMedia(s.db,chosen.imageId);if(!media)throw Error('Imagen no disponible');frame=await makePresentation(media.blob);}
   else {const mapIds=new Set((s.snapshot.profile.campaigns||[]).flatMap(c=>(c.atlas?.scenes||[]).map(x=>x.imageId)));({frame,visibleIds,canTravel:path}=await makeProjection(s.campaign,s.scene,s.image,config,performance.now(),id=>mapIds.has(id)?null:loadPortrait?.(id),dragSample));}
   const now=getState();if(!published||now.busy||g!==generation||scope!==key(now)||rev!==now.snapshot?.revision){pending=!!published;return;}
   // Ignore in-flight previews after cancellation; the next frame restores the saved position.
   if(continuous&&dragStamp!==dragEpoch){dragDirty=true;return;}
   if(!continuous)frameId=crypto.randomUUID();
   revision=rev;
   latest={type:'frame',frame,visibleIds,path,config,presenting,blocked:!!(dragSample||tokenPreview),
    weather:presenting?0:cycle(s.campaign,s.scene.forjaLighting||{}).weather,time:presenting?'':publicHeader(s.campaign,config.showTime)};
   for(const p of peers.connected())deliver(p);
   drain();
   status(presenting?'Ilustración proyectada':'Escena proyectada');
  }catch(e){if(g!==generation)return;hide();status('Proyección oculta: '+e.message);}
  finally{rendering=false;if(pending){pending=false;if(published)publish();}else queueDragFrame();}
 }
 function deliver(p){
  const s=getState();
  if(!latest||!published||s.busy||scope!==key(s)||revision!==s.snapshot?.revision)return false;
  if(latest.type==='merchant'){peers.send(p,latest);return true}
  const {frame,visibleIds,config,presenting,blocked,weather,time}=latest;
  const direct=config.control===AUTO_PLAYER;
  const t=direct&&p.campaign===s.campaign?.id?linkedPiece(s.campaign,s.scene,p.player):null;
  const target=direct?t?.id:config.control;
  const control=!presenting&&!blocked&&visibleIds.includes(target)?target:null;
  // Another player's move must not interrupt a drag on this screen.
  if(!p.frame||p.control!==control||!direct&&p.base!==frameId||t&&(p.x!==t.x||p.y!==t.y))p.frame=crypto.randomUUID();
  p.base=frameId;p.control=control;p.x=t?.x;p.y=t?.y;
  const piece=control&&t?{x:t.x,y:t.y,playerId:t.playerId}:null;
  peers.send(p,{type:'frame',id:p.frame,image:frame,piece,weather,time,canMove:!!control});
  return true;
 }
 function drain(){
  if(moving||!latest||getState().busy)return;
  for(const p of peers.connected()){
   const data=p.drop;if(!data)continue;
   p.drop=null;incoming(p,data);if(moving)return;
  }
 }
 function incoming(p,data){
  if(data?.type==='party-action'){
   if(data.action==='pick'||data.action==='create'){
    clearRemote(p);p.control=null;p.frame='';p.drop=null;
   }
   p.party.exchange(data);return;
  }
  const preview=data?.type==='move-preview';
  if(!preview&&data?.type!=='move')return;
  if(data.id!==p.frame&&preview)return;
  if(preview&&data.point===null){clearRemote(p);return}
  const s=getState(),direct=$('projectControl').value===AUTO_PLAYER,controlId=p.control;
  if(preview&&!direct)return;
  const rejectMove=message=>{clearRemote(p);if(!preview)peers.send(p,{type:'move-error',id:data.id,message})};
  if(published!=='map'||tokenPreview||dragDirty||!controlId||!p.frame||request||data.id!==p.frame||scope!==key(s)){
   rejectMove('El mapa ha cambiado. Vuelve a intentarlo.');return;
  }
  if(direct&&(moving||!latest)){
   if(!preview&&!p.saving)p.drop=data;
   return;
  }
  if(s.busy||revision!==s.snapshot?.revision){rejectMove('El mapa ha cambiado. Vuelve a intentarlo.');return}
  try{
   const op=movementRequest(s.campaign,s.scene.id,controlId,data.point,data.id,p.frame);
   if(direct){
    const piece=linkedPiece(s.campaign,s.scene,p.player);
    if(p.campaign!==s.campaign.id||piece?.id!==controlId||data.playerId!==p.player||!$('projectMarkers').checked){rejectMove('Vuelve a elegir tu personaje.');return}
    if(!latest.path?.(piece,data.point)){rejectMove('El trayecto está bloqueado. Elige otro destino.');return}
    if(preview){
     clearTimeout(p.timer);p.preview=controlId;p.timer=setTimeout(()=>clearRemote(p),5500);
     paintPlayerDrag({id:controlId,position:{x:op.token.x,y:op.token.y}});return;
    }
    clearRemote(p);moving=p.saving=true;p.frame='';
    void Promise.resolve().then(()=>move(op)).then(ok=>{
     if(!ok)rejectMove('No se pudo mover la ficha. Vuelve a intentarlo.');
    }).catch(()=>rejectMove('No se pudo guardar el movimiento.')).finally(()=>{
     moving=p.saving=false;
     if(!p.frame&&p.port&&latest)deliver(p);
     drain();
    });
    return;
   }
   request={op,owner:p,frameId,revision};const row=$('projectRequests');row.replaceChildren();
   const msg=document.createElement('p');msg.textContent='Solicitud de movimiento: '+op.token.name+' → '+Math.round(op.token.x*100)+'%, '+Math.round(op.token.y*100)+'%';row.append(msg);
   for(const accept of [true,false]){const b=document.createElement('button');b.type='button';b.textContent=accept?'Autorizar movimiento':'Rechazar';b.onclick=async()=>{const r=request;clearRequest();if(!accept||!r){if(r)rejectMove('El DM ha rechazado el movimiento.');return}const now=getState();if(r.frameId!==frameId||r.revision!==now.snapshot?.revision||scope!==key(now)||now.busy){status('Solicitud caducada.');return;}await move(r.op);};row.append(b);}
  }catch(e){rejectMove('Destino no válido.')}
 }
 function showScene(){const s=getState();if(s.busy||!s.scene||!s.snapshot)return false;if(!peers.ensure())return false;if(published==='map'&&scope===key(s))refreshMap();else hide();published='map';scope=key(s);publish();return true;}
 function showImage(presentationKey){const s=getState(),choice=choices(s).find(x=>x.key===presentationKey);if(s.busy||!choice){status('Esta ficha no tiene una imagen autorizable.');return false;}if(!peers.ensure())return false;hide();picture={...choice,revision:s.snapshot.revision};published='image';scope=key(s);publish();return true;}
 function showMerchant(presentationKey){const s=getState();if(s.busy||!merchantPresentation(s.campaign,presentationKey))return false;if(!peers.ensure())return false;hide();merchantKey=presentationKey;published='merchant';scope=key(s);publish();return true;}
 $('projectPublish').onclick=showScene;$('showSceneDirect').onclick=showScene;
 $('showImageDirect').onclick=()=>{showTool?.('projectPanel');projectTab('images');};
 $('hideProjectionDirect').onclick=hide;
 $('projectPicture').onchange=()=>{if(published==='image')hide();previewPicture();};
 $('projectPicturePublish').onclick=()=>{const s=getState(),choice=choices(s).find(x=>x.key===$('projectPicture').value);
  if(!online()||s.busy||!previewURL||!choice||!confirm('¿Mostrar esta ilustración completa a los jugadores? No se aplica la niebla. Comprueba que no contiene información privada.'))return;
  hide();picture={...choice,revision:s.snapshot.revision};published='image';scope=key(s);publish();
 };
 $('projectHide').onclick=hide;$('projectStop').onclick=stop;
 $('projectOpen').onclick=()=>{if(showTool)showTool(getTool?.()==='projectPanel'?'':'projectPanel');else $('projectPanel').open=!$('projectPanel').open;};
 $('projectPanel').ontoggle=()=>{if($('projectPanel').open)peers.openRoom();$('projectOpen').setAttribute('aria-expanded',String($('projectPanel').open));};
 $('projectPanel').onchange=e=>{if(e.target.id==='projectPicture'||e.target.closest('#projectTokens')||e.target.closest('#projectWifi'))return;if(published==='map'){refreshMap();publish();}};
 setInterval(()=>{peers.tick(interacted);interacted=false;const s=getState();if(online()&&published&&!rendering&&!s.busy&&s.snapshot?.revision!==revision)publish();},2000);
 // Refresh only a published scene with active flickering lights; skip if an
 // encoder is busy or a player movement request awaits confirmation.
 setInterval(()=>{if(!online()||published!=='map'||rendering||request||!frameId||tokenPreview||dragDirty)return;const s=getState();if(s.busy||scope!==key(s)||s.snapshot?.revision!==revision||!s.scene)return;if(resolvedLights(s.campaign,s.scene,lightingFor(s.scene)).some(l=>flickerLevel(l)!=='off'))publish(true);},320);
 window.addEventListener('pagehide',()=>{clearPreview();stop();});
 return {previewToken,refreshLighting(){if(published==='map'&&!tokenPreview&&!dragDirty)void publish(true);},update(){options();if(published)publish();},enableMarkers(){$('projectMarkers').checked=true;},afterWrite(){if(published==='map')publish();},beforeScene(){hide();clearPreview();},beforeWrite({tokenDrop}={}){
  if(moving&&tokenDrop&&published==='map'&&scope===key(getState())){
   generation++;latest=null;revision=null;clearRequest();clearPreview();return;
  }
  if(published==='map'&&scope===key(getState()))refreshMap();
  else if(published)hide();
  clearPreview();
 },showScene,showImage,showMerchant,stop};
}
