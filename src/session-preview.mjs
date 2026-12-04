import {openForjaDB,readCandidateProfile,readCandidateMedia,undoAtlas} from './forja-db.mjs';
import {clockForCampaign,clockDate} from './campaign-clock.mjs';
import {markerRequirements,markerCards,positionedMarkers,chooseScene} from './session-model.mjs';
import {campaignDocument} from './entity-service.mjs';
import {entityKey} from './entities.mjs';
import {appearanceMarkers} from './agenda.mjs';
import {scenePath,sceneRequirements,normalPoint,groupMarkers,atlasDocument} from './atlas-model.mjs';
import {saveAtlas} from './atlas-service.mjs';
const $=id=>document.getElementById(id);
let db,snapshot,campaign,scene,agendaState,url=null,request=0,selected=null,busy=false,placing=null,pan=null,zoom=1,visible=[],tokens=[];
const viewport=$('mapViewport'),stage=$('stage'),img=$('map');
const status=s=>$('status').textContent=s;
const views=new Map(),viewKey=()=>JSON.stringify([campaign?.id,scene?.id]);
function button(host,label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{if(!busy)fn();};host.append(b);return b;}
function text(host,value){const p=document.createElement('p');p.textContent=value;host.append(p);}
function options(el,items,selected,label){el.replaceChildren();for(const item of items){const o=document.createElement('option');o.value=item.id;o.textContent=label(item);el.append(o);}el.value=selected||'';el.disabled=!items.length||busy;}
function release(){if(url){URL.revokeObjectURL(url);url=null;}img.removeAttribute('src');}
function close(){selected=null;$('sheet').hidden=true;$('workspace').dataset.sheet='closed';$('cards').hidden=true;for(const b of $('markers').children)b.setAttribute('aria-pressed','false');requestAnimationFrame(()=>resizeMap(true));}
function section(title,data){const e=document.createElement('details'),s=document.createElement('summary'),p=document.createElement('pre');s.textContent=title;p.textContent=JSON.stringify(data,null,2);e.append(s,p);return e;}
function cancelPlace(){placing=null;viewport.dataset.place='false';$('cancelPlace').hidden=true;$('placeHint').textContent='';}
function beginPlace(op,label){if(stage.hidden){status('La escena necesita una imagen de fondo para colocar fichas.');return;}placing=op;viewport.dataset.place='true';$('cancelPlace').hidden=false;$('placeHint').textContent='Pulsa sobre el mapa: '+label;}
function select(m){
 cancelPlace();selected=m.id;$('sheet').hidden=false;$('workspace').dataset.sheet='open';$('sheet-title').textContent=m.name||m.alias||'Marcador';
 $('sheet-meta').textContent=[m.category,m.visibility,m.appearanceState].filter(Boolean).join(' · ');
 const req=$('requirements'),actions=$('markerActions');req.replaceChildren();actions.replaceChildren();
 for(const r of markerRequirements(campaign,m,scene.id))text(req,'Bloqueado: '+r.title+' ('+r.status+')');
 if(m.targetSceneId){
  const target=campaign.atlas.scenes.find(s=>s.id===m.targetSceneId);
  if(target)button(actions,'Abrir '+(target.name||'escena')+' (DM)',()=>navigate(target.id));
 }
 if(m.appearanceId)button(actions,'Colocar aparición',()=>beginPlace({type:'place',appearanceId:m.appearanceId},m.name));
 else if(m.token){button(actions,'Mover ficha',()=>beginPlace({type:'token',token:m.token},m.name));button(actions,'Retirar ficha móvil',()=>{if(confirm('Retirar únicamente esta ficha móvil?'))operate({type:'removeToken',id:m.token.id});});}
 else{
  button(actions,'Mover marcador',()=>beginPlace({type:'place',markerId:m.id},m.name||'Marcador'));
  button(actions,'Desbloquear marcador',()=>{if(confirm('Ignorar el requisito propio del marcador? Los requisitos de su escena destino permanecen.'))operate({type:'unlock',markerId:m.id,value:true});});
  button(actions,'Restaurar requisito',()=>operate({type:'unlock',markerId:m.id,value:null}));
 }
 const cards=markerCards(campaign,m);
 if(m.appearanceRef){const item=agendaState?.registry.get(entityKey(m.appearanceRef));if(item)cards.push({kind:'Ficha vinculada',id:item.ref.id,data:item.data});}
 $('cards').replaceChildren();$('cards').hidden=true;
 $('cards').append(section(m.token?'Ficha móvil':'Datos del marcador',m.token||m));
 for(const c of cards)$('cards').append(section(c.kind+' · '+(c.data.name||c.data.title||c.id),c.data));
 for(const b of $('markers').children)b.setAttribute('aria-pressed',String(b.dataset.markerId===selected));
 requestAnimationFrame(()=>resizeMap(true));
}
function markerButton(m,positioned){
 const b=document.createElement('button');b.type='button';b.dataset.markerId=m.id;
 const locked=!m.token&&!m.appearanceId&&markerRequirements(campaign,m,scene.id).length>0,name=m.name||m.alias||'Marcador';
 b.title=name+(locked?' · Bloqueado':'');b.setAttribute('aria-label',b.title);
 if(positioned){b.className='f-marker'+(m.token?' a-token':'');b.dataset.locked=String(locked);b.style.left=m.x*100+'%';b.style.top=m.y*100+'%';if(m.token)b.style.setProperty('--token-color',m.token.color);b.textContent=locked?'🔒':String(m.icon||'●').slice(0,8);b.setAttribute('aria-pressed',String(selected===m.id));}
 else b.textContent=(locked?'🔒 ':'')+name+(m.appearanceState?' · '+(m.appearanceActive?'Presente':'Ausente')+' · '+m.appearanceState:'');
 b.onclick=()=>{if(!busy&&!placing)select(m);};return b;
}
function drawMarkers(){
 const host=$('markers');host.replaceChildren();if(stage.hidden)return;
 const rect=img.getBoundingClientRect();if(!rect.width||!rect.height)return;
 const groups=$('groupMarkers').checked?groupMarkers(visible,rect.width,rect.height):visible.map(m=>({x:m.x,y:m.y,items:[m]}));
 for(const g of groups){
  if(g.items.length===1){host.append(markerButton(g.items[0],true));continue;}
  const b=document.createElement('button');b.type='button';b.className='f-marker a-cluster';b.style.left=g.x*100+'%';b.style.top=g.y*100+'%';b.textContent=String(g.items.length);b.title=g.items.length+' marcadores cercanos';b.setAttribute('aria-label',b.title);
  b.onclick=()=>{if(busy||placing)return;const list=$('cluster-list');list.replaceChildren();text(list,'Marcadores agrupados:');for(const m of g.items)list.append(markerButton(m,false));button(list,'Cerrar grupo',()=>list.replaceChildren());list.scrollIntoView({block:'nearest'});};host.append(b);
 }
 for(const m of tokens)host.append(markerButton(m,true));
}
function centerRatio(){return {x:stage.offsetWidth<=viewport.clientWidth ? .5 :Math.min(1,Math.max(0,(viewport.scrollLeft+viewport.clientWidth/2)/stage.offsetWidth)),y:stage.offsetHeight<=viewport.clientHeight ? .5 :Math.min(1,Math.max(0,(viewport.scrollTop+viewport.clientHeight/2)/stage.offsetHeight))};}
function resizeMap(preserve=false,center=null){
 if(stage.hidden||!img.naturalWidth)return;const p=center||(preserve?centerRatio():{x:.5,y:.5});
 const fit=Math.min(viewport.clientWidth-16,(viewport.clientHeight-16)*img.naturalWidth/img.naturalHeight,img.naturalWidth);
 stage.style.width=Math.max(1,fit*zoom)+'px';$('zoomLabel').textContent=Math.round(zoom*100)+'%';
 viewport.scrollLeft=p.x*stage.offsetWidth-viewport.clientWidth/2;viewport.scrollTop=p.y*stage.offsetHeight-viewport.clientHeight/2;drawMarkers();
}
function rememberView(){if(scene&&!stage.hidden)views.set(viewKey(),{zoom,center:centerRatio()});}
function navigate(id){if(busy||!campaign)return;rememberView();renderScene(id);}
function sceneTools(){
 const path=scenePath(campaign,scene.id),host=$('breadcrumbs');host.replaceChildren();
 for(const s of path){button(host,s.name||s.id,()=>navigate(s.id));}
 $('parent').disabled=path.length<2;$('sceneState').textContent=(scene.discovered?'Descubierta':'No descubierta')+' · '+(sceneRequirements(campaign,scene.id).length?'Bloqueada: '+sceneRequirements(campaign,scene.id).map(r=>r.title).join(', '):'Sin bloqueos pendientes');
 $('discover').textContent=scene.discovered?'Marcar no descubierta':'Descubrir escena';
}
async function renderScene(id,keepSelected=null){
 const token=++request;scene=chooseScene(campaign,id);cancelPlace();close();release();stage.hidden=true;$('map-empty').hidden=false;
 for(const id of ['markers','marker-list','token-list','cluster-list'])$(id).replaceChildren();
 if(!scene){$('map-empty').textContent='Campaña sin escenas.';$('breadcrumbs').replaceChildren();$('sceneState').textContent='';return;}
 $('scene').value=scene.id;sceneTools();$('map-empty').textContent='Cargando mapa…';
 const view=views.get(viewKey());zoom=view?.zoom||1;
 let dynamic=[];
 try{if(agendaState)dynamic=appearanceMarkers(campaign,agendaState.document.appearances,scene.id).map(m=>({...m,name:agendaState.registry.get(entityKey(m.appearanceRef))?.label||'Aparición'}));}catch(e){status('Apariciones no disponibles: '+e.message);}
 const ids=new Set((scene.markers||[]).map(m=>m.id));dynamic=dynamic.filter(m=>!ids.has(m.id));
 const all=[...(scene.markers||[]),...dynamic];visible=positionedMarkers({...scene,markers:[...(scene.markers||[]),...dynamic.filter(m=>m.appearanceActive)]});
 tokens=atlasDocument(campaign).tokens.filter(t=>t.sceneId===scene.id).map(t=>({id:'token:'+t.id,name:t.name,x:t.x,y:t.y,icon:t.name.slice(0,2).toUpperCase(),category:'Ficha móvil',visibility:'dm',token:t}));
 for(const m of all)$('marker-list').append(markerButton(m,false));for(const m of tokens)$('token-list').append(markerButton(m,false));
 if(keepSelected){const m=[...all,...tokens].find(m=>m.id===keepSelected);if(m)select(m);}
 if(!scene.imageId){$('map-empty').textContent='Esta escena no tiene imagen de fondo.';return;}
 try{
  const image=await readCandidateMedia(db,scene.imageId);if(token!==request)return;
  if(!image?.blob){$('map-empty').textContent='No se encontró la imagen de esta escena.';return;}
  url=URL.createObjectURL(image.blob);
  img.onload=()=>{if(token!==request)return;stage.hidden=false;$('map-empty').hidden=true;resizeMap(false,view?.center);};
  img.onerror=()=>{if(token!==request)return;release();$('map-empty').textContent='No se pudo mostrar la imagen.';};
  img.alt='Mapa de '+scene.name;img.src=url;
 }catch(e){if(token===request)$('map-empty').textContent='Error: '+e.message;}
}
function selectCampaign(id,sceneId,keepSelected){
 campaign=snapshot.profile.campaigns.find(c=>c.id===id)||snapshot.profile.campaigns[0];
 try{agendaState=campaignDocument(snapshot.profile,campaign.id);}catch(e){agendaState=null;console.warn('Appearance data invalid',e);}
 $('campaign').value=campaign.id;const scenes=campaign.atlas?.scenes||[];options($('scene'),scenes,chooseScene(campaign,sceneId)?.id,s=>s.name||s.id);
 try{const d=clockDate(clockForCampaign(campaign));$('session-time').textContent='Día '+d.day+' · '+String(d.hour).padStart(2,'0')+':'+String(d.minute).padStart(2,'0');$('time-pointer').style.left=d.fraction*100+'%';}
 catch(e){$('session-time').textContent='Reloj no disponible';}
 return renderScene($('scene').value,keepSelected);
}
async function load(id,sceneId,keepSelected){
 db??=await openForjaDB();snapshot=await readCandidateProfile(db);
 options($('campaign'),snapshot.profile.campaigns,id||snapshot.profile.activeCampaignId,c=>c.campaignName||c.id);
 await selectCampaign($('campaign').value,sceneId,keepSelected);
 status('Revisión '+snapshot.revision+' · Atlas privado de DM.');
}
async function locked(fn){
 if(busy)return;busy=true;$('workspace').inert=true;$('atlasTools').inert=true;$('campaign').disabled=true;$('scene').disabled=true;
 try{await fn();}catch(e){status('Error: '+e.message);}finally{busy=false;$('workspace').inert=false;$('atlasTools').inert=false;$('campaign').disabled=!snapshot;$('scene').disabled=!scene;}
}
async function operate(op){
 if(!scene||busy)return;const id=campaign.id,sid=scene.id,selection=selected;rememberView();
 await locked(async()=>{const revision=await saveAtlas(db,id,snapshot.revision,{...op,sceneId:sid});await load(id,sid,selection);status('Guardado confirmado · revisión '+revision);});
}
$('campaign').onchange=()=>{rememberView();locked(()=>selectCampaign($('campaign').value));};
$('scene').onchange=()=>navigate($('scene').value);
$('parent').onclick=()=>{if(scene?.parentSceneId)navigate(scene.parentSceneId);};
$('rememberScene').onclick=()=>operate({type:'navigate'});
$('discover').onclick=()=>{if(scene&&confirm(scene.discovered?'Marcar esta escena como no descubierta?':'Marcar esta escena como descubierta?'))operate({type:'discover',value:!scene.discovered});};
$('unlockScene').onclick=()=>{if(scene&&confirm('Ignorar el requisito propio de esta escena? Los ancestros mantienen sus requisitos.'))operate({type:'unlock',value:true});};
$('restoreScene').onclick=()=>operate({type:'unlock',value:null});
$('undoAtlas').onclick=()=>{if(campaign&&confirm('Deshacer último guardado de Atlas de esta campaña?')){rememberView();locked(async()=>{await undoAtlas(db,campaign.id,snapshot.revision);await load(campaign.id,scene?.id);});}};
$('close').onclick=close;$('open-card').onclick=()=>{$('cards').hidden=!$('cards').hidden;};
$('refresh').onclick=()=>{rememberView();locked(()=>load(campaign?.id,scene?.id,selected));};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch(e){status('Pantalla completa no disponible: '+e.message);}};
function changeZoom(next){if(busy||stage.hidden)return;const center=centerRatio();zoom=Math.max(.5,Math.min(4,next));resizeMap(false,center);}
$('zoomIn').onclick=()=>changeZoom(zoom+.25);$('zoomOut').onclick=()=>changeZoom(zoom-.25);$('fit').onclick=()=>{zoom=1;resizeMap();};
$('groupMarkers').onchange=()=>{if(!busy){$('cluster-list').replaceChildren();drawMarkers();}};
$('tokenNew').onclick=()=>{if(!scene||busy)return;const name=prompt('Nombre de la ficha móvil');if(!name?.trim())return;if(name.trim().length>100){status('Nombre demasiado largo');return;}beginPlace({type:'token',token:{id:crypto.randomUUID(),name:name.trim(),sceneId:scene.id,color:'#668e82'}},name.trim());};
$('cancelPlace').onclick=cancelPlace;
viewport.onpointerdown=e=>{
 if(busy||stage.hidden||e.button!==0||e.target.closest('button')||e.target===viewport)return;
 if(placing){if(e.target!==img&&e.target!==stage)return;const position=normalPoint(img.getBoundingClientRect(),e.clientX,e.clientY),op=placing;cancelPlace();if(op.type==='token')operate({...op,token:{...op.token,...position}});else operate({...op,position});return;}
 pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};viewport.setPointerCapture(e.pointerId);viewport.dataset.pan='true';
};
viewport.onpointermove=e=>{if(pan?.id===e.pointerId){viewport.scrollLeft=pan.left-(e.clientX-pan.x);viewport.scrollTop=pan.top-(e.clientY-pan.y);}};
function endPan(e){if(pan?.id===e.pointerId){pan=null;viewport.dataset.pan='false';rememberView();}}
viewport.onpointerup=endPan;viewport.onpointercancel=endPan;viewport.onlostpointercapture=endPan;
window.addEventListener('keydown',e=>{if(e.key==='Escape')cancelPlace();});
let lastWidth=0,lastHeight=0;
new ResizeObserver(()=>{if(viewport.clientWidth===lastWidth&&viewport.clientHeight===lastHeight)return;lastWidth=viewport.clientWidth;lastHeight=viewport.clientHeight;if(!stage.hidden)resizeMap(true);}).observe(viewport);
window.addEventListener('pagehide',()=>{rememberView();release();});
window.addEventListener('pageshow',e=>{if(e.persisted)locked(()=>load(campaign?.id,scene?.id));});
await locked(()=>load());
