import {readCandidateMedia} from './forja-db.mjs';
import {clockDate} from './campaign-clock.mjs';
import {calendarMonth,calendarDayItems,formatCampaignDay} from './campaign-calendar.mjs';
const $=id=>document.getElementById(id);
function make(tag,txt){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;return n;}
function button(txt,fn){const b=make('button',txt);b.type='button';b.onclick=fn;return b;}
function modal(id,title){const d=make('dialog');d.id=id;d.className='agenda-dialog';const header=make('header'),h=make('h2',title);header.append(h,button('×',()=>d.close()));d.append(header);document.body.append(d);return {d,h};}
export function mountAgendaPickers(getState,change){
 const scene=$('scene'),sceneLabel=scene.parentElement,sceneButton=button('Elegir escena',()=>{drawScenes();sceneModal.d.showModal();});scene.hidden=true;scene.required=false;sceneLabel.append(sceneButton);
 const sceneModal=modal('agendaScenes','Elegir escena'),sceneTree=make('div');sceneTree.id='agendaSceneTree';sceneModal.d.append(sceneTree);
 const x=$('x'),y=$('y'),positionRow=x.closest('.f-grid');positionRow.hidden=true;
 const positionLabel=make('p'),mapButton=button('⌖ Colocar en mapa',openMap),clear=button('Quitar posición',()=>{x.value='';y.value='';change();refreshLabels();});positionRow.after(positionLabel,mapButton,clear);
 const map=modal('agendaMap','Colocar aparición'),info=make('p'),canvas=make('div'),image=make('img'),dot=make('span'),confirm=button('Confirmar posición',()=>{if(!point)return;x.value=point.x;y.value=point.y;change();refreshLabels();map.d.close();});
 map.d.classList.add('agenda-map-dialog');canvas.id='agendaMapCanvas';image.id='agendaMapImage';image.alt='Mapa privado de la escena';image.hidden=true;dot.id='agendaMapDot';dot.hidden=true;canvas.append(image,dot);map.d.append(info,canvas,confirm);confirm.disabled=true;
 let url=null,point=null,generation=0;
 function refreshLabels(){const {campaign}=getState(),s=(campaign.atlas?.scenes||[]).find(s=>s.id===scene.value);sceneButton.textContent=s?.name||'Elegir escena';mapButton.disabled=!s?.imageId;positionLabel.textContent=x.value===''?'Sin posición en el mapa':'Posición seleccionada';clear.disabled=x.value==='';}
 function drawScenes(){
  sceneTree.replaceChildren();const rows=getState().campaign.atlas?.scenes||[],ids=new Set(rows.map(s=>s.id)),seen=new Set(),children=new Map();
  for(const s of rows){const key=ids.has(s.parentSceneId)?s.parentSceneId:'';if(!children.has(key))children.set(key,[]);children.get(key).push(s);}
  const ancestors=new Set();let current=rows.find(s=>s.id===scene.value);while(current&&!ancestors.has(current.id)){ancestors.add(current.id);current=rows.find(s=>s.id===current.parentSceneId);}
  function visit(parent,s,depth=0){if(seen.has(s.id))return;seen.add(s.id);const kids=children.get(s.id)||[],choose=button(s.name||s.id,()=>{if(scene.value!==s.id){scene.value=s.id;x.value='';y.value='';change();refreshLabels();}sceneModal.d.close();});
   if(kids.length&&depth<32){const details=make('details');details.open=ancestors.has(s.id);details.append(make('summary',s.name||s.id),choose);parent.append(details);for(const k of kids)visit(details,k,depth+1);}else parent.append(choose);
  }for(const s of children.get('')||[])visit(sceneTree,s);for(const s of rows)if(!seen.has(s.id))visit(sceneTree,s);
 }
 function cleanup(){generation++;if(url)URL.revokeObjectURL(url);url=null;image.hidden=true;image.removeAttribute('src');point=null;dot.hidden=true;confirm.disabled=true;}
 function drawDot(){dot.hidden=!point||image.hidden;confirm.disabled=dot.hidden;if(dot.hidden)return;dot.style.left=point.x*100+'%';dot.style.top=point.y*100+'%';}
 map.d.addEventListener('close',cleanup);
 async function openMap(){cleanup();const {campaign,db}=getState(),s=(campaign.atlas?.scenes||[]).find(s=>s.id===scene.value),g=generation;if(!s?.imageId)return;
  map.h.textContent=s.name||'Colocar aparición';info.textContent='Cargando mapa…';map.d.showModal();
  try{const media=await readCandidateMedia(db,s.imageId);if(g!==generation)return;if(!media?.blob)throw Error('Mapa no disponible');
   url=URL.createObjectURL(media.blob);image.src=url;await image.decode();if(g!==generation)return;image.hidden=false;point=x.value!==''?{x:Number(x.value),y:Number(y.value)}:null;drawDot();info.textContent='Pulsa sobre el mapa.';
  }catch(e){if(g===generation)info.textContent=e.message;}
 }
 image.onclick=e=>{const r=image.getBoundingClientRect();point={x:Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),y:Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))};drawDot();};
 function pair(id,host,allowEnd,read,write){
  const h=make('select'),m=make('select');h.setAttribute('aria-label',id+' · hora');m.setAttribute('aria-label',id+' · minuto');host.className='agenda-time-picker';host.replaceChildren(h,document.createTextNode(':'),m);
  const limit=getState().clock.settings.hoursPerDay;
  for(let i=0;i<limit+(allowEnd?1:0);i++)h.add(new Option(String(i).padStart(2,'0'),String(i)));
  for(let i=0;i<60;i++)m.add(new Option(String(i).padStart(2,'0'),String(i)));
  const v=read();h.value=String(Math.floor(v/60));m.value=String(v%60);m.disabled=Number(h.value)===limit;
  function update(){if(Number(h.value)===limit){m.value='0';m.disabled=true;}else m.disabled=false;write(Number(h.value)*60+Number(m.value));change();}
  h.onchange=update;m.onchange=update;
 }
 const start=$('start'),end=$('end'),hour=$('hour'),minute=$('minute'),startHost=make('span'),endHost=make('span'),taskHost=make('span');
 for(const [input,host,title] of [[start,startHost,'Desde'],[end,endHost,'Hasta'],[hour,taskHost,'Hora']]){input.type='hidden';input.parentElement.firstChild.textContent=title;input.after(host);}
 minute.type='hidden';minute.parentElement.hidden=true;$('windowHint').textContent='Si el final precede al inicio, cruza medianoche.';
 const date=modal('agendaDate','Elegir fechas');date.d.classList.add('agenda-calendar-dialog');
 const nav=make('div'),month=make('strong'),grid=make('div'),selection=make('p');nav.className='agenda-calendar-nav';grid.id='agendaDateGrid';grid.className='agenda-calendar-grid';
 let dateMode='range',offset=0,first=null,last=null;
 const prev=button('‹',()=>{if(offset>0){offset--;drawDates();}}),next=button('›',()=>{offset++;drawDates();}),today=button('Día actual',()=>{const {clock}=getState();offset=Math.floor((clockDate(clock).day-1)/clock.settings.daysPerMonth);drawDates();});
 prev.setAttribute('aria-label','Mes anterior');next.setAttribute('aria-label','Mes siguiente');nav.append(prev,month,today,next);
 const weekdays=make('div');weekdays.className='agenda-calendar-weekdays';for(const day of ['L','M','X','J','V','S','D'])weekdays.append(make('span',day));
 const firstDay=$('firstDay'),lastDay=$('lastDay'),day=$('day'),rangeLabel=make('span'),dayLabel=make('span');
 const apply=button('Confirmar selección',()=>{if(first===null||last===null)return;if(dateMode==='single')day.value=first;else{firstDay.value=Math.min(first,last);lastDay.value=Math.max(first,last);}change();refreshDates();date.d.close();});
 apply.id='agendaDateConfirm';date.d.append(nav,weekdays,grid,selection,apply);
 const rangeButton=button('Elegir días',()=>openDates('range')),dayButton=button('Elegir día',()=>openDates('single')),noEnd=button('Sin fin',()=>{lastDay.value='';change();refreshDates();});
 rangeButton.setAttribute('aria-label','Elegir días');dayButton.setAttribute('aria-label','Elegir día');noEnd.setAttribute('aria-label','Sin fin');for(const input of [firstDay,lastDay,day])input.type='hidden';
 firstDay.parentElement.firstChild.textContent='Fechas';firstDay.after(rangeLabel,rangeButton,noEnd);lastDay.parentElement.hidden=true;day.parentElement.firstChild.textContent='Fecha';day.after(dayLabel,dayButton);
 function refreshDates(){const {clock}=getState(),s=clock.settings;rangeLabel.textContent=formatCampaignDay(s,Number(firstDay.value))+(lastDay.value?' – '+formatCampaignDay(s,Number(lastDay.value)):' · sin fecha final');dayLabel.textContent=formatCampaignDay(s,Number(day.value));}
 function openDates(mode){dateMode=mode;const {clock}=getState(),n=Number((mode==='single'?day:firstDay).value)||clockDate(clock).day;offset=Math.floor((n-1)/clock.settings.daysPerMonth);first=null;last=null;date.h.textContent=mode==='single'?'Elegir día del plan':'Elegir rango de días';drawDates();date.d.showModal();}
 function drawDates(){
  const {campaign,clock}=getState(),s=clock.settings,info=calendarMonth(s,offset),current=clockDate(clock).day;
  month.textContent=info.title;prev.disabled=offset<=0;next.disabled=(offset+1)*s.daysPerMonth>=100000000;grid.replaceChildren();
  for(const n of info.days){const cell=button('',()=>{if(dateMode==='single'){first=n;last=n;}else if(first===null||last!==null){first=n;last=null;}else last=n;drawDates();});cell.dataset.day=String(n);cell.className='agenda-calendar-day';cell.disabled=n<1||n>100000000;if(cell.disabled){cell.textContent='—';grid.append(cell);continue;}
   cell.setAttribute('aria-label','Día '+n+' de campaña');cell.classList.toggle('outside',n<info.first||n>info.last);cell.classList.toggle('today',n===current);cell.classList.toggle('chosen',first!==null&&n>=Math.min(first,last??first)&&n<=Math.max(first,last??first));
   cell.append(make('strong',String((n-1)%s.daysPerMonth+1)),make('small','Día '+n));
   const events=calendarDayItems(campaign,clock,n);for(const e of events.slice(0,3)){const p=make('span',(e.time?e.time+' ':'')+e.title);p.className='agenda-calendar-event';p.title=e.title;cell.append(p);}if(events.length>3)cell.append(make('small','+'+(events.length-3)+' más'));grid.append(cell);
  }
  selection.textContent=first===null?'Selecciona '+(dateMode==='range'?'el primer y el último día.':'un día.'):(dateMode==='range'&&last===null?formatCampaignDay(s,first)+' · selecciona el último día':formatCampaignDay(s,Math.min(first,last))+(dateMode==='range'?' – '+formatCampaignDay(s,Math.max(first,last)):''));apply.disabled=first===null||last===null;
 }
 return {refresh(){refreshLabels();refreshDates();pair('Inicio',startHost,false,()=>Number(start.value),v=>start.value=v);pair('Fin',endHost,true,()=>Number(end.value),v=>end.value=v);pair('Plan',taskHost,false,()=>Number(hour.value)*60+Number(minute.value),v=>{hour.value=Math.floor(v/60);minute.value=v%60;});}};
}
