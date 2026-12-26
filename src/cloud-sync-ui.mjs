import {chooseCloudFolder,disconnectCloud,syncNow,useCloudVersion,inspectCloudSync,cloudStatus,cloudHistory,downloadCloudVersion,downloadLocalCheckpoint,startCloudSync} from './cloud-sync.mjs?v=1';
const $=id=>document.getElementById(id);
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
function text(id,message){const el=$(id);if(el)el.textContent=message;}
let busy=false,overview=null,historyRows=[];
const format=t=>t?new Date(t).toLocaleString('es-ES'):'Aún no se ha guardado';
function display(status){
 if(!status)return;
 text('cloudStatus',status.message);text('drawerCloudStatus',status.message);
 for(const id of ['cloudStatus','drawerCloudStatus'])if($(id))$(id).dataset.state=status.code;
 if(status.lastAt)text('cloudLastSave',format(status.lastAt));
 if($('cloudUseRemote'))$('cloudUseRemote').hidden=!['conflict','remote'].includes(status.code);
 const overlay=$('cloudWaitOverlay');if(overlay){overlay.hidden=!status.blocking;overlay.querySelector('p').textContent=status.message;}
 document.documentElement.dataset.forjaCloudLoading=String(!!status.blocking);
 if(status.code==='saved'||status.code==='loaded'||status.code==='disconnected')refreshOverview().catch(()=>{});
}
function controls(){
 const connected=!!overview?.config,supported=typeof window.showDirectoryPicker==='function';
 if($('cloudConnect')){$('cloudConnect').disabled=busy||!supported;$('cloudConnect').textContent=connected?'Cambiar carpeta':'Seleccionar carpeta de OneDrive';}
 for(const id of ['cloudSyncNow','cloudDisconnect','cloudHistory','cloudUseRemote','drawerCloudSync'])if($(id))$(id).disabled=busy||!connected;
 for(const id of ['cloudCheckpoint','cloudFirstCheckpoint'])if($(id))$(id).disabled=busy;
 if($('cloudVersionDownload'))$('cloudVersionDownload').disabled=busy||!historyRows.length;
 if($('cloudUnsupported'))$('cloudUnsupported').hidden=supported;
}
async function refreshOverview(){
 overview=await inspectCloudSync();const c=overview.config;
 text('cloudFolder',c?.folderLabel||'Sin carpeta seleccionada');text('cloudLastSave',format(c?.lastAt));
 if($('cloudBadge')){$('cloudBadge').textContent=c?'Vinculada':'Sin vincular';$('cloudBadge').dataset.connected=String(!!c);}
 if($('drawerCloudSync'))$('drawerCloudSync').hidden=!c;
 controls();
}
async function run(fn){
 if(busy)return;busy=true;controls();
 try{await fn();}catch(e){if(e.name!=='AbortError')display({code:'error',message:e.message||String(e)});}
 finally{busy=false;await refreshOverview().catch(()=>{});controls();}
}
function mount(){
 if(!document.body||document.documentElement.dataset.atlasSheet==='true')return;
 if(!$('cloudWaitOverlay')){
  const overlay=document.createElement('div');overlay.id='cloudWaitOverlay';overlay.className='cloud-wait-overlay';overlay.hidden=true;overlay.setAttribute('role','status');const card=document.createElement('div');const h=document.createElement('strong');h.textContent='Continuar trabajo desde OneDrive';card.append(h,document.createElement('p'));overlay.append(card);document.body.append(overlay);
  const css=document.createElement('link');css.rel='stylesheet';css.href='./src/cloud-sync.css?v=1';document.head.append(css);
 }
 if($('cloudConnect'))$('cloudConnect').onclick=()=>run(chooseCloudFolder);
 if($('cloudSyncNow'))$('cloudSyncNow').onclick=()=>run(syncNow);
 if($('drawerCloudSync'))$('drawerCloudSync').onclick=()=>run(syncNow);
 if($('cloudUseRemote'))$('cloudUseRemote').onclick=()=>run(useCloudVersion);
 if($('cloudDisconnect'))$('cloudDisconnect').onclick=()=>{if(confirm('¿Desvincular la carpeta? Las campañas de este equipo y los archivos de OneDrive permanecerán intactos.'))run(disconnectCloud);};
 if($('cloudHistory'))$('cloudHistory').onclick=()=>run(async()=>{
  historyRows=await cloudHistory();const select=$('cloudVersions');select.replaceChildren();for(const [i,row] of historyRows.entries())select.add(new Option((i===0?'Actual · ':'')+format(row.createdAt)+' · '+row.campaigns+' campañas',String(i)));
  $('cloudHistoryPanel').hidden=false;text('cloudHistoryEmpty',historyRows.length?'':'Todavía no hay versiones guardadas.');
 });
 if($('cloudVersionDownload'))$('cloudVersionDownload').onclick=()=>run(async()=>{
  const row=historyRows[Number($('cloudVersions').value)];if(!row)return;
  download(await downloadCloudVersion(row.ref),'La-Forja-'+row.createdAt.replace(/[:.]/g,'-')+'.zip');
 });
 if($('cloudCheckpoint'))$('cloudCheckpoint').onclick=()=>run(async()=>download(await downloadLocalCheckpoint(),'La-Forja-copia-anterior.zip'));
 if($('cloudFirstCheckpoint'))$('cloudFirstCheckpoint').onclick=()=>run(async()=>download(await downloadLocalCheckpoint(true),'La-Forja-antes-de-vincular.zip'));
 window.addEventListener('forja-cloud-sync',e=>display(e.detail));
 refreshOverview().then(()=>{if(cloudStatus())display(cloudStatus());}).catch(e=>display({code:'error',message:e.message}));
 startCloudSync();
}
export function startCloudUI(){
 if(document.documentElement.dataset.forjaLocked==='true')window.addEventListener('forja-dm-ready',mount,{once:true});else mount();
}
