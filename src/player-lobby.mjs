import {attributes,newCharacter} from './roster-model.mjs';

const make=(tag,cls='',text='')=>{
 const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;
};
const button=(text,action,cls='')=>{
 const b=make('button',cls,text);b.type='button';b.onclick=action;return b;
};
async function portrait(file){
 if(!file?.size)return '';
 if(file.size>10*1024*1024||!['image/jpeg','image/webp','image/png'].includes(file.type))throw Error('Elige un JPG, PNG o WebP de hasta 10 MB.');
 const img=await createImageBitmap(file);
 try{
  const c=document.createElement('canvas'),s=Math.min(img.width,img.height);
  for(const size of [144,112,88,64]){
   c.width=c.height=size;
   c.getContext('2d').drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,size,size);
   const url=c.toDataURL('image/jpeg',.76);
   if(url.length<=5200)return url;
  }
  throw Error('Usa un retrato más pequeño.');
 }finally{img.close()}
}
export function playerLobby(send){
 const pin=document.getElementById('pinPanel'),picker=make('section','party-picker');
 const head=make('h2','','Elige tu personaje'),grid=make('div','party-grid'),note=make('p','party-note');
 note.setAttribute('role','status');
 picker.append(head,grid,note);pin.append(picker);
 const chooser=make('dialog','join-dialog party-chooser'),editor=make('dialog','join-dialog party-editor');
 chooser.setAttribute('aria-label','Elige tu personaje');editor.setAttribute('aria-label','Crear personaje');
 document.body.append(chooser,editor);
 let rows=[],connected=false,choice=null,pending=null,waiting=false,joined=false,stamp='';
 const form=make('form'),fields=make('div','join-fields'),error=make('p','join-error'),foot=make('div','join-foot');
 const save=make('button','join-submit','Crear personaje');save.type='submit';error.setAttribute('role','alert');
 const cancel=button('Cancelar',()=>editor.close());
 function field(key,title,type='text',limit=70,min=0,initial='',required=true,span=3){
  const label=make('label','',''+title),i=make('input');
  label.style.gridColumn='span '+span;i.type=type;i.name=key;i.required=required;
  if(type==='number'){i.min=min;i.max=limit;i.step=1}
  else if(type==='file')i.accept='image/png,image/jpeg,image/webp';
  else i.maxLength=limit;
  i.value=initial;label.append(i);fields.append(label);return i;
 }
 field('characterName','Personaje');field('role','Clase o rol (opcional)','text',60,0,'',false);
 field('name','Jugador (opcional)','text',60,0,'',false);
 const file=field('portrait','Retrato (opcional)','file',0,0,'',false);
 field('level','Nivel','number',20,1,'',true,2);
 field('maxhp','Vida máxima','number',1000000,1,'',true,2);
 field('ac','CA','number',100,0,'',true,2);
 for(const [key,title] of Object.entries(attributes))field(key,title,'number',30,1,'',true,2);
 field('speed','Velocidad','number',1000,0,30);
 field('attack','Ataque principal','text',80);
 field('hit','Acierto','number',100,-100,'',true,2);
 field('dice','Daño','text',10,0,'',true,2).placeholder='1d8';
 field('bonus','Bonif. daño','number',100,-100,0,true,2);
 field('objective','Objetivo','text',250,0,'',true,6);
 field('description','Descripción (opcional)','text',400,0,'',false);
 field('equipment','Equipo (opcional)','text',250,0,'',false);
 foot.append(cancel,save);form.append(make('h2','','Crear personaje'),fields,error,foot);
 editor.append(form);
 function draw(){
  grid.replaceChildren();
  for(const p of rows){
   const b=button('',()=>choose(p.id),'join-face');
   if(p.photo){const img=make('img');img.src=p.photo;img.alt='';b.append(img)}
   else b.append(make('b','',p.name.slice(0,1).toUpperCase()));
   b.append(make('span','',p.name));b.title=p.name;b.disabled=waiting||!!p.occupied;
   if(p.occupied){
    b.classList.add('is-taken');b.title=p.name+' · Ocupado';
    b.append(make('small','','Ocupado'));
   }
   b.setAttribute('aria-pressed',String(choice===p.id));grid.append(b);
  }
  const actions=make('div','join-actions'),guest=button('Invitado',()=>choose(''));
  guest.setAttribute('aria-pressed',String(choice===''));
  const plus=button(pending?'Editar ficha':'+',()=>{
   error.textContent='';save.textContent=connected?'Crear personaje':'Preparar personaje';
   editor.showModal();
  },'join-plus');
  plus.title='Crear personaje';plus.setAttribute('aria-label',pending?'Editar ficha preparada':'Crear personaje');
  guest.disabled=plus.disabled=waiting;actions.append(guest,plus);grid.append(actions);
  if(!connected)note.textContent=pending?'Ficha preparada. Se enviará al conectar con el DM.':choice===''?'Entrarás como invitado, sin personaje.':choice?'Personaje elegido. Esperando al DM.':'Al conectar aparecerán los personajes de la campaña del DM.';
 }
 let localCampaign='';
 function choose(id){
  if(waiting||rows.some(p=>p.id===id&&p.occupied))return;
  choice=id;pending=null;
  if(!connected&&localCampaign)try{sessionStorage.setItem('forja.seat.v1:'+localCampaign,id)}catch{}
  if(connected){waiting=true;note.textContent='Entrando…';send({type:'party-action',action:'pick',id})}
  draw();
 }
 function submit(){
  waiting=true;note.textContent='Creando personaje…';draw();send(pending);
 }
 editor.oncancel=e=>{if(waiting)e.preventDefault()};
 form.onsubmit=async e=>{
  e.preventDefault();save.disabled=true;cancel.disabled=true;error.textContent='';
  try{
   const values={};
   for(const i of fields.querySelectorAll('input'))if(i.type!=='file')values[i.name]=i.type==='number'?i.valueAsNumber:i.value;
   newCharacter(values,'draft');
   const request=pending?.request||crypto.randomUUID();
   const draft={type:'party-action',action:'create',fields:values,request,photo:await portrait(file.files[0])};
   if(JSON.stringify(draft).length>7900)throw Error('Acorta la descripción o el equipo.');
   if(!editor.open)return;
   pending=draft;choice=null;editor.close();
   if(connected)submit();else draw();
  }catch(e){error.textContent=e.message}
  finally{save.disabled=cancel.disabled=false}
 };
 chooser.oncancel=e=>{e.preventDefault();if(!waiting)choose('')};
 function reset(){
  connected=joined=waiting=false;choice=null;rows=[];stamp='';
  chooser.close();pin.append(picker);draw();
 }
 function receive(data,remote){
  if(data.error){
   if(remote){waiting=false;draw();note.textContent=data.error}
   return;
  }
  const signature=JSON.stringify(data.roster);
  if(!remote){
   if(!connected&&(signature!==stamp||localCampaign!==data.cid)){
    localCampaign=data.cid;stamp=signature;rows=data.roster;
    if(localCampaign&&!pending&&choice===null)try{
     const saved=sessionStorage.getItem('forja.seat.v1:'+localCampaign);
     if(saved===''||rows.some(p=>p.id===saved&&!p.occupied))choice=saved;
    }catch{}
    draw();
   }
   return;
  }
  if(!connected&&localCampaign&&localCampaign!==data.cid&&choice)choice=null;
  const first=!connected;connected=true;rows=data.roster;stamp=signature;
  const key='forja.seat.v1:'+data.cid;
  if(data.cid)try{
   if(data.player||data.picked)sessionStorage.setItem(key,data.player?.id||'');
   else if(data.denied||joined&&choice)sessionStorage.removeItem(key);
   else if(first&&!pending&&choice===null&&!editor.open)choice=sessionStorage.getItem(key);
  }catch{}
  if(data.denied){waiting=false;choice=null;note.textContent=data.message}
  if(waiting&&choice&&!rows.some(p=>p.id===choice)){
   waiting=false;choice=null;note.textContent='Ese personaje ya no está disponible.';
  }
  if(data.player||data.picked||joined){
   choice=data.player?.id||'';
   if(data.created||data.player?.id===pending?.request&&pending){form.reset();pending=null}
   joined=true;waiting=false;chooser.close();return;
  }
  if(first){
   chooser.append(picker);note.textContent=data.denied?data.message:'Conectado con el DM';
   const editing=editor.open;
   if(editing)editor.close();
   chooser.showModal();
   if(editing){save.textContent='Crear personaje';editor.showModal();draw();return}
   if(pending){submit();return}
   if(choice===''||rows.some(p=>p.id===choice&&!p.occupied)){choose(choice);return}
   if(choice)note.textContent='Tu personaje ya no está disponible. Elige otro.';
   choice=null;
  }
  draw();
 }
 draw();return {receive,reset};
}
