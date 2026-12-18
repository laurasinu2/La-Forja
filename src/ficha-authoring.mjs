/* Manual creation and organization, without copying runtime links. */
import {buildRegistry,entityRef,entityKey} from './entities.mjs';
import {legacyExtensions,validateCampaignDocument} from './entity-service.mjs';
import {patchFicha} from './ficha-model.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
export const NOTEBOOK_TYPES={
 locations:['world','country','region','settlement','building','shop','castle','route','water','landmark','dungeon','other','information','scene'],
 organisations:['government','faith','education','military','mercenary','criminal','artisan','society','other','information'],
 creatures:['player','friendly','vendor','neutral','hostile','beast','other','information'],
 quests:['main','secondary','task','commission','information','historical','scene'],
 things:['story','information','scene','dialogue','document','item','treasure','tool','weapon','armour','clothing','spell','potion','food','vehicle','mechanic']
};
export const MANUAL_KINDS=['entries','characters','creatures','creatureCategories','organisations','players'];
const status=t=>t==='quests'?'notStarted':t==='organisations'?'hidden':'notEncountered';
const stats=()=>Object.fromEntries(['hp','maxhp','ac','speed','initiative','proficiency','str','dex','con','int','wis','cha'].map(k=>[k,'']));
function name(v){check(typeof v==='string'&&v.trim()&&v.trim().length<=120,'Nombre obligatorio (máximo 120 caracteres)');return v.trim();}
function collection(c,k){if(k==='entries'||k==='players')return c[k]??=[];c.world??={};return c.world[k]??=[];}
function parent(c,id,type,child){
 if(!id)return null;
 const map=new Map((c.entries||[]).map(e=>[e.id,e])),seen=new Set(child?[child]:[]);let p=id;
 while(p){check(!seen.has(p),'La jerarquía formaría un ciclo');seen.add(p);const e=map.get(p);check(e&&e.type===type,'La ficha superior debe ser del mismo tipo');p=e.parentId;}
 return id;
}
function order(c,type,p){return Math.max(-1,...(c.entries||[]).filter(e=>e.type===type&&(e.parentId||null)===p).map(e=>Number.isFinite(e.order)?e.order:0))+1;}
function syncHierarchy(profile,c,ref,replace=false){
 if(!c.forjaEntities)return;
 const registry=buildRegistry(profile),derived=legacyExtensions(profile,c.id,registry).document,key=entityKey(ref);
 const matches=r=>entityKey(r.from)===key&&r.type==='ubicado en'&&r.description==='Jerarquía del Cuaderno'&&r.id.startsWith('["legacy",');
 if(replace)c.forjaEntities.relations=c.forjaEntities.relations.filter(r=>!matches(r));
 const ids=new Set(c.forjaEntities.relations.map(r=>r.id));
 for(const r of derived.relations)if(matches(r)&&!ids.has(r.id))c.forjaEntities.relations.push(r);
 c.forjaEntities=validateCampaignDocument(registry,c.id,c.forjaEntities);
}
const pick=(v,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(v,k)).map(k=>[k,structuredClone(v[k])]));
function copyRows(rows,id,field){return (Array.isArray(rows)?rows:[]).map((r,i)=>({...structuredClone(r),id:id+':'+field+':'+i,...(field==='obtainableItems'?{relatedId:''}:{})}));}
export function planManualFicha(profile,campaignId,op,now){
 const next=structuredClone(profile),c=next.campaigns.find(c=>c.id===campaignId);check(c&&MANUAL_KINDS.includes(op.kind)&&typeof op.id==='string'&&op.id&&typeof now==='string','Invalid new ficha');
 const list=collection(c,op.kind);check(!list.some(r=>r.id===op.id),'Duplicate ID');
 const source=op.sourceId?list.find(r=>r.id===op.sourceId):null;check(!op.sourceId||source,'Unknown source');
 let value;
 if(op.kind==='entries'){
  const type=source?.type||op.type,subtype=source?.subtype||op.subtype;
  check(Object.hasOwn(NOTEBOOK_TYPES,type)&&NOTEBOOK_TYPES[type].includes(subtype),'Tipo o subtipo no válido');
  const p=parent(c,op.parentId,type,op.id);
  value={id:op.id,name:name(op.name),type,subtype,parentId:p,chapterId:'',descriptionHtml:'',descriptionMarkdown:'',status:status(type),collapsed:true,order:order(c,type,p),consumables:[],journal:[],connections:[],vendorItems:[],obtainableItems:[],communication:'',personality:{traits:[],fullEnabled:false},thingDetails:type==='things'?{location:[],lore:[],abilities:[]}:null,stats:type==='creatures'?stats():null,createdAt:now,updatedAt:now};
  if(source){
   Object.assign(value,pick(source,['description','descriptionHtml','descriptionMarkdown','communication','personality','stats','imageId']));
   for(const k of ['consumables','vendorItems','obtainableItems'])value[k]=copyRows(source[k],op.id,k);
   if(type==='things'&&source.thingDetails)for(const k of ['location','lore','abilities'])value.thingDetails[k]=copyRows(source.thingDetails[k],op.id,k);
  }
 }else if(op.kind==='players'){
  check(!c.forjaCombat?.active,'Finaliza el combate antes de crear jugadores');
  check(list.length<30,'Máximo de 30 jugadores por campaña');
  const label=name(op.name);check(label.length<=100,'Nombre de jugador demasiado largo');
  value={id:op.id,name:label,characterName:'',role:'',imageId:'',imageFit:'cover',imageFocusX:50,imageFocusY:50,stats:{level:'',...stats()},notes:'',active:!source,createdAt:now,updatedAt:now};
  delete value.stats.proficiency;
  if(source)Object.assign(value,pick(source,['characterName','role','imageId','imageFit','imageFocusX','imageFocusY','stats','notes']));
 }else if(op.kind==='organisations'){
  value={id:op.id,name:name(op.name),imageId:'',description:'',headquarters:'',goals:'',attitude:'',notes:'',members:[],hierarchyLevels:[],objects:[],createdAt:now,updatedAt:now};
  if(source)Object.assign(value,pick(source,['imageId','description','headquarters','goals','attitude','notes']));
 }else if(op.kind==='creatureCategories'){
  value={id:op.id,name:name(op.name),color:'#6b7f8f',imageId:'',createdAt:now,updatedAt:now};
  if(source)Object.assign(value,pick(source,['color','imageId']));
 }else{
  const categoryId=op.categoryId??source?.categoryId??'';
  check(!categoryId||(c.world?.creatureCategories||[]).some(x=>x.id===categoryId),'Unknown category');
  value={id:op.id,kind:op.kind==='characters'?'character':'creature',name:name(op.name),imageId:'',type:'',categoryId,tags:'',description:'',disposition:'neutral',communication:'',personality:{traits:[],fullEnabled:false},stats:stats(),modifiers:'',abilities:'',combatStyle:'',nonAggression:'',actions:'',reactions:'',notes:'',loot:[],createdAt:now,updatedAt:now};
  if(source){Object.assign(value,pick(source,['imageId','type','tags','description','disposition','communication','personality','stats','modifiers','abilities','combatStyle','nonAggression','actions','reactions','notes']));value.loot=copyRows(source.loot,op.id,'loot');}
 }
 if(op.patch!==undefined){check(!source&&['creatures','characters','organisations','creatureCategories'].includes(op.kind),'Invalid initial world ficha');const initialPatch={...op.patch};delete initialPatch.name;value=patchFicha(op.kind,value,initialPatch,now);}
 list.push(value);const ref=entityRef(campaignId,op.kind,op.id);
 if(op.kind==='entries')syncHierarchy(next,c,ref);
 return {profile:next,ref};
}
export function planMoveFicha(profile,campaignId,ref,target,now){
 const next=structuredClone(profile),c=next.campaigns.find(c=>c.id===campaignId);
 check(c&&ref.campaignId===campaignId&&!ref.owner&&['entries','creatures','characters'].includes(ref.kind),'Invalid move');
 const e=collection(c,ref.kind).find(e=>e.id===ref.id);check(e,'Unknown ficha');
 if(ref.kind==='entries'){const p=parent(c,target,e.type,e.id);if((e.parentId||null)===p)return next;e.parentId=p;e.order=order(c,e.type,p);syncHierarchy(next,c,ref,true);}
 else{check(!target||(c.world.creatureCategories||[]).some(x=>x.id===target),'Unknown category');e.categoryId=target||'';}
 if(Object.hasOwn(e,'updatedAt'))e.updatedAt=now;return next;
}

/* Edit original notebook links, keeping independently authored relations. */
export function planNotebookLink(profile,campaignId,entryId,op,now){
 const next=structuredClone(profile),c=next.campaigns.find(x=>x.id===campaignId),e=c?.entries?.find(x=>x.id===entryId);
 check(e&&op&&['add','edit','remove','obtainable'].includes(op.action)&&typeof op.id==='string'&&op.id&&op.id.length<=200,'Invalid notebook link');
 const field=op.action==='obtainable'?'obtainableItems':'connections',type=field==='connections'?'conexión':'objeto obtenible';
 const rows=e[field]??[];check(Array.isArray(rows)&&rows.every(r=>r&&typeof r.id==='string'&&r.id)&&new Set(rows.map(r=>r.id)).size===rows.length,'Formato anterior no compatible');
 const index=rows.findIndex(r=>r.id===op.id);
 if(op.action==='add')check(index<0,'Duplicate link ID');else check(index>=0,'Unknown link');
 if(op.action==='remove')rows.splice(index,1);
 else{
  const target=op.targetId;check(typeof target==='string'&&target!==entryId&&((op.action==='obtainable'&&!target)||c.entries.some(x=>x.id===target)),'Destino inválido');
  if(op.action==='obtainable')rows[index].relatedId=target;
  else{
   check(typeof op.label==='string'&&op.label.trim()&&op.label.length<=140,'Etiqueta obligatoria (máximo 140 caracteres)');
   if(op.action==='add')rows.push({id:op.id,targetId:target,label:op.label.trim()});
   else Object.assign(rows[index],{targetId:target,label:op.label.trim()});
  }
 }
 e[field]=rows;if(Object.hasOwn(e,'updatedAt'))e.updatedAt=now;
 if(c.forjaEntities){
  const registry=buildRegistry(next),key=entityKey(entityRef(campaignId,'entries',entryId)),d=c.forjaEntities;
  const matches=r=>{
   if(r.type!==type||entityKey(r.from)!==key)return false;
   try{const id=JSON.parse(r.id);return Array.isArray(id)&&id[0]==='legacy'&&id[1]===type&&id[2]===op.id&&id[3]===key;}catch{return false;}
  };
  d.relations=d.relations.filter(r=>!matches(r));
  const derived=legacyExtensions(next,campaignId,registry).document,ids=new Set(d.relations.map(r=>r.id));
  for(const r of derived.relations)if(matches(r)&&!ids.has(r.id))d.relations.push(r);
  c.forjaEntities=validateCampaignDocument(registry,campaignId,d);
 }
 return next;
}

/* Keep physical collection order intact; the original notebook uses order within siblings. */
export function notebookSiblings(campaign,id){
 const entries=campaign?.entries||[],e=entries.find(x=>x.id===id);
 if(!e)return [];
 return entries.filter(x=>x.type===e.type&&(x.parentId||null)===(e.parentId||null))
  .map((x,i)=>({x,i})).sort((a,b)=>(Number.isFinite(a.x.order)?a.x.order:0)-(Number.isFinite(b.x.order)?b.x.order:0)||a.i-b.i).map(v=>v.x);
}
export function planReorderNotebook(profile,campaignId,id,direction,now){
 const next=structuredClone(profile),c=next.campaigns.find(x=>x.id===campaignId);
 check(c&&['up','down'].includes(direction)&&typeof now==='string','Invalid reorder');
 const siblings=notebookSiblings(c,id),i=siblings.findIndex(e=>e.id===id),j=i+(direction==='up'?-1:1);
 check(i>=0&&j>=0&&j<siblings.length,'No hay ficha hermana en esa dirección');
 [siblings[i],siblings[j]]=[siblings[j],siblings[i]];
 for(const [index,e] of siblings.entries())if(e.order!==index){e.order=index;if(Object.hasOwn(e,'updatedAt'))e.updatedAt=now;}
 return next;
}

/* Read-only tree: all records appear once, including malformed imported hierarchies. */
export function notebookTree(campaign,type){
 const entries=(campaign?.entries||[]).filter(e=>e.type===type),byId=new Map(entries.map(e=>[e.id,e])),children=new Map(),roots=[],unresolved=[];
 const ordered=entries.map((e,i)=>({e,i})).sort((a,b)=>(Number.isFinite(a.e.order)?a.e.order:0)-(Number.isFinite(b.e.order)?b.e.order:0)||a.i-b.i).map(x=>x.e);
 for(const e of ordered){
  if(!e.parentId)roots.push(e);
  else if(!byId.has(e.parentId))unresolved.push(e);
  else {if(!children.has(e.parentId))children.set(e.parentId,[]);children.get(e.parentId).push(e);}
 }
 const seen=new Set(),out=[];
 function visit(start,orphan){
  const stack=[{entry:start,depth:0,orphan}];
  while(stack.length){const node=stack.pop(),e=node.entry;if(seen.has(e.id))continue;seen.add(e.id);
   const kids=children.get(e.id)||[];out.push({...node,childIds:kids.map(k=>k.id)});
   for(let i=kids.length-1;i>=0;i--)stack.push({entry:kids[i],depth:node.depth+1,orphan});
  }
 }
 for(const e of roots)visit(e,false);
 for(const e of unresolved)visit(e,true);
 for(const e of ordered)if(!seen.has(e.id))visit(e,true);
 return out;
}
export const NOTEBOOK_STATUS=Object.freeze({
 locations:[['notEncountered','No encontrada'],['encountered','Encontrada'],['destroyed','Destruida'],['irrelevant','Ya no es relevante']],
 organisations:[['hidden','Oculta'],['known','Conocida'],['dissolved','Disuelta'],['irrelevant','Ya no es relevante']],
 creatures:[['notEncountered','No encontrada'],['encountered','Encontrada'],['dead','Muerta'],['irrelevant','Ya no es relevante']],
 quests:[['notStarted','No iniciada'],['active','Activa'],['completed','Completada'],['failed','Fallida'],['irrelevant','Ya no es relevante']],
 things:[['notEncountered','No encontrado'],['encountered','Encontrado'],['destroyed','Destruido'],['irrelevant','Ya no es relevante']]
});
export function planNotebookProperties(profile,campaignId,id,patch,now){
 const next=structuredClone(profile),c=next.campaigns.find(x=>x.id===campaignId),e=c?.entries?.find(x=>x.id===id);
 check(e&&patch&&Object.keys(patch).length&&Object.keys(patch).every(k=>['status','subtype','chapterId'].includes(k)),'Invalid notebook properties');
 if(Object.hasOwn(patch,'status')){
  check(NOTEBOOK_STATUS[e.type]?.some(([v])=>v===patch.status),'Estado no válido para este tipo');
  if(e.type==='quests')check(!e.diaryMissionId&&!(c.diary?.missions||[]).some(m=>m.entryId===id),'Cambia el estado de esta ficha vinculada desde Diario');
  e.status=patch.status;
 }
 if(Object.hasOwn(patch,'subtype')){check(NOTEBOOK_TYPES[e.type]?.includes(patch.subtype),'Subtipo no válido');e.subtype=patch.subtype;}
 if(Object.hasOwn(patch,'chapterId')){check(typeof patch.chapterId==='string'&&(!patch.chapterId||(c.history?.chapters||[]).some(ch=>ch.id===patch.chapterId)),'Capítulo no válido');e.chapterId=patch.chapterId;}
 if(Object.hasOwn(e,'updatedAt'))e.updatedAt=now;return next;
}
