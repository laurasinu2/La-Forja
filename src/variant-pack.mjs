import {difficulties,target} from './level-rewards.mjs';
export const packLimit=50;
export function radius(m){
 return Math.max(21,Math.min(52,21*(Number.isFinite(m.mapSize)?m.mapSize:1)));
}
// Search concentric rings in screen pixels so wide maps don't squash the spacing.
export function layoutPack(origin,count,width,height,occupied,size){
 if(!Number.isInteger(count)||count<1||count>packLimit||!width||!height||![origin?.x,origin?.y].every(Number.isFinite))return [];
 const gap=12,step=2*size+gap,margin=size+4,ox=origin.x*width,oy=origin.y*height;
 const used=[origin,...occupied].filter(m=>Number.isFinite(m.x)&&Number.isFinite(m.y)).map(m=>({x:m.x*width,y:m.y*height,r:m.r||radius(m)}));
 const out=[];
 function free(x,y){
  return x>=margin&&y>=margin&&x<=width-margin&&y<=height-margin&&used.every(m=>(x-m.x)**2+(y-m.y)**2>=(m.r+size+gap)**2-.01);
 }
 const first=(origin.r||radius(origin))+size+gap;
 const limit=Math.min(Math.hypot(width,height),first+step*(count+12));
 for(let d=first,ring=0;d<=limit&&out.length<count;d+=step,ring++){
  const n=Math.max(2,Math.floor(Math.PI/Math.asin(step/(2*d))));
  const slots=Math.min(n,count-out.length);
  const point=angle=>({x:ox+d*Math.cos(angle),y:oy+d*Math.sin(angle)});
  // Spread small groups evenly. Rotate into free space before expanding outwards.
  let best=[];
  for(let turn=0;turn<16;turn++){
   const start=-Math.PI/2+(ring%2)*Math.PI/n+turn*2*Math.PI/(16*slots);
   const fit=Array.from({length:slots},(_,i)=>point(start+i*2*Math.PI/slots)).filter(p=>free(p.x,p.y));
   if(fit.length>best.length)best=fit;
   if(best.length===slots)break;
  }
  function take(p){used.push({...p,r:size});out.push({x:p.x/width,y:p.y/height});}
  best.forEach(take);
  if(best.length<slots)for(let i=0;i<n*6&&out.length<count;i++){
   const p=point(i*2*Math.PI/(n*6));if(free(p.x,p.y))take(p);
  }
 }
 return out;
}
export function packMembers(names,label,positions){
 const used=new Set(names),base=String(label||'Criatura').replace(/ · \d+$/,'').slice(0,89);
 let n=2;
 return positions.map(position=>{
  while(used.has(base+' · '+n))n++;
  const name=base+' · '+n++;used.add(name);
  return {name,id:crypto.randomUUID(),position};
 });
}
export function packDialog({name,initial,players,stage,plan,save,finish}){
 const dialog=document.createElement('dialog'),ghosts=document.createElement('div');
 dialog.className='variant-card pack-form';dialog.setAttribute('aria-label','Duplicar con variante');
 ghosts.className='pack-ghosts';ghosts.setAttribute('aria-hidden','true');
 dialog.innerHTML='<form><small>VARIANTES · SOLO DM</small><h2></h2><div class="pack-fields"><label>Copias<input name="copies" type="number" min="1" value="3" required></label><label>Dificultad por copia<select name="difficulty"></select></label></div><p></p><small role="status"></small><footer><button type="button">Cancelar</button><button type="submit">Crear grupo</button></footer></form>';
 const form=dialog.firstChild,count=form.elements.copies,level=form.elements.difficulty,msg=form.querySelector('[role=status]'),submit=form.querySelector('[type=submit]');
 form.querySelector('h2').textContent=name;count.max=packLimit;
 for(const [key,label] of Object.entries(difficulties))level.add(new Option(label,key));
 level.value=Object.hasOwn(difficulties,initial)?initial:'moderate';
 let saving=false;
 function preview(){
  const n=count.valueAsNumber,ok=count.validity.valid;
  const {spots,size,side}=ok?plan(n):{spots:[]};
  const t=target(players,{difficulty:level.value});
  dialog.dataset.side=side||'right';
  ghosts.replaceChildren();
  for(const p of spots){
   const dot=document.createElement('i');dot.style.left=p.x*100+'%';dot.style.top=p.y*100+'%';dot.style.width=dot.style.height=size*2+'px';ghosts.append(dot);
  }
  form.querySelector('p').textContent='Grupo de nivel '+t.reference+' · '+t.xp+' PX por copia';
  msg.textContent=!ok?'Elige entre 1 y '+packLimit+' copias.':spots.length<n?'Solo caben '+spots.length+' sin solaparse. Reduce la cantidad o amplía el mapa.':'Se añadirán '+n+' sin modificar el original.';
  submit.disabled=!ok||spots.length!==n;
  submit.textContent=n===1?'Crear copia':'Crear grupo';
  return spots;
 }
 form.oninput=preview;
 form.querySelector('[type=button]').onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(saving)e.preventDefault();};
 dialog.onkeydown=e=>e.stopPropagation();
 form.onsubmit=async e=>{
  e.preventDefault();if(saving)return;
  const spots=preview();if(submit.disabled)return;
  saving=true;form.inert=true;
  try{await save(spots,level.value);dialog.close();}
  catch(err){msg.textContent=err.message;saving=false;form.inert=false;}
 };
 const observer=new ResizeObserver(()=>{if(!saving)preview();});
 dialog.onclose=()=>{observer.disconnect();ghosts.remove();dialog.remove();finish();};
 stage.append(ghosts);document.body.append(dialog);preview();dialog.showModal();observer.observe(stage);count.select();
}
