/* Diary/History authoring on the same legacy records. No implicit deletion. */
import {entityRef,entityKey,buildRegistry} from './entities.mjs';
import {legacyExtensions,validateCampaignDocument} from './entity-service.mjs';
import {planSignal,STATUS_OPTIONS} from './narrative-engine.mjs';
import {requirementsMet,guardStoryStatus,uniqueStoryMarkers,syncDiaryMarkerRefs,guardNewStoryCycles,syncMissionStatus} from './story-sync.mjs';
export {requirementsMet,uniqueStoryMarkers};
const check=(v,m)=>{if(!v)throw Error(m);};
const find=(a,id)=>(a||[]).find(x=>x.id===id);
export const STORY_KINDS=['chapters','historyEvents','missions','milestones'];
const title=v=>{check(typeof v==='string'&&v.trim()&&v.trim().length<=180,'Título obligatorio');return v.trim();};
const text=(v,max)=>{check(typeof v==='string'&&v.length<=max,'Texto inválido');return v;};
export const HISTORY_TYPES=['story','combat','investigation','conversation','objective','decision','discovery','milestone','curiosity'];
export const HISTORY_TYPE_LABELS={story:'Suceso',combat:'Combate',investigation:'Investigación',conversation:'Conversación',objective:'Objetivo',decision:'Decisión',discovery:'Descubrimiento',milestone:'Evento importante',curiosity:'Curiosidad'};
export const HISTORY_SIZE=Object.freeze({width:3800,height:2400,nodeWidth:220,nodeHeight:108});
export function historyPosition(x,y){
 check(Number.isFinite(x)&&Number.isFinite(y),'Invalid history position');
 return {x:Math.round(Math.max(24,Math.min(HISTORY_SIZE.width-HISTORY_SIZE.nodeWidth-24,x))),y:Math.round(Math.max(24,Math.min(HISTORY_SIZE.height-HISTORY_SIZE.nodeHeight-24,y)))};
}
export function historyGraph(c,chapterId){
 const all=c.history?.events||[],nodes=all.filter(e=>e.chapterId===chapterId).map((e,i)=>({...e,...historyPosition(Number.isFinite(e.x)?e.x:80+(i%4)*290,Number.isFinite(e.y)?e.y:80+Math.floor(i/4)*130)}));
 const ids=new Set(nodes.map(e=>e.id)),edges=[],external=[];
 for(const n of nodes){
  for(const id of n.requirementIds||[]){if(ids.has(id))edges.push({from:id,to:n.id,kind:'requirement'});else external.push({to:n.id,from:id,kind:'requirement',title:all.find(e=>e.id===id)?.title||'Suceso no encontrado'});}
  for(const link of Array.isArray(n.historyLinks)?n.historyLinks:[]){if(!link||typeof link.targetId!=='string')continue;const edge={from:n.id,to:link.targetId,kind:'relation',label:link.label||'',direction:link.direction||'directed'};if(ids.has(link.targetId))edges.push(edge);else external.push({...edge,title:all.find(e=>e.id===link.targetId)?.title||'Suceso no encontrado'});}
 }
 return {nodes,edges,external};
}
const mode=v=>{check(['all','any'].includes(v),'Invalid requirement mode');return v;};
export function storyRecord(c,ref){
 check(ref.campaignId===c.id&&STORY_KINDS.includes(ref.kind),'Wrong reference');
 return ref.kind==='milestones'?find(find(c.diary?.missions,ref.owner)?.milestones,ref.id):find({chapters:c.history?.chapters,historyEvents:c.history?.events,missions:c.diary?.missions}[ref.kind],ref.id);
}
export function storyRequirements(c){
 return [...(c.diary?.missions||[]).flatMap(m=>[{key:'m:'+m.id,label:m.title},...(m.milestones||[]).map(h=>({key:'h:'+m.id+':'+h.id,label:m.title+' · '+h.title}))]),...(c.history?.events||[]).map(e=>({key:'e:'+e.id,label:e.title}))];
}
function refs(values,allowed){check(Array.isArray(values)&&values.length<=500&&new Set(values).size===values.length&&values.every(x=>allowed.has(x)),'Referencia no válida');return [...values];}
function linkMissionEntry(c,m,id,now){
 check(typeof id==='string','Invalid notebook reference');
 const entries=c.entries||[],missions=c.diary?.missions||[],old=find(entries,m.entryId),target=find(entries,id);
 check(!id||target?.type==='quests','Selecciona una ficha de misión del Cuaderno');
 if(id){
  check(!target.diaryMissionId||target.diaryMissionId===m.id,'La ficha ya está vinculada a otra misión');
  check(!missions.some(x=>x.id!==m.id&&x.entryId===id),'Otra misión utiliza esta ficha');
 }
 check(!entries.some(e=>e.diaryMissionId===m.id&&e.id!==m.entryId&&e.id!==id),'Hay vínculos antiguos ambiguos; revisa las fichas antes de continuar');
 if(old&&old.id!==id&&old.diaryMissionId===m.id){old.diaryMissionId='';if(Object.hasOwn(old,'updatedAt'))old.updatedAt=now;}
 m.entryId=id;
 if(target&&id){target.diaryMissionId=m.id;if(Object.hasOwn(target,'updatedAt'))target.updatedAt=now;syncMissionStatus(c,m,now);}
}
function syncMissionRelations(c,m,types){
 if(!c.forjaEntities||!types.size)return;
 const p={activeCampaignId:c.id,campaigns:[c]},registry=buildRegistry(p),derived=legacyExtensions(p,c.id,registry).document,key=entityKey(entityRef(c.id,'missions',m.id)),d=c.forjaEntities;
 const matches=r=>entityKey(r.from)===key&&types.has(r.type)&&r.id.startsWith('["legacy",'+JSON.stringify(r.type)+',');
 d.relations=d.relations.filter(r=>!matches(r));const ids=new Set(d.relations.map(r=>r.id));
 for(const r of derived.relations)if(matches(r)&&!ids.has(r.id))d.relations.push(r);
 c.forjaEntities=validateCampaignDocument(registry,c.id,d);
}
export function planStory(campaign,op,now){
 let c=structuredClone(campaign);check(typeof now==='string'&&STORY_KINDS.includes(op.kind),'Invalid operation');
 const ref=entityRef(c.id,op.kind,op.id,op.owner||'');
 let r=storyRecord(c,ref);
 if(op.action==='create'){
  check(!r&&typeof op.id==='string'&&op.id,'Duplicate ID');
  if(op.kind==='chapters'){c.history??={};c.history.chapters??=[];r={id:op.id,title:title(op.title),order:Math.max(-1,...c.history.chapters.map(x=>Number(x.order)||0))+1};c.history.chapters.push(r);}
  if(op.kind==='historyEvents'){check(find(c.history?.chapters,op.chapterId),'Selecciona un capítulo');c.history.events??=[];r={id:op.id,title:title(op.title),chapterId:op.chapterId,description:op.description===undefined?'':text(op.description,12000),nodeType:op.nodeType||'story',status:'available',requirementMode:'all',requirementIds:[],linkedEntryIds:[],linkedSceneIds:[],linkedMarkerRefs:[],historyLinks:[],...historyPosition(op.x??(80+(c.history.events.length%4)*290),op.y??(80+Math.floor(c.history.events.length/4)*130))};check(HISTORY_TYPES.includes(r.nodeType),'Tipo de suceso inválido');c.history.events.push(r);}
  if(op.kind==='missions'){check(op.missionType===undefined||['main','secondary','task'].includes(op.missionType),'Invalid mission type');check(!op.chapterId||find(c.history?.chapters,op.chapterId),'Unknown chapter');c.diary??={};c.diary.missions??=[];r={id:op.id,title:title(op.title),type:op.missionType||'secondary',chapterId:op.chapterId||'',status:'undiscovered',description:'',playerText:'',infoText:'No tienes suficiente información para entenderlo todavía.',allowEarlyDiscovery:false,appearRequirements:[],continueRequirements:[],completeRequirements:[],appearMode:'all',continueMode:'all',completeMode:'all',milestones:[],entryId:'',atlasSceneIds:[],atlasMarkerIds:[],historyEventIds:[],objectEntryIds:[],reward:'',notes:''};c.diary.missions.push(r);}
  if(op.kind==='milestones'){const m=find(c.diary?.missions,op.owner);check(m,'Selecciona una misión');m.milestones??=[];r={id:op.id,title:title(op.title),description:'',status:'pending',optional:false,secret:false,requirements:[],requirementMode:'all',atlasSceneId:'',atlasMarkerId:'',historyEventId:'',notebookEntryId:'',infoText:''};m.milestones.push(r);}
  r.createdAt=now;r.updatedAt=now;
  if(['missions','milestones'].includes(op.kind)&&op.patch){
   const initialFields=op.kind==='milestones'?['description','infoText','optional','secret','requirements','requirementMode']:['description','playerText','infoText','reward','notes','allowEarlyDiscovery','appearRequirements','continueRequirements','completeRequirements','appearMode','continueMode','completeMode','order'];
   check(Object.keys(op.patch).every(k=>initialFields.includes(k)),'Invalid initial mission fields');
   c=planStory(c,{action:'edit',kind:op.kind,id:op.id,owner:op.owner,patch:op.patch},now).campaign;
  }
  return {campaign:c,ref,created:true};
 }
 check(r,'Unknown story record');
 if(op.action==='link'||op.action==='unlink'){
  check(op.kind==='historyEvents'&&['relation','requirement'].includes(op.linkKind),'Tipo de conexión inválido');
  const target=find(c.history?.events,op.targetId);check(target&&target.id!==r.id,'Selecciona otro suceso');
  if(op.linkKind==='requirement'){
   const current=target.requirementIds||[];check(Array.isArray(current),'Formato de requisitos inválido');
   const next=op.action==='link'?[...new Set([...current,r.id])]:current.filter(id=>id!==r.id);
   if(op.action==='unlink')check(current.includes(r.id),'Conexión no encontrada');
   const edited=planStory(c,{action:'edit',kind:'historyEvents',id:target.id,patch:{requirementIds:next}},now);
   return {campaign:edited.campaign,ref};
  }
  const links=r.historyLinks??[];check(Array.isArray(links)&&links.every(x=>x&&typeof x.targetId==='string'),'Formato anterior de conexiones no compatible');
  const old=links.findIndex(x=>x.targetId===target.id);
  if(op.action==='unlink'){check(old>=0,'Conexión no encontrada');links.splice(old,1);}
  else{const direction=op.direction||'directed';check(['directed','bidirectional'].includes(direction),'Dirección de conexión inválida');const label=text(op.label??'',180).trim();const relation={targetId:target.id,label,direction};if(old>=0)links[old]=relation;else{check(links.length<500,'Límite de conexiones');links.push(relation);}}
  r.historyLinks=links;if(Object.hasOwn(r,'updatedAt'))r.updatedAt=now;return {campaign:c,ref};
 }
 if(op.action==='edit'){
  const p=op.patch||{},fields={chapters:['title'],historyEvents:['title','description','chapterId','requirementIds','requirementMode','nodeType','linkedEntryIds','linkedSceneIds','linkedMarkerRefs'],missions:['title','description','chapterId','type','order','playerText','infoText','reward','notes','allowEarlyDiscovery','entryId','appearRequirements','continueRequirements','completeRequirements','appearMode','continueMode','completeMode','atlasSceneIds','atlasMarkerIds','historyEventIds','objectEntryIds'],milestones:['title','description','infoText','optional','secret','requirements','requirementMode','atlasSceneId','atlasMarkerId','historyEventId','notebookEntryId']}[op.kind];
  for(const [k,v] of Object.entries(p)){
   check(fields.includes(k),'Field not editable');
   if(k==='title')r[k]=title(v);
   else if(k==='chapterId'){check((!v&&op.kind==='missions')||find(c.history?.chapters,v),'Unknown chapter');r[k]=v;}
   else if(k==='nodeType'){check(HISTORY_TYPES.includes(v),'Invalid node type');r[k]=v;}
   else if(k==='linkedEntryIds')r[k]=refs(v,new Set((c.entries||[]).map(e=>e.id)));
   else if(k==='linkedSceneIds')r[k]=refs(v,new Set((c.atlas?.scenes||[]).map(e=>e.id)));
   else if(k==='linkedMarkerRefs')r[k]=refs(v,new Set((c.atlas?.scenes||[]).flatMap(s=>(s.markers||[]).map(m=>s.id+'::'+m.id))));
   else if(k==='entryId')linkMissionEntry(c,r,v,now);
   else if(k==='atlasSceneIds')r[k]=refs(v,new Set((c.atlas?.scenes||[]).map(s=>s.id)));
   else if(k==='atlasMarkerIds'){r[k]=refs(v,new Set(uniqueStoryMarkers(c).map(m=>m.id)));syncDiaryMarkerRefs(c,r.id,'',r[k]);}
   else if(k==='historyEventIds')r[k]=refs(v,new Set((c.history?.events||[]).map(e=>e.id)));
   else if(k==='objectEntryIds')r[k]=refs(v,new Set((c.entries||[]).filter(e=>e.type==='things').map(e=>e.id)));
   else if(['atlasSceneId','atlasMarkerId','historyEventId','notebookEntryId'].includes(k)){
    const allowed=k==='atlasSceneId'?(c.atlas?.scenes||[]):k==='atlasMarkerId'?uniqueStoryMarkers(c):k==='historyEventId'?(c.history?.events||[]):(c.entries||[]);
    check(v===''||allowed.some(e=>e.id===v),'Referencia no válida');r[k]=v;
   }
   else if(k==='order'){check(Number.isInteger(v)&&v>=0&&v<=100000,'Orden de misión inválido');r[k]=v;}
   else if(k==='type'){check(['main','secondary','task'].includes(v),'Invalid mission type');r[k]=v;}
   else if(k.endsWith('Mode'))r[k]=mode(v);
   else if(k==='requirementIds'){r[k]=refs(v,new Set((c.history?.events||[]).filter(e=>e.id!==r.id).map(e=>e.id)));const visiting=new Set(),done=new Set();function visit(id){if(done.has(id))return;check(!visiting.has(id),'Dependencia circular');visiting.add(id);for(const x of find(c.history.events,id)?.requirementIds||[])visit(x);visiting.delete(id);done.add(id);}visit(r.id);}
   else if(k.endsWith('Requirements')||k==='requirements'){const self=op.kind==='missions'?'m:'+r.id:'h:'+op.owner+':'+r.id;r[k]=refs(v,new Set(storyRequirements(c).filter(x=>x.key!==self).map(x=>x.key)));}
   else if(['optional','secret','allowEarlyDiscovery'].includes(k)){check(typeof v==='boolean','Invalid flag');r[k]=v;}
   else r[k]=text(v,k==='description'?12000:8000);
  }
  if(op.kind==='milestones'&&(Object.hasOwn(p,'atlasSceneId')||Object.hasOwn(p,'atlasMarkerId'))){
   if(r.atlasMarkerId&&r.atlasSceneId)check(uniqueStoryMarkers(c).some(m=>m.id===r.atlasMarkerId&&m.sceneId===r.atlasSceneId),'El marcador no pertenece a la escena seleccionada');
   if(Object.hasOwn(p,'atlasMarkerId'))syncDiaryMarkerRefs(c,op.owner,r.id,r.atlasMarkerId?[r.atlasMarkerId]:[]);
  }
  if(op.kind==='missions')syncMissionRelations(c,r,new Set([['entryId','ficha de misión'],['atlasSceneIds','escena de misión'],['historyEventIds','suceso de misión']].filter(([k])=>Object.hasOwn(p,k)).map(([,t])=>t)));
  if(op.kind==='missions'&&['appearRequirements','continueRequirements','completeRequirements'].some(k=>Object.hasOwn(p,k))||op.kind==='milestones'&&['requirements','optional'].some(k=>Object.hasOwn(p,k)))guardNewStoryCycles(campaign,c);
  if(Object.hasOwn(r,'updatedAt'))r.updatedAt=now;
 }else if(op.action==='position'){
  check(op.kind==='historyEvents','Only events have positions');Object.assign(r,historyPosition(op.x,op.y));if(Object.hasOwn(r,'updatedAt'))r.updatedAt=now;
 }else if(op.action==='status'){
  check(STATUS_OPTIONS[op.kind]?.includes(op.value),'Invalid status');
  if(r.status===op.value)return {campaign:c,ref};
  guardStoryStatus(c,op.kind,r,op.value);
  r.status=op.value;if(Object.hasOwn(r,'updatedAt'))r.updatedAt=now;
  const hadNarrative=!!c.forjaNarrative;
  c=planSignal(c,{type:'status',ref,value:op.value,key:op.signalKey||JSON.stringify(['story',op.kind,op.owner||'',op.id,op.value,now]),at:now}).campaign;
  if(!hadNarrative&&!c.forjaNarrative.history.length)delete c.forjaNarrative;
 }else throw Error('Unknown story operation');
 return {campaign:c,ref};
}
