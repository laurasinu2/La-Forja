import {openForjaDB,readCandidateProfile,readCandidateMedia} from './forja-db.mjs';
import {clockForCampaign,clockDate} from './campaign-clock.mjs';
import {markerRequirements,markerCards,positionedMarkers,chooseScene} from './session-model.mjs';
import {campaignDocument} from './entity-service.mjs';
import {entityKey} from './entities.mjs';
import {appearanceMarkers} from './agenda.mjs';
const $=id=>document.getElementById(id);
let db,snapshot,campaign,scene,agendaState,url=null,request=0,selected=null;
const status=s=>$('status').textContent=s;
function options(el,items,selected,label){el.replaceChildren();for(const item of items){const o=document.createElement('option');o.value=item.id;o.textContent=label(item);el.append(o);}el.value=selected||'';el.disabled=!items.length;}
function release(){if(url){URL.revokeObjectURL(url);url=null;} $('map').removeAttribute('src');}
function close(){selected=null;$('sheet').hidden=true;$('workspace').dataset.sheet='closed';$('cards').hidden=true;for(const b of $('markers').children)b.setAttribute('aria-pressed','false');}
function section(title,data){const e=document.createElement('details'),s=document.createElement('summary'),p=document.createElement('pre');s.textContent=title;p.textContent=JSON.stringify(data,null,2);e.append(s,p);return e;}
function select(marker){
 selected=marker.id;$('sheet').hidden=false;$('workspace').dataset.sheet='open';$('sheet-title').textContent=marker.name||marker.alias||'Marcador';
 $('sheet-meta').textContent=[marker.category,marker.visibility,marker.appearanceState].filter(Boolean).join(' · ');
 $('requirements').replaceChildren();for(const r of markerRequirements(campaign,marker,scene?.id)){const p=document.createElement('p');p.textContent='Bloqueado: '+r.title+' ('+r.status+')';$('requirements').append(p);}
 const cards=markerCards(campaign,marker);if(marker.appearanceRef){const item=agendaState?.registry.get(entityKey(marker.appearanceRef));if(item)cards.push({kind:'Ficha vinculada',id:item.ref.id,data:item.data});}$('cards').replaceChildren();$('cards').hidden=true;
 $('cards').append(section('Datos del marcador',marker));for(const c of cards)$('cards').append(section(c.kind+' · '+(c.data.name||c.data.title||c.id),c.data));
 for(const b of $('markers').children)b.setAttribute('aria-pressed',String(b.dataset.markerId===selected));
}
function markerButton(m,positioned){const b=document.createElement('button');b.type='button';b.dataset.markerId=m.id;const locked=markerRequirements(campaign,m,scene?.id).length>0;const name=m.name||m.alias||'Marcador';b.title=name+(locked?' · Bloqueado':'');b.setAttribute('aria-label',b.title);if(positioned){b.className='f-marker';b.dataset.locked=String(locked);b.style.left=m.x*100+'%';b.style.top=m.y*100+'%';b.textContent=locked?'🔒':String(m.icon||'●').slice(0,8);b.setAttribute('aria-pressed','false');}else b.textContent=(locked?'🔒 ':'')+name+(m.appearanceState?' · '+(m.appearanceActive?'Presente':'Ausente')+' · '+m.appearanceState:'');b.onclick=()=>select(m);return b;}
async function renderScene(id){
 const token=++request;scene=chooseScene(campaign,id);close();release();$('stage').hidden=true;$('map-empty').hidden=false;$('markers').replaceChildren();$('marker-list').replaceChildren();
 if(!scene){$('map-empty').textContent='Campaña sin escenas.';return;}
 $('scene').value=scene.id;$('map-empty').textContent='Cargando mapa…';
 let dynamic=[];
 try{if(agendaState)dynamic=appearanceMarkers(campaign,agendaState.document.appearances,scene.id).map(m=>({...m,name:agendaState.registry.get(entityKey(m.appearanceRef))?.label||'Aparición'}));}catch(e){status('Apariciones no disponibles: '+e.message);}
 const ids=new Set((scene.markers||[]).map(m=>m.id));dynamic=dynamic.filter(m=>!ids.has(m.id));
 for(const m of [...(scene.markers||[]),...dynamic])$('marker-list').append(markerButton(m,false));
 if(!scene.imageId){$('map-empty').textContent='Esta escena no tiene imagen de fondo.';return;}
 try{
  const image=await readCandidateMedia(db,scene.imageId);if(token!==request)return;
  if(!image?.blob){$('map-empty').textContent='No se encontró la imagen de esta escena.';return;}
  const next=URL.createObjectURL(image.blob);url=next;
  $('map').onload=()=>{if(token!==request)return;const img=$('map');$('stage').style.width='min(100%, '+img.naturalWidth+'px, calc(70vh * '+(img.naturalWidth/img.naturalHeight)+'))';$('stage').hidden=false;$('map-empty').hidden=true;};
  $('map').onerror=()=>{if(token!==request)return;release();$('map-empty').textContent='No se pudo mostrar la imagen.';};
  $('map').alt='Mapa de '+scene.name;$('map').src=next;
  for(const m of positionedMarkers({...scene,markers:[...(scene.markers||[]),...dynamic.filter(m=>m.appearanceActive)]}))$('markers').append(markerButton(m,true));
 }catch(e){if(token===request)$('map-empty').textContent='Error: '+e.message;}
}
function selectCampaign(id,sceneId){
 campaign=snapshot.profile.campaigns.find(c=>c.id===id)||snapshot.profile.campaigns[0];
 try{agendaState=campaignDocument(snapshot.profile,campaign.id);}catch(e){agendaState=null;console.warn('Appearance data invalid',e);}
 $('campaign').value=campaign.id;const scenes=campaign.atlas?.scenes||[];options($('scene'),scenes,chooseScene(campaign,sceneId)?.id,s=>s.name||s.id);
 try{const d=clockDate(clockForCampaign(campaign));$('session-time').textContent='Día '+d.day+' · '+String(d.hour).padStart(2,'0')+':'+String(d.minute).padStart(2,'0');$('time-pointer').style.left=d.fraction*100+'%';}
 catch(e){$('session-time').textContent='Reloj no disponible';}
 renderScene($('scene').value);
}
async function load(){
 try{db??=await openForjaDB();snapshot=await readCandidateProfile(db);const id=campaign?.id||snapshot.profile.activeCampaignId,sceneId=scene?.id;options($('campaign'),snapshot.profile.campaigns,id,c=>c.campaignName||c.id);selectCampaign(id,sceneId);status('Revisión '+snapshot.revision+' · vista privada de solo lectura.');}
 catch(e){status('No se pudo cargar: '+e.message+'. Importa una copia en Datos y copias.');}
}
$('campaign').onchange=()=>selectCampaign($('campaign').value);
$('scene').onchange=()=>renderScene($('scene').value);
$('close').onclick=close;
$('open-card').onclick=()=>{$('cards').hidden=!$('cards').hidden;};
$('refresh').onclick=load;
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch(e){status('Pantalla completa no disponible: '+e.message);}};
window.addEventListener('pagehide',release);
window.addEventListener('pageshow',e=>{if(e.persisted)load();});
await load();
