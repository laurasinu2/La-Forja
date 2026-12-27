import {habitats,species,decks,candidates,shuffled,complete,creature} from './creature-model.mjs';
import {DIFFICULTIES,oracleReference} from './oracle-character.mjs';
import {patchFicha} from './ficha-model.mjs';
import {crLabel} from './dnd-encounter.mjs';
const art=new URL('../assets/creature-beasts.webp',import.meta.url).href;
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
async function portrait(index){
 const im=new Image();im.src=art;await im.decode();
 const canvas=node('canvas');canvas.width=canvas.height=320;
 const w=im.naturalWidth/4,h=im.naturalHeight/4;
 canvas.getContext('2d').drawImage(im,index%4*w+4,Math.floor(index/4)*h+4,w-8,h-8,0,0,320,320);
 return new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.94));
}
export function forge(campaign,category,manual,renderExpanded,save){
 const d=node('dialog','','cf');document.body.append(d);d.onclose=()=>d.remove();
 const cats=campaign.world?.creatureCategories||[];
 let a=[],locks=new Set(),config,catName,editing=false,saving=false,patch;
 function quit(){if(!saving&&(!a.length||confirm('¿Descartar esta tirada?')))d.close()}
 d.oncancel=e=>{e.preventDefault();quit()};
 function page(title,mode){
  d.dataset.mode=mode;const head=node('header');head.append(node('h2',title),button('Cerrar ×',quit));d.replaceChildren(head);
 }
 page('Nueva criatura','choice');
 const choices=node('div','','cfchoices');
 choices.append(button('✎  Crear manualmente',()=>{d.close();manual()}),button('✦  Forja de criaturas',setup,'cforange'));d.append(choices);d.showModal();
 function setup(){
  page('Forja de criaturas','setup');const panel=node('section','','cfsetup');d.append(panel);
  const names=[...new Set([...cats.map(c=>c.name),...habitats])];
  const cat=select('Categoría del Bestiario',names,panel);cat.value=cats.find(c=>c.id===category)?.name||names[0];
  const env=select('Hábitat de referencia',habitats,panel);
  cat.onchange=()=>{env.parentElement.hidden=habitats.includes(cat.value);env.value=habitats.includes(cat.value)?cat.value:'Cualquier entorno'};cat.onchange();
  const style=select('Estilo',['Fantástico','Natural','Quimérico'],panel);
  const diff=select('Dificultad',Object.entries(DIFFICULTIES),panel);diff.value='moderate';
  const player=select('Referencia',[['','Grupo activo'],...(campaign.players||[]).map(p=>[p.id,p.characterName||p.name||'Jugador'])],panel);
  const info=node('small');player.onchange=()=>info.textContent='Nivel de referencia '+oracleReference(campaign,player.value)+' · VD estimado para una criatura';player.onchange();
  panel.append(info,button('Empezar tirada',()=>{config={style:style.value,habitat:env.value,difficulty:diff.value,playerId:player.value};catName=cat.value;table()},'cforange'));
 }
 function face(i){
  const b=button('',()=>review(i),'cfface'),pic=node('span','','cfpic'),k=i===1?species.indexOf(a[1]):i;
  if(i===1)pic.style.backgroundImage='url("'+art+'")';
  pic.style.backgroundPosition=(k%4*100/3)+'% '+(Math.floor(k/4)*100/3)+'%';
  b.style.setProperty('--tone',['#e8bb77','#a6dbc0','#df98a3','#96b6dc','#c6a2df'][i%5]);
  b.append(pic,node('strong',a[i]));b.title=decks[i]+' · '+a[i];return b;
 }
 function table(from,first=a.length){
  patch=null;page(catName+' · '+config.style,'table');
  const board=node('section','','cfboard'),strip=node('div','','cfstrip'),field=node('div','','cffield'),fan=node('div','','cffan'),foot=node('footer');
  const done=a.length===decks.length;
  strip.append(node('span',a.length+' / '+decks.length+'  ·  '+DIFFICULTIES[config.difficulty]),button('Reiniciar',()=>{if(!a.length||confirm('¿Reiniciar la tirada?')){a=[];locks.clear();setup()}}));
  board.append(strip,field,node('h3',done?'Tirada completa':decks[a.length]),fan,foot);d.append(board);
  const cols=matchMedia('(max-width:620px)').matches?4:8;
  a.forEach((v,i)=>{
   const b=face(i);field.append(b);
   const j=(i*7)%15;
   b.style.left=((j%cols+.5)*100/cols)+'%';b.style.top=((Math.floor(j/cols)+.5)*100/Math.ceil(15/cols))+'%';
   b.style.setProperty('--angle',((v.charCodeAt(0)+i*17)%25-12)+'deg');
   if(i>=first&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const r=b.getBoundingClientRect(),x=(from?.x??innerWidth/2)-r.x-r.width/2,y=(from?.y??innerHeight*.8)-r.y-r.height/2;
    b.animate([{translate:x+'px '+y+'px',transform:'rotateY(180deg)',background:'#152a2c'},{translate:x*.48+'px '+y*.25+'px',transform:'perspective(700px) rotateY(90deg) scale(1.35)'},{translate:'0px 0px',transform:'rotateY(0deg)'}],{duration:540,delay:(i-first)*55,fill:'backwards',easing:'ease-out'});
   }
  });
  const pool=shuffled(candidates(config,a));
  function pick(v,b){const r=b.getBoundingClientRect();a.push(v);table({x:r.x+r.width/2,y:r.y+r.height/2},a.length-1)}
  pool.forEach((v,i)=>{const b=button('✦',()=>pick(v,b),'cfback');b.setAttribute('aria-label','Elegir carta '+(i+1)+' de '+decks[a.length]);const t=pool.length===1?0:2*i/(pool.length-1)-1;b.style.transform='translateY('+t*t*10+'%) rotate('+t*13+'deg)';fan.append(b)});
  if(done)fan.hidden=true;
  if(a.length)foot.append(button('Ver cartas',()=>review(0)));
  if(!done)foot.append(button('Robar carta',()=>fan.firstChild.click(),'cforange'),button('Completar tirada',()=>{const n=a.length;while(a.length<decks.length)a.push(shuffled(candidates(config,a))[0]);table(null,n)}));
  else foot.append(button('Repetir libres',()=>replace(-1)),button('Crear ficha',editor,'cforange'));
 }
 function replace(i){
  const next=complete(config,a,locks,i);
  if(!next){alert('No hay otra combinación compatible. Puedes desbloquear cartas o cambiar el tipo.');return}
  a=next.slice(0,a.length);table();
 }
 function list(parent,controls){
  const grid=node('div','','cfgrid');parent.append(grid);
  a.forEach((v,i)=>{const cell=node('article'),b=face(i);b.onclick=null;b.disabled=true;cell.append(node('small',decks[i]),b);
   if(controls){const lock=button(locks.has(i)?'Liberar':'Fijar',()=>{locks.has(i)?locks.delete(i):locks.add(i);review(i)}),roll=button('↻',()=>replace(i));roll.title='Repetir '+decks[i];roll.disabled=locks.has(i);cell.append(lock,roll)}
   grid.append(cell)});
  return grid;
 }
 function review(index){
  page('Cartas de la tirada','review');const grid=list(d,true);d.append(button('Volver a la mesa',()=>table(),'cforange'));grid.children[index]?.scrollIntoView({block:'nearest'});
 }
 function editor(){
  page('Ficha de criatura','editor');patch??=creature(campaign,config,a);
  const initial=patchFicha('creatures',{stats:{},loot:[],personality:{traits:[],fullEnabled:false}},patch,'now');
  const split=node('div','','cfsplit'),form=node('form'),host=node('div'),status=node('p'),image=node('img'),upload=node('input');
  list(split,false);split.append(form);d.append(split);
  const index=species.indexOf(a[1]);let blob;
  const ready=portrait(index).then(b=>{if(!b)throw Error();blob=b;image.src=URL.createObjectURL(b)}).catch(()=>status.textContent='Retrato no disponible. Puedes subir uno.');
  image.alt=a[1];upload.type='file';upload.accept='image/png,image/webp,image/jpeg,image/avif';
  upload.onchange=async()=>{await ready;const file=upload.files[0];if(file){URL.revokeObjectURL(image.src);image.src=URL.createObjectURL(file)}};
  const label=node('label','Cambiar retrato');label.append(upload);
  const summary=node('p',catName+' · VD '+crLabel(initial.stats.cr)+' · '+initial.stats.xp+' XP · '+initial.actions);
  form.append(image,summary,label,host);const read=renderExpanded(host,'creatures',initial,()=>editing=true);
  const saveBtn=button('Guardar en Bestiario',null,'cforange');saveBtn.type='submit';
  const bar=node('footer');bar.append(button('Volver',()=>{if(!saving&&(!editing||confirm('¿Descartar cambios de edición?'))){URL.revokeObjectURL(image.src);editing=false;table()}}),saveBtn);form.append(status,bar);
  form.onsubmit=async e=>{e.preventDefault();if(saving)return;saving=true;saveBtn.disabled=true;
   try{await ready;const edits=read(),merged={...patch,...edits,loot:[...patch.loot,...(edits.loot||[])]};const name=merged.name.trim();if(!name)throw Error('Escribe un nombre');delete merged.name;
    patchFicha('creatures',{stats:{},loot:[]},merged,'now');
    await save(catName,name,merged,upload.files[0]||blob);URL.revokeObjectURL(image.src);d.close();
   }catch(err){status.textContent=err.message;status.scrollIntoView({block:'nearest'})}finally{saving=false;saveBtn.disabled=false}
  };
 }
}
