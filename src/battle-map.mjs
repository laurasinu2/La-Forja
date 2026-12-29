import {hpColor} from './party-items.mjs';
import {rewardXP,isEnemy} from './dnd-encounter.mjs';

const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const overlap=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*
 Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));

// Prefer a short leader, but keep tokens and previously placed cards unobstructed.
export function locateCard(anchor,w,h,bounds,obstacles){
 const cx=anchor.x+anchor.w/2,cy=anchor.y+anchor.h/2;
 let best,score=Infinity;
 for(const step of [0,-1,1,-2,2,-3,3]){
  const y=cy-h/2+step*(h+6);
  for(const [x0,y0] of [[anchor.x+anchor.w+10,y],[anchor.x-w-10,y],
   [cx-w/2+step*(w+6),anchor.y-h-10],[cx-w/2+step*(w+6),anchor.y+anchor.h+10]]){
   const x=clamp(x0,4,bounds.w-w-4),y=clamp(y0,bounds.top,bounds.h-h-4);
   const area={x:x-3,y:y-3,w:w+6,h:h+6};
   const cost=obstacles.reduce((n,r)=>n+overlap(area,r),0)*50+Math.hypot(x+w/2-cx,y+h/2-cy)+Math.abs(step)*12;
   if(cost<score){score=cost;best={x,y,w,h}}
  }
 }
 return best;
}
const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n};
function button(label,fn,cls=''){
 const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;
}
const signed=n=>n==null?'—':n>=0?'+'+n:String(n);
const damage=p=>(p.damageDice||'—')+(p.damageBonus?signed(p.damageBonus):'');
export function createBattleMap({updateHp,choose,details}){
 const viewport=document.getElementById('mapViewport'),markers=document.getElementById('markers');
 const layer=el('div','combat-overlay'),bar=el('div','combat-strip'),deck=el('div','combat-cards');
 layer.hidden=true;layer.append(bar,deck);viewport.parentElement.append(layer);
 let cards=[],frame=0,life=null,compact=false,current=null;
 function schedule(){
  if(!layer.hidden&&!frame)frame=requestAnimationFrame(()=>{frame=0;layout()});
 }
 function layout(){
  if(layer.hidden)return;
  const r=viewport.getBoundingClientRect(),base=viewport.parentElement.getBoundingClientRect();
  Object.assign(layer.style,{left:r.left-base.left+'px',top:r.top-base.top+'px',width:viewport.clientWidth+'px',height:viewport.clientHeight+'px'});
  const bounds={w:viewport.clientWidth,h:viewport.clientHeight,top:bar.offsetHeight+14};
  const anchors=new Map(),used=[];
  if(!markers.parentElement.hidden&&markers.parentElement.dataset.visionPreview!=='true'){
   for(const marker of markers.querySelectorAll('[data-marker-id]')){
    const b=marker.getBoundingClientRect(),x=b.left-r.left,y=b.top-r.top;
    if(!b.width||x+b.width<0||y+b.height<0||x>bounds.w||y>bounds.h)continue;
    const rect={x,y,w:b.width,h:b.height};anchors.set(marker.dataset.markerId,rect);used.push(rect);
   }
  }
  const sizes=cards.map(({box})=>[box.offsetWidth,box.offsetHeight]);
  cards.forEach(({box,line,key},i)=>{
   const a=anchors.get(key);
   box.style.visibility=line.style.visibility=a&&!compact?'visible':'hidden';
   if(!a||compact)return;
   const pos=locateCard(a,...sizes[i],bounds,used);used.push(pos);
   box.style.transform='translate('+pos.x+'px,'+pos.y+'px)';
   const x=a.x+a.w/2,y=a.y+a.h/2;
   const dx=clamp(x,pos.x,pos.x+pos.w)-x,dy=clamp(y,pos.y,pos.y+pos.h)-y;
   const gap=Math.min(a.w,a.h)/2;
   line.style.width=Math.max(0,Math.hypot(dx,dy)-gap)+'px';
   line.style.transform='translate('+x+'px,'+y+'px) rotate('+Math.atan2(dy,dx)+'rad) translateX('+gap+'px)';
  });
 }
 const observer=new MutationObserver(schedule);
 observer.observe(markers,{childList:true,subtree:true,attributes:true,attributeFilter:['style','data-portrait']});
 observer.observe(markers.parentElement,{attributes:true,attributeFilter:['hidden','data-vision-preview']});
 const resize=new ResizeObserver(schedule);resize.observe(viewport);resize.observe(bar);
 viewport.addEventListener('scroll',schedule,{passive:true});
 function editHp(p){
  const d=el('dialog','combat-life'),input=el('input',''),label=el('label','','Cantidad de PG');
  input.type='number';input.min=1;input.max=1000000;input.required=true;input.value=1;label.append(input);
  const title=el('strong',''),actions=el('div','combat-life-buttons');
  life={id:p.id,d,title};
  title.textContent=p.name+' · '+p.hp+' / '+p.maxHp+' PG';
  function apply(fn){
   const row=current?.participants.find(v=>v.id===p.id);
   if(!row)return;
   const hp=clamp(fn(row),0,row.maxHp);
   d.close();if(hp!==row.hp)updateHp(row.id,hp);
  }
  const change=sign=>{if(input.reportValidity())apply(row=>row.hp+sign*input.valueAsNumber)};
  actions.append(button('− Restar',()=>change(-1)),button('+ Sumar',()=>change(1)),
   button('Vida máxima',()=>apply(row=>row.maxHp)),button('Muerto',()=>apply(()=>0)));
  d.append(title,label,actions,button('Cerrar',()=>d.close()));
  d.onclose=()=>{if(life?.d===d)life=null;d.remove()};
  document.body.append(d);d.showModal();input.select();
 }
 function render({active,draft,targetId,feedback,busy,controls}){
  current=active;
  if(life){
   const row=active?.participants.find(p=>p.id===life.id);
   if(!row)life.d.close();else life.title.textContent=row.name+' · '+row.hp+' / '+row.maxHp+' PG';
  }
  const focus=deck.contains(document.activeElement)?document.activeElement.dataset.unit:null;
  cards=[];deck.replaceChildren();bar.replaceChildren();
  layer.hidden=!active&&!draft;
  if(layer.hidden){compact=false;return}
  const rows=active?.participants||draft;
  const turn=rows.find(p=>p.id===active?.currentId);
  bar.append(el('strong','',active?'Ronda '+active.round+' · '+(turn?.name||'Turno'):'Iniciativa'));
  const action=(label,fn,cls,disabled=false)=>{const b=button(label,fn,cls);b.disabled=busy||disabled;bar.append(b)};
  if(active){
   if(controls.attack&&targetId&&targetId!==turn?.id)action('Atacar',controls.attack,'',controls.attackDisabled);
   action('Siguiente turno →',controls.next,'combat-primary');action('Finalizar',controls.finish);
  }else{
   compact=false;
   action('Iniciar combate',controls.begin,'combat-primary',!draft.length);action('Cancelar',controls.cancel);
  }
  const more=button('Detalles',details);more.disabled=busy;bar.append(more);
  if(active){
   const toggle=button(compact?'Mostrar fichas':'Ocultar fichas',()=>{
    compact=!compact;toggle.textContent=compact?'Mostrar fichas':'Ocultar fichas';schedule();
   });bar.append(toggle);
  }
  if(feedback)bar.append(el('small','combat-note',feedback));
  for(const p of rows){
   const key=p.tokenId?'token:'+p.tokenId:p.markerId;
   if(!key){more.textContent='Detalles · sin marcador';continue}
   const box=el('section','combat-tip'),line=el('i','combat-leader');
   box.dataset.turn=String(p===turn);box.dataset.target=String(p.id===targetId&&p!==turn);
   const name=el('strong','',p.name);name.title=p.name;
   if(!active){
    box.append(name);
    const label=el('label','','Iniciativa'),input=el('input','');
    input.type='number';input.step=1;input.min=-1000;input.max=1000;input.required=true;
    input.setAttribute('aria-label','Iniciativa de '+p.name);input.dataset.unit=p.id;
    input.placeholder=p.initiativeModifier==null?'—':signed(p.initiativeModifier);input.value=p.initiative??'';input.disabled=busy;
    input.oninput=()=>{p.initiative=input.value};
    input.onkeydown=e=>{
     e.stopPropagation();
     if(e.key==='Enter'){e.preventDefault();const inputs=[...deck.querySelectorAll('input')].filter(n=>n.parentElement.parentElement.style.visibility==='visible');
      const next=inputs.find(n=>!n.validity.valid);if(next)next.focus();else controls.begin()}
    };
    label.append(input);box.append(label);
   }else{
    const head=button('',()=>choose(p.id),'combat-name');head.append(name,el('small','','INI '+p.initiative));
    head.title=p===turn?'Turno actual':'Seleccionar objetivo · '+p.name;
    const hp=button('',()=>editHp(p),'combat-health'),track=el('span',''),fill=el('i','');
    hp.disabled=busy;hp.setAttribute('aria-label','Editar vida de '+p.name+' · '+p.hp+' de '+p.maxHp+' PG');
    fill.style.width=100*p.hp/Math.max(1,p.maxHp)+'%';fill.style.backgroundColor=hpColor({hp:p.hp,max:p.maxHp});
    track.append(fill);hp.append(track,el('b','',p.hp+'/'+p.maxHp));
    const stats=el('div','combat-values');stats.append(el('span','','CA '+(p.ac??'—')));
    if(isEnemy(p))stats.append(el('span','',p.markerXpPaid?'XP otorgados':rewardXP(p)+' XP'));
    box.append(head,hp,stats);
    for(const attack of [p,...(p.extraAttacks||[])]){
     const text=(attack.attackName||'Ataque')+' · Acierto '+signed(attack.hitBonus)+' · Daño '+damage(attack);
     const row=el('div','combat-strike',text);row.title=text;box.append(row);
    }
   }
   cards.push({key,box,line});deck.append(line,box);
  }
  schedule();
  if(focus)requestAnimationFrame(()=>[...deck.querySelectorAll('input')].find(n=>n.dataset.unit===focus)?.focus({preventScroll:true}));
 }
 return {render};
}
