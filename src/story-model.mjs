/* Diary/History authoring on the same legacy records. No implicit deletion. */
import {entityRef} from './entities.mjs';
import {planSignal,STATUS_OPTIONS} from './narrative-engine.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
const find=(a,id)=>(a||[]).find(x=>x.id===id);
export const STORY_KINDS=['chapters','historyEvents','missions','milestones'];
const title=v=>{check(typeof v==='string'&&v.trim()&&v.trim().length<=180,'Título obligatorio');return v.trim();};
const text=(v,max)=>{check(typeof v==='string'&&v.length<=max,'Texto inválido');return v;};
export const HISTORY_TYPES=['story','combat','investigation','conversation','objective','decision','discovery','milestone'];
export const HISTORY_SIZE=Object.freeze({width:3800,height:2400,nodeWidth:220,nodeHeight:108});
export function historyPosition(x,y){
 check(Number.isFinite(x)&&Number.isFinite(y),'Invalid history position');
 return {x:Math.round(Math.max(24,Math.min(HISTORY_SIZE.width-HISTORY_SIZE.nodeWidth-24,x))),y:Math.round(Math.max(24,Math.min(HISTORY_SIZE.height-HISTORY_SIZE.nodeHeight-24,y)))};
}
export function historyGraph(c,chapterId){
 const all=c.history?.events||[],nodes=all.filter(e=>e.chapterId===chapterId).map((e,i)=>({...e,...historyPosition(Number.isFinite(e.x)?e.x:80+(i%4)*290,Number.isFinite(e.y)?e.y:80+Math.floor(i/4)*130)}));
 const ids=new Set(nodes.map(e=>e.id)),edges=[],external=[];
 for(const n of nodes)for(const id of n.requirementIds||[]){if(ids.has(id))edges.push({from:id,to:n.id});else external.push({to:n.id,from:id,title:all.find(e=>e.id===id)?.title||'Suceso no encontrado'});}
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
export function requirementsMet(c,keys,mode='all'){
 const checks=(keys||[]).map(k=>{
  if(k.startsWith('m:'))return find(c.diary?.missions,k.slice(2))?.status==='completed';
  if(k.startsWith('e:'))return find(c.history?.events,k.slice(2))?.status==='occurred';
  if(k.startsWith('h:')){const [,m,h]=k.split(':');return find(find(c.diary?.missions,m)?.milestones,h)?.status==='completed';}return false;
 });
 return !checks.length|| (mode==='any'?checks.some(Boolean):checks.every(Boolean));
}
function refs(values,allowed){check(Array.isArray(values)&&values.length<=500&&new Set(values).size===values.length&&values.every(x=>allowed.has(x)),'Referencia no válida');return [...values];}
export function planStory(campaign,op,now){
 let c=structuredClone(campaign);check(typeof now==='string'&&STORY_KINDS.includes(op.kind),'Invalid operation');
 const ref=entityRef(c.id,op.kind,op.id,op.owner||'');
 let r=storyRecord(c,ref);
 if(op.action==='create'){
  check(!r&&typeof op.id==='string'&&op.id,'Duplicate ID');
  if(op.kind==='chapters'){c.history??={};c.history.chapters??=[];r={id:op.id,title:title(op.title),order:Math.max(-1,...c.history.chapters.map(x=>Number(x.order)||0))+1};c.history.chapters.push(r);}
  if(op.kind==='historyEvents'){check(find(c.history?.chapters,op.chapterId),'Selecciona un capítulo');c.history.events??=[];r={id:op.id,title:title(op.title),chapterId:op.chapterId,description:'',nodeType:'story',status:'available',requirementMode:'all',requirementIds:[],linkedEntryIds:[],linkedSceneIds:[],linkedMarkerRefs:[],...historyPosition(80+(c.history.events.length%4)*290,80+Math.floor(c.history.events.length/4)*130)};c.history.events.push(r);}
  if(op.kind==='missions'){check(!op.chapterId||find(c.history?.chapters,op.chapterId),'Unknown chapter');c.diary??={};c.diary.missions??=[];r={id:op.id,title:title(op.title),type:'secondary',chapterId:op.chapterId||'',status:'undiscovered',description:'',playerText:'',infoText:'No tienes suficiente información para entenderlo todavía.',allowEarlyDiscovery:false,appearRequirements:[],continueRequirements:[],completeRequirements:[],appearMode:'all',continueMode:'all',completeMode:'all',milestones:[],entryId:'',atlasSceneIds:[],atlasMarkerIds:[],historyEventIds:[],objectEntryIds:[],reward:'',notes:''};c.diary.missions.push(r);}
  if(op.kind==='milestones'){const m=find(c.diary?.missions,op.owner);check(m,'Selecciona una misión');m.milestones??=[];r={id:op.id,title:title(op.title),description:'',status:'pending',optional:false,secret:false,requirements:[],requirementMode:'all',atlasSceneId:'',atlasMarkerId:'',historyEventId:'',notebookEntryId:'',infoText:''};m.milestones.push(r);}
  r.createdAt=now;r.updatedAt=now;return {campaign:c,ref,created:true};
 }
 check(r,'Unknown story record');
 if(op.action==='edit'){
  const p=op.patch||{},fields={chapters:['title'],historyEvents:['title','description','chapterId','requirementIds','requirementMode','nodeType','linkedEntryIds','linkedSceneIds','linkedMarkerRefs'],missions:['title','description','chapterId','type','playerText','infoText','reward','notes','allowEarlyDiscovery','appearRequirements','continueRequirements','completeRequirements','appearMode','continueMode','completeMode'],milestones:['title','description','infoText','optional','secret','requirements','requirementMode']}[op.kind];
  for(const [k,v] of Object.entries(p)){
   check(fields.includes(k),'Field not editable');
   if(k==='title')r[k]=title(v);
   else if(k==='chapterId'){check((!v&&op.kind==='missions')||find(c.history?.chapters,v),'Unknown chapter');r[k]=v;}
   else if(k==='nodeType'){check(HISTORY_TYPES.includes(v),'Invalid node type');r[k]=v;}
   else if(k==='linkedEntryIds')r[k]=refs(v,new Set((c.entries||[]).map(e=>e.id)));
   else if(k==='linkedSceneIds')r[k]=refs(v,new Set((c.atlas?.scenes||[]).map(e=>e.id)));
   else if(k==='linkedMarkerRefs')r[k]=refs(v,new Set((c.atlas?.scenes||[]).flatMap(s=>(s.markers||[]).map(m=>s.id+'::'+m.id))));
   else if(k==='type'){check(['main','secondary','task'].includes(v),'Invalid mission type');r[k]=v;}
   else if(k.endsWith('Mode'))r[k]=mode(v);
   else if(k==='requirementIds'){r[k]=refs(v,new Set((c.history?.events||[]).filter(e=>e.id!==r.id).map(e=>e.id)));const visiting=new Set(),done=new Set();function visit(id){if(done.has(id))return;check(!visiting.has(id),'Dependencia circular');visiting.add(id);for(const x of find(c.history.events,id)?.requirementIds||[])visit(x);visiting.delete(id);done.add(id);}visit(r.id);}
   else if(k.endsWith('Requirements')||k==='requirements'){const self=op.kind==='missions'?'m:'+r.id:'h:'+op.owner+':'+r.id;r[k]=refs(v,new Set(storyRequirements(c).filter(x=>x.key!==self).map(x=>x.key)));}
   else if(['optional','secret','allowEarlyDiscovery'].includes(k)){check(typeof v==='boolean','Invalid flag');r[k]=v;}
   else r[k]=text(v,k==='description'?12000:8000);
  }
  if(Object.hasOwn(r,'updatedAt'))r.updatedAt=now;
 }else if(op.action==='position'){
  check(op.kind==='historyEvents','Only events have positions');Object.assign(r,historyPosition(op.x,op.y));if(Object.hasOwn(r,'updatedAt'))r.updatedAt=now;
 }else if(op.action==='status'){
  check(STATUS_OPTIONS[op.kind]?.includes(op.value),'Invalid status');
  if(r.status===op.value)return {campaign:c,ref};
  if(op.kind==='historyEvents'&&['occurred','inProgress','available'].includes(op.value))check(requirementsMet(c,(r.requirementIds||[]).map(id=>'e:'+id),r.requirementMode),'Requisitos del suceso pendientes');
  if(op.kind==='missions'){
   if(['available','active','completed'].includes(op.value))check(requirementsMet(c,r.appearRequirements,r.appearMode),'Requisitos de aparición pendientes');
   if(['active','completed'].includes(op.value))check(requirementsMet(c,r.continueRequirements,r.continueMode),'Requisitos de continuación pendientes');
   if(op.value==='completed')check(requirementsMet(c,r.completeRequirements,r.completeMode)&&(r.milestones||[]).every(h=>h.optional||h.status==='completed'),'Requisitos o hitos obligatorios pendientes');
  }
  if(op.kind==='milestones'&&op.value==='completed')check(requirementsMet(c,r.requirements,r.requirementMode),'Requisitos del hito pendientes');
  r.status=op.value;if(Object.hasOwn(r,'updatedAt'))r.updatedAt=now;
  if(c.forjaNarrative)c=planSignal(c,{type:'status',ref,value:op.value,key:op.signalKey,at:now}).campaign;
  for(const m of c.diary?.missions||[]){const old=find(campaign.diary?.missions,m.id);if(!old||old.status===m.status)continue;const e=find(c.entries,m.entryId);if(e?.type==='quests'&&e.diaryMissionId===m.id){e.status=m.status==='completed'?'completed':m.status==='failed'?'failed':['active','info'].includes(m.status)?'active':'notStarted';if(Object.hasOwn(e,'updatedAt'))e.updatedAt=now;}}
 }else throw Error('Unknown story operation');
 return {campaign:c,ref};
}
