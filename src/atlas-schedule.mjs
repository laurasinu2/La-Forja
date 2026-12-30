import {entityKey,entityRef} from './entities.mjs';
import {resolveAppearances,agendaFor,agendaStatus} from './agenda.mjs';
import {clockForCampaign,clockDate} from './campaign-clock.mjs';
import {bound,hours} from './marker-hours.mjs';
import {saveAgenda} from './agenda-service.mjs';

const pad=n=>String(n).padStart(2,'0');
const hm=n=>pad(Math.floor(n/60))+':'+pad(n%60);
export function minutes(value,limit,allowEnd=false){
 const parts=/^(\d{1,2}):([0-5]\d)$/.exec(value.trim());
 const n=parts?Number(parts[1])*60+Number(parts[2]):NaN;
 if(!Number.isInteger(n)||n>limit||(!allowEnd&&n===limit))throw Error('Indica una hora entre 00:00 y '+hm(limit-(allowEnd?0:1))+'.');
 return n;
}
export function scheduleRows(c,rows,ref,sceneId,appearanceId){
 const key=entityKey(ref);
 return resolveAppearances(c,rows).filter(({appearance:a})=>a.scene.id===sceneId&&entityKey(a.entity)===key&&
  (appearanceId?a.id===appearanceId:bound(a)));
}
export function editWindow(a,window,override){
 if(window.lastDay!==null&&window.lastDay<window.firstDay)throw Error('El último día debe ser igual o posterior al primero.');
 return {...a,mode:a.mode==='always'?'scheduled':a.mode,routine:{exclusive:true,priority:0,weight:1,...a.routine,window,override}};
}
export function placePanel(rect,w,h,width,height){
 const right=rect.right+12,left=rect.left-w-12;
 const x=right+w<=width-8?right:left>=8?left:(width-w)/2;
 const y=right+w>width-8&&left<8?(rect.bottom+h+20<=height?rect.bottom+12:rect.top-h-12):(rect.top+rect.bottom-h)/2;
 return [Math.max(8,Math.min(x,width-w-8)),Math.max(8,Math.min(y,height-h-8))];
}
function el(tag,txt='',cls=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=txt;return e;
}
function btn(label,run,cls=''){
 const b=el('button',label,cls);b.type='button';b.onclick=run;return b;
}
export function openSchedule({marker,ref,rect,getState,transact,onClose,onRoutine}){
 const {campaign:c,scene}=getState(),key=entityKey(ref),clock=clockForCampaign(c),d=clockDate(clock),limit=clock.settings.hoursPerDay*60;
 const box=el('dialog','','atlas-hours'),head=el('div','','ah-head'),title=el('div'),body=el('div','','ah-body'),msg=el('div','','ah-msg');
 let saving=false,dirty=false,plansOpen=false;
 title.append(el('small','Horario y planes · Día '+d.day+' · '+hm(d.hour*60+d.minute)),el('strong',marker.name||marker.alias||'Marcador'));
 const close=btn('×',dismiss);close.setAttribute('aria-label','Cerrar horario');
 head.append(title,close);box.append(head,body,msg);box.setAttribute('aria-label','Horario y planes del marcador');msg.setAttribute('role','status');
 function position(){
  const [x,y]=placePanel(rect,box.offsetWidth,box.offsetHeight,innerWidth,innerHeight);
  box.style.left=x+'px';box.style.top=y+'px';
 }
 function dismiss(){if(!saving&&(!dirty||confirm('¿Descartar cambios del horario?')))box.close();}
 box.oncancel=e=>{e.preventDefault();dismiss();};
 box.onkeydown=e=>e.stopPropagation();
 box.onclick=e=>{if(e.target===box){const r=box.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss();}};
 box.onclose=()=>{observer.disconnect();window.removeEventListener('resize',position);box.remove();onClose();};
 const observer=new ResizeObserver(position);
 async function commit(op){
  if(saving)return;
  saving=true;box.inert=true;msg.textContent='Guardando…';
  try{
   let error;
   const ok=await transact(async(db,id,rev)=>{
    try{
     if(id!==c.id||getState().scene.id!==scene.id)throw Error('La escena ha cambiado.');
     await saveAgenda(db,id,rev,op);
    }catch(e){error=e;}
   });
   if(error)throw error;
   if(!ok)throw Error('No se pudo confirmar el cambio. Revisa el Atlas.');
   overview();msg.textContent='Cambios guardados';
  }catch(e){msg.textContent=e.message==='Revision conflict'?'La campaña cambió. Actualiza el Atlas antes de guardar.':e.message;}
  finally{saving=false;box.inert=false;}
 }
 function overview(){
  dirty=false;body.replaceChildren();msg.textContent='';
  const {campaign,agendaState}=getState();
  if(onRoutine)body.append(btn('◷ Rutina diaria · Elegir destinos',()=>{box.onclose=()=>{observer.disconnect();window.removeEventListener('resize',position);box.remove();onRoutine()};box.close()},'ah-add'));
  const rows=scheduleRows(campaign,agendaState.document.appearances,ref,scene.id,marker.appearanceId);
  for(const {active,reason,appearance:a} of rows){
   const w=a.routine?.window,row=el('div','','ah-row'),summary=el('div');
   summary.append(el('strong',hours(a)),el('small',(active?'Presente':reason)+(w?' · '+(w.everyDays===1?'Diario':'Cada '+w.everyDays+' días'):'')+(w&&(w.firstDay>1||w.lastDay)?' · Días '+w.firstDay+'–'+(w.lastDay??'∞'):'')));
   row.append(summary,btn('Editar',()=>edit(a)));body.append(row);
  }
  if(!rows.length)body.append(el('small','Sin restricción horaria.'));
  if(!marker.appearanceId)body.append(btn('＋ Añadir franja',()=>edit(null),'ah-add'));
  const tasks=agendaFor(campaign).items.filter(t=>entityKey(t.entity)===key&&!agendaStatus(campaign,t).startsWith('Desactivado'));
  const plans=el('details');plans.open=plansOpen;plans.ontoggle=()=>{if(plans.isConnected)plansOpen=plans.open;};
  plans.append(el('summary','Planes · '+tasks.length));
  for(const t of tasks){
   const row=el('div','','ah-row'),info=el('div'),state=agendaStatus(campaign,t);
   info.append(el('strong',t.title),el('small','Día '+t.day+' · '+pad(t.hour)+':'+pad(t.minute)+' · '+state));
   if(t.description)info.append(el('small',t.description));row.append(info);
   if(state==='Programado')row.append(btn('Desactivar',()=>{if(confirm('¿Desactivar este plan?'))commit({type:'cancel',id:t.id});}));
   plans.append(row);
  }
  plans.append(btn('＋ Nuevo plan',()=>edit(null,true),'ah-add'));body.append(plans);
 }
 function edit(old,plan=false){
  const form=el('form'),w=old?.routine?.window,group=el('div','','ah-grid');
  function field(name,value,type='text',max=null,optional=false){
   const label=el('label',name),input=el('input');input.type=type;input.value=value;input.required=!optional;
   if(type==='number'){input.min='1';input.max=max;}else input.maxLength=max||5;
   label.append(input);group.append(label);return input;
  }
  const time=limit===1440?'time':'text';
  let name,start,end,first,last,every,override;
  if(plan){
   name=field('Plan','', 'text',200);name.parentElement.className='ah-wide';
   const next=clockDate({...clock,seconds:clock.seconds+900});
   first=field('Día',next.day,'number',100000000);start=field('Hora',hm(next.hour*60+next.minute),time);
  }else{
   start=field('Desde',hm(w?.start??Math.floor(limit*3/8)),time);
   end=field('Hasta',hm(w?.end??Math.floor(limit*3/4)),time==='time'&&w?.end!==1440?time:'text');
   first=field('Primer día',w?.firstDay??1,'number',100000000);
   last=field('Último día',w?.lastDay??'','number',100000000,true);last.placeholder='Sin fin';
   every=field('Cada (días)',w?.everyDays??1,'number',1000000);
   const label=el('label','Presencia');override=el('select');
   for(const [v,t] of [['auto','Por rutina'],['present','Siempre'],['absent','Nunca']])override.add(new Option(t,v));
   override.value=old?.routine?.override||'auto';label.append(override);group.append(label);
  }
  const actions=el('div','','ah-actions'),save=el('button','Guardar','ah-save');save.type='submit';
  if(old&&bound(old))actions.append(btn('Eliminar',()=>{if(confirm('¿Eliminar esta franja? El marcador se conserva.'))commit({type:'remove',id:old.id});},'ah-remove'));
  actions.append(btn('Cancelar',overview),save);form.append(group);
  if(!plan)form.append(el('small',old?.mode==='manual'?'Esta aparición requiere activación manual.':'Si termina antes de empezar, continúa al día siguiente. Horas iguales cubren todo el día.'));
  form.append(actions);form.oninput=()=>{dirty=true;msg.textContent='';};
  form.onsubmit=e=>{
   e.preventDefault();
   try{
    const from=minutes(start.value,limit);
    if(plan){
     if(!name.value.trim())throw Error('Escribe un título.');
     if((Number(first.value)-1)*limit*60+from*60<clock.seconds)throw Error('Elige una hora futura.');
     return commit({type:'task',item:{id:crypto.randomUUID(),entity:ref,title:name.value.trim(),description:'',day:Number(first.value),hour:Math.floor(from/60),minute:from%60,repeatDays:0,blocking:false}});
    }
    const base=old||{id:crypto.randomUUID(),entity:ref,scene:entityRef(c.id,'scenes',scene.id),bindMarker:true,mode:'scheduled',position:null,visibility:'dm'};
    const window={start:from,end:minutes(end.value,limit,true),firstDay:Number(first.value),lastDay:last.value?Number(last.value):null,everyDays:Number(every.value)};
    commit({type:'appearance',appearance:editWindow(base,window,override.value)});
   }catch(err){msg.textContent=err.message;}
  };
  msg.textContent='';body.replaceChildren(form);(name||start).focus();
 }
 document.body.append(box);overview();box.showModal();position();observer.observe(box);window.addEventListener('resize',position);
}
