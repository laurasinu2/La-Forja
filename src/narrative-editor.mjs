import {syncCampaignNavigation} from './forja-theme.mjs';
import {openForjaDB,readCandidateProfile,undoNarrative} from './forja-db.mjs';
import {buildRegistry,entityKey} from './entities.mjs';
import {narrativeFor,STATUS_OPTIONS,planSignal,decideApproval,validateRule} from './narrative-engine.mjs';
import {commitNarrative} from './narrative-service.mjs';
const $=id=>document.getElementById(id);
let db,snapshot,campaign,registry,doc,editing=null,preview=null,busy=false,dirty=false;
const status=s=>$('status').textContent=s;
let referenceControl=null,referenceTypes=[],ruleOpen=new Set(['manual','clock','status']);
function switchTab(tab){if(dirty&&tab!=='rules'&&!confirm('¿Descartar cambios sin guardar?'))return;if(dirty&&tab!=='rules')closeEditor();document.querySelector('.rule-layout').hidden=tab!=='rules';for(const [id,key] of [['rulePendingPanel','pending'],['ruleStatePanel','state'],['ruleHistoryPanel','history']])$(id).hidden=tab!==key;for(const b of document.querySelectorAll('[data-rule-tab]'))b.setAttribute('aria-pressed',String(b.dataset.ruleTab===tab));}
for(const b of document.querySelectorAll('[data-rule-tab]'))b.onclick=()=>switchTab(b.dataset.ruleTab);
$('closeSimulation').onclick=()=>$('ruleSimulation').close();
$('closeReference').onclick=()=>$('ruleReference').close();
function showSimulation(){if(!$('ruleSimulation').open)$('ruleSimulation').showModal();}
function updateCounts(){
 const conditions=$('conditions').children.length,actions=$('actions').children.length;
 $('conditionCount').textContent=String(conditions);$('actionCount').textContent=String(actions);
 $('conditionEmpty').hidden=conditions>0;$('actionEmpty').hidden=actions>0;$('combinationRow').hidden=conditions<2;
}
function readableError(message){
 if(message==='Invalid rule')return 'Introduce un título válido para la regla.';
 if(message==='Rule needs 1–50 actions')return 'Añade entre 1 y 50 consecuencias.';
 if(message==='Unknown clock event')return 'Selecciona un acontecimiento del reloj.';
 if(message==='Invalid status trigger')return 'Selecciona una ficha y un estado válido.';
 return message;
}
function formMessage(message=''){$('ruleFormMessage').textContent=readableError(message);$('ruleFormMessage').hidden=!message;}
function markDirty(){dirty=true;$('ruleEditStatus').textContent='Sin guardar';$('ruleEditStatus').hidden=false;formMessage();}
function clearEditStatus(){$('ruleEditStatus').hidden=true;formMessage();}
function drawReferences(){
 const host=$('referenceTree'),q=$('referenceSearch').value.trim().toLocaleLowerCase('es');host.replaceChildren();
 const rows=[...registry.values()].filter(e=>e.ref.campaignId===campaign.id&&referenceTypes.includes(e.ref.kind)&&(!q||e.label.toLocaleLowerCase('es').includes(q)));
 const groups=new Map();for(const e of rows){if(!groups.has(e.ref.kind))groups.set(e.ref.kind,[]);groups.get(e.ref.kind).push(e);}
 function branch(parent,title,expanded=false){const d=document.createElement('details'),s=document.createElement('summary');s.textContent=title;d.open=expanded;d.append(s);parent.append(d);return d;}
 function leaf(parent,e){const key=entityKey(e.ref),b=button(parent,e.label,()=>{referenceControl.value=key;referenceControl.dispatchEvent(new Event('change',{bubbles:true}));markDirty();$('ruleReference').close();});b.className='rule-reference-leaf';b.setAttribute('aria-current',String(referenceControl.value===key));}
 for(const [kind,items] of groups){const d=branch(host,kinds[kind]||kind,!!q||groups.size===1);
  const owners=new Map();for(const e of items){const owner=e.ref.owner||e.data.chapterId||e.data.parentSceneId||'';if(!owners.has(owner))owners.set(owner,[]);owners.get(owner).push(e);}
  for(const [owner,items] of owners){let container=d;if(owner){const parent=[...registry.values()].find(e=>e.ref.campaignId===campaign.id&&e.ref.id===owner&&['missions','chapters','scenes'].includes(e.ref.kind));container=branch(d,parent?.label||'Grupo anterior',!!q);}for(const e of items)leaf(container,e);}
 }
 if(!rows.length)text(host,'Sin coincidencias.');
}
$('referenceSearch').oninput=drawReferences;

const kinds={missions:'Misión',milestones:'Hito',historyEvents:'Historia',scenes:'Escena',markers:'Marcador'};
const names={manual:'Manuales',clock:'Reloj',status:'Cambio de estado',flag:'Indicador',discovered:'Escena descubierta',unlocked:'Desbloqueo',discover:'Descubrir escena',unlock:'Desbloquear / bloquear',notice:'Aviso al DM'};
const statusNames={undiscovered:'Sin descubrir',available:'Disponible',active:'En curso',info:'Falta información',completed:'Completada',failed:'Fallida',locked:'Bloqueado',inProgress:'En curso',occurred:'Ocurrido',discarded:'Descartado',pending:'Pendiente'};
const label=r=>registry?.get(entityKey(r))?.label||r.id;
function opt(el,value,text){const o=document.createElement('option');o.value=value;o.textContent=text;el.append(o);}
function select(options,value){const s=document.createElement('select');for(const [v,t] of options)opt(s,v,t);if(value!==undefined)s.value=value;return s;}
function field(parent,title,control){const l=document.createElement('label');l.textContent=title;l.append(control);parent.append(l);return control;}
function input(value='',placeholder=''){const e=document.createElement('input');e.value=value;e.placeholder=placeholder;e.required=true;return e;}
function bool(value=true){return select([['true','Sí / verdadero'],['false','No / falso']],String(value));}
function button(parent,text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;parent.append(b);return b;}
function text(parent,s){const p=document.createElement('p');p.textContent=s;parent.append(p);return p;}
function refs(types){return [...registry.values()].filter(e=>e.ref.campaignId===campaign.id&&types.includes(e.ref.kind)).map(e=>[entityKey(e.ref),(kinds[e.ref.kind]||e.ref.kind)+' · '+e.label]);}
function refControl(parent,types,ref){const s=select([['','Seleccionar ficha'],...refs(types)],ref?entityKey(ref):'');s.hidden=true;field(parent,'Ficha',s);const b=button(s.parentElement,'Elegir ficha',()=>{referenceControl=s;referenceTypes=types;$('referenceSearch').value='';drawReferences();$('ruleReference').showModal();});function sync(){b.textContent=s.selectedOptions[0]?.textContent||'Elegir ficha';}s.addEventListener('change',sync);sync();return s;}
function chosen(el){const e=registry.get(el.value);if(!e)throw Error('Selecciona una ficha');return e.ref;}
function statusControl(parent,ref,value){const s=select([]);field(parent,'Estado',s);
 function fill(){const r=registry.get(ref.value)?.ref;s.replaceChildren();for(const v of STATUS_OPTIONS[r?.kind]||[])opt(s,v,statusNames[v]||v);if(value)s.value=value;}
 ref.onchange=()=>{value=undefined;fill();};fill();return s;}
function buildFields(host,type,initial={},action=false){
 host.replaceChildren();
 if(type==='flag'){const key=field(host,'Indicador',input(initial.key,'reliquia_recuperada')),value=field(host,'Valor',bool(initial.value));key.setAttribute('list','ruleFlagOptions');return ()=>({[action?'type':'op']:type,key:key.value.trim(),value:value.value==='true'});}
 if(type==='notice'){const e=field(host,'Mensaje',input(initial.text,'Aviso al DM'));return ()=>({type,text:e.value});}
 const types=type==='status'?Object.keys(STATUS_OPTIONS):['discovered','discover'].includes(type)?['scenes']:['scenes','markers'];
 const ref=refControl(host,types,initial.ref),value=type==='status'?statusControl(host,ref,initial.value):field(host,'Valor',bool(initial.value));
 return ()=>({[action?'type':'op']:type,ref:chosen(ref),value:type==='status'?value.value:value.value==='true'});
}
function addRow(action,initial,focus=false){
 const host=$(action?'actions':'conditions'),row=document.createElement('article'),types=action?['flag','status','discover','unlock','notice']:['flag','status','discovered','unlocked'];
 row.className='rule-clause';let neg=false;if(!action&&initial?.op==='not'){initial=initial.item;neg=true;}
 const head=document.createElement('div');head.className='rule-clause-head';row.append(head);
 const type=field(head,'Tipo',select(types.map(k=>[k,names[k]||k]),initial?.[action?'type':'op']||types[0]));
 const remove=button(head,'×',()=>{row.remove();markDirty();updateCounts();});remove.className='rule-remove';remove.title=action?'Quitar consecuencia':'Quitar condición';remove.setAttribute('aria-label',remove.title);
 const inner=document.createElement('div');inner.className='rule-clause-fields';row.append(inner);
 let read=buildFields(inner,type.value,initial||{},action);
 type.onchange=()=>{read=buildFields(inner,type.value,{},action);markDirty();};
 let invert;if(!action){invert=document.createElement('input');invert.type='checkbox';invert.checked=neg;const l=document.createElement('label');l.className='rule-invert';l.append(invert,document.createTextNode(' Invertir condición (NO)'));row.append(l);}
 row.read=()=>{const v=read();return invert?.checked?{op:'not',item:v}:v;};
 host.append(row);updateCounts();if(focus)type.focus();
}
let readTrigger;
function triggerFields(initial={}){
 const host=$('triggerFields'),type=$('trigger').value;host.replaceChildren();
 if(type==='manual'){readTrigger=()=>({type});return;}
 if(type==='clock'){const s=select([['','Seleccionar acontecimiento'],...(campaign.forjaTime?.events||[]).map(e=>[e.id,e.title])],initial.eventId||'');s.required=true;field(host,'Acontecimiento programado',s);readTrigger=()=>({type,eventId:s.value});return;}
 const ref=refControl(host,Object.keys(STATUS_OPTIONS),initial.ref),value=statusControl(host,ref,initial.value);readTrigger=()=>({type,ref:chosen(ref),value:value.value});
}
function clearPreview(){preview=null;$('simulation').replaceChildren();$('apply').hidden=true;}
function closeEditor(){editing=null;dirty=false;$('editor').hidden=true;$('editor-empty').hidden=false;$('editor-title').textContent='Reglas narrativas';clearEditStatus();clearPreview();if(doc)drawRules();}
function edit(r){
 if(busy||dirty&&!confirm('Descartar edición sin guardar?'))return;
 const initial=r||{id:crypto.randomUUID(),title:'',enabled:true,once:true,mode:'confirm',trigger:{type:'manual'},condition:{op:'all',items:[]},actions:[]};
 if(!['all','any'].includes(initial.condition.op)||initial.condition.items.some(x=>['all','any'].includes(x.op)||x.op==='not'&&['all','any','not'].includes(x.item.op))){status('Esta regla usa grupos avanzados; este editor no la modificará para evitar perder condiciones.');return;}
 editing=initial.id;dirty=false;$('editor').hidden=false;$('editor-empty').hidden=true;$('editor-title').textContent=r?'Editar regla':'Crear regla';
 $('title').value=initial.title;$('enabled').checked=initial.enabled;$('once').checked=initial.once;$('mode').value=initial.mode;
 $('trigger').value=initial.trigger.type;triggerFields(initial.trigger);$('group').value=initial.condition.op;
 $('conditions').replaceChildren();$('actions').replaceChildren();for(const c of initial.condition.items)addRow(false,c);for(const a of initial.actions)addRow(true,a);
 if(!initial.actions.length)addRow(true);clearPreview();clearEditStatus();updateCounts();drawRules();if(!r)$('title').focus();
}
function readRule(){return validateRule(campaign,{id:editing,title:$('title').value.trim(),enabled:$('enabled').checked,once:$('once').checked,mode:$('mode').value,trigger:readTrigger(),condition:{op:$('group').value,items:[...$('conditions').children].map(r=>r.read())},actions:[...$('actions').children].map(r=>r.read())});}
function describeChanges(changes){
 $('simulation').replaceChildren();
 if(!changes.length)text($('simulation'),'Sin cambios: la regla está desactivada, ya se ejecutó o no tiene coincidencias.');
 for(const h of changes){const box=document.createElement('article');text(box,h.title+' · '+({applied:'Aplicada',approvalRequested:'Requiere confirmación',conditionsNotMet:'Requisitos no cumplidos',conditionsChanged:'Los requisitos cambiaron',cyclePrevented:'Bucle evitado',rejected:'Rechazada'}[h.kind]||h.kind));for(const a of h.changes||[])text(box,a.type==='notice'?a.text:(a.ref?label(a.ref):a.key)+' · '+String(a.before)+' → '+String(a.after));$('simulation').append(box);}
}
function simulate(rule){
 clearPreview();
 const t=rule.trigger,key='preview:'+crypto.randomUUID(),at=campaign.forjaTime?.seconds??null;
 const signal=t.type==='manual'?{type:'manual',ruleId:rule.id,key,at}:t.type==='clock'?{type:'clock',eventId:t.eventId,key,at}:{type:'status',ref:t.ref,value:t.value,key,at};
 try{const r=planSignal(campaign,signal);describeChanges(r.changes);if(t.type==='manual'&&r.changes.length){preview={signal,revision:snapshot.revision};$('apply').hidden=false;}}
 catch(e){status('Simulación no realizada: '+e.message);}
}
function drawRules(){
 const host=$('rules'),q=$('ruleSearch').value.trim().toLocaleLowerCase('es');host.replaceChildren();let count=0;
 for(const type of ['manual','clock','status']){const rows=doc.rules.filter(r=>r.trigger.type===type&&(!q||r.title.toLocaleLowerCase('es').includes(q)));if(!rows.length)continue;count+=rows.length;
 const d=document.createElement('details'),s=document.createElement('summary');s.textContent=names[type]+' · '+rows.length;d.open=!!q||ruleOpen.has(type);d.append(s);s.onclick=e=>{e.preventDefault();if(q)return;if(ruleOpen.has(type))ruleOpen.delete(type);else ruleOpen.add(type);drawRules();};
 for(const r of rows){const a=document.createElement('article');a.className='rule-list-row';a.classList.toggle('is-selected',r.id===editing);const title=button(a,r.title,()=>edit(r));title.className='rule-name';title.setAttribute('aria-label','Editar '+r.title);title.setAttribute('aria-current',String(r.id===editing));const small=document.createElement('small');small.textContent=(r.enabled?'● Activa':'○ Desactivada')+' · '+(r.mode==='auto'?'Automática':'Confirmación');a.append(small);
 const controls=document.createElement('div');controls.className='rule-row-controls';button(controls,'Simular',()=>{if(!busy&&!dirty){simulate(r);showSimulation();}});button(controls,r.enabled?'Desactivar':'Activar',()=>{if(!dirty)operate({type:'enable',id:r.id,enabled:!r.enabled});});a.append(controls);d.append(a);}host.append(d);}
 if(!count){const empty=text(host,q?'Sin coincidencias.':'No hay reglas todavía.');empty.className='rule-library-empty';}
}
$('ruleSearch').oninput=()=>{if(doc)drawRules();};
function render(){
 doc=narrativeFor(campaign);const flagOptions=$('ruleFlagOptions');flagOptions.replaceChildren();for(const key of new Set(doc.flags.map(f=>f.key)))opt(flagOptions,key,key);for(const id of ['rules','pending','state','history'])$(id).replaceChildren();drawRules();$('pendingCount').textContent=doc.pending.length?String(doc.pending.length):'';
 for(const p of doc.pending){const a=document.createElement('article');text(a,p.rule.title+' · '+p.signal.type);button(a,'Previsualizar aprobación',()=>{if(!busy&&!dirty){clearPreview();try{describeChanges(decideApproval(campaign,p.id,true).changes);showSimulation();}catch(e){status(e.message);}}});button(a,'Confirmar',()=>{if(!dirty&&confirm('Aplicar las consecuencias?'))operate({type:'approval',id:p.id,approve:true});});button(a,'Rechazar',()=>{if(!dirty&&confirm('Rechazar este acontecimiento?'))operate({type:'approval',id:p.id,approve:false});});$('pending').append(a);}
 if(!doc.pending.length)text($('pending'),'Sin aprobaciones pendientes.');
 for(const f of doc.flags)text($('state'),f.key+': '+String(f.value));for(const u of doc.unlocks)text($('state'),label(u.ref)+': '+(u.value?'Desbloqueo manual':'Bloqueo manual'));
 for(const h of doc.history.slice(-60).reverse())text($('history'),h.title+' · '+h.kind);
 $('new').disabled=false;$('emptyCreate').disabled=false;$('undo').disabled=false;
}
async function load(id){
 snapshot=await readCandidateProfile(db);campaign=snapshot.profile.campaigns.find(c=>c.id===(id||snapshot.profile.activeCampaignId));if(!campaign)throw Error('Campaña inexistente');
 registry=buildRegistry(snapshot.profile);$('campaign').replaceChildren();for(const c of snapshot.profile.campaigns)opt($('campaign'),c.id,c.campaignName||c.id);$('campaign').value=campaign.id;$('campaign').disabled=false;syncCampaignNavigation(campaign.id,campaign.campaignName);
 closeEditor();render();status('Revisión '+snapshot.revision+' · '+doc.rules.length+' reglas.');
}
async function locked(fn){if(busy)return;busy=true;$('campaign').disabled=true;$('editor').inert=true;try{await fn();}catch(e){status('Error: '+e.message);if(editing)formMessage(e.message);if($('ruleSimulation').open)text($('simulation'),'Error: '+e.message);}finally{busy=false;$('campaign').disabled=!campaign;$('editor').inert=false;}}
async function operate(operation){
 if(!campaign)return;await locked(async()=>{const result=await commitNarrative(db,campaign.id,snapshot.revision,operation);await load(campaign.id);if(operation.type==='rule'){ruleOpen.add(operation.rule.trigger.type);drawRules();}describeChanges(result.changes);if(result.changes.length)showSimulation();else if($('ruleSimulation').open)$('ruleSimulation').close();status('Guardado confirmado · revisión '+result.revision);});
}
$('new').onclick=()=>edit();$('emptyCreate').onclick=()=>edit();
$('trigger').onchange=()=>{triggerFields();markDirty();};
$('addCondition').onclick=()=>{addRow(false,undefined,true);markDirty();};
$('addAction').onclick=()=>{addRow(true,undefined,true);markDirty();};
$('editor').oninput=markDirty;$('editor').onchange=markDirty;
$('editor').onsubmit=e=>{e.preventDefault();try{operate({type:'rule',rule:readRule()});}catch(err){formMessage(err.message);status(err.message);}};
$('cancel').onclick=()=>{if(!dirty||confirm('Descartar cambios?'))closeEditor();};
$('apply').onclick=()=>{if(preview&&preview.revision===snapshot.revision&&!dirty&&confirm('Ejecutar la regla sobre la campaña candidata?'))operate({type:'signal',signal:preview.signal});};
$('campaign').onchange=()=>{if(dirty&&!confirm('Descartar cambios?')){$('campaign').value=campaign.id;return;}locked(()=>load($('campaign').value));};
$('refresh').onclick=()=>{if(!dirty||confirm('Descartar cambios?'))locked(()=>load(campaign?.id));};
$('undo').onclick=()=>{if(!dirty&&confirm('Deshacer último guardado narrativo de esta campaña?'))locked(async()=>{await undoNarrative(db,campaign.id,snapshot.revision);await load(campaign.id);});};
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
await locked(async()=>{db=await openForjaDB();await load(new URLSearchParams(location.search).get('campaign'));});
