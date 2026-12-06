import {syncCampaignNavigation} from './forja-theme.mjs';
import {openForjaDB,readCandidateProfile,undoAgenda} from './forja-db.mjs';
import {entityKey,entityRef} from './entities.mjs';
import {clockForCampaign,clockDate} from './campaign-clock.mjs';
import {agendaSnapshot,saveAgenda} from './agenda-service.mjs';
import {resolveAppearances,agendaFor,agendaStatus} from './agenda.mjs';
const $=id=>document.getElementById(id),uid=()=>crypto.randomUUID();
let db,snapshot,state,clock,selected,editing=null,busy=false,dirty=false,taskDirty=false;
const status=s=>$('status').textContent=s;
const entity=()=>state.registry.get(selected)?.ref;
const label=r=>state.registry.get(entityKey(r))?.label||r.id;
function opt(el,v,t){const o=document.createElement('option');o.value=v;o.textContent=t;el.append(o);}
function text(host,t,tag='p'){const e=document.createElement(tag);e.textContent=t;host.append(e);return e;}
function button(host,t,fn){const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=()=>{if(!busy)fn();};host.append(b);}
function values(id,items,chosen){const el=$(id);el.replaceChildren();for(const [v,t] of items)opt(el,v,t);el.value=chosen??items[0]?.[0]??'';}
function number(id){const v=$(id).value;if(v==='')throw Error('Falta un valor numérico: '+id);return Number(v);}
function fields(){
 $('windowFields').hidden=!$('useWindow').checked;
 $('flagFields').hidden=$('conditionType').value!=='flag';
 $('eventFields').hidden=$('conditionType').value!=='event';
}
function resetAppearance(a=null){
 editing=a;const r=a?.routine||{},w=r.window,d=clockDate(clock);
 $('appearanceTitle').textContent=a?'Editar aparición':'Nueva aparición';
 $('scene').value=a?.scene.id||$('scene').options[0]?.value||'';
 $('mode').value=a?.mode||'scheduled';$('visibility').value=a?.visibility||'dm';
 $('x').value=a?.position?.x??'';$('y').value=a?.position?.y??'';
 $('useWindow').checked=Boolean(w)||!a;$('start').value=w?.start??Math.min(540,clock.settings.hoursPerDay*60-1);$('end').value=w?.end??Math.min(1080,clock.settings.hoursPerDay*60);$('firstDay').value=w?.firstDay??d.day;$('lastDay').value=w?.lastDay??'';$('everyDays').value=w?.everyDays??1;
 const condition=r.condition;
 $('conditionType').value=condition?.op==='flag'?'flag':condition?.op==='status'&&condition.ref?.kind==='historyEvents'&&condition.value==='occurred'?'event':condition?'advanced':'none';
 $('flagKey').value=condition?.key||'';$('flagValue').value=String(condition?.value??true);$('event').value=condition?.ref?.id||'';
 $('exclusive').checked=r.exclusive!==false;$('priority').value=r.priority??0;$('weight').value=r.weight??1;$('override').value=r.override||'auto';fields();dirty=taskDirty;
}
function appearance(){
 const x=$('x').value,y=$('y').value;if((x==='')!==(y===''))throw Error('Indica ambas coordenadas o ninguna');
 let condition=null;const ct=$('conditionType').value;
 if(ct==='flag')condition={op:'flag',key:$('flagKey').value.trim(),value:$('flagValue').value==='true'};
 if(ct==='event')condition={op:'status',ref:entityRef(state.campaign.id,'historyEvents',$('event').value),value:'occurred'};
 if(ct==='advanced'){condition=editing?.routine?.condition;if(!condition)throw Error('No hay condición avanzada que conservar');}
 const window=$('useWindow').checked?{start:number('start'),end:number('end'),firstDay:number('firstDay'),lastDay:$('lastDay').value===''?null:number('lastDay'),everyDays:number('everyDays')}:null;
 return {...editing,id:editing?.id||uid(),entity:entity(),scene:entityRef(state.campaign.id,'scenes',$('scene').value),position:x===''?null:{x:Number(x),y:Number(y)},mode:$('mode').value,visibility:$('visibility').value,routine:{...editing?.routine,window,condition,exclusive:$('exclusive').checked,priority:number('priority'),weight:number('weight'),override:$('override').value}};
}
function draw(){
 const host=$('appearances'),tasks=$('tasks');host.replaceChildren();tasks.replaceChildren();
 const ref=entity();$('appearanceForm').hidden=!ref;$('taskForm').hidden=!ref;$('newAppearance').disabled=!ref;if(!ref)return;
 const rows=resolveAppearances(state.campaign,state.document.appearances,clock).filter(r=>entityKey(r.appearance.entity)===selected);
 for(const r of rows){const a=r.appearance,row=document.createElement('article');text(row,label(a.scene)+' · '+a.mode,'strong');text(row,a.legacyMarker?'Marcador antiguo: gestionar en Atlas':(r.active?'Presente · ':'Ausente · ')+r.reason,'small');text(row,a.position?'Posición '+a.position.x+', '+a.position.y:'Pendiente de colocar','small');
  if(!a.legacyMarker){button(row,'Editar',()=>{if(!dirty||confirm('Descartar edición?')){clearTask();resetAppearance(a);}});button(row,r.active?'Forzar ausencia':'Forzar presencia',()=>{if(!dirty)operate({type:'appearance',appearance:{...a,routine:{exclusive:true,priority:0,weight:1,...a.routine,override:r.active?'absent':'present'}}});});button(row,'Restaurar rutina',()=>{if(!dirty)operate({type:'appearance',appearance:{...a,routine:{exclusive:true,priority:0,weight:1,...a.routine,override:'auto'}}});});button(row,'Quitar',()=>{if(!dirty&&confirm('Quitar esta aparición? No elimina la ficha.'))operate({type:'remove',id:a.id});});}host.append(row);
 }
 if(!rows.length)text(host,'Sin apariciones.');
 for(const item of agendaFor(state.campaign).items.filter(t=>entityKey(t.entity)===selected)){const row=document.createElement('article');text(row,item.title,'strong');text(row,'Día '+item.day+' · '+String(item.hour).padStart(2,'0')+':'+String(item.minute).padStart(2,'0')+' · '+agendaStatus(state.campaign,item),'small');text(row,item.description);if(!agendaStatus(state.campaign,item).startsWith('Desactivado'))button(row,'Desactivar',()=>{if(!dirty&&confirm('Desactivar futuras ocurrencias?'))operate({type:'cancel',id:item.id});});tasks.append(row);}
}
function clearTask(){ $('taskForm').reset();$('day').value=clockDate(clock).day;taskDirty=false; }
function library(preferred){
 const q=$('search').value.toLocaleLowerCase('es'),items=[...state.registry.values()].filter(e=>e.ref.campaignId===state.campaign.id&&e.label.toLocaleLowerCase('es').includes(q)).map(e=>[entityKey(e.ref),e.label+' · '+e.ref.kind]);
 values('entity',items,items.some(([k])=>k===preferred)?preferred:items[0]?.[0]);selected=$('entity').value;clearTask();resetAppearance();draw();
}
async function load(id,preferred){
 snapshot=await readCandidateProfile(db);const campaignId=id||snapshot.profile.activeCampaignId;state=agendaSnapshot(snapshot.profile,campaignId);clock=clockForCampaign(state.campaign);
 const d=clockDate(clock);$('clock').textContent='Día '+d.day+' · '+String(d.hour).padStart(2,'0')+':'+String(d.minute).padStart(2,'0');
 values('campaign',snapshot.profile.campaigns.map(c=>[c.id,c.campaignName||c.id]),campaignId);syncCampaignNavigation(campaignId,state.campaign.campaignName);
 values('scene',(state.campaign.atlas?.scenes||[]).map(s=>[s.id,s.name||s.id]));values('event',[['','Seleccionar suceso'],...(state.campaign.history?.events||[]).map(e=>[e.id,e.title||e.id])]);
 $('start').max=clock.settings.hoursPerDay*60-1;$('end').max=clock.settings.hoursPerDay*60;$('hour').max=clock.settings.hoursPerDay-1;$('day').value=d.day;
 $('workspace').hidden=false;$('undo').disabled=false;library(preferred);status('Revisión '+snapshot.revision+' · reloj guardado · '+state.warnings.length+' avisos de vínculos previos.');
}
async function locked(fn){if(busy)return;busy=true;$('workspace').inert=true;$('campaign').disabled=true;try{await fn();}catch(e){status('Error: '+e.message);}finally{busy=false;$('workspace').inert=false;$('campaign').disabled=!state;}}
async function operate(op){if(!state)return;const id=state.campaign.id,key=selected;await locked(async()=>{const revision=await saveAgenda(db,id,snapshot.revision,op);await load(id,key);status('Guardado confirmado · revisión '+revision);});}
$('campaign').onchange=()=>{if(dirty&&!confirm('Descartar edición?')){$('campaign').value=state.campaign.id;return;}locked(()=>load($('campaign').value));};
$('search').oninput=()=>{if(!dirty||confirm('Descartar edición?'))library(selected);};
$('entity').onchange=()=>{if(dirty&&!confirm('Descartar edición?')){$('entity').value=selected;return;}selected=$('entity').value;resetAppearance();draw();};
$('newAppearance').onclick=()=>{if(!dirty||confirm('Descartar edición?')){clearTask();resetAppearance();}};
$('appearanceForm').oninput=()=>{dirty=true;fields();};
$('appearanceForm').onsubmit=e=>{e.preventDefault();try{if(taskDirty&&!confirm('Guardar aparición y descartar el plan sin guardar?'))return;operate({type:'appearance',appearance:appearance()});}catch(err){status(err.message);}};
$('taskForm').oninput=()=>{dirty=true;taskDirty=true;};
$('taskForm').onsubmit=e=>{e.preventDefault();try{if(dirty&&!confirm('Programar el plan y descartar cambios de aparición aún sin guardar?'))return;operate({type:'task',item:{id:uid(),entity:entity(),title:$('taskTitle').value.trim(),description:$('taskText').value,day:number('day'),hour:number('hour'),minute:number('minute'),repeatDays:number('repeat'),blocking:$('blocking').checked}});}catch(err){status(err.message);}};
$('refresh').onclick=()=>{if(!dirty||confirm('Descartar edición?'))locked(()=>load(state?.campaign.id,selected));};
$('undo').onclick=()=>{if(!dirty&&confirm('Deshacer último guardado de agendas?'))locked(async()=>{await undoAgenda(db,state.campaign.id,snapshot.revision);await load(state.campaign.id,selected);});};
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
await locked(async()=>{db=await openForjaDB();await load(new URLSearchParams(location.search).get('campaign'));});
