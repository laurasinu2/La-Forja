import {openForjaDB,readCandidate,readCandidateProfile,readCloudSyncState,writeCloudSyncConfig,applyCloudSnapshot,readCloudCheckpoint,hashBlob,imageRefs} from './forja-db.mjs';
import {CLOUD_VERSION,CLOUD_FOLDER,CLOUD_POINTER,CLOUD_SNAPSHOTS,CLOUD_MEDIA,check,sameRef,validatePointer,validateSnapshot,localStateFor,chooseSyncAction,snapshotMedia} from './cloud-sync-model.mjs';
const AUTOSAVE_MS=30000,POLL_MS=10000;
let dbPromise,queue=Promise.resolve(),started=false,autoRunning=false,lastStatus=null,interval;
const database=()=>dbPromise??=openForjaDB();
const notify=(code,message,extra={})=>{lastStatus={code,message,...extra};if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('forja-cloud-sync',{detail:lastStatus}));return lastStatus;};
export const cloudStatus=()=>lastStatus;
const jsonBlob=x=>new Blob([JSON.stringify(x)],{type:'application/json'});
const hashState=state=>hashBlob(jsonBlob(state));
const time=()=>new Date().toISOString();
const isMissing=e=>e?.name==='NotFoundError';
async function optionalFile(dir,name){try{return await dir.getFileHandle(name);}catch(e){if(isMissing(e))return null;throw e;}}
async function jsonFile(dir,name,limit=128*1024*1024){
 const handle=await optionalFile(dir,name);if(!handle)return null;const file=await handle.getFile();check(file.size>0&&file.size<=limit,'Archivo incompleto o demasiado grande: '+name);
 try{return {data:JSON.parse(await file.text()),file};}catch{throw Error('OneDrive aún no ha entregado un archivo válido: '+name);}
}
async function writeFile(dir,name,blob){
 const file=await dir.getFileHandle(name,{create:true}),writer=await file.createWritable();
 try{await writer.write(blob);await writer.close();}catch(e){try{await writer.abort();}catch{}throw e;}
 const written=await file.getFile();check(written.size===blob.size,'Copia incompleta: '+name);
}
async function pointer(dir){const p=await jsonFile(dir,CLOUD_POINTER,16*1024);return p?validatePointer(p.data):null;}
async function readSnapshot(dir,remote,ref=remote.head){
 const versions=await dir.getDirectoryHandle(CLOUD_SNAPSHOTS),doc=await jsonFile(versions,ref.id+'.json');
 check(doc,'La versión todavía no está disponible en OneDrive. Espera a que termine la sincronización.');
 check(await hashBlob(doc.file)===ref.sha256,'La versión recibida está incompleta o dañada.');
 return validateSnapshot(doc.data,ref,remote.workspaceId);
}
async function descends(dir,remote,base){
 if(!base)return true;
 let ref=remote.head;
 for(let i=0;ref&&i<500;i++){
  if(sameRef(ref,base))return true;
  const snapshot=await readSnapshot(dir,remote,ref);ref=snapshot.parent;
 }
 return false;
}
async function hasVersions(dir){
 try{const versions=await dir.getDirectoryHandle(CLOUD_SNAPSHOTS);for await(const _ of versions.keys())return true;return false;}
 catch(e){if(isMissing(e))return false;throw e;}
}
async function assertPermission(handle,interactive=false){
 check(handle,'Selecciona una carpeta primero.');
 let result=await handle.queryPermission({mode:'readwrite'});
 if(result!=='granted'&&interactive)result=await handle.requestPermission({mode:'readwrite'});
 check(result==='granted','Vuelve a autorizar la carpeta de OneDrive desde Datos y copias.');
}
async function localContext(db,config,revision){
 const ids=config?.campaignIds??(revision===null?[]:(await readCandidateProfile(db)).profile.campaigns.map(c=>c.id));
 const state=localStateFor(localStorage,ids);return {state,hash:await hashState(state)};
}
function serialized(fn){
 const go=()=>globalThis.navigator?.locks?.request?navigator.locks.request('forja-cloud-workspace',fn):fn();
 const result=queue.then(go,go);queue=result.catch(()=>{});return result;
}
async function ensureMedia(dir,source,descriptor){
 const name=descriptor.sha256+'.bin',old=await optionalFile(dir,name);
 if(old&&(await old.getFile()).size===descriptor.size)return false;
 check(await hashBlob(source.blob)===descriptor.sha256,'Imagen local dañada: '+source.id);
 await writeFile(dir,name,source.blob);return true;
}
async function collectMedia(db,dir,snapshot,revision){
 if(!snapshot.media.length){check(!imageRefs(snapshot.profile).size,'Faltan imágenes vinculadas');return [];}
 const local=revision===null?[]:(await readCandidate(db)).media;
 const cached=new Map(local.map(m=>[m.sha256,m.blob])),folder=await dir.getDirectoryHandle(CLOUD_MEDIA),result=[],got=new Map();
 for(const item of snapshot.media){
  let blob=got.get(item.sha256)||cached.get(item.sha256);
  if(!blob||blob.size!==item.size){
   const f=await optionalFile(folder,item.sha256+'.bin');check(f,'Falta una imagen de OneDrive. Espera a que termine de sincronizar.');
   blob=await f.getFile();check(blob.size===item.size&&await hashBlob(blob)===item.sha256,'Imagen de OneDrive incompleta o dañada: '+item.index.name);
  }else if(!got.has(item.sha256))check(await hashBlob(blob)===item.sha256,'Imagen de la copia local dañada.');
  got.set(item.sha256,blob);result.push({...item,blob:blob.slice(0,blob.size,item.type)});
 }
 const ids=new Set(result.map(m=>m.id));for(const id of imageRefs(snapshot.profile))check(ids.has(id),'Falta una imagen vinculada: '+id);
 return result;
}
function replaceLocalState(snapshot){
 const ids=snapshot.profile.campaigns.map(c=>c.id),before=localStateFor(localStorage,ids);
 const set=state=>{for(const id of ids)for(const prefix of ['forja.atlas.developerScene:','forja-oracle-drafts-v1:']){const k=prefix+id;if(Object.hasOwn(state,k))localStorage.setItem(k,state[k]);else localStorage.removeItem(k);}};
 try{set(snapshot.localState);}catch(e){try{set(before);}catch{}throw Error('No hay espacio para restaurar los borradores locales. No se ha reemplazado la campaña.');}
 return ()=>set(before);
}
async function downloadRemote(db,config,remote,revision,expectedLocalHash,{firstJoin=false}={}){
 const dir=config.handle;notify('loading','Comprobando la versión y sus imágenes de OneDrive…',{blocking:true});
 if(config.baseHead&&!await descends(dir,remote,config.baseHead))throw Error('La versión de OneDrive es anterior o pertenece a otra rama. Espera a que OneDrive termine; no se ha sobrescrito nada.');
 const snapshot=await readSnapshot(dir,remote),media=await collectMedia(db,dir,snapshot,revision);
 const current=await readCloudSyncState(db);
 check(current.revision===revision,'Hubo cambios locales durante la descarga. No se ha reemplazado nada.');
 check(sameRef((await pointer(dir))?.head,remote.head),'OneDrive cambió durante la descarga. Vuelve a intentarlo.');
 const former=await localContext(db,firstJoin?null:config,revision);
 check(former.hash===expectedLocalHash,'Hubo cambios en los borradores durante la descarga. No se ha reemplazado nada.');
 const nextConfig={...config,workspaceId:remote.workspaceId,baseHead:remote.head,baseLocalHash:await hashState(snapshot.localState),campaignIds:snapshot.profile.campaigns.map(c=>c.id),lastAt:Date.now(),pending:null};
 const rollback=replaceLocalState(snapshot);
 try{await applyCloudSnapshot(db,revision,snapshot,media,nextConfig,former.state,firstJoin);}
 catch(e){try{rollback();}catch{}throw e;}
 notify('loaded','Versión de OneDrive cargada. Abriendo el trabajo…',{lastAt:nextConfig.lastAt,blocking:true});
 if(typeof location!=='undefined')location.reload();
 return true;
}
async function finishPending(db,config,remote){
 const p=config.pending;check(p&&sameRef(remote.head,p.head),'Publicación no confirmada');
 const next={...config,baseHead:p.head,baseRevision:p.revision,baseLocalHash:p.localHash,campaignIds:p.campaignIds,lastAt:Date.now(),pending:null};
 await writeCloudSyncConfig(db,next);return next;
}
async function publish(db,config,remote){
 const dir=config.handle,snapshot=await readCandidate(db),campaignIds=snapshot.profile.campaigns.map(c=>c.id),localState=localStateFor(localStorage,campaignIds),localHash=await hashState(localState);
 const descriptors=snapshotMedia(snapshot.media),id=crypto.randomUUID(),parent=remote?.head??null;
 const doc={version:CLOUD_VERSION,id,workspaceId:config.workspaceId,parent,createdAt:time(),profile:snapshot.profile,media:descriptors,localState};
 const blob=jsonBlob(doc),head={id,sha256:await hashBlob(blob)};validateSnapshot(doc,head,config.workspaceId);
 const versions=await dir.getDirectoryHandle(CLOUD_SNAPSHOTS,{create:true}),folder=await dir.getDirectoryHandle(CLOUD_MEDIA,{create:true});
 notify('saving','Guardando cambios en la carpeta de OneDrive…',{progress:0,total:descriptors.length});
 let copied=0;const byId=new Map(snapshot.media.map(m=>[m.id,m]));
 for(const [i,d] of descriptors.entries()){
  if(await ensureMedia(folder,byId.get(d.id),d))copied++;
  if(i%20===0)notify('saving','Comprobando imágenes · '+(i+1)+' de '+descriptors.length,{progress:i+1,total:descriptors.length});
 }
 await writeFile(versions,id+'.json',blob);
 const latest=await pointer(dir);
 check(sameRef(latest?.head,parent)&&(!latest||latest.workspaceId===config.workspaceId),'OneDrive cambió mientras guardabas. No se ha publicado una versión que lo sobrescriba.');
 // Store the in-flight publication locally before updating the pointer. A reload
 // after publishing can acknowledge it without treating one's own save as a conflict.
 const pending={head,revision:snapshot.revision,localHash,campaignIds};
 const staged={...config,pending};await writeCloudSyncConfig(db,staged);
 await writeFile(dir,CLOUD_POINTER,jsonBlob({version:CLOUD_VERSION,workspaceId:config.workspaceId,head}));
 const confirmed=await pointer(dir);check(confirmed&&sameRef(confirmed.head,head),'No se pudo confirmar la publicación.');
 const saved=await finishPending(db,staged,confirmed);
 notify('saved','Guardado en la carpeta · '+copied+' imágenes nuevas. Espera la confirmación de OneDrive antes de cambiar de equipo.',{lastAt:saved.lastAt});
 return saved;
}
async function runSync({manual=false,startup=false}={}){
 const db=await database();let {revision,config}=await readCloudSyncState(db);
 if(!config)return notify('disconnected','Sin carpeta vinculada.');
 try{await assertPermission(config.handle);}catch(e){return notify('permission',e.message,{folder:config.folderLabel,lastAt:config.lastAt});}
 const ctx=await localContext(db,config,revision);let remote=await pointer(config.handle),action=chooseSyncAction({revision,localHash:ctx.hash,config,remote});
 if(action==='finish-pending'){config=await finishPending(db,config,remote);action=chooseSyncAction({revision,localHash:ctx.hash,config,remote});}
 if(action==='wrong-workspace'||action==='missing-remote')return notify('conflict','La carpeta no coincide o OneDrive todavía no ha entregado el índice. No se sobrescribirá nada.',{folder:config.folderLabel});
 if(action==='conflict')return notify('conflict','Hay cambios locales y una versión distinta en OneDrive. No se ha sobrescrito nada. Conserva una copia local y revisa la carpeta.',{folder:config.folderLabel});
 if(action==='pull'){
  if(!startup&&!manual)return notify('remote','Hay una versión nueva en OneDrive. Pulsa Sincronizar ahora para abrirla.',{lastAt:config.lastAt,folder:config.folderLabel});
  return downloadRemote(db,config,remote,revision,ctx.hash);
 }
 if(action==='empty')return notify('empty','Carpeta vinculada. Crea o importa una campaña para sincronizarla.',{folder:config.folderLabel});
 if(action==='clean')return notify('saved','Sin cambios pendientes en la carpeta. Comprueba el icono de OneDrive.',{lastAt:config.lastAt,folder:config.folderLabel});
 if(!manual&&config.lastAt&&Date.now()-config.lastAt<AUTOSAVE_MS)return notify('pending','Cambios locales pendientes de guardar en OneDrive.',{lastAt:config.lastAt,folder:config.folderLabel});
 return publish(db,config,remote);
}
async function safely(options){
 try{return await runSync(options);}catch(e){return notify('error',e?.message||String(e));}
}
export async function inspectCloudSync(){return readCloudSyncState(await database());}
export async function syncNow(){
 const {config}=await inspectCloudSync();if(config)try{await assertPermission(config.handle,true);}catch(e){return notify('permission',e.message);}
 return serialized(()=>safely({manual:true}));
}
export async function chooseCloudFolder(){
 check(typeof window.showDirectoryPicker==='function','Usa Chrome o Edge en ordenador, o descarga una copia ZIP.');
 const root=await window.showDirectoryPicker({mode:'readwrite',id:'forja-sync-folder'});
 await assertPermission(root,true);
 const dir=root.name===CLOUD_FOLDER?root:await root.getDirectoryHandle(CLOUD_FOLDER,{create:true});
 return serialized(async()=>{
  const db=await database(),{revision,config:old}=await readCloudSyncState(db),remote=await pointer(dir);
  const label=root.name===CLOUD_FOLDER?root.name:root.name+'/'+CLOUD_FOLDER;
  if(old&&old.handle?.isSameEntry&&await old.handle.isSameEntry(dir)){await writeCloudSyncConfig(db,{...old,handle:dir,folderLabel:label});return safely({manual:true});}
  const ctx=await localContext(db,null,revision);
  if(remote){
   if(revision!==null&&!confirm('Esta carpeta contiene otro estado guardado. ¿Abrirlo en este navegador? La instalación local anterior quedará archivada; la campaña de OneDrive no se sobrescribirá.'))return notify('disconnected','No se cambió la carpeta.');
   const config={handle:dir,folderLabel:label,workspaceId:remote.workspaceId,baseHead:null,baseRevision:revision,baseLocalHash:ctx.hash,lastAt:null,pending:null};
   return downloadRemote(db,config,remote,revision,ctx.hash,{firstJoin:true});
  }
  check(!await hasVersions(dir),'Hay versiones en esta carpeta pero falta el índice. Espera a OneDrive o elige una carpeta nueva.');
  if(old&&!confirm('¿Cambiar la carpeta de sincronización? La carpeta anterior permanecerá intacta.'))return;
  if(revision!==null&&!confirm('Esta carpeta aún no contiene un trabajo compartido. ¿Crear uno con los datos de este navegador? Si ya lo creaste en otro ordenador, cancela y espera a que OneDrive termine de sincronizar.'))return notify('disconnected','No se cambió la carpeta.');
  const config={handle:dir,folderLabel:label,workspaceId:crypto.randomUUID(),baseHead:null,baseRevision:null,baseLocalHash:await hashState({}),lastAt:null,pending:null,campaignIds:revision===null?[]:(await readCandidateProfile(db)).profile.campaigns.map(c=>c.id)};
  await writeCloudSyncConfig(db,config);return safely({manual:true});
 });
}
export async function useCloudVersion(){
 const {config}=await inspectCloudSync();check(config,'No hay carpeta vinculada.');await assertPermission(config.handle,true);
 if(!confirm('¿Abrir la versión actual de OneDrive y sustituir el trabajo de este navegador? Se conservará una copia local anterior. No se modificarán los archivos de OneDrive.'))return;
 return serialized(async()=>{
  const db=await database(),{revision,config:current}=await readCloudSyncState(db),remote=await pointer(current.handle);
  check(remote&&remote.workspaceId===current.workspaceId,'No hay una versión válida en esta carpeta.');
  const ctx=await localContext(db,null,revision);
  return downloadRemote(db,{...current,baseHead:null},remote,revision,ctx.hash,{firstJoin:true});
 });
}
export async function disconnectCloud(){return serialized(async()=>{await writeCloudSyncConfig(await database(),null);return notify('disconnected','Carpeta desvinculada. No se ha borrado ningún archivo.');});}
export async function cloudHistory(limit=15){
 return serialized(async()=>{
  const {config}=await inspectCloudSync();check(config,'No hay carpeta vinculada.');await assertPermission(config.handle);
  const remote=await pointer(config.handle);if(!remote)return [];check(remote.workspaceId===config.workspaceId,'Carpeta distinta');
  const results=[];let ref=remote.head;
  for(let i=0;ref&&i<limit;i++){const d=await readSnapshot(config.handle,remote,ref);results.push({ref,createdAt:d.createdAt,campaigns:d.profile.campaigns.length,media:d.media.length});ref=d.parent;}
  return results;
 });
}
export async function downloadCloudVersion(ref){
 return serialized(async()=>{
  const db=await database(),{config,revision}=await readCloudSyncState(db);check(config,'No hay carpeta vinculada.');
  const remote=await pointer(config.handle);check(remote&&remote.workspaceId===config.workspaceId,'Carpeta distinta');
  const snapshot=await readSnapshot(config.handle,remote,ref),media=await collectMedia(db,config.handle,snapshot,revision);
  const {exportSnapshot}=await import('./backup-zip.mjs');return exportSnapshot({profile:snapshot.profile,media});
 });
}
export async function downloadLocalCheckpoint(first=false){
 const saved=await readCloudCheckpoint(await database(),first);check(saved,'No hay copia local anterior.');
 const {exportSnapshot}=await import('./backup-zip.mjs');return exportSnapshot(saved);
}
export function startCloudSync(){
 if(started)return;started=true;let first=true;
 const tick=async()=>{
  if(autoRunning||document.documentElement.dataset.forjaLocked==='true'||document.hidden)return;
  autoRunning=true;const startup=first;first=false;try{await serialized(()=>safely({startup}));}finally{autoRunning=false;}
 };
 tick(true);interval=setInterval(()=>tick(false),POLL_MS);
 window.addEventListener('focus',()=>tick(false));window.addEventListener('online',()=>tick(false));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick(false);});
 window.addEventListener('pagehide',()=>clearInterval(interval),{once:true});
}

export const cloudFolderIO=Object.freeze({pointer,readSnapshot,writeFile,ensureMedia,descends});
