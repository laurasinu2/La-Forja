import {readCandidateProfile,writeEntityExtensions} from './forja-db.mjs';
import {entityRef,entityKey,buildRegistry,validateExtensions,emptyExtensions} from './entities.mjs';
const clone=v=>structuredClone(v);
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const id=(...parts)=>JSON.stringify(parts);
// Derive legacy links without mutating their original representation.
export function legacyExtensions(profile,campaignId,registry=buildRegistry(profile)){
 const c=profile.campaigns.find(c=>c.id===campaignId);check(c,'Unknown campaign');
 const doc=emptyExtensions(),warnings=[];
 const ref=(kind,key,owner='')=>entityRef(campaignId,kind,key,owner);
 function relation(from,to,type,description,key){
  if(!registry.has(entityKey(from))||!registry.has(entityKey(to))){warnings.push({type,key});return;}
  if(entityKey(from)===entityKey(to))return;
  doc.relations.push({id:id('legacy',type,key,entityKey(from),entityKey(to)),from,to,type,description:String(description||''),direction:'directed',visibility:'dm'});
 }
 for(const e of c.entries||[]){
  const from=ref('entries',e.id);
  if(e.parentId)relation(from,ref('entries',e.parentId),'ubicado en','Jerarquía del Cuaderno',e.id);
  for(const x of e.connections||[])if(x.targetId)relation(from,ref('entries',x.targetId),'conexión',x.label,x.id);
  for(const x of e.obtainableItems||[])if(x.relatedId)relation(from,ref('entries',x.relatedId),'objeto obtenible',x.how,x.id);
 }
 for(const s of c.atlas?.scenes||[]){
  const scene=ref('scenes',s.id);
  if(s.parentSceneId)relation(scene,ref('scenes',s.parentSceneId),'subescena','Jerarquía Atlas',s.id);
  for(const m of s.markers||[]){
   const marker=ref('markers',m.id,s.id);
   if(m.targetSceneId)relation(marker,ref('scenes',m.targetSceneId),'acceso','Destino del marcador',m.id);
   if(m.primaryEntryId)relation(marker,ref('entries',m.primaryEntryId),'ficha vinculada','Ficha principal',m.id);
   if(m.internalSheetId)relation(marker,ref('markerSheets',m.internalSheetId),'ficha interna','Ficha del marcador',m.id);
   const kind={character:'characters',creature:'creatures',organisation:'organisations'}[m.worldRefType];
   if(kind&&m.worldRefId){
    const entity=ref(kind,m.worldRefId);
    if(registry.has(entityKey(entity))){
     relation(marker,entity,'representa','Referencia Mundo',m.id);
     doc.appearances.push({id:id('legacy-appearance',s.id,m.id),entity,scene,position:Number.isFinite(m.x)&&Number.isFinite(m.y)&&m.x>=0&&m.x<=1&&m.y>=0&&m.y<=1?{x:m.x,y:m.y}:null,mode:m.unlockEventId?'conditional':'manual',visibility:m.visibility==='dm'?'dm':m.visibility==='visible'?'public':m.visibility==='lit'?'lit':'discovered',legacyMarker:marker,unlockEventId:m.unlockEventId||''});
    }else warnings.push({type:'worldRef',key:m.id});
   }
  }
 }
 for(const m of c.diary?.missions||[]){
  const from=ref('missions',m.id);
  if(m.entryId)relation(from,ref('entries',m.entryId),'ficha de misión','Diario y Cuaderno',m.id);
  for(const s of m.atlasSceneIds||[])relation(from,ref('scenes',s),'escena de misión','Vínculo Diario-Atlas',s);
  for(const e of m.historyEventIds||[])relation(from,ref('historyEvents',e),'suceso de misión','Vínculo Diario-Historia',e);
 }
 for(const o of c.world?.organisations||[])for(const m of o.members||[])if(m.characterId)relation(ref('characters',m.characterId),ref('organisations',o.id),'miembro de',m.role,m.id);
 // Some legacy arrays repeat the same reference. Keep one derived link; source stays intact.
 doc.relations=[...new Map(doc.relations.map(r=>[r.id,r])).values()];
 return {document:validateExtensions(registry,doc),warnings};
}
export function campaignDocument(profile,campaignId){
 const registry=buildRegistry(profile),c=profile.campaigns.find(c=>c.id===campaignId);check(c,'Unknown campaign');
 const derived=legacyExtensions(profile,campaignId,registry);
 const document=c.forjaEntities?validateCampaignDocument(registry,campaignId,c.forjaEntities):derived.document;
 return {registry,document,warnings:derived.warnings};
}
export function validateCampaignDocument(registry,campaignId,document){
 const d=validateExtensions(registry,document);
 for(const r of d.relations)check(r.from.campaignId===campaignId,'Wrong campaign relation');
 for(const a of d.appearances)check(a.entity.campaignId===campaignId,'Wrong campaign appearance');
 for(const x of d.details)check(x.entity.campaignId===campaignId,'Wrong campaign details');
 return d;
}
export async function saveCampaignDocument(db,campaignId,revision,document){
 const snapshot=await readCandidateProfile(db);check(snapshot.revision===revision,'Revision conflict');
 const validated=validateCampaignDocument(buildRegistry(snapshot.profile),campaignId,document);
 return writeEntityExtensions(db,campaignId,revision,validated);
}
export function relationsFor(doc,ref){const key=entityKey(ref);return doc.relations.filter(r=>entityKey(r.from)===key||entityKey(r.to)===key).map(clone);}
export function appearancesFor(doc,ref){const key=entityKey(ref);return doc.appearances.filter(a=>entityKey(a.entity)===key).map(clone);}
export function upsertDetail(doc,entity,field,item){
 check(['motivations','secrets','knowledge','family','inventory'].includes(field),'Unknown detail field');
 const d=clone(doc),key=entityKey(entity);let detail=d.details.find(x=>entityKey(x.entity)===key);
 if(!detail){detail={entity};d.details.push(detail);}
 detail[field]??=[];const i=detail[field].findIndex(x=>x.id===item.id);
 if(i<0)detail[field].push(clone(item));else detail[field][i]=clone(item);return d;
}
const detailFields=['motivations','secrets','knowledge','family','inventory'];
export function isEmptyDetailRecord(detail){
 if(!detail||typeof detail!=='object'||!detail.entity)return false;
 return Object.keys(detail.entity).every(k=>['campaignId','kind','id','owner'].includes(k))
  &&Object.keys(detail).every(k=>k==='entity'||detailFields.includes(k))
  &&detailFields.every(k=>!Object.hasOwn(detail,k)||(Array.isArray(detail[k])&&!detail[k].length));
}
export function editDetailItem(document,entity,field,itemId,operation){
 check(detailFields.includes(field)&&['unlink','remove'].includes(operation),'Unknown detail operation');
 const d=clone(document),index=d.details.findIndex(x=>entityKey(x.entity)===entityKey(entity)),detail=d.details[index];
 check(detail&&Array.isArray(detail[field]),'Detail not found');
 const itemIndex=detail[field].findIndex(x=>x.id===itemId);check(itemIndex>=0,'Detail item not found');
 if(operation==='unlink'){
  check(detail[field][itemIndex].ref,'No linked entity');
  delete detail[field][itemIndex].ref;
 }else{
  detail[field].splice(itemIndex,1);
  if(isEmptyDetailRecord(detail))d.details.splice(index,1);
 }
 return d;
}
export function removeEmptyDetailRecord(document,entity){
 const d=clone(document),index=d.details.findIndex(x=>entityKey(x.entity)===entityKey(entity));
 check(index>=0&&isEmptyDetailRecord(d.details[index]),'Detail record contains data');
 d.details.splice(index,1);return d;
}
export function mediaLibrary(media){
 return media.map(m=>({id:m.id,name:m.index?.name||m.name||m.id,type:m.index?.type||m.type||m.blob?.type||'',size:m.blob?.size??0,sha256:m.sha256})); 
}
