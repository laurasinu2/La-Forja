import {STORY_KINDS,storyRequirements,storyRecord,HISTORY_TYPES,uniqueStoryMarkers} from './story-model.mjs';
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
export function renderStory(host,c,item,save,changed,discard,open){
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
