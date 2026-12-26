/* Conservative reversible removal. No cascading deletion or media disposal. */
export const TRASH_KINDS=Object.freeze(['entries','characters','creatures','creatureCategories','organisations','scenes','markers','markerSheets','missions','milestones','chapters','historyEvents','organisation.members','organisation.hierarchyLevels','organisation.objects','players','calendarEvents']);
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
 if(['entries','players','calendarEvents'].includes(kind))return c[kind];
 if(['scenes','markerSheets'].includes(kind))return c.atlas?.[kind];
 if(kind==='missions')return c.diary?.missions;
 if(kind==='chapters')return c.history?.chapters;
 if(kind==='historyEvents')return c.history?.events;
 return c.world?.[kind];
}
// The original workspace stored deletion payloads, not candidate records.
 // Only recover shapes which correspond to exactly one candidate record tree.
 // Unknown metadata and multi-root operations are left intact for later migration.
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const keysOnly=(v,allowed)=>plain(v)&&Object.keys(v).every(k=>allowed.includes(k));
const absentOrEmpty=v=>v===undefined||(Array.isArray(v)&&v.length===0);
export function legacyTrashDescriptor(t){
 if(!keysOnly(t,['id','kind','label','payload','deletedAt'])||typeof t.id!=='string'||!t.id||!plain(t.payload))return null;
 const p=t.payload;let kind,owner='',record;
 switch(t.kind){
 case 'notebookEntry':
  if(keysOnly(p,['entries'])&&Array.isArray(p.entries)&&p.entries.length===1)record=p.entries[0];
  else if(keysOnly(p,['entry']))record=p.entry;
  kind='entries';break;
 case 'worldCreature':
 case 'worldOrganisation':
  if(!keysOnly(p,['item']))return null;
  kind=t.kind==='worldCreature'?'creatures':'organisations';record=p.item;break;
 case 'worldCharacter':
  if(!keysOnly(p,['item','members'])||!absentOrEmpty(p.members))return null;
  kind='characters';record=p.item;break;
 case 'atlasMarker':
  if(!keysOnly(p,['sceneId','marker'])||typeof p.sceneId!=='string'||!p.sceneId)return null;
  kind='markers';owner=p.sceneId;record=p.marker;break;
 case 'atlasScene':
  if(!keysOnly(p,['scenes'])||!Array.isArray(p.scenes)||p.scenes.length!==1)return null;
  kind='scenes';record=p.scenes[0];break;
 case 'historyEvent':
  if(!keysOnly(p,['event']))return null;
  kind='historyEvents';record=p.event;break;
 case 'historyChapter':
  if(!keysOnly(p,['chapter','events','missionIds','entryIds'])||!['events','missionIds','entryIds'].every(k=>absentOrEmpty(p[k])))return null;
  kind='chapters';record=p.chapter;break;
 default:return null;
 }
 if(!plain(record)||typeof record.id!=='string'||!record.id)return null;
 return {entityKind:kind,owner,record,position:Number.MAX_SAFE_INTEGER};
}
function checkLegacyParents(c,t){
 const r=t.record;
 const exists=(list,id)=>!id||(Array.isArray(list)&&list.some(x=>x.id===id));
 if(t.entityKind==='entries'){
  check(exists(c.entries,r.parentId),'No se encuentra la ficha superior original');
  check(exists(c.history?.chapters,r.chapterId),'No se encuentra el capítulo original');
 }
 if(t.entityKind==='scenes')check(exists(c.atlas?.scenes,r.parentSceneId),'No se encuentra la escena superior original');
 if(t.entityKind==='historyEvents')check(exists(c.history?.chapters,r.chapterId),'No se encuentra el capítulo original');
 if(['characters','creatures'].includes(t.entityKind))check(exists(c.world?.creatureCategories,r.categoryId),'No se encuentra la categoría original');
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
  if(op.kind==='players')check(!c.forjaCombat?.active,'Finaliza el combate antes de archivar jugadores');
  const owner=op.owner||'',list=collection(c,op.kind,owner);check(Array.isArray(list),'Missing collection');
  const index=list.findIndex(r=>r.id===op.id);check(index>=0,'Unknown ficha');
  const record=list[index];
  const blockers=trashReferencePaths(c,op.kind,op.id,owner);
  check(!blockers.length,'Ficha referenciada: '+blockers.slice(0,8).join('; ')+(blockers.length>8?' (y '+(blockers.length-8)+' más)':''));
  const entry={id:op.trashId,kind:op.kind,label:String(record.name||record.title||record.id),deletedAt:now,format:FORMAT,entityKind:op.kind,...(owner?{owner}:{}),position:index,record:structuredClone(record)};
  list.splice(index,1);c.trash.push(entry);
  return {campaign:c,ref:{campaignId:c.id,kind:op.kind,owner,id:op.id},trashId:entry.id};
 }
 const index=c.trash.findIndex(t=>t.id===op.trashId),entry=c.trash[index];
 const legacy=legacyTrashDescriptor(entry),t=restorableTrash(entry)?entry:legacy;
 check(t,'Esta entrada antigua debe restaurarse con su formato original');
 if(legacy)checkLegacyParents(c,legacy);
 if(t.entityKind==='players')check(!c.forjaCombat?.active&&Array.isArray(c.players)&&c.players.length<30,'No se puede restaurar jugadores durante combate o si se alcanza el máximo de 30');
 const list=collection(c,t.entityKind,t.owner||'');check(Array.isArray(list)&&!list.some(r=>r.id===t.record.id),'La colección no existe o el ID ya está en uso');
 list.splice(Math.min(t.position,list.length),0,structuredClone(t.record));c.trash.splice(index,1);
 return {campaign:c,ref:{campaignId:c.id,kind:t.entityKind,owner:t.owner||'',id:t.record.id},trashId:entry.id};
}

// Remove a map instance, not the source ficha. Keep unknown data untouched;
// references in live rules/boards must be resolved rather than cascaded.
export function planAtlasMarkerRemoval(campaign,{sceneId,markerId},now){
 const c=structuredClone(campaign),scene=c.atlas?.scenes?.find(s=>s.id===sceneId);
 const marker=scene?.markers?.find(m=>m.id===markerId);
 check(marker&&typeof now==='string','Marcador no disponible en esta escena.');
 const same=r=>r?.campaignId===c.id&&r.kind==='markers'&&r.owner===sceneId&&r.id===markerId;
 const containsRef=value=>value!==null&&typeof value==='object'&&(same(value)||Object.values(value).some(containsRef));
 check(!c.forjaCombat?.active||!c.forjaCombat.participants?.some(p=>p.markerId===markerId),'Retira al participante del combate antes de eliminar el marcador.');
 check(!containsRef(c.forjaNarrative?.rules)&&!containsRef(c.forjaNarrative?.pending),'Este marcador interviene en una regla narrativa. Desvincúlalo de la regla antes de eliminarlo.');
 check(!containsRef(c.forjaBoards),'Este marcador está vinculado a un tablero de tramas. Desvincúlalo antes de eliminarlo.');
 const doc=c.forjaEntities;
 if(doc){
  check(!(doc.details||[]).some(d=>!same(d.entity)&&containsRef(d)),'Otra ficha contiene una referencia a este marcador. Desvincúlala antes de eliminarlo.');
  doc.relations=doc.relations.filter(r=>!same(r.from)&&!same(r.to));
  doc.appearances=doc.appearances.filter(a=>!same(a.legacyMarker)&&!same(a.entity));
  doc.details=doc.details.filter(d=>!same(d.entity));
 }
 if(c.forjaNarrative)c.forjaNarrative.unlocks=c.forjaNarrative.unlocks.filter(u=>!same(u.ref));
 if(Array.isArray(scene.forjaAnimations)){
  scene.forjaAnimations=scene.forjaAnimations.map(a=>({...a,targets:a.targets.filter(t=>!(t.kind==='marker'&&t.id===markerId))})).filter(a=>a.targets.length);
 }
 scene.markers=scene.markers.filter(m=>m.id!==markerId);
 const remaining=(c.atlas.scenes||[]).flatMap(s=>s.markers||[]);
 for(const sheet of c.atlas.markerSheets||[]){
  if(sheet.markerId!==markerId&&sheet.id!==marker.internalSheetId)continue;
  const linked=remaining.filter(m=>m.internalSheetId===sheet.id);
  if(sheet.markerId===markerId)sheet.markerId=linked[0]?.id||'';
  if(!linked.length){sheet.orphanedAt=now;sheet.updatedAt=now;}
 }
 // Mission links point to the map instance; the mission, milestones and sheets survive.
 // If an old campaign reused the same marker ID, leave unscoped links intact.
 if(!remaining.some(m=>m.id===markerId)){
  for(const mission of c.diary?.missions||[]){
   if(Array.isArray(mission.atlasMarkerIds))mission.atlasMarkerIds=mission.atlasMarkerIds.filter(id=>id!==markerId);
   for(const milestone of mission.milestones||[])if(milestone.atlasMarkerId===markerId)milestone.atlasMarkerId='';
  }
  if(c.forjaCombatProfiles)delete c.forjaCombatProfiles['marker:'+markerId];
 }
 return c;
}
