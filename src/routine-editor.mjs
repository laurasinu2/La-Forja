import {mapVersion} from './world-cycle.mjs';
import {dayLength,minuteNow,stamp,parts,slotText,setRoute,routeFor,contains} from './daily-routes.mjs';
import {scenePath} from './atlas-model.mjs';
import {readCandidateMedia,writeNarrativeCampaign} from './forja-db.mjs';

function el(tag,txt='',cls=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=txt;return e;
}
function button(txt,fn,cls=''){
 const b=el('button',txt,cls);b.type='button';b.onclick=fn;return b;
}
function field(name,input){const label=el('label',name);label.append(input);return label;}
function parse(v){
 const match=/^(\d{1,2}):([0-5]\d)$/.exec(v.trim());
 return match?Number(match[1])*60+Number(match[2]):NaN;
}
export function routineText(c,m){
 const {current:s}=m.daily;
 const scene=c.atlas.scenes.find(a=>a.id===s.sceneId);
 return ['Ahora · '+(scene?.name||'Escena')+' · '+slotText(s),s.note||'Sin notas'].join('\n');
}
export function openRoutine({campaign:c,scene,marker,db,save,onClose}){
 const owner=marker.daily?.owner||scene.id,id=marker.daily?.id||marker.id;
 const limit=dayLength(c),now=minuteNow(c),scenes=c.atlas.scenes;
 const home=scenes.find(s=>s.id===owner),source=home.markers.find(m=>m.id===id);
 let observer;
 let slots=routeFor(c,owner,id),busy=false,url=null,seq=0,editing=false;
 const box=el('dialog','','daily-dialog'),body=el('div','','daily-body'),head=el('header'),title=el('div'),msg=el('div','','daily-msg');
 title.append(el('small','RUTINA DIARIA   ·   '+stamp(now)),el('strong',source.name||source.alias||'Personaje'));
 const close=()=>{if(!busy&&(!editing||confirm('¿Descartar esta franja sin guardar?')))box.close()};
 head.append(title,button('Cerrar ×',close));msg.role='status';box.append(head,body,msg);
 box.oncancel=e=>{e.preventDefault();close()};box.onkeydown=e=>e.stopPropagation();
 function clear(){observer?.disconnect();seq++;if(url)URL.revokeObjectURL(url);url=null;body.replaceChildren();msg.textContent='';}
 box.onclose=()=>{clear();box.remove();onClose()};
 document.body.append(box);
 async function persist(rows){
  if(busy)return;
  try{
   const next=setRoute(c,owner,id,rows);
   busy=true;box.inert=true;msg.textContent='Guardando…';
   const ok=await save((database,cid,rev,live)=>{
    if(cid!==c.id)throw Error('La campaña cambió.');
    return writeNarrativeCampaign(database,cid,rev,setRoute(live,owner,id,rows),'atlas');
   });
   if(!ok)throw Error('No se pudo guardar. Comprueba los datos del Atlas.');
   slots=routeFor(next,owner,id);overview();msg.textContent='Rutina guardada';
  }catch(e){msg.textContent=e.message}
  finally{busy=false;box.inert=false}
 }
 function overview(){
  clear();editing=false;box.classList.remove('picking');
  const lead=el('div','','daily-row');
  lead.append(el('span','Arrastra sobre las horas para elegir una franja.'),button('＋ Franja',()=>edit({start:now,end:Math.min(now+60,limit)}),'gold'));
  body.append(lead);
  const step=Math.ceil(limit/360)*60;
  for(let offset=0;offset<limit;offset+=step*6){
   const finish=Math.min(limit,offset+step*6),len=finish-offset;
   const scale=el('div','','daily-scale'),bar=el('div','','daily-track');
   function span(a,b,cls){
    const block=el('i','',cls);block.style.left=(a-offset)/len*100+'%';block.style.width=(b-a)/len*100+'%';bar.append(block);return block;
   }
   for(let t=offset;t<finish;t+=60){
    span(t,t+60,'daily-hour');
    if((t-offset)%step===0&&finish-t>=step/2){
     const n=el('span',stamp(t));n.style.left=(t-offset)/len*100+'%';scale.append(n);
    }
   }
   scale.append(el('span',stamp(finish)));
   for(const [i,s] of slots.entries())for(const [a,b] of parts(s,limit)){
    const start=Math.max(offset,a),end=Math.min(finish,b);
    if(start>=end)continue;
    const block=span(start,end,'daily-block');block.dataset.idx=i;
    block.textContent=scenes.find(x=>x.id===s.sceneId)?.name||'Destino';block.title=slotText(s)+' · '+block.textContent;
   }
   if(now>=offset&&now<finish)span(now,now,'daily-now');
   let gesture;
   const minute=e=>{const r=bar.getBoundingClientRect();return offset+Math.min(len,Math.max(0,Math.round((e.clientX-r.left)/r.width*len/15)*15))};
   bar.onpointerdown=e=>{
    if(e.button!==0||gesture)return;
    const t=minute(e);gesture={pointer:e.pointerId,t,x:e.clientX,index:e.target.dataset.idx,draft:span(t,t,'daily-draft')};
    bar.setPointerCapture(e.pointerId);
   };
   bar.onpointermove=e=>{
    if(gesture?.pointer!==e.pointerId)return;
    const {t,draft}=gesture,p=minute(e),a=Math.min(p,t),b=Math.max(p,t);
    draft.style.left=(a-offset)/len*100+'%';draft.style.width=(b-a)/len*100+'%';
    msg.textContent=stamp(a)+' – '+stamp(b);
   };
   bar.onpointerup=e=>{
    if(gesture?.pointer!==e.pointerId)return;
    const {t,index,x}=gesture,p=minute(e);gesture=null;
    if(index!=null&&Math.abs(e.clientX-x)<5)return edit(slots[index],Number(index));
    const a=Math.min(t,p,finish-15);
    edit({start:a,end:Math.max(t,p,a+15)});
   };
   bar.onlostpointercapture=bar.onpointercancel=()=>{gesture?.draft.remove();gesture=null;msg.textContent=''};
   body.append(scale,bar);
  }
  body.append(el('small','Fuera de las franjas vuelve a '+home.name+'. Puedes ajustar los minutos y cruzar medianoche al editar.'));
  slots.forEach((s,i)=>{
   const row=el('div','','daily-row daily-slot'),copy=el('div');
   copy.append(el('strong',slotText(s)+' · '+(scenes.find(x=>x.id===s.sceneId)?.name||'Escena eliminada')),el('small',s.note||'Sin notas'));
   if(contains(s,now))row.dataset.current='true';
   row.append(copy,button('Editar',()=>edit(s,i)),button('Eliminar',()=>{if(confirm('¿Eliminar esta franja?'))persist(slots.filter((_,k)=>k!==i))}));
   body.append(row);
  });
 }
 function edit(s,index=-1){
  clear();editing=true;box.classList.add('picking');
  const top=el('div','','daily-times'),from=el('input'),to=el('input'),select=el('select'),note=el('textarea');
  from.value=stamp(s.start);to.value=stamp(s.end);from.maxLength=to.maxLength=5;note.maxLength=2000;note.rows=2;note.value=s.note||'';note.placeholder='¿Qué está haciendo aquí?';
  for(const a of scenes)select.add(new Option(scenePath(c,a.id).map(v=>v.name).join(' › '),a.id));
  select.value=s.sceneId||scene.id;
  top.append(field('Desde',from),field('Hasta',to),field('Escena del Atlas',select));
  const port=el('div','','daily-port'),map=el('div','','daily-map'),img=el('img'),pin=el('span','✦','daily-pin'),nav=el('div','','daily-row');
  let point=index>=0?{x:s.x,y:s.y}:null,zoom=1;
  function fit(){
   if(!img.naturalWidth)return;
   const ratio=Math.min(port.clientWidth/img.naturalWidth,port.clientHeight/img.naturalHeight)*zoom;
   map.style.width=img.naturalWidth*ratio+'px';map.style.height=img.naturalHeight*ratio+'px';
  }
  function mark(){
   pin.hidden=!point;
   if(point){pin.style.left=point.x*100+'%';pin.style.top=point.y*100+'%'}
  }
  function magnify(k){zoom=k===0?1:Math.max(1,Math.min(6,zoom*k));fit();port.scrollLeft=(point?.x??.5)*map.offsetWidth-port.clientWidth/2;port.scrollTop=(point?.y??.5)*map.offsetHeight-port.clientHeight/2}
  const submit=button('Guardar franja',()=>{
   if(!point)return msg.textContent='Pulsa el mapa para elegir una posición.';
   const rows=slots.slice();rows.splice(index<0?rows.length:index,index<0?0:1,{...point,sceneId:select.value,start:parse(from.value),end:parse(to.value),note:note.value});persist(rows);
  },'gold');
  nav.append(button('‹ Volver',overview),button('−',()=>magnify(.75)),button('Ajustar',()=>magnify(0)),button('+',()=>magnify(1.5)),submit);
  body.append(top,port,field('Notas privadas',note),nav);
  observer=new ResizeObserver(fit);observer.observe(port);
  map.onclick=e=>{
   const r=map.getBoundingClientRect();point={x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};mark();msg.textContent='Posición elegida';
  };
  async function load(){
   const token=++seq,a=scenes.find(a=>a.id===select.value);zoom=1;submit.disabled=true;
   if(url)URL.revokeObjectURL(url);url=null;
   port.textContent='Cargando mapa…';msg.textContent='';
   try{
    if(!a||!mapVersion(c,a))throw Error('Elige una escena con mapa.');
    const media=await readCandidateMedia(db,mapVersion(c,a));if(token!==seq)return;
    if(!media?.blob)throw Error('No se encontró el mapa.');
    url=URL.createObjectURL(media.blob);img.src=url;img.alt=a.name;await img.decode();if(token!==seq)return;
    map.replaceChildren(img);
    for(const m of a.markers||[]){
     if(!Number.isFinite(m.x)||!Number.isFinite(m.y))continue;
     const dot=el(m.targetSceneId?'button':'span',m.targetSceneId?'↗':m.id===id&&a.id===owner?'◆':'•','daily-dot');
     dot.title=m.name||'Marcador';dot.style.left=m.x*100+'%';dot.style.top=m.y*100+'%';
     if(m.targetSceneId)dot.onclick=e=>{e.stopPropagation();select.value=m.targetSceneId;select.onchange()};
     map.append(dot);
    }
    map.append(pin);mark();port.replaceChildren(map);fit();submit.disabled=false;msg.textContent='Pulsa para colocar el marcador. Los accesos ↗ abren otras escenas.';
   }catch(e){if(token===seq)port.textContent=e.message}
  }
  select.onchange=()=>{point=null;load()};load();
 }
 overview();box.showModal();
}
