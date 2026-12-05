import {validateLibrary,planLibraryMerge,libraryArchive,readLibraryArchive} from './dungeon-library-model.mjs';
const LEGACY='forja-object-image-library',CANDIDATE='forja-object-image-library-candidate-v1',STORE='assets';
function open(name,create){
 return new Promise((ok,no)=>{
  const req=indexedDB.open(name,1);
  req.onupgradeneeded=()=>{if(!create){req.transaction.abort();return;}const db=req.result;if(!db.objectStoreNames.contains(STORE)){const s=db.createObjectStore(STORE,{keyPath:'id'});s.createIndex('objectType','objectType');s.createIndex('updatedAt','updatedAt');}};
  req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error||Error('Cannot open library'));req.onblocked=()=>no(Error('Close other library windows'));
 });
}
const request=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
const complete=tx=>new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error||Error('Transaction aborted'));tx.onerror=()=>no(tx.error);});
async function read(db){const tx=db.transaction(STORE,'readonly'),end=complete(tx);end.catch(()=>{});const records=await request(tx.objectStore(STORE).getAll());await end;return validateLibrary(records);}
async function validatePng(records){
 for(const r of records){
  const bytes=Uint8Array.from(atob(r.dataUrl.slice(22)),c=>c.charCodeAt(0));
  if(bytes.length<24||![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))throw Error('PNG inválido: '+r.id);
  const view=new DataView(bytes.buffer),w=view.getUint32(16),h=view.getUint32(20);
  if(w<=0||h<=0||w*h>100000000)throw Error('PNG demasiado grande: '+r.id);
  const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));bitmap.close();
 }
}
export async function mergeObjectLibrary(records){
 validateLibrary(records);await validatePng(records);
 const db=await open(CANDIDATE,true);
 try{
  const tx=db.transaction(STORE,'readwrite'),end=complete(tx);end.catch(()=>{});
  try{const store=tx.objectStore(STORE),old=await request(store.getAll()),plan=planLibraryMerge(old,records);for(const r of plan.added)store.add(r);await end;return {added:plan.added.length,skipped:plan.skipped,total:old.length+plan.added.length};}
  catch(e){try{tx.abort();}catch{}await end.catch(()=>{});throw e;}
 }finally{db.close();}
}
export async function migrateObjectLibrary(){
 if(typeof indexedDB.databases!=='function')throw Error('Este navegador no permite comprobar la biblioteca original. Usa una copia JSON en un navegador compatible.');
 if(!(await indexedDB.databases()).some(d=>d.name===LEGACY))return {added:0,skipped:0,noSource:true};
 const db=await open(LEGACY,false);let records;
 try{records=await read(db);}finally{db.close();}
 return mergeObjectLibrary(records);
}
export async function exportObjectLibrary(){
 const db=await open(CANDIDATE,true);try{const records=await read(db);await validatePng(records);return new Blob([JSON.stringify(libraryArchive(records))],{type:'application/json'});}finally{db.close();}
}
export async function importObjectLibrary(file){
 if(!(file instanceof Blob)||file.size>300*1024*1024)throw Error('Archivo JSON demasiado grande');
 return mergeObjectLibrary(readLibraryArchive(JSON.parse(await file.text())));
}
