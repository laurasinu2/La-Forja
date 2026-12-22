import {syncCampaignNavigation} from './forja-theme.mjs';
import {openForjaDB,readCandidateProfile,readCandidateMedia,candidateRevision,manageCampaign,undoCampaignManagement} from './forja-db.mjs';
import {buildRegistry,ENTITY_KINDS} from './entities.mjs';
import {KIND_LABELS,searchLibrary,overview,entityLink} from './developer-model.mjs';
const $=id=>document.getElementById(id);
let db,snapshot,registry,campaign,busy=false,revision,ready=false,atlasImageURL=null,atlasImageGeneration=0;
function text(host,t,tag='p'){const e=document.createElement(tag);e.textContent=t;host.append(e);return e;}
function link(host,t,url){const a=document.createElement('a');a.textContent=t;a.href=url;host.append(a);return a;}
function search(){
 const host=$('devResults');host.replaceChildren();
 const q=$('devSearch').value.trim(),k=$('devKind').value;
 $('devSearchResults').hidden=!campaign||!q;$('devCount').textContent='';
 if(!campaign||!q)return;
 const results=searchLibrary(registry,campaign.id,q,k,40);
 $('devCount').textContent=results.length?(results.length===40?'Primeros 40 resultados · concreta la búsqueda':results.length+' resultados'):'Sin coincidencias';
 for(const e of results){const row=document.createElement('article');link(row,e.label,entityLink(e.ref));text(row,e.kind,'small');host.append(row);}
}
const statRoutes={entries:['./forja-entities.html?library=notebook','notebook'],scenes:['./forja-session.html?mode=desarrollador'],characters:['./forja-entities.html?library=world','world'],creatures:['./forja-entities.html?library=world','world'],organisations:['./forja-entities.html?library=world','world'],missions:['./forja-entities.html?library=missions','missions'],historyEvents:['./forja-history.html']};
function clearAtlasImage(){atlasImageGeneration++;const img=$('devAtlasImage');img.hidden=true;img.removeAttribute('src');if(atlasImageURL){URL.revokeObjectURL(atlasImageURL);atlasImageURL=null;}}
async function renderAtlasImage(){
 clearAtlasImage();const g=atlasImageGeneration,c=campaign,scenes=c?.atlas?.scenes||[],scene=scenes.find(s=>s.id===c.atlas?.currentSceneId)||scenes[0];
 $('devAtlasScene').textContent=scene?(scene.name||'Escena actual'):'Escenas y mapas de campaña';
 if(!scene?.imageId)return;
 try{const media=await readCandidateMedia(db,scene.imageId);if(g!==atlasImageGeneration||campaign?.id!==c.id||!media?.blob||!/^image\//i.test(media.blob.type||media.index?.type||''))return;
  const url=URL.createObjectURL(media.blob),img=$('devAtlasImage');atlasImageURL=url;
  img.onload=()=>{if(g===atlasImageGeneration&&atlasImageURL===url)img.hidden=false;};
  img.onerror=()=>{if(g===atlasImageGeneration)clearAtlasImage();};img.src=url;
 }catch{/* The Atlas link remains available when a thumbnail cannot be loaded. */}
}
function render(){
 campaign=snapshot.profile.campaigns.find(c=>c.id===$('devSelect').value);if(!campaign)return;
 $('devName').textContent=campaign.campaignName||'Campaña';$('devStatus').textContent='Revisión '+snapshot.revision+' · preparación privada';
 $('devRenameName').value=campaign.campaignName||'';$('devActivate').disabled=campaign.id===snapshot.profile.activeCampaignId;
 $('devActiveLabel').textContent=campaign.id===snapshot.profile.activeCampaignId?'Campaña predeterminada':'No es la campaña predeterminada';
 const o=overview(campaign,registry),stats=$('devStats'),alerts=$('devAlerts');stats.replaceChildren();alerts.replaceChildren();
 for(const kind of ['entries','scenes','characters','creatures','organisations','missions','historyEvents']){
  const [href,library]=statRoutes[kind],panel=document.createElement('a');panel.className='dev-stat';panel.href=href;if(library)panel.dataset.library=library;if(kind==='scenes')panel.dataset.devAtlas='true';text(panel,String(o.counts[kind]||0),'strong');text(panel,KIND_LABELS[kind],'small');stats.append(panel);}
 $('devBoardCount').textContent=o.boards+' '+(o.boards===1?'tablero visual':'tableros visuales');
 $('devRuleCount').textContent=o.rules+' '+(o.rules===1?'regla':'reglas')+' de campaña';
 $('devPlanCount').textContent=o.plans+' '+(o.plans===1?'plan':'planes')+' de campaña';
 if(!o.approvals&&!o.notices&&!o.combat)text(alerts,'Sin avisos pendientes').className='dev-alert-empty';
 if(o.approvals)link(alerts,o.approvals+' aprobaciones pendientes','./forja-narrative.html');
 if(o.notices)link(alerts,o.notices+' avisos del reloj','./forja-clock.html');
 if(o.combat)link(alerts,'Combate activo','./forja-combat.html');
 $('devHistory').href='./forja-history.html?'+new URLSearchParams({campaign:campaign.id});
 $('devAtlas').href='./forja-session.html?'+new URLSearchParams({campaign:campaign.id,mode:'desarrollador'});
 syncCampaignNavigation(campaign.id,campaign.campaignName);search();renderAtlasImage();
}
function controls(){
 $('devRefresh').disabled=busy;$('devManage').inert=busy;
 $('devCreate').inert=!ready;$('devRename').inert=!snapshot;$('devUndoManage').disabled=!snapshot;
 for(const id of ['devSelect','devSearch','devKind'])$(id).disabled=busy||!snapshot;
}
async function refresh(preferred){
 db??=await openForjaDB();const old=preferred||$('devSelect').value;ready=false;snapshot=null;campaign=null;revision=await candidateRevision(db);
 if(revision===null){
  ready=true;clearAtlasImage();$('devAtlasScene').textContent='Escenas y mapas de campaña';$('devStats').replaceChildren();$('devAlerts').replaceChildren();text($('devAlerts'),'Sin campaña activa').className='dev-alert-empty';$('devBoardCount').textContent='Conexiones visuales';$('devRuleCount').textContent='Motor narrativo';$('devPlanCount').textContent='Horarios y planes';syncCampaignNavigation('');$('devSearch').value='';search();$('devManage').open=true;$('devSelect').replaceChildren();$('devName').textContent='Tu taller';
  $('devStatus').textContent='No hay campaña candidata. Importa una copia o crea una campaña vacía.';link($('devStatus'),' · Importar copia','./forja-db-lab.html');return;
 }
 snapshot=await readCandidateProfile(db);revision=snapshot.revision;registry=buildRegistry(snapshot.profile);ready=true;
 $('devSelect').replaceChildren();for(const c of snapshot.profile.campaigns)$('devSelect').add(new Option(c.campaignName||c.id,c.id));
 $('devSelect').value=snapshot.profile.campaigns.some(c=>c.id===old)?old:snapshot.profile.activeCampaignId;render();
}
async function work(fn){
 if(busy)return;busy=true;controls();
 try{await fn();}catch(e){$('devStatus').textContent='Error: '+e.message;}
 finally{busy=false;controls();}
}
const load=()=>work(()=>refresh($('devSelect').value||new URLSearchParams(location.search).get('campaign')));
function change(op){
 if(!ready||busy)return;
 return work(async()=>{const r=await manageCampaign(db,revision,op);await refresh(r.campaignId);$('devStatus').textContent='Guardado confirmado · revisión '+r.revision;});
}
$('devCreate').onsubmit=e=>{
 e.preventDefault();if(!ready||busy)return;
 if(revision===null&&!confirm('¿Iniciar una base candidata vacía? Si quieres recuperar campañas antiguas, importa primero su ZIP. La importación inicial no estará disponible en esta base después de crearla.'))return;
 const name=$('devCreateName').value;
 change({type:'create',id:crypto.randomUUID(),sceneId:crypto.randomUUID(),name});
};
$('devRename').onsubmit=e=>{e.preventDefault();if(campaign)change({type:'rename',campaignId:campaign.id,name:$('devRenameName').value});};
$('devActivate').onclick=()=>{if(campaign)change({type:'activate',campaignId:campaign.id});};
$('devUndoManage').onclick=()=>{if(!snapshot||busy||!confirm('¿Deshacer la última operación de gestión de campañas? Solo si sigue siendo la última revisión.'))return;work(async()=>{const r=await undoCampaignManagement(db,revision);await refresh(r.campaignId);$('devStatus').textContent='Deshacer confirmado · revisión '+r.revision;});};
$('devKind').add(new Option('Todas',''));for(const k of ENTITY_KINDS)$('devKind').add(new Option(KIND_LABELS[k]||k,k));
$('devSelect').onchange=render;$('devKind').onchange=search;$('devSearch').oninput=search;$('devRefresh').onclick=load;
function closeSearch(){$('devSearch').value='';$('devKind').value='';search();$('devSearch').focus();}
$('devSearchClose').onclick=closeSearch;
$('devSearch').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeSearch();}});
document.addEventListener('pointerdown',e=>{if(!$('devSearchResults').hidden&&!e.target.closest('.dev-search'))$('devSearchResults').hidden=true;});
$('devSearch').addEventListener('focus',()=>{if($('devSearch').value.trim())search();});
window.addEventListener('pagehide',clearAtlasImage);
await load();
