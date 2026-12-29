import {rewardEditor} from './reward-editor.mjs';
import {memory} from './creature-variety.mjs?v=3';
import {cardArt} from './creature-art.mjs?v=2';
import {habitats,decks as allDecks,redraw,finish,spread,creature} from './creature-model.mjs?v=7';
import {DIFFICULTIES,oracleReference} from './oracle-character.mjs';
import {patchFicha} from './ficha-model.mjs';
const decks=spread.map(i=>allDecks[i]);
import {categoryName,environment} from './habitats.mjs';
import {lineages} from './creature-ecology.mjs';
function node(tag,txt='',cls=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=txt;return e;
}
function button(txt,fn,cls=''){
 const b=node('button',txt,cls);b.type='button';b.onclick=fn;return b;
}
function select(label,entries,parent){
 const l=node('label',label),s=node('select');
 for(const item of entries){const [id,name]=Array.isArray(item)?item:[item,item];s.add(new Option(name,id))}
 l.append(s);parent.append(l);return s;
}
async function portrait({url,index}){
 const im=new Image();im.src=url;await im.decode();
 const canvas=node('canvas');canvas.width=canvas.height=320;
 const w=im.naturalWidth/4,h=im.naturalHeight/4;
 canvas.getContext('2d').drawImage(im,index%4*w+4,Math.floor(index/4)*h+4,w-8,h-8,0,0,320,320);
 return new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.94));
}
export function forge(campaign,category,manual,renderExpanded,save){
 const d=node('dialog','','cf');document.body.append(d);d.onclose=()=>d.remove();
 const cats=campaign.world?.creatureCategories||[];
 let result,observer,poses=[],a=[],locks=new Set(),config,catName,editing=false,saving=false,patch;
 function quit(){if(!saving&&(!a.length||confirm('¿Descartar esta tirada?')))d.close()}
 d.oncancel=e=>{e.preventDefault();quit()};
 function page(title,mode){
  observer?.disconnect();
  d.dataset.mode=mode;const head=node('header');head.append(node('h2',title),button('Cerrar ×',quit));d.replaceChildren(head);
 }
 page('Nueva criatura','choice');
 const creationChoices=node('div','','cfchoices');
 creationChoices.append(button('✎  Crear manualmente',()=>{d.close();manual()}),button('✦  Forja de criaturas',setup,'cforange'));creationChoices.firstChild.append(node('small','Escribe la ficha desde cero'));creationChoices.lastChild.append(node('small','Revela las cartas del bestiario'));d.append(creationChoices);d.showModal();
 function setup(){
  page('Forja de criaturas','setup');const panel=node('section','','cfsetup');d.append(panel);
  const names=[...new Set([...cats.map(c=>categoryName(c.name)),...habitats])];
  const cat=select('Categoría del Bestiario',names,panel);cat.value=categoryName(cats.find(c=>c.id===category)?.name)||names[0];
  const env=select('Hábitat de referencia',habitats,panel);
  cat.onchange=()=>{const zone=environment(cat.value);env.parentElement.hidden=!!zone;env.value=zone||'Cualquier entorno'};cat.onchange();
  const style=select('Estilo',['Fantástico','Natural','Quimérico'],panel);
  const diff=select('Dificultad',Object.entries(DIFFICULTIES),panel);diff.value='moderate';
  const player=select('Referencia',[['','Grupo activo'],...(campaign.players||[]).map(p=>[p.id,p.characterName||p.name||'Jugador'])],panel);
  const info=node('small');diff.onchange=player.onchange=()=>info.textContent='Nivel de referencia '+oracleReference(campaign,player.value)+(diff.value==='challenge'?' · Linajes exclusivos de Desafío con vida, defensa y ataque reforzados':' · VD estimado para una criatura');player.onchange();
  panel.append(info,node('small','Elige 4 cartas. Al crear la ficha se generan otros 11 detalles compatibles, incluidos defensa, habilidades y botín.'),button('Empezar tirada',()=>{config={style:style.value,habitat:env.value,difficulty:diff.value,playerId:player.value};catName=cat.value;table()},'cforange'));
 }
 function face(j,full=false){
  const i=full?j:spread[j],values=full?result:a;
  const b=button('',()=>review(j),'cfface'),pic=node('span','','cfpic');
  const lineage=lineages.get(a[0]);
  const tile=i===1||i===10&&values[j]===lineage.move?lineage.art:cardArt(values[j]);
  const {size,index}=tile??{size:4,index:i};
  if(tile)pic.style.backgroundImage='url("'+tile.url+'")';
  pic.style.backgroundSize=(size*100)+'% '+(size*100)+'%';
  pic.style.backgroundPosition=(index%size*100/(size-1))+'% '+(Math.floor(index/size)*100/(size-1))+'%';
  b.style.setProperty('--tone',['#e8bb77','#a6dbc0','#df98a3','#96b6dc','#c6a2df'][i%5]);
  b.append(pic,node('strong',values[j]));b.title=allDecks[i]+' · '+values[j];return b;
 }
 function back(){
  const shell=node('span','','cfbackart');
  shell.append(node('i','☾'),node('b','✦'),node('i','☽'));shell.setAttribute('aria-hidden','true');return shell;
 }

 d.addEventListener('close',()=>observer?.disconnect());
 function table(from,first=a.length){
  const pool=memory.offer(config,a).slice(0,9);
  page('Forja de criaturas','table');d.querySelector('header h2').append(node('small',catName+' · '+config.style+' · '+DIFFICULTIES[config.difficulty]));
  const board=node('section','','cfboard'),strip=node('div','','cfstrip'),field=node('div','','cffield'),fan=node('div','','cffan'),foot=node('footer');
  const done=a.length===decks.length;
  const progress=node('progress');progress.max=decks.length;progress.value=a.length;
  progress.setAttribute('aria-label','Progreso de la tirada');
  const shuffle=button('⤨ Barajar',()=>table());shuffle.disabled=pool.length<2;
  const reset=button('⟳ Reiniciar',()=>{if(!a.length||confirm('¿Reiniciar la tirada?')){a=[];result=patch=null;locks.clear();poses=[];setup()}});
  strip.append(node('span',a.length+' de '+decks.length+' cartas'),progress,shuffle,reset);
  board.append(strip,field,node('h3',done?'4 cartas elegidas · 11 detalles al crear la ficha':decks[a.length]),fan,foot);d.append(board);
  function layout(){
   const compact=field.clientWidth<620,cols=compact?2:4,rows=compact?2:1;
   [...field.children].forEach((b,i)=>{
    const j=(compact?[0,3,1,2]:[1,2,0,3])[i];
    const pose=poses[i]??={x:Math.random()*.32-.16,y:Math.random()*.25-.125,angle:Math.random()*34-17};
    b.style.left=((j%cols+.5+pose.x*.62)*100/cols)+'%';
    b.style.top=((Math.floor(j/cols)+.5+pose.y)*100/rows)+'%';
    b.style.setProperty('--angle',pose.angle+'deg');
   });
  }
  a.forEach((v,i)=>field.append(face(i)));
  function pick(v,b){const r=b.getBoundingClientRect();result=patch=null;a.push(v);memory.record(config,a,a.length-1);table({x:r.x+r.width/2,y:r.y+r.height/2},a.length-1)}
  pool.forEach((v,i)=>{const b=button('',()=>pick(v,b),'cfback');b.append(back());b.setAttribute('aria-label','Elegir carta '+(i+1)+' de '+decks[a.length]);const t=pool.length===1?0:2*i/(pool.length-1)-1;b.style.setProperty('--tilt',t*17+'deg');b.style.setProperty('--arc',t*t*16+'%');fan.append(b)});
  if(done){fan.classList.add('spent');fan.append(back())}
  if(a.length)foot.append(button('Ver cartas',()=>review(0)));
  if(!done)foot.append(button('Robar carta',()=>fan.firstChild.click(),'cforange'),button('Completar tirada',()=>{result=patch=null;const n=a.length;while(a.length<decks.length)a.push(memory.offer(config,a)[0]);memory.record(config,a,n);table(null,n)}));
  else foot.append(button('Repetir libres',()=>replace(-1)),button('Crear ficha',editor,'cforange'));
  layout();observer=new ResizeObserver(layout);observer.observe(field);
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
   const start=from||{x:innerWidth/2,y:innerHeight*.8};
   [...field.children].slice(first).forEach((b,n)=>{
    const r=b.getBoundingClientRect(),x=start.x-r.x-r.width/2,y=start.y-r.y-r.height/2;
    const cover=back();b.append(cover);
    const timing={duration:550,delay:n*55,fill:'backwards',easing:'ease-out'};
    cover.animate([{opacity:1},{opacity:1,offset:.46},{opacity:0,offset:.47},{opacity:0}],timing).onfinish=()=>cover.remove();
    b.animate([{translate:'calc(-50% + '+x+'px) calc(-50% + '+y+'px)',transform:'rotate(-10deg) scale(.8)'},{offset:.46,translate:'calc(-50% + '+x*.5+'px) calc(-50% + '+y*.35+'px)',transform:'perspective(700px) rotateY(90deg) scale(1.3)'},{translate:'-50% -50%',transform:'rotate(var(--angle))'}],timing);
   });
  }
 }
 function replace(i){
  const next=redraw(config,a,locks,i,memory);
  if(!next){alert('No hay otra combinación compatible. Puedes desbloquear cartas o cambiar el tipo.');return}
  memory.record(config,next,0,a);result=patch=null;a=next;table();
 }
 function list(parent){
  const grid=node('div','','cfgrid');parent.append(grid);
  for(const manual of [true,false]){
   grid.append(node('h3',manual?'Tu tirada · 4':'Generadas al crear la ficha · 11'));
   result.forEach((v,i)=>{
    if(spread.includes(i)!==manual)return;
    const cell=node('article');
    cell.append(node('small',allDecks[i]));
    if(manual){const b=face(i,true);b.onclick=null;b.disabled=true;cell.append(b)}
    else cell.append(node('strong',v));
    grid.append(cell);
   });
  }
  return grid;
 }
 function review(index){
  const overlay=node('dialog','','cf cfhand'),row=node('div','','cfrow'),detail=node('section','','cfdetail'),tools=node('footer');
  const prev=button('‹ Anterior',()=>show(index-1)),next=button('Siguiente ›',()=>show(index+1)),count=node('span');
  const bar=node('header');bar.append(prev,count,next,button('Volver a la mesa',()=>overlay.close()));
  overlay.append(bar,row,detail,tools);d.append(overlay);
  function show(n){
   index=n;prev.disabled=n===0;next.disabled=n===a.length-1;count.textContent=(n+1)+' / '+a.length;
   const size=Math.max(2,Math.min(8,Math.floor(innerWidth/145))),start=Math.floor(n/size)*size,end=Math.min(a.length,start+size);
   row.replaceChildren();
   for(let j=start;j<end;j++){
    const b=face(j),t=(2*(j-start)-(end-start-1))/Math.max(1,end-start-1);
    b.style.setProperty('--tilt',t*10+'deg');b.style.setProperty('--rise',t*t*18+'%');
    b.prepend(node('small',decks[j]));b.setAttribute('aria-pressed',String(n===j));b.onclick=()=>show(j);row.append(b);
   }
   detail.replaceChildren(node('small',decks[n]),node('h3',a[n]));
   const roll=button('⟳ Repetir',()=>{overlay.close();replace(n)});
   const lock=button(locks.has(n)?'◇ Liberar':'◆ Fijar',()=>{locks.has(n)?locks.delete(n):locks.add(n);show(n)},'cforange');
   roll.disabled=locks.has(n);tools.replaceChildren(roll,lock);
  }
  const resize=()=>show(index);
  window.addEventListener('resize',resize);
  overlay.onclose=()=>{window.removeEventListener('resize',resize);overlay.remove()};
  show(index);overlay.showModal();
 }
 function editor(){
  page('Ficha de criatura','editor');result??=finish(config,a,memory);patch??=creature(campaign,config,result);
  const initial=patchFicha('creatures',{stats:{},loot:[],personality:{traits:[],fullEnabled:false}},patch,'now');
  const split=node('div','','cfsplit'),form=node('form'),host=node('div'),status=node('p'),image=node('img'),upload=node('input');
  list(split);split.append(form);d.append(split);
  const index=lineages.get(a[0]).art;let blob;
  const ready=portrait(index).then(b=>{if(!b)throw Error();blob=b;image.src=URL.createObjectURL(b)}).catch(()=>status.textContent='Retrato no disponible. Puedes subir uno.');
  image.alt=a[0];upload.type='file';upload.accept='image/png,image/webp,image/jpeg,image/avif';
  upload.onchange=async()=>{editing=true;await ready;const file=upload.files[0];if(file){URL.revokeObjectURL(image.src);image.src=URL.createObjectURL(file)}};
  const label=node('label','Cambiar retrato');label.append(upload);
  const summary=node('p',catName+' · '+result[0]+' · '+result[2]+' · '+DIFFICULTIES[config.difficulty]);
  const hero=node('div','','cfhero'),copy=node('div'),title=node('h3',initial.name);
  copy.append(title,summary,label);hero.append(image,copy);
  form.append(hero);
  const treasure=rewardEditor(form,initial,campaign.players||[],config,()=>editing=true,{locked:true});
  form.append(host);const read=renderExpanded(host,'creatures',initial,()=>editing=true);
  host.querySelector('.entry-title').addEventListener('input',e=>title.textContent=e.target.value);
  const saveBtn=button('Guardar en Bestiario',null,'cforange');saveBtn.type='submit';
  const bar=node('footer');bar.append(button('Regenerar detalles',()=>{if(saving||(editing&&!confirm('¿Descartar las ediciones y regenerar los detalles? Se mantienen las cuatro cartas.')))return;URL.revokeObjectURL(image.src);editing=false;result=patch=null;editor()}),button('Volver',()=>{if(!saving&&(!editing||confirm('¿Descartar cambios de edición?'))){URL.revokeObjectURL(image.src);editing=false;table()}}),saveBtn);form.append(status,bar);
  form.onsubmit=async e=>{e.preventDefault();if(saving)return;saving=true;saveBtn.disabled=true;
   try{await ready;const edits=read(),merged={...patch,...edits,loot:[...patch.loot,...(edits.loot||[])]};const name=merged.name.trim();if(!name)throw Error('Escribe un nombre');delete merged.name;
    patchFicha('creatures',{stats:{},loot:[]},merged,'now');
    await save(catName,name,merged,upload.files[0]||blob,treasure.read());URL.revokeObjectURL(image.src);d.close();
   }catch(err){status.textContent=err.message;status.scrollIntoView({block:'nearest'})}finally{saving=false;saveBtn.disabled=false}
  };
 }
}
