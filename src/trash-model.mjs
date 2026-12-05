/* Conservative reversible removal. No cascading deletion or media disposal. */
export const TRASH_KINDS=Object.freeze(['entries','characters','creatures','creatureCategories','organisations']);
const check=(v,m)=>{if(!v)throw Error(m);};
const FORMAT='forja-ficha-trash-v1';
function collection(c,kind){return kind==='entries'?c.entries:c.world?.[kind];}
export function restorableTrash(t){return t?.format===FORMAT&&TRASH_KINDS.includes(t.entityKind)&&typeof t.id==='string'&&typeof t.record?.id==='string'&&Number.isSafeInteger(t.position)&&t.position>=0;}
export function trashReferencePaths(c,kind,id){
 check(TRASH_KINDS.includes(kind)&&typeof id==='string'&&id,'Invalid target');
 const list=collection(c,kind);check(Array.isArray(list),'Missing collection');
 const target=list.find(x=>x.id===id);check(target,'Unknown ficha');
 const found=new Set(),ids=new Set([id]),nested=[target],visited=new Set();
 while(nested.length){const v=nested.pop();if(!v||typeof v!=='object'||visited.has(v))continue;visited.add(v);if(typeof v.id==='string'&&v.id)ids.add(v.id);for(const x of Object.values(v))if(x&&typeof x==='object')nested.push(x);}
 const longIds=[...ids].filter(k=>k.length>=12);
 // Unknown reference-bearing fields are deliberately scanned too. For short IDs,
 // recognize exact values and common compound key delimiters, not word fragments.
 const matches=v=>ids.has(v)||longIds.some(k=>v.includes(k))||v.split(/[:\s"'\[\]{},/|]/).some(k=>ids.has(k));
 const seen=new Set(),stack=[{v:c,p:'campaña'}];
 while(stack.length){
  const {v,p}=stack.pop();
  if(v===target)continue;
  if(typeof v==='string'){if(matches(v))found.add(p);continue;}
  if(!v||typeof v!=='object'||seen.has(v))continue;seen.add(v);
  for(const [k,item] of Object.entries(v)){
   const path=Array.isArray(v)?p+'['+k+']':p+'.'+k;
   if(!Array.isArray(v)&&matches(k))found.add(path);
   stack.push({v:item,p:path});
  }
 }
 return [...found].sort();
}
export function planTrash(campaign,op,now){
 const c=structuredClone(campaign);
 check(typeof now==='string'&&op&&['archive','restore'].includes(op.action),'Invalid trash operation');
 check(c.trash===undefined||Array.isArray(c.trash),'Invalid existing trash');
 c.trash??=[];
 if(op.action==='archive'){
  check(TRASH_KINDS.includes(op.kind)&&typeof op.id==='string'&&op.id&&typeof op.trashId==='string'&&op.trashId&&!c.trash.some(t=>t.id===op.trashId),'Invalid archive');
  const list=collection(c,op.kind);check(Array.isArray(list),'Missing collection');
  const index=list.findIndex(r=>r.id===op.id);check(index>=0,'Unknown ficha');
  const record=list[index];
  if(op.kind==='organisations')check(['members','hierarchyLevels','objects'].every(k=>!record[k]||Array.isArray(record[k])&&record[k].length===0),'La organización contiene rangos, miembros u objetos. Su eliminación se incorporará cuando se gestione la restauración de jerarquías.');
  const blockers=trashReferencePaths(c,op.kind,op.id);
  check(!blockers.length,'Ficha referenciada: '+blockers.slice(0,8).join('; ')+(blockers.length>8?' (y '+(blockers.length-8)+' más)':''));
  const entry={id:op.trashId,kind:op.kind,label:String(record.name||record.title||record.id),deletedAt:now,format:FORMAT,entityKind:op.kind,position:index,record:structuredClone(record)};
  list.splice(index,1);c.trash.push(entry);
  return {campaign:c,ref:{campaignId:c.id,kind:op.kind,owner:'',id:op.id},trashId:entry.id};
 }
 const index=c.trash.findIndex(t=>t.id===op.trashId),t=c.trash[index];check(restorableTrash(t),'Esta entrada antigua debe restaurarse con su formato original');
 const list=collection(c,t.entityKind);check(Array.isArray(list)&&!list.some(r=>r.id===t.record.id),'La colección no existe o el ID ya está en uso');
 list.splice(Math.min(t.position,list.length),0,structuredClone(t.record));c.trash.splice(index,1);
 return {campaign:c,ref:{campaignId:c.id,kind:t.entityKind,owner:'',id:t.record.id},trashId:t.id};
}
