/* Candidate-only backup to an explicitly chosen cloud-synced folder. */
import {openForjaDB,readBoardsBackup,configureBoardsBackup,finishBoardsBackup,candidateRevision} from './forja-db.mjs';
export const CLOUD_IDLE_MS=60000;
let dbPromise,timer,running=false,started=false,channel;
const db=()=>dbPromise??=openForjaDB();
const notify=(message)=>window.dispatchEvent(new CustomEvent('forja-boards-backup',{detail:message}));
export const dueIn=(pending,now=Date.now())=>Math.max(0,(pending?.changedAt??now)+CLOUD_IDLE_MS-now);
function schedule(delay=0){clearTimeout(timer);timer=setTimeout(pump,delay);}
export function boardBackupChanged(){schedule(0);channel?.postMessage('changed');}
export async function inspectBoardsBackup(){return readBoardsBackup(await db());}
export async function chooseBoardsBackup(){
 if(!window.showDirectoryPicker)throw Error('Este navegador no permite elegir una carpeta sincronizada. Puedes descargar una copia ZIP en Datos y copias.');
 const handle=await window.showDirectoryPicker({mode:'readwrite',id:'forja-candidate-backup'});
 if(await handle.queryPermission({mode:'readwrite'})!=='granted'&&await handle.requestPermission({mode:'readwrite'})!=='granted')throw Error('Permiso de escritura no concedido');
 await configureBoardsBackup(await db(),handle);boardBackupChanged();
}
export async function disconnectBoardsBackup(){await configureBoardsBackup(await db(),null);boardBackupChanged();}
async function pump(){
 if(running){schedule(1000);return;}running=true;
 try{
  const {pending,config}=await inspectBoardsBackup();
  if(!config){notify('Nube: sin carpeta');return;}
  if(!pending){notify(config.lastAt?'Copia en carpeta actualizada':'Nube: sin cambios pendientes');return;}
  const wait=dueIn(pending);
  if(wait){notify('Nube: pendiente tras 1 min sin cambios');schedule(wait);return;}
  if(await config.handle.queryPermission({mode:'readwrite'})!=='granted'){notify('Nube: vuelve a autorizar la carpeta');return;}
  const write=async()=>{
   const fresh=await inspectBoardsBackup();if(!fresh.pending||!fresh.config||fresh.config.filename!==config.filename||dueIn(fresh.pending))return;
   const pendingRevision=fresh.pending.revision;
   notify('Nube: preparando copia…');
   const database=await db(),revision=await candidateRevision(database),{verifiedExport}=await import('./backup-zip.mjs');
   const zip=await verifiedExport(database);
   const latest=await inspectBoardsBackup();
   if(latest.pending?.revision!==pendingRevision||latest.config?.filename!==config.filename||await candidateRevision(database)!==revision)return;
   const file=await config.handle.getFileHandle(config.filename,{create:true}),writer=await file.createWritable();
   try{await writer.write(zip);await writer.close();}catch(e){try{await writer.abort();}catch{}throw e;}
   await finishBoardsBackup(database,config.filename,pendingRevision);
   notify('Copia en carpeta actualizada');
  };
  if(navigator.locks?.request)await navigator.locks.request('forja-candidate-boards-backup',write);else await write();
  schedule(1000);
 }catch(e){notify('Nube: copia pendiente ('+e.message+')');schedule(30000);}
 finally{running=false;}
}
export function startBoardsBackup(){
 if(started)return;started=true;
 if(typeof BroadcastChannel!=='undefined'){channel=new BroadcastChannel('forja-candidate-boards-backup');channel.onmessage=()=>schedule();}
 window.addEventListener('focus',()=>schedule());window.addEventListener('online',()=>schedule());
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
 schedule();
}
