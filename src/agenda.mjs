/* Phase 7: deterministic presence, independent of rendering and real time. */
import {entityKey,validateAppearance,resolveEntity} from './entities.mjs';
import {evaluateCondition,narrativeFor} from './narrative-engine.mjs';
import {clockForCampaign,clockDate,addEvent,disableEvent,timestamp} from './campaign-clock.mjs';
const clone=v=>structuredClone(v),check=(ok,msg)=>{if(!ok)throw Error(msg);};
const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
export function validateRoutine(c,registry,a){
 validateAppearance(registry,a);check(a.entity.campaignId===c.id,'Wrong campaign');
 const clock=clockForCampaign(c),minutes=clock.settings.hoursPerDay*60;
 const r=a.routine;
 if(!r)return clone(a);
 check(typeof r.exclusive==='boolean'&&int(r.priority,-1000,1000)&&int(r.weight,1,10000)&&['auto','present','absent'].includes(r.override),'Invalid routine');
 if(r.window){const w=r.window;check(int(w.start,0,minutes-1)&&int(w.end,0,minutes)&&int(w.firstDay,1,100000000)&&int(w.everyDays,1,1000000)&& (w.lastDay===null||int(w.lastDay,w.firstDay,100000000)),'Invalid time window');}
 if(a.mode==='scheduled')check(r.window,'Scheduled appearance needs window');
 if(r.condition)evaluateCondition(c,narrativeFor(c),r.condition);
 if(a.mode==='conditional')check(r.condition||a.unlockEventId,'Conditional appearance needs requirement');
 if(a.unlockEventId)check(c.history?.events?.some(e=>e.id===a.unlockEventId),'Unknown unlock event');
 return clone(a);
}
function inWindow(d,w,dayMinutes){
 if(!w)return true;const m=d.hour*60+d.minute;
 // Overnight windows belong to the day they started.
 const overnight=w.end<w.start,anchor=overnight&&m<w.end?d.day-1:d.day;
 if(anchor<w.firstDay||(w.lastDay!==null&&anchor>w.lastDay)||(anchor-w.firstDay)%w.everyDays!==0)return false;
 return w.start===w.end||w.start===0&&w.end===dayMinutes|| (overnight?m>=w.start||m<w.end:m>=w.start&&m<w.end);
}
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
export function resolveAppearances(c,appearances,clock=clockForCampaign(c)){
 const d=clockDate(clock),groups=new Map(),result=[];
 for(const a of appearances||[]){
  if(a.entity?.campaignId!==c.id||a.scene?.campaignId!==c.id)continue;
  const r=a.routine||{},key=entityKey(a.entity);let active=false,reason='';
  try{
   if(r.override==='absent'){reason='Ausencia manual';}
   else if(r.override==='present'){active=true;reason='Presencia manual';}
   else if(a.unlockEventId&&!c.history?.events?.some(e=>e.id===a.unlockEventId&&e.status==='occurred'))reason='Suceso pendiente';
   else if(!inWindow(d,r.window,clock.settings.hoursPerDay*60))reason='Fuera de horario';
   else if(r.condition&&!evaluateCondition(c,narrativeFor(c),r.condition))reason='Requisitos pendientes';
   else if(a.mode==='manual'){reason='Activación manual pendiente';}
   else if(a.mode==='conditional'&&!r.condition&&!a.unlockEventId){reason='Sin condición configurada';}
   else if(a.mode==='scheduled'&&!r.window){reason='Sin horario configurado';}
   else{active=true;reason=a.mode==='random'?'Candidato aleatorio':'Requisitos cumplidos';}
  }catch(e){reason='Configuración inválida: '+e.message;}
  const item={appearance:a,active,reason};result.push(item);
  if(active&&!a.legacyMarker){if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);}
 }
 for(const [key,items] of groups){
  const forced=items.filter(x=>x.appearance.routine?.override==='present');
  const exclusive=items.some(x=>x.appearance.routine?.exclusive!==false);
  let candidates=forced.length?forced:items;
  if(exclusive){
   const priority=Math.max(...candidates.map(x=>x.appearance.routine?.priority??0));candidates=candidates.filter(x=>(x.appearance.routine?.priority??0)===priority);
   const regular=candidates.filter(x=>x.appearance.mode!=='random'||x.appearance.routine?.override==='present');
   if(regular.length)candidates=regular.sort((a,b)=>a.appearance.id.localeCompare(b.appearance.id)).slice(0,1);
   else{candidates.sort((a,b)=>a.appearance.id.localeCompare(b.appearance.id));const weight=x=>x.appearance.routine?.weight??1;let pick=hash(JSON.stringify([c.id,key,d.day]))%candidates.reduce((s,x)=>s+weight(x),0);let chosen=candidates[0];for(const x of candidates){if(pick<weight(x)){chosen=x;break;}pick-=weight(x);}candidates=[chosen];}
   for(const x of items)if(!candidates.includes(x)){x.active=false;x.reason='Otra aparición tiene preferencia';}
  }else{
   // Nonexclusive random rows use a stable daily weighted choice among random alternatives.
   const random=items.filter(x=>x.appearance.mode==='random'&&x.appearance.routine?.override!=='present');
   if(random.length>1){random.sort((a,b)=>a.appearance.id.localeCompare(b.appearance.id));const total=random.reduce((s,x)=>s+(x.appearance.routine?.weight??1),0);let pick=hash(JSON.stringify([c.id,key,d.day,'random']))%total;let winner=random[0];for(const x of random){const w=x.appearance.routine?.weight??1;if(pick<w){winner=x;break;}pick-=w;}for(const x of random)if(x!==winner){x.active=false;x.reason='Otra alternativa aleatoria';}}
  }
 }
 return result;
}
export function appearanceMarkers(c,appearances,sceneId){
 const existing=new Set((c.atlas?.scenes||[]).flatMap(s=>(s.markers||[]).map(m=>JSON.stringify([s.id,m.id]))));
 return resolveAppearances(c,appearances).filter(x=>x.appearance.scene.id===sceneId&&!x.appearance.bindMarker&&! (x.appearance.legacyMarker&&existing.has(JSON.stringify([x.appearance.legacyMarker.owner,x.appearance.legacyMarker.id])))).map(x=>{
  const a=x.appearance,p=a.position;
  return {id:'appearance:'+a.id,appearanceRef:a.entity,appearanceState:x.reason,appearanceActive:x.active,x:p?.x??null,y:p?.y??null,category:'appearance',visibility:a.projectionVisible===true?(a.projectionVisibility==='lit'?'lit':'visible'):'dm',icon:x.active?'●':'○',name:'Aparición',appearanceId:a.id};
 });
}
export function agendaFor(c){return clone(c.forjaAgenda??{version:1,items:[]});}
export function createAgendaItem(c,registry,item){
 const next=clone(c),doc=agendaFor(c);
 check(typeof item.id==='string'&&item.id&&item.id.length<=100&&!doc.items.some(i=>i.id===item.id),'Duplicate agenda ID');
 check(item.entity.campaignId===c.id&&resolveEntity(registry,item.entity),'Unknown agenda entity');
 check(typeof item.title==='string'&&item.title.trim()&&item.title.length<=200&&typeof item.description==='string'&&item.description.length<=8000,'Invalid agenda text');
 check(typeof item.blocking==='boolean'&&int(item.repeatDays,0,1000000),'Invalid agenda settings');
 const clock=clockForCampaign(next),at=timestamp(clock.settings,item.day,item.hour,item.minute),eventId='agenda:'+item.id;
 next.forjaTime=addEvent(clock,{id:eventId,title:item.title,description:item.description,at,repeatDays:item.repeatDays,blocking:item.blocking});
 doc.items.push({...clone(item),eventId});next.forjaAgenda=doc;return next;
}
export function cancelAgendaItem(c,id){
 const next=clone(c),doc=agendaFor(c),item=doc.items.find(i=>i.id===id);check(item,'Unknown agenda item');
 next.forjaTime=disableEvent(clockForCampaign(c),item.eventId);next.forjaAgenda=doc;return next;
}
export function agendaStatus(c,item){
 const e=c.forjaTime?.events?.find(e=>e.id===item.eventId);
 if(!e)return 'Sin evento';if(c.forjaTime.pending.some(p=>p.eventId===e.id))return e.enabled?'Aviso pendiente':'Desactivado (aviso pendiente)';if(!e.enabled)return 'Desactivado';return e.nextAt===null?'Finalizado':'Programado';
}
