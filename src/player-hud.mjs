import {node,button,money,openChest} from './chest-ui.mjs';
import {hpColor} from './party-items.mjs';
export function mountHud(send){
 const box=node('aside','','player-hud'),picker=node('select'),card=node('section'),message=node('small');
 box.hidden=true;message.setAttribute('role','status');picker.setAttribute('aria-label','Elige tu personaje');
 let player=null,chest=null,lastRoster='',opener=null;
 const sendFor=op=>send({type:'party-action',id:player.id,...op});
 picker.onchange=()=>{chest?.close();opener?.close();box.prepend(picker);card.hidden=true;send({type:'party-action',action:'pick',id:picker.value})};
 box.append(picker,card,message);document.body.append(box);
 function life(){
  const dialog=node('dialog','','chest-modal life-pop'),amount=node('input'),label=node('label','Cantidad de PG');
  opener=dialog;amount.type='number';amount.min='1';amount.max='1000000';amount.value='1';label.append(amount);
  const apply=sign=>{if(!amount.reportValidity()||!amount.value)return;sendFor({action:'hp',delta:sign*Number(amount.value)});dialog.close()};
  const setLife=full=>{sendFor({action:'hp',delta:full?player.max-player.hp:-player.hp});dialog.close()};
  const controls=node('div','','life-controls');
  controls.append(button('− Restar',()=>apply(-1)),button('+ Sumar',()=>apply(1)),button('Vida máxima',()=>setLife(true)),button('Muerto',()=>setLife(false)));
  dialog.append(node('strong','Vida · '+player.hp+' / '+player.max),label,controls,button('Cerrar',()=>dialog.close()));
  dialog.onclose=()=>{dialog.remove();opener=null};document.body.append(dialog);dialog.showModal();amount.select();
 }
 function draw(photo){
  const face=node('div','','hud-face'),info=node('div','','hud-info');
  if(photo){const img=node('img');img.src=photo;img.alt='';face.append(img)}else face.append(node('strong',player.name.slice(0,1)));
  face.append(node('b','Nv. '+player.level));
  const xp=node('div','','hud-xp'),progress=node('i');
  xp.title='Experiencia';progress.style.width=player.progress*100+'%';xp.append(progress);
  const health=button('',life),track=node('span'),fill=node('i');health.className='hud-life';health.disabled=!player.max;
  health.title=player.max?'Modificar vida':'Pide al DM que defina tus PG máximos';
  fill.style.background=hpColor(player);fill.style.width=(player.max?player.hp*100/player.max:0)+'%';track.append(fill);
  health.append(track,node('b',player.max?player.hp+' / '+player.max:'— PG'));
  picker.title='Cambiar personaje · '+player.name;info.append(picker,xp,health);
  const items=button('▣ Objetos · '+player.items.length,()=>{
   chest=openChest(player,op=>sendFor({action:'remove',itemId:op.itemId}));
   chest.dialog.addEventListener('close',()=>chest=null);
  });
  items.className='hud-items';card.replaceChildren(face,info,money(player.coins),items);
 }
 function receive(data){
  if(data.error){message.textContent=data.error;if(player)chest?.update(player,data.error);return}
  const roster=JSON.stringify(data.roster);
  if(roster!==lastRoster){
   lastRoster=roster;picker.replaceChildren(new Option('Invitado',''));
   for(const p of data.roster){const opt=new Option(p.name+(p.occupied?' · Ocupado':''),p.id);opt.disabled=!!p.occupied;picker.add(opt)}
  }
  if(player?.id!==data.player?.id){chest?.close();opener?.close()}
  player=data.player;picker.value=player?.id||'';box.hidden=!data.roster.length;
  card.hidden=!player;message.textContent=data.message||'';
  if(player){draw(data.photo);chest?.update(player,data.message)}
  else {box.prepend(picker);picker.title='Invitado · Cambiar personaje';card.replaceChildren()}
 }
 return {receive,reset:()=>receive({roster:[],player:null})};
}
