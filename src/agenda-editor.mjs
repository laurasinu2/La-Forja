import {bound,hours} from './marker-hours.mjs';
import {syncCampaignNavigation} from './forja-theme.mjs';
import {openForjaDB,readCandidateProfile,undoAgenda} from './forja-db.mjs';
import {entityKey,entityRef} from './entities.mjs';
import {clockForCampaign,clockDate} from './campaign-clock.mjs';
import {agendaSnapshot,saveAgenda} from './agenda-service.mjs';
import {resolveAppearances,agendaFor,agendaStatus} from './agenda.mjs';
import {notebookTree} from './ficha-authoring.mjs';
import {mountAgendaPickers} from './agenda-pickers.mjs';
const $=id=>document.getElementById(id),uid=()=>crypto.randomUUID();
const params=new URLSearchParams(location.search);
const types={creatureCategories:'Hábitats','organisation.members':'Miembros','organisation.hierarchyLevels':'Jerarquías','organisation.objects':'Objetos de organización',entries:'Cuaderno',creatures:'Bestiario',characters:'Personajes',organisations:'Organizaciones',scenes:'Atlas',missions:'Misiones',milestones:'Hitos',historyEvents:'Historia',chapters:'Capítulos',markers:'Marcadores',markerSheets:'Fichas internas',players:'Jugadores',calendarEvents:'Calendario'};
const categories={locations:'Localizaciones',organisations:'Organizaciones',creatures:'Criaturas',quests:'Misiones',things:'Elementos'};
let opened=new Set(),treeScope='',treeLimit=150;
function show(id){if(!$(id).open)$(id).showModal();}
function close(id){if($(id).open)$(id).close();}
function closeEditor(id){if(busy)return;if(dirty&&!confirm('¿Descartar cambios sin guardar?'))return;dirty=false;taskDirty=false;close(id);}
for(const b of document.querySelectorAll('[data-agenda-close]'))b.onclick=()=>closeEditor(b.dataset.agendaClose);
for(const id of ['appearanceDialog','taskDialog'])$(id).addEventListener('cancel',e=>{e.preventDefault();closeEditor(id);});
let db,snapshot,state,clock,selected,editing=null,busy=false,dirty=false,taskDirty=false;
const status=s=>$('status').textContent=s;
const pickers=mountAgendaPickers(()=>({campaign:state.campaign,clock,db}),()=>{dirty=true;if($('taskDialog').open)taskDirty=true;fields();});
const entity=()=>state.registry.get(selected)?.ref;
const label=r=>state.registry.get(entityKey(r))?.label||r.id;
function opt(el,v,t){const o=document.createElement('option');o.value=v;o.textContent=t;el.append(o);}
function text(host,t,tag='p'){const e=document.createElement(tag);e.textContent=t;host.append(e);return e;}
function button(host,t,fn){const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=()=>{if(!busy)fn();};host.append(b);}
function values(id,items,chosen){const el=$(id);el.replaceChildren();for(const [v,t] of items)opt(el,v,t);el.value=chosen??items[0]?.[0]??'';}
function number(id){const v=$(id).value;if(v==='')throw Error('Falta un valor numérico: '+id);return Number(v);}
function fields(){
 $('useWindow').disabled=$('mode').value==='scheduled';
 $('windowFields').hidden=!$('useWindow').checked;
 $('flagFields').hidden=$('conditionType').value!=='flag';
 $('eventFields').hidden=$('conditionType').value!=='event';$('weight').parentElement.hidden=$('mode').value!=='random';if($('mode').value==='conditional')$('appearanceAdvanced').open=true;
}
function resetAppearance(a=null){
 $('appearanceError').textContent='';$('appearanceAdvanced').open=!!a?.routine?.condition;
 editing=a;const r=a?.routine||{},w=r.window,d=clockDate(clock);
 $('appearanceTitle').textContent=a?'Editar aparición':'Nueva aparición';
 const attach=entity()?.kind==='markers'&&(!a||bound(a));
 $('scene').value=a?.scene.id||(attach?entity().owner:$('scene').options[0]?.value)||'';
 $('appearanceForm').classList.toggle('attached',attach);
 $('newAppearance').textContent=entity()?.kind==='markers'?'＋ Horario':'＋ Aparición';
 $('markerNote').hidden=!attach;
 if(attach)$('markerNote').textContent=label(entity())+' · '+label(entityRef(state.campaign.id,'scenes',entity().owner))+' · El marcador conserva su posición y visibilidad. En partida solo aparece durante las franjas activas.';
 
 $('mode').value=a?.mode||'scheduled';$('visibility').value=a?.visibility||'dm';
 $('x').value=a?.position?.x??'';$('y').value=a?.position?.y??'';
 $('useWindow').checked=Boolean(w)||!a;$('start').value=w?.start??Math.min(540,clock.settings.hoursPerDay*60-1);$('end').value=w?.end??Math.min(1080,clock.settings.hoursPerDay*60);$('firstDay').value=w?.firstDay??d.day;$('lastDay').value=w?.lastDay??'';$('everyDays').value=w?.everyDays??1;
 const condition=r.condition;
 $('conditionType').value=condition?.op==='flag'?'flag':condition?.op==='status'&&condition.ref?.kind==='historyEvents'&&condition.value==='occurred'?'event':condition?'advanced':'none';
 $('flagKey').value=condition?.key||'';$('flagValue').value=String(condition?.value??true);$('event').value=condition?.ref?.id||'';
 $('exclusive').checked=r.exclusive!==false;$('priority').value=r.priority??0;$('weight').value=r.weight??1;$('override').value=r.override||'auto';fields();pickers.refresh();dirty=taskDirty;
}
function appearance(){
 const x=$('x').value,y=$('y').value;if((x==='')!==(y===''))throw Error('Indica ambas coordenadas o ninguna');
 let condition=null;const ct=$('conditionType').value;
 if(ct==='flag')condition={op:'flag',key:$('flagKey').value.trim(),value:$('flagValue').value==='true'};
 if(ct==='event')condition={op:'status',ref:entityRef(state.campaign.id,'historyEvents',$('event').value),value:'occurred'};
 if(ct==='advanced'){condition=editing?.routine?.condition;if(!condition)throw Error('No hay condición avanzada que conservar');}
 const window=$('useWindow').checked?{start:number('start'),end:number('end'),firstDay:number('firstDay'),lastDay:$('lastDay').value===''?null:number('lastDay'),everyDays:number('everyDays')}:null;
 return {...editing,...(!editing&&entity().kind==='markers'?{bindMarker:true}:{}),id:editing?.id||uid(),entity:entity(),scene:entityRef(state.campaign.id,'scenes',$('scene').value),position:x===''?null:{x:Number(x),y:Number(y)},mode:$('mode').value,visibility:$('visibility').value,routine:{...editing?.routine,window,condition,exclusive:$('exclusive').checked,priority:number('priority'),weight:number('weight'),override:$('override').value}};
}
function timeStrip(host,w){
 const day=clock.settings.hoursPerDay*60,d=clockDate(clock);
 const bar=text(host,'','div');bar.className='ledger-strip';bar.setAttribute('aria-hidden','true');
 const slots=w.start===w.end?[[0,day]]:w.start>w.end?[[0,w.end],[w.start,day]]:[[w.start,w.end]];
 for(const [from,to] of slots){
  const block=text(bar,'','i');block.style.left=100*from/day+'%';block.style.width=100*(to-from)/day+'%';
 }
 const now=text(bar,'','b');now.style.left=100*(d.hour*60+d.minute)/day+'%';
}
function draw(){
 const host=$('appearances'),tasks=$('tasks');host.replaceChildren();tasks.replaceChildren();
 const ref=entity(),resolved=resolveAppearances(state.campaign,state.document.appearances,clock);
 $('ledgerSummary').hidden=!ref;
 $('ledgerSummary').onclick=()=>{$('entity').value='';$('entity').onchange();drawLibrary();};
 $('ledgerTitle').textContent=ref?label(ref):'Resumen de campaña';
 $('ledgerType').textContent=ref?types[ref.kind]:'AGENDA · DÍA '+clockDate(clock).day;
 const scene=ref?.kind==='markers'?ref.owner:params.get('scene')||'';
 $('backAtlas').href='./forja-session.html?'+new URLSearchParams({campaign:state.campaign.id,scene,mode:params.get('mode')==='partida'?'partida':'desarrollador'});
 $('appearanceForm').hidden=!ref;$('taskForm').hidden=!ref;$('newAppearance').disabled=!ref;$('newTask').disabled=!ref;if(!ref){
  const jump=(host,key,title,subtitle)=>{
   const card=document.createElement('button');card.className='ledger-choice';text(card,title,'strong');text(card,subtitle,'small');
   card.onclick=()=>{$('entity').value=key;$('entity').onchange();drawLibrary();};host.append(card);
  };
  const schedules=resolved.filter(r=>!r.appearance.legacyMarker).sort((a,b)=>Number(b.active)-Number(a.active));
  for(const {appearance:a,active,reason} of schedules)jump(host,entityKey(a.entity),label(a.entity),hours(a)+' · '+label(a.scene)+' · '+(active?'Presente':reason));
  if(!schedules.length)text(host,'Elige un marcador para definir cuándo aparece en el Atlas.');
  for(const t of agendaFor(state.campaign).items)jump(tasks,entityKey(t.entity),t.title,label(t.entity)+' · Día '+t.day+' · '+String(t.hour).padStart(2,'0')+':'+String(t.minute).padStart(2,'0')+' · '+agendaStatus(state.campaign,t));
  if(!tasks.children.length)text(tasks,'Selecciona una ficha y añade un plan para recibir un aviso del reloj.');
  return;
 }
 const rows=resolved.filter(r=>entityKey(r.appearance.entity)===selected);
 for(const r of rows){const a=r.appearance,row=document.createElement('article');row.dataset.active=String(r.active&&!a.legacyMarker);text(row,label(a.scene)+' · '+({always:'Siempre',manual:'Manual',scheduled:'Horario',conditional:'Condición',random:'Aleatoria'}[a.mode]||a.mode),'strong');text(row,a.legacyMarker?'Marcador fijo · abre su horario para programarlo':(r.active?'Presente · ':'Ausente · ')+r.reason,'small');if(a.legacyMarker&&state.registry.has(entityKey(a.legacyMarker)))button(row,'Horario del marcador',()=>{$('entity').value=entityKey(a.legacyMarker);$('entity').onchange();drawLibrary();});
  if(!a.legacyMarker)text(row,bound(a)?'Vinculado al marcador del Atlas':a.position?'Posición en mapa':'Pendiente de colocar','small');if(a.routine?.window){const w=a.routine.window;timeStrip(row,w);text(row,hours(a)+' · Desde el día '+w.firstDay+(w.lastDay?' hasta el '+w.lastDay:'')+(w.everyDays===1?' · A diario':' · Cada '+w.everyDays+' días'),'small');}
  if(!a.legacyMarker){button(row,'Editar',()=>{if(!dirty||confirm('Descartar edición?')){clearTask();resetAppearance(a);show('appearanceDialog');}});button(row,r.active?'Forzar ausencia':'Forzar presencia',()=>{if(!dirty)operate({type:'appearance',appearance:{...a,routine:{exclusive:true,priority:0,weight:1,...a.routine,override:r.active?'absent':'present'}}});});button(row,'Restaurar rutina',()=>{if(!dirty)operate({type:'appearance',appearance:{...a,routine:{exclusive:true,priority:0,weight:1,...a.routine,override:'auto'}}});});button(row,'Quitar',()=>{if(!dirty&&confirm('Quitar esta aparición? No elimina la ficha.'))operate({type:'remove',id:a.id});});}host.append(row);
 }
 if(!rows.length)text(host,ref.kind==='markers'?'Sin restricción horaria. Añade una aparición para limitar su horario.':'Sin apariciones programadas.');
 for(const item of agendaFor(state.campaign).items.filter(t=>entityKey(t.entity)===selected)){const row=document.createElement('article');text(row,item.title,'strong');text(row,'Día '+item.day+' · '+String(item.hour).padStart(2,'0')+':'+String(item.minute).padStart(2,'0')+' · '+agendaStatus(state.campaign,item),'small');text(row,item.description);if(!agendaStatus(state.campaign,item).startsWith('Desactivado'))button(row,'Desactivar',()=>{if(!dirty&&confirm('Desactivar futuras ocurrencias?'))operate({type:'cancel',id:item.id});});tasks.append(row);}
 if(!tasks.children.length)text(tasks,'Sin planes para esta ficha.');
}
function clearTask(){ $('taskError').textContent='';$('taskForm').reset();$('day').value=clockDate(clock).day;$('hour').value=Math.min(12,clock.settings.hoursPerDay-1);$('minute').value=0;taskDirty=false;pickers.refresh(); }
function drawLibrary(){
 const host=$('agendaTree'),q=$('search').value.trim().toLocaleLowerCase('es');host.replaceChildren();let count=0;
 const items=[...state.registry.values()].filter(e=>e.ref.campaignId===state.campaign.id),groups=new Map(),byKey=new Map(items.map(e=>[entityKey(e.ref),e]));
 const matches=e=>!q||e.label.toLocaleLowerCase('es').includes(q);
 for(const e of items){if(!groups.has(e.ref.kind))groups.set(e.ref.kind,[]);groups.get(e.ref.kind).push(e);}
 function branch(d,key,name,body){const detail=document.createElement('details'),s=document.createElement('summary');s.textContent=name;detail.append(s);detail.open=!!q||opened.has(key);if(detail.open)body(detail);s.onclick=ev=>{ev.preventDefault();if(q)return;if(opened.has(key))opened.delete(key);else opened.add(key);drawLibrary();};d.append(detail);}
 function leaf(d,e,depth=0){if(count>=treeLimit)return;count++;const key=entityKey(e.ref),b=document.createElement('button');b.type='button';b.textContent=e.label;b.className='agenda-tree-item';b.style.paddingInlineStart=6+Math.min(depth,12)*10+'px';b.setAttribute('aria-current',String(key===selected));b.onclick=()=>{if(dirty&&!confirm('¿Descartar edición?'))return;selected=key;$('entity').value=key;dirty=false;clearTask();resetAppearance();draw();drawLibrary();};d.append(b);}
 for(const [kind,rows] of [...groups].sort(([a],[b])=>Number(b==='markers')-Number(a==='markers'))){const matching=rows.filter(matches);if(!matching.length)continue;
  branch(host,kind,types[kind]||kind,root=>{
   if(kind==='entries'){for(const [type,title] of Object.entries(categories)){const list=notebookTree(state.campaign,type),visible=new Set();for(let i=list.length-1;i>=0;i--){const r=list[i],e=byKey.get(entityKey({campaignId:state.campaign.id,kind:'entries',owner:'',id:r.entry.id}));if(e&&(matches(e)||r.childIds.some(id=>visible.has(id))))visible.add(r.entry.id);}if(!visible.size)continue;
    branch(root,kind+':'+type,title,d=>{let skip=null;const stack=[];for(const r of list){if(skip!==null&&r.depth>skip)continue;skip=null;if(!visible.has(r.entry.id))continue;const e=byKey.get(entityKey({campaignId:state.campaign.id,kind:'entries',owner:'',id:r.entry.id}));if(!e)continue;while(stack.length&&stack.at(-1).depth>=r.depth)stack.pop();const dest=stack.at(-1)?.host||d;if(r.childIds.length){const key=kind+':'+type+':'+r.entry.id;branch(dest,key,e.label,sub=>{leaf(sub,e);stack.push({depth:r.depth,host:sub});});if(!q&&!opened.has(key))skip=r.depth;}else leaf(dest,e);}});
   }for(const e of matching.filter(e=>!Object.hasOwn(categories,e.data.type)))leaf(root,e);
   }else{const sub=new Map();for(const e of matching){const id=e.ref.owner||e.data.categoryId||e.data.chapterId||'',owner=items.find(r=>r.ref.id===id&&['creatureCategories','scenes','missions','chapters','organisations'].includes(r.ref.kind));if(!sub.has(id))sub.set(id,{name:owner?.label||'Sin categoría',rows:[]});sub.get(id).rows.push(e);}
    for(const [id,g] of sub){if(!id)g.rows.forEach(e=>leaf(root,e));else branch(root,kind+':'+id,g.name,d=>g.rows.forEach(e=>leaf(d,e)));}
   }
  });
 }
 if(count>=treeLimit)button(host,'Mostrar más',()=>{treeLimit+=150;drawLibrary();});
}
function library(preferred){
 if(treeScope!==state.campaign.id){treeScope=state.campaign.id;opened.clear();opened.add('markers');treeLimit=150;}
 const items=[...state.registry.values()].filter(e=>e.ref.campaignId===state.campaign.id).map(e=>[entityKey(e.ref),e.label]);
 values('entity',[['','Seleccionar ficha'],...items],items.some(([k])=>k===preferred)?preferred:'');selected=$('entity').value;dirty=false;clearTask();resetAppearance();draw();drawLibrary();
}
async function load(id,preferred){
 snapshot=await readCandidateProfile(db);const campaignId=id||snapshot.profile.activeCampaignId;state=agendaSnapshot(snapshot.profile,campaignId);clock=clockForCampaign(state.campaign);
 const d=clockDate(clock);$('clock').textContent='Día '+d.day+' · '+String(d.hour).padStart(2,'0')+':'+String(d.minute).padStart(2,'0');
 values('campaign',snapshot.profile.campaigns.map(c=>[c.id,c.campaignName||c.id]),campaignId);syncCampaignNavigation(campaignId,state.campaign.campaignName);
 values('scene',(state.campaign.atlas?.scenes||[]).map(s=>[s.id,s.name||s.id]));values('event',[['','Seleccionar suceso'],...(state.campaign.history?.events||[]).map(e=>[e.id,e.title||e.id])]);
 $('start').max=clock.settings.hoursPerDay*60-1;$('end').max=clock.settings.hoursPerDay*60;$('hour').max=clock.settings.hoursPerDay-1;$('day').value=d.day;
 $('workspace').hidden=false;$('undo').disabled=false;library(preferred);status('Revisión '+snapshot.revision+' · reloj guardado · '+state.warnings.length+' avisos de vínculos previos.');
}
async function locked(fn){if(busy)return;busy=true;$('workspace').inert=true;$('campaign').disabled=true;try{await fn();}catch(e){status('Error: '+e.message);if($('appearanceDialog').open)$('appearanceError').textContent=e.message;if($('taskDialog').open)$('taskError').textContent=e.message;}finally{busy=false;$('workspace').inert=false;$('campaign').disabled=!state;}}
async function operate(op){if(!state)return;const id=state.campaign.id,key=selected;await locked(async()=>{const revision=await saveAgenda(db,id,snapshot.revision,op);close('appearanceDialog');close('taskDialog');await load(id,key);status('Guardado confirmado · revisión '+revision);});}
$('campaign').onchange=()=>{if(dirty&&!confirm('Descartar edición?')){$('campaign').value=state.campaign.id;return;}locked(()=>load($('campaign').value));};
$('search').oninput=()=>{treeLimit=150;drawLibrary();};
$('entity').onchange=()=>{if(dirty&&!confirm('Descartar edición?')){$('entity').value=selected;return;}selected=$('entity').value;clearTask();resetAppearance();draw();};
$('newAppearance').onclick=()=>{if(!dirty||confirm('Descartar edición?')){clearTask();resetAppearance();show('appearanceDialog');}};
$('newTask').onclick=()=>{if(!dirty||confirm('Descartar edición?')){dirty=false;clearTask();show('taskDialog');}};
$('appearanceForm').oninput=()=>{dirty=true;fields();};$('mode').onchange=()=>{if($('mode').value==='scheduled')$('useWindow').checked=true;fields();};
$('appearanceForm').onsubmit=e=>{e.preventDefault();try{operate({type:'appearance',appearance:appearance()});}catch(err){$('appearanceError').textContent=err.message;}};
$('taskForm').oninput=()=>{dirty=true;taskDirty=true;};
$('taskForm').onsubmit=e=>{e.preventDefault();try{operate({type:'task',item:{id:uid(),entity:entity(),title:$('taskTitle').value.trim(),description:$('taskText').value,day:number('day'),hour:number('hour'),minute:number('minute'),repeatDays:number('repeat'),blocking:$('blocking').checked}});}catch(err){$('taskError').textContent=err.message;}};
$('refresh').onclick=()=>{if(!dirty||confirm('Descartar edición?'))locked(()=>load(state?.campaign.id,selected));};
$('undo').onclick=()=>{if(!dirty&&confirm('Deshacer último guardado de agendas?'))locked(async()=>{await undoAgenda(db,state.campaign.id,snapshot.revision);await load(state.campaign.id,selected);});};
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
await locked(async()=>{db=await openForjaDB();await load(params.get('campaign'),params.get('entity'));});
