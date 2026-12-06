import {syncCampaignNavigation} from './forja-theme.mjs';
import {openForjaDB,readCandidateProfile,undoNarrative} from './forja-db.mjs';
import {buildRegistry,entityKey} from './entities.mjs';
import {narrativeFor,STATUS_OPTIONS,planSignal,decideApproval,validateRule} from './narrative-engine.mjs';
import {commitNarrative} from './narrative-service.mjs';
const $=id=>document.getElementById(id);
let db,snapshot,campaign,registry,doc,editing=null,preview=null,busy=false,dirty=false;
const status=s=>$('status').textContent=s;
const kinds={missions:'Misión',milestones:'Hito',historyEvents:'Historia',scenes:'Escena',markers:'Marcador'};
const names={manual:'Manual',clock:'Reloj',status:'Cambio de estado',flag:'Indicador',discovered:'Escena descubierta',unlocked:'Desbloqueo',discover:'Descubrir escena',unlock:'Desbloquear / bloquear',notice:'Aviso al DM'};
const label=r=>registry?.get(entityKey(r))?.label||r.id;
function opt(el,value,text){const o=document.createElement('option');o.value=value;o.textContent=text;el.append(o);}
function select(options,value){const s=document.createElement('select');for(const [v,t] of options)opt(s,v,t);if(value!==undefined)s.value=value;return s;}
function field(parent,title,control){const l=document.createElement('label');l.textContent=title;l.append(control);parent.append(l);return control;}
function input(value='',placeholder=''){const e=document.createElement('input');e.value=value;e.placeholder=placeholder;e.required=true;return e;}
function bool(value=true){return select([['true','Sí / verdadero'],['false','No / falso']],String(value));}
function button(parent,text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;parent.append(b);return b;}
function text(parent,s){const p=document.createElement('p');p.textContent=s;parent.append(p);return p;}
function refs(types){return [...registry.values()].filter(e=>e.ref.campaignId===campaign.id&&types.includes(e.ref.kind)).map(e=>[entityKey(e.ref),(kinds[e.ref.kind]||e.ref.kind)+' · '+e.label]);}
function refControl(parent,types,ref){const s=select([['','Seleccionar ficha'],...refs(types)],ref?entityKey(ref):'');s.required=true;field(parent,'Ficha',s);return s;}
function chosen(el){const e=registry.get(el.value);if(!e)throw Error('Selecciona una ficha');return e.ref;}
function statusControl(parent,ref,value){const s=select([]);field(parent,'Estado',s);
 function fill(){const r=registry.get(ref.value)?.ref;s.replaceChildren();for(const v of STATUS_OPTIONS[r?.kind]||[])opt(s,v,v);if(value)s.value=value;}
 ref.onchange=()=>{value=undefined;fill();};fill();return s;}
function buildFields(host,type,initial={},action=false){
 host.replaceChildren();
 if(type==='flag'){const key=field(host,'Nombre del indicador',input(initial.key,'reliquia_recuperada')),value=field(host,'Valor',bool(initial.value));return ()=>({[action?'type':'op']:type,key:key.value.trim(),value:value.value==='true'});}
 if(type==='notice'){const e=field(host,'Mensaje',input(initial.text,'Aviso al DM'));return ()=>({type,text:e.value});}
 const types=type==='status'?Object.keys(STATUS_OPTIONS):['discovered','discover'].includes(type)?['scenes']:['scenes','markers'];
 const ref=refControl(host,types,initial.ref),value=type==='status'?statusControl(host,ref,initial.value):field(host,'Valor',bool(initial.value));
 return ()=>({[action?'type':'op']:type,ref:chosen(ref),value:type==='status'?value.value:value.value==='true'});
}
function addRow(action,initial){
 const host=$(action?'actions':'conditions'),row=document.createElement('article'),types=action?['flag','status','discover','unlock','notice']:['flag','status','discovered','unlocked'];
 let neg=false;if(!action&&initial?.op==='not'){initial=initial.item;neg=true;}
 const type=field(row,'Tipo',select(types.map(k=>[k,names[k]||k]),initial?.[action?'type':'op']||types[0]));
 let invert;if(!action){invert=document.createElement('input');invert.type='checkbox';invert.checked=neg;const l=document.createElement('label');l.append(invert,document.createTextNode(' NO (invertir condición)'));row.append(l);}
 const inner=document.createElement('div');row.append(inner);
 let read=buildFields(inner,type.value,initial||{},action);
 type.onchange=()=>{read=buildFields(inner,type.value,{},action);};
 row.read=()=>{const v=read();return invert?.checked?{op:'not',item:v}:v;};
 button(row,'Quitar',()=>{row.remove();dirty=true;});host.append(row);
}
let readTrigger;
function triggerFields(initial={}){
 const host=$('triggerFields'),type=$('trigger').value;host.replaceChildren();
 if(type==='manual'){readTrigger=()=>({type});return;}
 if(type==='clock'){const s=select([['','Seleccionar acontecimiento'],...(campaign.forjaTime?.events||[]).map(e=>[e.id,e.title])],initial.eventId||'');s.required=true;field(host,'Acontecimiento programado',s);readTrigger=()=>({type,eventId:s.value});return;}
 const ref=refControl(host,Object.keys(STATUS_OPTIONS),initial.ref),value=statusControl(host,ref,initial.value);readTrigger=()=>({type,ref:chosen(ref),value:value.value});
}
function clearPreview(){preview=null;$('simulation').replaceChildren();$('apply').hidden=true;}
function closeEditor(){editing=null;dirty=false;$('editor').hidden=true;$('editor-empty').hidden=false;clearPreview();}
function edit(r){
 if(busy||dirty&&!confirm('Descartar edición sin guardar?'))return;
 const initial=r||{id:crypto.randomUUID(),title:'',enabled:true,once:true,mode:'confirm',trigger:{type:'manual'},condition:{op:'all',items:[]},actions:[]};
 if(!['all','any'].includes(initial.condition.op)||initial.condition.items.some(x=>['all','any'].includes(x.op)||x.op==='not'&&['all','any','not'].includes(x.item.op))){status('Esta regla usa grupos avanzados; este editor no la modificará para evitar perder condiciones.');return;}
 editing=initial.id;dirty=false;$('editor').hidden=false;$('editor-empty').hidden=true;$('editor-title').textContent=r?'Editar regla':'Crear regla';
 $('title').value=initial.title;$('enabled').checked=initial.enabled;$('once').checked=initial.once;$('mode').value=initial.mode;
 $('trigger').value=initial.trigger.type;triggerFields(initial.trigger);$('group').value=initial.condition.op;
 $('conditions').replaceChildren();$('actions').replaceChildren();for(const c of initial.condition.items)addRow(false,c);for(const a of initial.actions)addRow(true,a);
 if(!initial.actions.length)addRow(true);clearPreview();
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
function render(){
 doc=narrativeFor(campaign);for(const id of ['rules','pending','state','history'])$(id).replaceChildren();
 for(const r of doc.rules){const a=document.createElement('article');text(a,r.title+' · '+(r.enabled?'Activa':'Desactivada')+' · '+names[r.trigger.type]+' · '+(r.mode==='auto'?'Automática':'Con confirmación'));button(a,'Editar',()=>edit(r));button(a,'Simular',()=>{if(!busy&&!dirty)simulate(r);});button(a,r.enabled?'Desactivar':'Activar',()=>{if(!dirty)operate({type:'enable',id:r.id,enabled:!r.enabled});});$('rules').append(a);}
 if(!doc.rules.length)text($('rules'),'No hay reglas todavía.');
 for(const p of doc.pending){const a=document.createElement('article');text(a,p.rule.title+' · '+p.signal.type);button(a,'Previsualizar aprobación',()=>{if(!busy&&!dirty){clearPreview();try{describeChanges(decideApproval(campaign,p.id,true).changes);}catch(e){status(e.message);}}});button(a,'Confirmar',()=>{if(!dirty&&confirm('Aplicar las consecuencias?'))operate({type:'approval',id:p.id,approve:true});});button(a,'Rechazar',()=>{if(!dirty&&confirm('Rechazar este acontecimiento?'))operate({type:'approval',id:p.id,approve:false});});$('pending').append(a);}
 if(!doc.pending.length)text($('pending'),'Sin aprobaciones pendientes.');
 for(const f of doc.flags)text($('state'),f.key+': '+String(f.value));for(const u of doc.unlocks)text($('state'),label(u.ref)+': '+(u.value?'Desbloqueo manual':'Bloqueo manual'));
 for(const h of doc.history.slice(-60).reverse())text($('history'),h.title+' · '+h.kind);
 $('new').disabled=false;$('undo').disabled=false;
}
async function load(id){
 snapshot=await readCandidateProfile(db);campaign=snapshot.profile.campaigns.find(c=>c.id===(id||snapshot.profile.activeCampaignId));if(!campaign)throw Error('Campaña inexistente');
 registry=buildRegistry(snapshot.profile);$('campaign').replaceChildren();for(const c of snapshot.profile.campaigns)opt($('campaign'),c.id,c.campaignName||c.id);$('campaign').value=campaign.id;$('campaign').disabled=false;syncCampaignNavigation(campaign.id,campaign.campaignName);
 closeEditor();render();status('Revisión '+snapshot.revision+' · '+doc.rules.length+' reglas.');
}
async function locked(fn){if(busy)return;busy=true;$('campaign').disabled=true;$('editor').inert=true;try{await fn();}catch(e){status('Error: '+e.message);}finally{busy=false;$('campaign').disabled=!campaign;$('editor').inert=false;}}
async function operate(operation){
 if(!campaign)return;await locked(async()=>{const result=await commitNarrative(db,campaign.id,snapshot.revision,operation);await load(campaign.id);describeChanges(result.changes);status('Guardado confirmado · revisión '+result.revision);});
}
$('new').onclick=()=>edit();
$('trigger').onchange=()=>triggerFields();
$('addCondition').onclick=()=>{addRow(false);dirty=true;};
$('addAction').onclick=()=>{addRow(true);dirty=true;};
$('editor').oninput=()=>{dirty=true;};
$('editor').onsubmit=e=>{e.preventDefault();try{operate({type:'rule',rule:readRule()});}catch(err){status(err.message);}};
$('cancel').onclick=()=>{if(!dirty||confirm('Descartar cambios?'))closeEditor();};
$('apply').onclick=()=>{if(preview&&preview.revision===snapshot.revision&&!dirty&&confirm('Ejecutar la regla sobre la campaña candidata?'))operate({type:'signal',signal:preview.signal});};
$('campaign').onchange=()=>{if(dirty&&!confirm('Descartar cambios?')){$('campaign').value=campaign.id;return;}locked(()=>load($('campaign').value));};
$('refresh').onclick=()=>{if(!dirty||confirm('Descartar cambios?'))locked(()=>load(campaign?.id));};
$('undo').onclick=()=>{if(!dirty&&confirm('Deshacer último guardado narrativo de esta campaña?'))locked(async()=>{await undoNarrative(db,campaign.id,snapshot.revision);await load(campaign.id);});};
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
await locked(async()=>{db=await openForjaDB();await load(new URLSearchParams(location.search).get('campaign'));});
