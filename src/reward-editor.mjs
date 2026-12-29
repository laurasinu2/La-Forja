import {configure,rewards,difficulties} from './level-rewards.mjs';
import {crLabel} from './dnd-encounter.mjs';
const node=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el};
function button(label,fn){
 const b=node('button',label);b.type='button';b.onclick=fn;return b;
}
export function rewardEditor(host,value,players,defaults,changed,{locked=false}={}){
 const old=value.forjaScale,pc=value.oracleEncounter?.character;
 const settings={generated:locked,recipientId:players.length===1?players[0].id:defaults.recipientId||'',wealth:old?.wealth||defaults.wealth||0,enabled:old?.enabled??defaults.enabled??true,difficulty:defaults.difficulty??old?.difficulty??pc?.difficulty??'',playerId:defaults.playerId??old?.playerId??pc?.playerId??'',habitat:defaults.habitat??old?.habitat??'',seed:old?.seed||value.id||crypto.randomUUID(),treasure:old?.treasure||defaults.treasure||'personal',roll:old?.roll||0,claim:defaults.claim??false};
 if(pc?.levelOverride!=null)settings.enabled=false;
 const panel=node('details'),head=node('summary'),controls=node('div'),info=node('p'),grid=node('div'),result=node('p'),actions=node('div');
 panel.className='reward-book';panel.append(head,controls,info,actions,result,grid);host.append(panel);
 controls.className='reward-options';grid.className='reward-grid';actions.className='reward-actions';
 result.setAttribute('aria-live','polite');
 // Expanding in a paginated column moves the whole panel to the next leaf.
 // Keep the summary in place and use the same live controls in a dialog.
 head.addEventListener('click',event=>{
  if(!panel.closest('.folio-content'))return;
  event.preventDefault();
  const dialog=node('dialog'),content=node('div'),bar=node('div'),title=node('strong',value.name||'Tesoro 1d6');
  dialog.className='reward-dialog';dialog.setAttribute('aria-label','Tesoro 1d6');
  const close=button('Volver a la ficha ×',()=>dialog.close());
  bar.className='reward-bar';bar.append(title,close);content.className='reward-book';
  content.append(controls,info,actions,result,grid);
  dialog.append(bar,content,node('small','Guarda la ficha para conservar los cambios.'));
  dialog.onclose=()=>{
   panel.append(controls,info,actions,result,grid);
   dialog.remove();head.focus({preventScroll:true});
  };
  document.body.append(dialog);dialog.showModal();
 });
 let dirty=false;
 function update(){dirty=true;changed?.();paint()}
 function select(title,key,items){
  const l=node('label',title),s=node('select');
  for(const [id,label] of items)s.add(new Option(label,id));
  s.value=settings[key];s.onchange=()=>{settings[key]=s.value;if(key==='difficulty')settings.enabled=!!s.value;update()};
  l.append(s);controls.append(l);return s;
 }
 if(!locked&&!pc){
  const difficulty=select('Dificultad','difficulty',[['','Ficha fija'],...Object.entries(difficulties)]);
  difficulty.value=settings.enabled?settings.difficulty:'';
  if(defaults.atTop){
   const label=difficulty.parentElement;label.className='beast-difficulty';
   const preview=node('small');label.append(preview);host.prepend(label);
   function refresh(){const v=configure(value,players,settings);preview.textContent=settings.enabled?'Nivel '+v.forjaScale.reference+' · '+v.stats.maxhp+' PG · CA '+v.stats.ac+' · '+v.stats.xp+' PX':'Sin ajuste automático';}
   const previous=difficulty.onchange;difficulty.onchange=()=>{previous();refresh()};refresh();
  }
  select('Referencia','playerId',[['','Grupo activo'],...players.map(p=>[p.id,p.characterName||p.name||'Jugador'])]);
 }
 const mode=select('Tesoro','treasure',[['personal','Personal'],['hoard','Acumulado']]);
 const recipient=select('Entregar a','recipientId',[['','Elige jugador…'],...players.map(p=>[p.id,p.characterName||p.name])]);
 const roll=button('Tirar 1d6',()=>{settings.roll=1+Math.floor(Math.random()*6);update()});
 const wealth=button('Repetir riqueza · d100',()=>{settings.wealth=1+Math.floor(Math.random()*100);update()});
 const claim=button('Marcar entregada',()=>{settings.claim=!settings.claim;update()});
 actions.append(roll,wealth,claim);
 function paint(){
  const v=configure(value,players,settings),s=v.forjaScale;
  head.textContent='✦ '+(settings.enabled?difficulties[settings.difficulty]+' · Nivel '+s.reference:'Nivel fijo')+' · '+(s?.claimed?'Recompensa entregada':'Tesoro 1d6');
  for(const n of [mode.parentElement,actions,result,grid])n.hidden=!s;
  if(!s){info.textContent='Elige la dificultad original para adaptar la ficha al grupo y activar el tesoro.';return}
  const rows=rewards(v),found=s.claimed||rows[settings.roll-1];
  if(s.claimed)info.textContent=old?.claimed?'Entrega registrada'+(old.claimed.recipientName?' · '+old.claimed.recipientName:''):'Pendiente de guardar la ficha.';
  else info.textContent=(settings.enabled?'Se ajusta al guardar el nivel. ':'Nivel fijo. ')+
   'VD '+crLabel(v.stats?.cr??s.cr)+' · '+(v.stats?.maxhp??'—')+' PG · '+(v.stats?.xp??s.xp)+' PX · d100 de riqueza '+rows[0].d100+' · Tabla propia';
  grid.replaceChildren();
  wealth.disabled=!!s.claimed;mode.disabled=!!s.claimed;roll.disabled=!!s.claimed;recipient.disabled=!!s.claimed;recipient.parentElement.hidden=!!old?.claimed;
  claim.disabled=!found||!!old?.claimed||!settings.recipientId;
  claim.textContent=old?.claimed?'Entregada':settings.claim?'Cancelar entrega':players.length?'Entregar al guardar':'Sin jugadores';
  result.textContent=found?'⚀⚁⚂⚃⚄⚅'[found.face-1]+' '+found.face+' · '+found.name+' · '+found.gold+' po de valor. '+found.detail:'Tira o pulsa la cara obtenida con tu dado. Elige una recompensa adicional y guarda la ficha.';
  for(const row of rows){
   const b=button(row.face+' · '+row.name,()=>{settings.roll=row.face;update()});
   b.title=row.detail+' · '+row.gold+' po';b.disabled=!!s.claimed;
   b.setAttribute('aria-pressed',String(row.face===found?.face));grid.append(b);
  }
  grid.hidden=!!s.claimed;actions.hidden=!!old?.claimed;
 }
 paint();
 return {read:()=>({...settings}),edited:()=>dirty};
}
