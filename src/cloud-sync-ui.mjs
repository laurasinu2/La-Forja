import {chooseCloudFolder,disconnectCloud,syncNow,resolveCloudConflict,inspectCloudSync,cloudStatus,cloudHistory,downloadCloudVersion,downloadLocalCheckpoint,startCloudSync,inspectLocalCampaigns,editLocalCampaign,downloadManagementCheckpoint} from './cloud-sync.mjs?v=campaign-manage-1';
const $=id=>document.getElementById(id);
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
function text(id,message){const el=$(id);if(el)el.textContent=message;}
let busy=false,overview=null,historyRows=[],localOverview=null;
const format=t=>t?new Date(t).toLocaleString('es-ES'):'Aún no se ha guardado';
function display(status){
 if(!status)return;
 text('cloudStatus',status.message);text('drawerCloudStatus',status.message);
 for(const id of ['cloudStatus','drawerCloudStatus'])if($(id))$(id).dataset.state=status.code;
 if(status.lastAt)text('cloudLastSave',format(status.lastAt));
 if($('cloudUseRemote'))$('cloudUseRemote').dataset.attention=String(['conflict','remote'].includes(status.code));
 const overlay=$('cloudWaitOverlay');if(overlay){overlay.hidden=!status.blocking;overlay.querySelector('p').textContent=status.message;}
 document.documentElement.dataset.forjaCloudLoading=String(!!status.blocking);
 if(status.code==='saved'||status.code==='loaded'||status.code==='disconnected'||status.code==='cancelled')refreshOverview().catch(()=>{});
}
function controls(){
 const connected=!!overview?.config,supported=typeof window.showDirectoryPicker==='function';
 if($('cloudConnect')){$('cloudConnect').disabled=busy||!supported;$('cloudConnect').textContent=connected?'Cambiar carpeta':'Seleccionar carpeta de OneDrive';}
 for(const id of ['cloudSyncNow','cloudDisconnect','cloudHistory','cloudUseRemote','drawerCloudSync'])if($(id))$(id).disabled=busy||!connected;
 for(const id of ['cloudCheckpoint','cloudFirstCheckpoint'])if($(id))$(id).disabled=busy;
 if($('cloudVersionDownload'))$('cloudVersionDownload').disabled=busy||!historyRows.length;
 if($('cloudUnsupported'))$('cloudUnsupported').hidden=supported;
 if($('cloudCampaignList'))for(const b of $('cloudCampaignList').querySelectorAll('button'))b.disabled=busy;
 if($('localCheckpoint'))$('localCheckpoint').disabled=busy;
 if($('localCreate'))$('localCreate').disabled=busy||!localOverview;
}
async function refreshOverview(){
 overview=await inspectCloudSync();const c=overview.config;
 text('cloudFolder',c?.folderLabel||'Sin carpeta seleccionada');text('cloudLastSave',format(c?.lastAt));
 if($('cloudBadge')){$('cloudBadge').textContent=c?'Vinculada':'Sin vincular';$('cloudBadge').dataset.connected=String(!!c);}
 if($('drawerCloudSync'))$('drawerCloudSync').hidden=!c;
 if($('cloudCampaignList')){localOverview=await inspectLocalCampaigns();renderCampaignList();}
 controls();
}
async function run(fn){
 if(busy)return;busy=true;controls();
 try{await fn();}catch(e){if(e.name!=='AbortError')display({code:'error',message:e.message||String(e)});}
 finally{busy=false;await refreshOverview().catch(()=>{});controls();}
}
const el=(tag,content,cls)=>{const n=document.createElement(tag);if(content!=null)n.textContent=content;if(cls)n.className=cls;return n;};
function action(label,fn,cls){const b=el('button',label,cls);b.type='button';b.onclick=fn;return b;}
function name(c){return c?.campaignName||c?.name||'Campaña sin nombre';}
function renderCampaignList(){
 const host=$('cloudCampaignList');host.replaceChildren();
 if(!localOverview?.campaigns.length){host.append(el('p','No hay campañas guardadas en este navegador.','muted'));return;}
 for(const c of localOverview.campaigns){
  const row=el('article',null,'cloud-campaign-row'),copy=el('div',null,'cloud-campaign-copy');copy.append(el('strong',c.name));if(localOverview.active===c.id)copy.append(el('small','Predeterminada'));
  const actions=el('div',null,'cloud-campaign-actions');
  if(localOverview.active!==c.id)actions.append(action('Activar',()=>run(async()=>{await editLocalCampaign({type:'activate',campaignId:c.id},localOverview.revision);location.reload();})));
  actions.append(action('Renombrar',()=>{const value=prompt('Nombre de la campaña',c.name);if(value?.trim()&&value.trim()!==c.name)run(async()=>{await editLocalCampaign({type:'rename',campaignId:c.id,name:value},localOverview.revision);location.reload();});}));
  actions.append(action('Eliminar',()=>{const last=localOverview.campaigns.length===1;
   const note=last?'Se conservará un ZIP de recuperación en este navegador. La carpeta de OneDrive quedará desvinculada y no se tocará.':localOverview.connected?'Se conservará una copia local anterior. La eliminación se guardará en OneDrive en la próxima sincronización.':'Se conservará una copia local anterior.';
   if(confirm('¿Eliminar la campaña «'+c.name+'» de este navegador? '+note))run(async()=>{await editLocalCampaign({type:'delete',campaignId:c.id},localOverview.revision);location.reload();});},'cloud-danger'));
  row.append(copy,actions);host.append(row);
 }
}
export function chooseCampaigns(rows,source){
 return new Promise(resolve=>{
  const dialog=el('dialog',null,'cloud-compare-dialog');dialog.setAttribute('aria-labelledby','cloudCompareTitle');
  const head=el('header',null,'cloud-compare-head'),heading=el('h2','Comparar campañas');heading.id='cloudCompareTitle';head.append(heading,action('×',()=>dialog.close(),'cloud-close'));dialog.append(head);
  dialog.append(el('p','Elige la versión que quieres conservar de cada campaña. Las versiones anteriores se mantienen como recuperación.', 'muted'));
  const bulk=el('div',null,'cloud-compare-bulk'),list=el('div',null,'cloud-compare-list'),foot=el('footer',null,'cloud-compare-foot'),state=el('p',null,'cloud-compare-state'),selects=new Map();
  function update(){const values=[...selects.values()].map(s=>s.value);const missing=values.filter(v=>!v).length,count=values.filter(v=>v==='local'||v==='incoming').length;state.textContent=missing?'Elige la versión de '+missing+' campaña(s) compartida(s).':count?count+' campaña(s) en el resultado.':'Conserva al menos una campaña.';apply.disabled=!!missing||!count;}
  function bulkChoose(side){for(const [id,s] of selects){const row=rows.find(r=>r.id===id);s.value=row[side]?side:'omit';}update();}
  bulk.append(action('Solo este navegador',()=>bulkChoose('local')),action('Solo '+source,()=>bulkChoose('incoming')),action('Conservar las diferentes',()=>{for(const r of rows)selects.get(r.id).value=r.local&&r.incoming?'':r.local?'local':'incoming';update();}));
  for(const r of rows){
   const row=el('section',null,'cloud-compare-row'),title=el('strong',r.local?name(r.local):name(r.incoming)),versions=el('div',null,'cloud-compare-versions');
   for(const [side,label] of [['local','Este navegador'],['incoming',source]]){
    const c=r[side],card=el('div',null,'cloud-version-card');card.dataset.present=String(!!c);card.append(el('small',label),el('strong',c?name(c):'No está aquí'));
    if(c){const date=new Date(c.updatedAt||c.createdAt||'');const meta=[Number.isFinite(date.getTime())?date.toLocaleDateString('es-ES'):null,(c.atlas?.scenes?.length??0)+' escenas',(c.entries?.length??0)+' fichas'].filter(Boolean).join(' · ');card.append(el('small',meta));}versions.append(card);
   }
   const wrap=el('label','Conservar'),select=el('select');select.setAttribute('aria-label','Conservar '+title.textContent);if(r.local&&r.incoming)select.add(new Option('Selecciona una versión…',''));
   if(r.local)select.add(new Option('Versión de este navegador','local'));
   if(r.incoming)select.add(new Option('Versión de '+source,'incoming'));
   select.add(new Option('No incluir esta campaña','omit'));select.value=r.local&&r.incoming?'':r.local?'local':'incoming';select.onchange=update;selects.set(r.id,select);wrap.append(select);row.append(title,versions,wrap);list.append(row);
  }
  let answer=null;const apply=action('Aplicar selección',()=>{
   const selection=new Map([...selects].map(([id,s])=>[id,s.value]));
   const replacements=rows.filter(r=>r.local&&r.incoming).length,omitted=[...selection.values()].filter(v=>v==='omit').length;
   if((replacements||omitted)&&!confirm('¿Confirmar esta selección? Las campañas no elegidas dejarán de estar en el trabajo actual. Se conservará la copia anterior.'))return;
   answer=selection;dialog.close();
  },'f-primary');
  foot.append(state,action('Cancelar',()=>dialog.close()),apply);dialog.append(bulk,list,foot);
  dialog.addEventListener('close',()=>{dialog.remove();resolve(answer);},{once:true});document.body.append(dialog);update();dialog.showModal();
 });
}
function mount(){
 if(!document.body||document.documentElement.dataset.atlasSheet==='true')return;
 if(!$('cloudWaitOverlay')){
  const overlay=document.createElement('div');overlay.id='cloudWaitOverlay';overlay.className='cloud-wait-overlay';overlay.hidden=true;overlay.setAttribute('role','status');const card=document.createElement('div');const h=document.createElement('strong');h.textContent='Continuar trabajo desde OneDrive';card.append(h,document.createElement('p'));overlay.append(card);document.body.append(overlay);
  const css=document.createElement('link');css.rel='stylesheet';css.href='./src/cloud-sync.css?v=campaign-manage-1';document.head.append(css);
 }
 if($('cloudConnect'))$('cloudConnect').onclick=()=>run(()=>chooseCloudFolder(chooseCampaigns));
 const syncInteractive=async()=>{const result=await syncNow();if(result?.code==='conflict')await resolveCloudConflict(chooseCampaigns);};
 if($('cloudSyncNow'))$('cloudSyncNow').onclick=()=>run(syncInteractive);
 if($('drawerCloudSync'))$('drawerCloudSync').onclick=()=>run(syncInteractive);
 if($('cloudUseRemote'))$('cloudUseRemote').onclick=()=>run(()=>resolveCloudConflict(chooseCampaigns));
 if($('cloudDisconnect'))$('cloudDisconnect').onclick=()=>{if(confirm('¿Desvincular la carpeta? Las campañas de este equipo y los archivos de OneDrive permanecerán intactos.'))run(disconnectCloud);};
 if($('cloudHistory'))$('cloudHistory').onclick=()=>run(async()=>{
  historyRows=await cloudHistory();const select=$('cloudVersions');select.replaceChildren();for(const [i,row] of historyRows.entries())select.add(new Option((i===0?'Actual · ':'')+format(row.createdAt)+' · '+row.campaigns+' campañas',String(i)));
  $('cloudHistoryPanel').hidden=false;text('cloudHistoryEmpty',historyRows.length?'':'Todavía no hay versiones guardadas.');
 });
 if($('cloudVersionDownload'))$('cloudVersionDownload').onclick=()=>run(async()=>{
  const row=historyRows[Number($('cloudVersions').value)];if(!row)return;
  download(await downloadCloudVersion(row.ref),'La-Forja-'+row.createdAt.replace(/[:.]/g,'-')+'.zip');
 });
 if($('localCreate'))$('localCreate').onclick=()=>{const name=prompt('Nombre de la nueva campaña');if(name?.trim())run(async()=>{await editLocalCampaign({type:'create',id:crypto.randomUUID(),sceneId:crypto.randomUUID(),name},localOverview.revision);location.reload();});};
 if($('localCheckpoint'))$('localCheckpoint').onclick=()=>run(async()=>download(await downloadManagementCheckpoint(),'La-Forja-antes-de-gestionar.zip'));
 if($('cloudCheckpoint'))$('cloudCheckpoint').onclick=()=>run(async()=>download(await downloadLocalCheckpoint(),'La-Forja-copia-anterior.zip'));
 if($('cloudFirstCheckpoint'))$('cloudFirstCheckpoint').onclick=()=>run(async()=>download(await downloadLocalCheckpoint(true),'La-Forja-antes-de-vincular.zip'));
 window.addEventListener('forja-cloud-sync',e=>display(e.detail));
 refreshOverview().then(()=>{if(cloudStatus())display(cloudStatus());}).catch(e=>display({code:'error',message:e.message}));
 startCloudSync();
}
export function startCloudUI(){
 if(document.documentElement.dataset.forjaLocked==='true')window.addEventListener('forja-dm-ready',mount,{once:true});else mount();
}
