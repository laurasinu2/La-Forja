/* Separate, additive archive for auxiliary dungeon object images. */
const check=(v,m)=>{if(!v)throw Error(m);};
export function validateLibrary(records){
 check(Array.isArray(records)&&records.length<=5000,'Invalid library size');
 const ids=new Set();let total=0;
 for(const r of records){
  check(r&&typeof r.id==='string'&&r.id.length>0&&r.id.length<=512&&!ids.has(r.id),'Duplicate or invalid asset ID');ids.add(r.id);
  check(typeof r.objectType==='string'&&/^[a-z][a-z-]{0,60}$/.test(r.objectType)&&typeof r.name==='string'&&r.name.length<=500,'Invalid asset metadata');
  check(r.mime==='image/png'&&typeof r.dataUrl==='string'&&r.dataUrl.startsWith('data:image/png;base64,')&&r.dataUrl.length<=40*1024*1024&&/^[A-Za-z0-9+/]+={0,2}$/.test(r.dataUrl.slice(22))&&r.dataUrl.slice(22).length%4===0,'Invalid PNG data URL');
  check([r.width,r.height,r.aspect].every(n=>Number.isFinite(n)&&n>0)&&r.width<=100000&&r.height<=100000&&Number.isFinite(r.createdAt)&&Number.isFinite(r.updatedAt),'Invalid asset dimensions or dates');
  total+=r.dataUrl.length;check(total<=256*1024*1024,'Library exceeds archive size limit');
 }
 return records;
}
export function planLibraryMerge(existing,incoming){
 validateLibrary(existing);validateLibrary(incoming);
 const map=new Map(existing.map(r=>[r.id,r])),added=[];let skipped=0;
 for(const r of incoming){
  const old=map.get(r.id);
  if(old){check(old.objectType===r.objectType&&old.dataUrl===r.dataUrl,'Asset ID collision: '+r.id);skipped++;continue;}
  added.push(structuredClone(r));map.set(r.id,r);
 }
 validateLibrary([...map.values()]);return {added,skipped};
}
export function libraryArchive(records){return {format:'forja-dungeon-object-library',version:1,records:validateLibrary(records)};}
export function readLibraryArchive(data){check(data?.format==='forja-dungeon-object-library'&&data.version===1,'Unknown library archive');return validateLibrary(data.records);}
