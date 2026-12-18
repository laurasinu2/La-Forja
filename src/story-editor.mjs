import {STORY_KINDS,storyRequirements,storyRecord,HISTORY_TYPES,uniqueStoryMarkers,requirementsMet} from './story-model.mjs';
import {STATUS_OPTIONS} from './narrative-engine.mjs';
const labels={chapters:'Capítulo',historyEvents:'Suceso',missions:'Misión',milestones:'Hito'};
const statusLabels={undiscovered:'Sin descubrir',available:'Disponible',active:'Activa',info:'Información parcial',completed:'Completado',failed:'Fallido',pending:'Pendiente',locked:'Bloqueado',occurred:'Ocurrido',inProgress:'En curso',discarded:'Descartado'};
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
function select(host,label,opts,value,multi=false){const l=el('label',label),s=el('select');s.setAttribute('aria-label',label);s.multiple=multi;if(multi)s.size=Math.min(8,Math.max(3,opts.length));for(const [v,t] of opts)s.add(new Option(t,v));if(multi){for(const o of s.options)o.selected=(value||[]).includes(o.value);}else s.value=value??'';l.append(s);host.append(l);return s;}
function input(host,label,value,max=180,area=false){const l=el('label',label),n=el(area?'textarea':'input');n.value=value??'';n.maxLength=max;l.append(n);host.append(l);return n;}
function submit(form,label,fn){const b=el('button',label);form.append(b);form.onsubmit=e=>{e.preventDefault();fn();};}
export function renderStoryCreate(host,c,save){
 host.replaceChildren();if(!c)return;
 const form=el('form');host.append(form);
 const kind=select(form,'Tipo de registro',STORY_KINDS.map(k=>[k,labels[k]]),'chapters'),name=input(form,'Título nuevo',''),target=el('div');form.append(target);
 let chapter,mission;
 function refresh(){target.replaceChildren();chapter=mission=null;
  if(['missions','historyEvents'].includes(kind.value))chapter=select(target,'Capítulo',[...(kind.value==='missions'?[['','Sin capítulo']]:[]),...(c.history?.chapters||[]).map(x=>[x.id,x.title])],kind.value==='missions'?'':c.history?.chapters?.[0]?.id);
  if(kind.value==='milestones')mission=select(target,'Misión',(c.diary?.missions||[]).map(x=>[x.id,x.title]),c.diary?.missions?.[0]?.id);
 }kind.onchange=refresh;refresh();
 submit(form,'Crear registro narrativo',()=>save({action:'create',kind:kind.value,title:name.value,chapterId:chapter?.value,owner:mission?.value}));
}
function renderStoryForm(host,c,item,save,changed,discard,open){
 host.replaceChildren();const ref=item?.ref;host.hidden=!ref||!STORY_KINDS.includes(ref.kind);if(host.hidden)return;const r=storyRecord(c,ref);if(!r)return;
 host.append(el('h2','Diario e Historia'),el('p','Los cambios de estado manuales se comprueban contra los requisitos y activan las reglas narrativas. Los vínculos antiguos se conservan.'));
 const form=el('form'),patch={},readers=[];host.append(form);form.addEventListener('input',changed);form.addEventListener('change',changed);
 function field(key,label,area=false,max=180){const i=input(form,label,r[key],max,area);let edited=false;i.oninput=()=>edited=true;readers.push(()=>{if(edited)patch[key]=i.value;});}
 function pick(key,label,opts,multi=false){const old=r[key];if(multi){const missing=(old||[]).filter(v=>!opts.some(([x])=>x===v));opts=[...opts,...missing.map(v=>[v,'Referencia antigua: '+v])];}else if(old!==undefined&&!opts.some(([v])=>v===old))opts=[...opts,[old,'Valor anterior: '+old]];
 const i=select(form,label,opts,old,multi);let edited=false;i.onchange=()=>edited=true;readers.push(()=>{if(edited)patch[key]=multi?[...i.selectedOptions].map(x=>x.value):i.value;});}
 function flag(key,label){const l=el('label',label),i=el('input');i.type='checkbox';i.checked=r[key]===true;l.append(i);form.append(l);let edited=false;i.onchange=()=>edited=true;readers.push(()=>{if(edited)patch[key]=i.checked;});}
 field('title','Título narrativo');
 if(ref.kind!=='chapters')field('description','Descripción narrativa',true,12000);
 if(['missions','historyEvents'].includes(ref.kind))pick('chapterId','Capítulo',[...(ref.kind==='missions'?[['','Sin capítulo']]:[]),...(c.history?.chapters||[]).map(x=>[x.id,x.title])]);
 const modes=[['all','Todos'],['any','Cualquiera']];
 if(ref.kind==='historyEvents'){pick('nodeType','Tipo de suceso',HISTORY_TYPES.map((k,i)=>[k,['Suceso','Combate','Investigación','Conversación','Objetivo','Decisión','Descubrimiento','Evento importante'][i]]));pick('linkedEntryIds','Fichas vinculadas',(c.entries||[]).map(e=>[e.id,e.name]),true);pick('linkedSceneIds','Escenas vinculadas',(c.atlas?.scenes||[]).map(s=>[s.id,s.name]),true);pick('linkedMarkerRefs','Marcadores vinculados',(c.atlas?.scenes||[]).flatMap(s=>(s.markers||[]).map(m=>[s.id+'::'+m.id,s.name+' · '+(m.name||m.alias||m.id)])),true);pick('requirementIds','Sucesos necesarios',(c.history?.events||[]).filter(e=>e.id!==r.id).map(e=>[e.id,e.title]),true);pick('requirementMode','Modo de requisitos',modes);}
 const req=storyRequirements(c).filter(x=>x.key!==(ref.kind==='missions'?'m:'+r.id:'h:'+ref.owner+':'+r.id)).map(x=>[x.key,x.label]);
 const sceneOpts=(c.atlas?.scenes||[]).map(s=>[s.id,s.name||s.id]),markerOpts=uniqueStoryMarkers(c).map(m=>[m.id,m.label]),eventOpts=(c.history?.events||[]).map(e=>[e.id,e.title]),entryOpts=(c.entries||[]).map(e=>[e.id,e.name||e.id]);
 if(ref.kind==='missions'){
  pick('entryId','Ficha de misión del Cuaderno',[['','Sin ficha'],...(c.entries||[]).filter(e=>e.type==='quests'&&(!e.diaryMissionId||e.diaryMissionId===r.id)&&!(c.diary?.missions||[]).some(m=>m.id!==r.id&&m.entryId===e.id)).map(e=>[e.id,e.name||e.id])]);
  form.append(el('p','El vínculo sincroniza el estado desde Diario; conserva el texto, imágenes y resto de datos de ambas fichas.'));
  pick('atlasSceneIds','Escenas de la misión',sceneOpts,true);pick('atlasMarkerIds','Marcadores de la misión',markerOpts,true);pick('historyEventIds','Sucesos de la misión',eventOpts,true);pick('objectEntryIds','Objetos de la misión',(c.entries||[]).filter(e=>e.type==='things').map(e=>[e.id,e.name||e.id]),true);
  pick('type','Tipo de misión',[['main','Principal'],['secondary','Secundaria'],['task','Tarea']]);for(const [k,l] of [['playerText','Texto para jugadores'],['infoText','Información parcial'],['reward','Recompensa'],['notes','Notas DM']])field(k,l,true,8000);flag('allowEarlyDiscovery','Permitir descubrimiento temprano');
  for(const [k,l] of [['appear','Aparición'],['continue','Continuación'],['complete','Finalización']]){pick(k+'Requirements','Requisitos de '+l,req,true);pick(k+'Mode','Modo de '+l,modes);}
 }
 if(ref.kind==='milestones'){pick('atlasSceneId','Escena del hito',[['','Sin escena'],...sceneOpts]);pick('atlasMarkerId','Marcador del hito',[['','Sin marcador'],...markerOpts]);pick('historyEventId','Suceso del hito',[['','Sin suceso'],...eventOpts]);pick('notebookEntryId','Ficha del hito',[['','Sin ficha'],...entryOpts]);flag('optional','Opcional');flag('secret','Secreto');field('infoText','Información parcial',true,3000);pick('requirements','Requisitos del hito',req,true);pick('requirementMode','Modo de requisitos',modes);}
 submit(form,'Guardar registro narrativo',()=>{for(const k of Object.keys(patch))delete patch[k];for(const read of readers)read();if(Object.keys(patch).length)save({action:'edit',kind:ref.kind,id:ref.id,owner:ref.owner,patch});});
 const cancel=el('button','Descartar cambios narrativos');cancel.type='button';cancel.onclick=discard;form.append(cancel);
 if(STATUS_OPTIONS[ref.kind]){
  const state=el('form');host.append(state);const opts=STATUS_OPTIONS[ref.kind].map(v=>[v,statusLabels[v]||v]);if(!opts.some(([v])=>v===r.status))opts.push([r.status,'Estado antiguo: '+r.status]);
  const s=select(state,'Estado narrativo',opts,r.status);submit(state,'Cambiar estado',()=>save({action:'status',kind:ref.kind,id:ref.id,owner:ref.owner,value:s.value}));
 }
 if(ref.kind==='missions'){
  const list=el('div');list.append(el('h3','Hitos'));for(const h of r.milestones||[]){const b=el('button',h.title+' · '+(statusLabels[h.status]||h.status));b.type='button';b.onclick=()=>open({campaignId:c.id,kind:'milestones',owner:r.id,id:h.id});list.append(b);}host.append(list);
  const add=el('form'),t=input(add,'Título del hito','');submit(add,'Añadir hito',()=>save({action:'create',kind:'milestones',owner:ref.id,title:t.value}));host.append(add);
 }
}

/* Classic Diary interface. The candidate engine remains the sole writer. */
const missionMeta={main:['★','Principal'],secondary:['◆','Secundaria'],task:['☑','Tarea / Recado']};
function btn(label,fn,cls=''){const b=el('button',label);b.type='button';b.className=cls;b.onclick=fn;return b;}
function badge(status){const b=el('span',statusLabels[status]||status||'Sin estado');b.className='mission-status mission-status--'+status;return b;}
function statusCommand(save,ref,value){return save({action:'status',kind:ref.kind,id:ref.id,owner:ref.owner,value});}
function section(host,title,cls='mission-document'){const s=el('section');s.className=cls;s.append(el('h3',title));host.append(s);return s;}
function documentText(host,title,text,cls){if(!text)return;const s=section(host,title,cls);s.append(el('p',text));}
function linkTo(c,kind,id,owner=''){const p=new URLSearchParams({campaign:c.id,entity:JSON.stringify([c.id,kind,owner,id])});if(kind==='entries')p.set('library','notebook');if(kind==='missions'||kind==='milestones')p.set('library','missions');const query=new URLSearchParams(location.search);for(const k of ['mode','scene'])if(query.has(k))p.set(k,query.get(k));return './forja-entities.html?'+p;}
function missionLink(c,kind,id,label,owner=''){const a=el('a',label);a.href=linkTo(c,kind,id,owner);a.className='mission-link';return a;}
function checkboxList(host,label,items,old=[]){
 const details=el('details');details.className='mission-check-group';details.append(el('summary',label));
 const list=el('div');list.className='mission-ref-checklist';const known=new Set(items.map(([v])=>v));const all=[...items,...old.filter(v=>!known.has(v)).map(v=>[v,'Referencia anterior · '+v])];const controls=[];
 for(const [v,t] of all){const l=el('label');l.className='mission-ref-choice';const i=el('input');i.type='checkbox';i.value=v;i.checked=old.includes(v);l.append(i,el('span',t));list.append(l);controls.push(i);}
 if(!controls.length)list.append(el('p','Sin elementos disponibles.'));details.append(list);host.append(details);return {read:()=>controls.filter(x=>x.checked).map(x=>x.value),details};
}
export function openClassicMissionEditor(c,ref,save,{type='secondary',chapterId='',owner=''}={}){
 const existing=ref?storyRecord(c,ref):null,kind=ref?.kind||(owner?'milestones':'missions'),mission=kind==='missions',r=existing||{title:'',type,chapterId,description:'',infoText:'',playerText:'',reward:'',notes:'',allowEarlyDiscovery:true,appearMode:'all',continueMode:'all',completeMode:'all',requirements:[],requirementMode:'all'};
 const dialog=el('dialog');dialog.className='classic-mission-dialog';dialog.setAttribute('aria-label',existing?'Editar '+(mission?'misión':'hito'):'Nueva '+(mission?'misión':'etapa'));
 const form=el('form');form.className='mission-editor-dialog';const header=el('header');header.className='mission-modal-header';header.append(el('h2',existing?'Editar '+(mission?'misión':'hito'):mission?'Nueva misión':'Nuevo hito'));
 const close=btn('×',()=>requestClose(),'mission-close');close.setAttribute('aria-label','Cerrar ficha');header.append(close);form.append(header);dialog.append(form);document.body.append(dialog);
 let dirty=false,saving=false;form.addEventListener('input',()=>dirty=true);form.addEventListener('change',()=>dirty=true);
 function requestClose(){if(saving)return;if(!dirty||confirm('¿Cerrar sin guardar los cambios?'))dialog.close();}
 dialog.oncancel=e=>{e.preventDefault();requestClose();};dialog.onclose=()=>dialog.remove();
 const fields=new Map(),initial=new Map();
 function record(key,read){fields.set(key,read);initial.set(key,JSON.stringify(read()));}
 function field(host,key,label,value,max=8000,area=false){const control=input(host,label,value,max,area);if(area)control.rows=3;record(key,()=>control.value);return control;}
 function choice(host,key,label,opts,value){const choices=[...opts];if(value!==undefined&&!choices.some(([v])=>v===value))choices.push([value,'Valor anterior · '+value]);const control=select(host,label,choices,value);record(key,()=>control.value);return control;}
 function flag(host,key,label,value){const l=el('label');l.className='mission-check-row';const i=el('input');i.type='checkbox';i.checked=value===true;l.append(i,el('span',label));host.append(l);record(key,()=>i.checked);}
 function check(host,key,label,items,old){const list=checkboxList(host,label,items,old||[]);record(key,list.read);}
 const top=el('div');top.className='mission-form-grid';form.append(top);const title=field(top,'title','Nombre',r.title,180);title.required=true;
 if(mission){choice(top,'type','Tipo',Object.entries(missionMeta).map(([v,[i,l]])=>[v,i+' '+l]),r.type);choice(top,'chapterId','Capítulo',[['','Sin capítulo'],...(c.history?.chapters||[]).map(x=>[x.id,x.title||x.id])],r.chapterId||'');
  const label=el('label','Orden de misión'),order=el('input');order.type='number';order.min='0';order.max='100000';order.step='1';order.required=true;order.value=Number.isInteger(r.order)?r.order:existing?Math.max(1,(c.diary?.missions||[]).findIndex(m=>m.id===r.id)+1):(c.diary?.missions||[]).length+1;label.append(order);top.append(label);record('order',()=>order.valueAsNumber);
 }
 field(form,'description','Descripción',r.description,12000,true);
 field(form,'infoText','Texto cuando falta información',r.infoText,8000,true);
 const reqOptions=storyRequirements(c).filter(x=>x.key!==(mission?'m:'+ref?.id:'h:'+(ref?.owner||owner)+':'+ref?.id)).map(x=>[x.key,x.label]);
 const modes=[['all','Todos'],['any','Cualquiera']];
 if(mission){
  flag(form,'allowEarlyDiscovery','Puede descubrirse antes de cumplir sus requisitos',r.allowEarlyDiscovery);
  const gates=el('div');gates.className='mission-editor-gates';form.append(gates);
  for(const [k,l] of [['appear','🔒 Requisitos para aparecer'],['continue','◐ Requisitos para continuar'],['complete','✓ Requisitos para completar']]){const d=el('details');d.append(el('summary',l));const body=el('div');d.append(body);choice(body,k+'Mode','Condición',modes,r[k+'Mode']||'all');check(body,k+'Requirements','Elegir misiones, hitos y sucesos',reqOptions,r[k+'Requirements']);gates.append(d);}
  if(existing){
   const refs=el('details');refs.className='mission-editor-references';refs.append(el('summary','⌖ Referencias de campaña'));const body=el('div');refs.append(body);form.append(refs);
   choice(body,'entryId','Ficha del Cuaderno',[['','Sin ficha'],...(c.entries||[]).filter(e=>e.type==='quests'&&(!e.diaryMissionId||e.diaryMissionId===r.id)&&!(c.diary?.missions||[]).some(m=>m.id!==r.id&&m.entryId===e.id)).map(e=>[e.id,e.name||e.id])],r.entryId||'');
   check(body,'atlasSceneIds','Escenas del Atlas',(c.atlas?.scenes||[]).map(x=>[x.id,x.name||x.id]),r.atlasSceneIds);
   check(body,'atlasMarkerIds','Marcadores del Atlas',uniqueStoryMarkers(c).map(x=>[x.id,x.label]),r.atlasMarkerIds);
   check(body,'historyEventIds','Sucesos de Historia',(c.history?.events||[]).map(x=>[x.id,x.title]),r.historyEventIds);
   check(body,'objectEntryIds','Objetos del Cuaderno',(c.entries||[]).filter(e=>e.type==='things').map(e=>[e.id,e.name||e.id]),r.objectEntryIds);
  }
  const texts=el('div');texts.className='mission-form-grid';form.append(texts);field(texts,'reward','Recompensa / resultado',r.reward,8000,true);field(texts,'notes','Notas DM',r.notes,8000,true);field(form,'playerText','Texto para jugadores',r.playerText,8000,true);
 }else{
  flag(form,'optional','Opcional',r.optional);flag(form,'secret','Secreto',r.secret);
  choice(form,'requirementMode','Condición de requisitos',modes,r.requirementMode||'all');check(form,'requirements','Requisitos para este hito',reqOptions,r.requirements);
  if(existing){const refs=el('details');refs.append(el('summary','Referencias'));form.append(refs);choice(refs,'atlasSceneId','Escena del Atlas',[['','Sin escena'],...(c.atlas?.scenes||[]).map(x=>[x.id,x.name||x.id])],r.atlasSceneId||'');choice(refs,'atlasMarkerId','Marcador',[['','Sin marcador'],...uniqueStoryMarkers(c).map(x=>[x.id,x.label])],r.atlasMarkerId||'');choice(refs,'historyEventId','Suceso de Historia',[['','Sin suceso'],...(c.history?.events||[]).map(x=>[x.id,x.title])],r.historyEventId||'');choice(refs,'notebookEntryId','Ficha del Cuaderno',[['','Sin ficha'],...(c.entries||[]).map(x=>[x.id,x.name])],r.notebookEntryId||'');}
 }
 const actions=el('div');actions.className='mission-dialog-actions';const cancel=btn('Cancelar',requestClose),submitButton=el('button','Guardar '+(mission?'misión':'hito'));submitButton.type='submit';submitButton.className='mission-primary';actions.append(cancel,submitButton);form.append(actions);
 const error=el('p');error.setAttribute('role','status');form.append(error);
 form.onsubmit=async ev=>{ev.preventDefault();if(saving)return;const patch={};for(const [k,read] of fields){const value=read();if(!existing||initial.get(k)!==JSON.stringify(value))patch[k]=value;}
  if(existing&&!Object.keys(patch).length){dirty=false;dialog.close();return;}
  saving=true;submitButton.disabled=true;cancel.disabled=true;close.disabled=true;
  let op;if(existing)op={action:'edit',kind,id:ref.id,owner:ref.owner,patch};
  else if(mission){const {title,type,chapterId,...rest}=patch;op={action:'create',kind:'missions',title,missionType:type,chapterId,patch:rest};}
  else {op={action:'create',kind:'milestones',owner,title:patch.title,patch:Object.fromEntries(Object.entries(patch).filter(([k])=>k!=='title'))};}
  try{const ok=await save(op);if(ok===false){error.textContent=document.getElementById('status')?.textContent||'No se ha guardado. Revisa los campos de la ficha.';return;}dirty=false;dialog.close();}catch(e){error.textContent=e.message;}finally{saving=false;submitButton.disabled=false;cancel.disabled=false;close.disabled=false;}
 };dialog.showModal();title.focus();
}
export function renderStory(host,c,item,save,changed,discard,open){
 const ref=item?.ref;if(!ref||!['missions','milestones'].includes(ref.kind))return renderStoryForm(host,c,item,save,changed,discard,open);
 const r=storyRecord(c,ref);host.replaceChildren();host.hidden=!r;if(!r)return;
 const mission=ref.kind==='missions',m=mission?r:(c.diary?.missions||[]).find(x=>x.id===ref.owner);if(!m)return;
 const panel=el('article');panel.className='mission-sheet';host.append(panel);
 const hero=el('header');hero.className='mission-sheet__hero';const left=el('div'),kicker=el('p',(missionMeta[m.type]||['⚑','Misión']).join(' ')+' · '+((c.history?.chapters||[]).find(x=>x.id===m.chapterId)?.title||'Sin capítulo'));kicker.className='mission-sheet__kicker';left.append(kicker,el('h2',r.title),badge(r.status));hero.append(left);
 const tools=el('div');tools.className='mission-sheet__hero-actions';tools.append(btn('✎ Editar',()=>openClassicMissionEditor(c,ref,save)));
 if(mission&&m.entryId)tools.append(missionLink(c,'entries',m.entryId,'☷ Cuaderno'));if(!mission)tools.append(btn('← Misión',()=>open({campaignId:c.id,kind:'missions',owner:'',id:m.id})));hero.append(tools);panel.append(hero);
 documentText(panel,'Descripción',r.description);
 if(r.status==='info'&&r.infoText){const p=el('p','◐ '+r.infoText);p.className='mission-info-callout';panel.append(p);}
 const actions=el('div');actions.className='mission-state-actions';const states=mission?[['available','Descubrir'],['info','◐ Falta información'],['active','▶ Iniciar / continuar'],['completed','✓ Completar misión'],['failed','× Fallar'],['undiscovered','↺ Reabrir']]:[['active','▶ En curso'],['info','◐ Falta información'],['completed','✓ Completar'],['failed','× Fallar'],['pending','↺ Reabrir']];
 for(const [value,label] of states){if(value===r.status||!STATUS_OPTIONS[ref.kind]?.includes(value))continue;actions.append(btn(label,()=>statusCommand(save,ref,value),value==='completed'?'mission-primary':''));}panel.append(actions);
 const reqLabels=new Map(storyRequirements(c).map(x=>[x.key,x.label]));
 for(const [label,keys,mode] of mission?[['Para aparecer',r.appearRequirements,r.appearMode],['Para continuar',r.continueRequirements,r.continueMode],['Para completar',r.completeRequirements,r.completeMode]]:[['Requisitos del hito',r.requirements,r.requirementMode]]){
  if(!keys?.length)continue;const box=el('section');box.className='mission-requirement-summary';box.append(el('strong',label),el('span',mode==='any'?'Cualquiera':'Todos'));const chips=el('div');for(const key of keys){const met=requirementsMet(c,[key]),chip=el('span',(met?'✓ ':'○ ')+(reqLabels.get(key)||key));chip.className=met?'is-met':'';chips.append(chip);}box.append(chips);panel.append(box);
 }
 if(mission){
  const parents=(r.appearRequirements||[]).filter(x=>x.startsWith('m:')).map(x=>(c.diary?.missions||[]).find(m=>m.id===x.slice(2))).filter(Boolean),children=(c.diary?.missions||[]).filter(m=>(m.appearRequirements||[]).includes('m:'+r.id));
  if(parents.length||children.length){const route=section(panel,'Cómo encaja en la campaña','mission-route'),flow=el('div');flow.className='mission-route-flow';for(const [label,items] of [['Viene de',parents],['Puede abrir',children]]){if(!items.length)continue;const group=el('div');group.className='mission-route-group';group.append(el('small',label));for(const p of items)group.append(btn(p.title,()=>open({campaignId:c.id,kind:'missions',owner:'',id:p.id})));flow.append(group);}route.append(flow);}
  const milestones=el('section');milestones.className='mission-milestones';const heading=el('div');heading.className='mission-section-heading';heading.append(el('h3','Hitos'),btn('+ Hito',()=>openClassicMissionEditor(c,null,save,{owner:r.id})));milestones.append(heading);panel.append(milestones);
  for(const [i,h] of (r.milestones||[]).entries()){const hRef={campaignId:c.id,kind:'milestones',owner:r.id,id:h.id};const row=el('article');row.className='mission-milestone milestone--'+h.status;const rail=el('div');rail.className='mission-milestone__rail';rail.append(el('span',h.status==='completed'?'✓':String(i+1)));const content=el('div');content.className='mission-milestone__content';const header=el('div');header.className='mission-milestone__head';const copy=el('div');copy.append(el('small',(h.optional?'OPCIONAL':'HITO')+(h.secret?' · SECRETO':'')),el('h4',h.title),badge(h.status));header.append(copy,btn('✎',()=>openClassicMissionEditor(c,hRef,save)));content.append(header);if(h.description)content.append(el('p',h.description));const controls=el('div');controls.className='mission-milestone__actions';for(const [v,l] of h.status==='completed'?[['pending','↺ Reabrir']]:[['active','▶ En curso'],['completed','✓ Completar']])if(v!==h.status)controls.append(btn(l,()=>statusCommand(save,hRef,v)));content.append(controls);row.append(rail,content);milestones.append(row);}
  if(!r.milestones?.length)milestones.append(el('p','Esta misión todavía no tiene hitos.'));
  const links=[];for(const id of r.atlasSceneIds||[]){const s=(c.atlas?.scenes||[]).find(x=>x.id===id);if(!s)continue;const a=el('a','⌖ '+(s.name||id));a.href='./forja-session.html?'+new URLSearchParams({campaign:c.id,scene:id,mode:new URLSearchParams(location.search).get('mode')==='partida'?'partida':'desarrollador'});links.push(a);}
  for(const id of r.atlasMarkerIds||[]){const mk=uniqueStoryMarkers(c).find(x=>x.id===id);if(mk)links.push(missionLink(c,'markers',id,'📍 '+mk.label,mk.sceneId));}
  for(const id of r.historyEventIds||[]){const ev=(c.history?.events||[]).find(x=>x.id===id);if(ev)links.push(missionLink(c,'historyEvents',id,'⌁ '+ev.title));}
  for(const id of r.objectEntryIds||[]){const e=(c.entries||[]).find(x=>x.id===id);if(e)links.push(missionLink(c,'entries',id,'♦ '+e.name));}
  if(links.length){const box=section(panel,'Campaña relacionada','mission-links'),chips=el('div');chips.className='mission-link-chips';chips.append(...links);box.append(chips);}
  documentText(panel,'Recompensa / resultado',r.reward);documentText(panel,'Notas DM',r.notes,'mission-document mission-document--dm');
 }
}
