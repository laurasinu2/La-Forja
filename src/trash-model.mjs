/* Conservative reversible removal. No cascading deletion or media disposal. */
export const TRASH_KINDS=Object.freeze(['entries','characters','creatures','creatureCategories','organisations','scenes','markers','markerSheets','missions','milestones','chapters','historyEvents','organisation.members','organisation.hierarchyLevels','organisation.objects']);
const check=(v,m)=>{if(!v)throw Error(m);};
const FORMAT='forja-ficha-trash-v1';
function childKind(kind){return kind==='markers'||kind==='milestones'||kind.startsWith('organisation.');}
function collection(c,kind,owner=''){
 if(childKind(kind)){
  if(!owner)return undefined;
  if(kind==='markers')return c.atlas?.scenes?.find(s=>s.id===owner)?.markers;
  if(kind==='milestones')return c.diary?.missions?.find(m=>m.id===owner)?.milestones;
  return c.world?.organisations?.find(o=>o.id===owner)?.[kind.split('.')[1]];
 }
 if(owner)return undefined;
 if(kind==='entries')return c.entries;
 if(['scenes','markerSheets'].includes(kind))return c.atlas?.[kind];
 if(kind==='missions')return c.diary?.missions;
 if(kind==='chapters')return c.history?.chapters;
 if(kind==='historyEvents')return c.history?.events;
 return c.world?.[kind];
}
export function restorableTrash(t){return t?.format===FORMAT&&TRASH_KINDS.includes(t.entityKind)&&typeof t.id==='string'&&typeof t.record?.id==='string'&&Number.isSafeInteger(t.position)&&t.position>=0&&(childKind(t.entityKind)?typeof t.owner==='string'&&!!t.owner:!t.owner);}
// Locate the nearest editable live record for each conservative match.
 // The source is only a navigation hint, never permission to erase a field.
function referenceSources(c){
 const sources=new WeakMap(),refs=new Map();
 function add(kind,list,owner=''){
  if(!Array.isArray(list))return;
  for(const record of list){
   if(!record||typeof record!=='object'||typeof record.id!=='string'||!record.id)continue;
   const ref={campaignId:c.id,kind,owner,id:record.id};
   sources.set(record,ref);refs.set(JSON.stringify([kind,owner,record.id]),ref);
   if(kind==='scenes')add('markers',record.markers,record.id);
   if(kind==='missions')add('milestones',record.milestones,record.id);
   if(kind==='organisations')for(const field of ['members','hierarchyLevels','objects'])add('organisation.'+field,record[field],record.id);
  }
 }
 for(const kind of TRASH_KINDS)if(!childKind(kind))add(kind,collection(c,kind));
 add('players',c.players);add('calendarEvents',c.calendarEvents);
 const doc=c.forjaEntities;
 for(const [field,endpoint] of [['relations','from'],['appearances','entity'],['details','entity']]){
  if(!Array.isArray(doc?.[field]))continue;
  for(const record of doc[field]){
   const ref=record?.[endpoint];
   if(!ref||ref.campaignId!==c.id)continue;
   const source=refs.get(JSON.stringify([ref.kind,ref.owner||'',ref.id]));
   if(source)sources.set(record,source);
  }
 }
 return sources;
}
export function trashReferenceReport(c,kind,id,owner=''){
 check(TRASH_KINDS.includes(kind)&&typeof id==='string'&&id,'Invalid target');
 const list=collection(c,kind,owner);check(Array.isArray(list),'Missing collection');
 const target=list.find(x=>x.id===id);check(target,'Unknown ficha');
 const found=new Map(),ids=new Set([id]),nested=[target],visited=new Set(),sources=referenceSources(c);
 while(nested.length){const v=nested.pop();if(!v||typeof v!=='object'||visited.has(v))continue;visited.add(v);if(typeof v.id==='string'&&v.id)ids.add(v.id);for(const x of Object.values(v))if(x&&typeof x==='object')nested.push(x);}
 const longIds=[...ids].filter(k=>k.length>=12);
 // Unknown reference-bearing fields are deliberately scanned too. For short IDs,
 // recognize exact values and common compound key delimiters, not word fragments.
 const matches=v=>ids.has(v)||longIds.some(k=>v.includes(k))||v.split(/[:\s"'\[\]{},/|]/).some(k=>ids.has(k));
 const seen=new Set(),stack=[{v:c,p:'campaña',source:null}];
 const note=(path,source)=>{if(!found.has(path))found.set(path,{path,source:source?{...source}:null});};
 while(stack.length){
  const {v,p,source:parentSource}=stack.pop();
  if(v===target)continue;
  if(typeof v==='string'){if(matches(v))note(p,parentSource);continue;}
  if(!v||typeof v!=='object'||seen.has(v))continue;seen.add(v);
  const source=sources.get(v)||parentSource;
  for(const [k,item] of Object.entries(v)){
   const path=Array.isArray(v)?p+'['+k+']':p+'.'+k;
   if(!Array.isArray(v)&&matches(k))note(path,source);
   stack.push({v:item,p:path,source});
  }
 }
 return [...found.keys()].sort().map(path=>found.get(path));
}
export function trashReferencePaths(c,kind,id,owner=''){
 return trashReferenceReport(c,kind,id,owner).map(item=>item.path);
}
export function planTrash(campaign,op,now){
 const c=structuredClone(campaign);
 check(typeof now==='string'&&op&&['archive','restore'].includes(op.action),'Invalid trash operation');
 check(c.trash===undefined||Array.isArray(c.trash),'Invalid existing trash');
 c.trash??=[];
 if(op.action==='archive'){
  check(TRASH_KINDS.includes(op.kind)&&typeof op.id==='string'&&op.id&&typeof op.trashId==='string'&&op.trashId&&!c.trash.some(t=>t.id===op.trashId),'Invalid archive');
  const owner=op.owner||'',list=collection(c,op.kind,owner);check(Array.isArray(list),'Missing collection');
  const index=list.findIndex(r=>r.id===op.id);check(index>=0,'Unknown ficha');
  const record=list[index];
  const blockers=trashReferencePaths(c,op.kind,op.id,owner);
  check(!blockers.length,'Ficha referenciada: '+blockers.slice(0,8).join('; ')+(blockers.length>8?' (y '+(blockers.length-8)+' más)':''));
  const entry={id:op.trashId,kind:op.kind,label:String(record.name||record.title||record.id),deletedAt:now,format:FORMAT,entityKind:op.kind,...(owner?{owner}:{}),position:index,record:structuredClone(record)};
  list.splice(index,1);c.trash.push(entry);
  return {campaign:c,ref:{campaignId:c.id,kind:op.kind,owner,id:op.id},trashId:entry.id};
 }
 const index=c.trash.findIndex(t=>t.id===op.trashId),t=c.trash[index];check(restorableTrash(t),'Esta entrada antigua debe restaurarse con su formato original');
 const list=collection(c,t.entityKind,t.owner||'');check(Array.isArray(list)&&!list.some(r=>r.id===t.record.id),'La colección no existe o el ID ya está en uso');
 list.splice(Math.min(t.position,list.length),0,structuredClone(t.record));c.trash.splice(index,1);
 return {campaign:c,ref:{campaignId:c.id,kind:t.entityKind,owner:t.owner||'',id:t.record.id},trashId:t.id};
}
