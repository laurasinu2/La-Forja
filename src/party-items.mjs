import {playerLevel,xpProgress} from './dnd-encounter.mjs';
export const coins=[['ptp','Platino','#b8d7e9'],['gp','Oro','#efbd56'],['sp','Plata','#bfc1c8'],['cp','Cobre','#c87c52']];
export const playerName=p=>p.characterName||p.name||'Jugador';
export const wallet=p=>Object.fromEntries(coins.map(([k])=>[k,p.forjaCoins?.[k]??0]));
const check=(ok,message)=>{if(!ok)throw Error(message)};
function credit(p,price){
 const balance=wallet(p);
 let positive=false;
 for(const [k] of coins){
  const n=price?.[k]??0;
  check(Number.isSafeInteger(n)&&n>=0&&Number.isSafeInteger(balance[k]+n)&&balance[k]>=0,'Cantidad de monedas no válida.');
  balance[k]+=n;if(n)positive=true;
 }
 check(positive,'Indica al menos una moneda.');
 p.forjaCoins=balance;
}
export function receiveReward(player,source,claim){
 check(player.id===claim.recipientId,'Elige un jugador de esta campaña.');
 const p=structuredClone(player);
 if(claim.face===4)credit(p,{gp:claim.gold});
 else (p.forjaItems??=[]).push({id:crypto.randomUUID(),name:claim.name,detail:claim.detail,gold:claim.gold,face:claim.face,sourceId:source.id});
 return p;
}
export function combatant(c,p){return c.forjaCombat?.active&&c.forjaCombat.participants.find(x=>x.playerId===p.id)}
export function health(c,p){
 const unit=combatant(c,p);
 const max=Math.max(0,Number(unit?unit.maxHp:p.stats?.maxhp||p.stats?.maxHp||p.stats?.hp)||0);
 const raw=unit?unit.hp:p.stats?.hp;
 return {max,hp:Math.min(max,Math.max(0,raw==null||raw===''?max:Number(raw)||0))};
}
export function changePlayer(c,p,op,dm=false){
 if(op.type==='hp'){
  const {hp,max}=health(c,p),unit=combatant(c,p);
  check(max>0&&Number.isSafeInteger(op.delta)&&Math.abs(op.delta)<=1000000,'Revisa la vida máxima y la cantidad.');
  const next=Math.max(0,Math.min(max,hp+op.delta));
  if(unit)unit.hp=next;
  p.stats={...p.stats,hp:next};
  if(unit||!p.stats.maxhp)p.stats.maxhp=max;
  return;
 }
 if(dm&&op.type==='setCoins'){
  const current=wallet(p),next={...p.forjaCoins};
  for(const [key] of coins){
   check(current[key]===op.previous?.[key],'El saldo ha cambiado. Cierra y vuelve a abrir Objetos para revisarlo.');
   const amount=op.balance?.[key];
   check(Number.isSafeInteger(amount)&&amount>=0,'Usa cantidades enteras de cero o más monedas.');
   next[key]=amount;
  }
  p.forjaCoins=next;
  return;
 }
 if(dm&&op.type==='add'){
  const name=String(op.name||'').trim(),detail=String(op.detail||'').trim();
  check(name&&name.length<=120&&detail.length<=500,'Revisa el nombre del objeto.');
  (p.forjaItems??=[]).push({id:crypto.randomUUID(),name,detail});
  return;
 }
 check(op.type==='remove'||(dm&&op.type==='sell'),'Operación no permitida.');
 const index=p.forjaItems?.findIndex(x=>x.id===op.itemId)??-1;
 check(index>=0,'Este objeto ya no está en el baúl.');
 if(op.type==='sell')credit(p,op.price);
 p.forjaItems.splice(index,1);
}
export function publicPlayer(c,p){
 const {current,goal}=xpProgress(p),base=xpProgress(p,null).current;
 const start=goal>base&&current>=base?base:0;
 const progress=goal>start?Math.min(1,Math.max(0,(current-start)/(goal-start))):0;
 return {id:p.id,name:playerName(p),level:playerLevel(p),...health(c,p),progress,coins:wallet(p),
  items:(p.forjaItems||[]).map(({id,name})=>({id,name}))};
}
export function dmPlayer(c,p){
 return {...publicPlayer(c,p),items:structuredClone(p.forjaItems||[])};
}
export const hpColor=({hp,max})=>!max?'#777':hp/max<=.1?'#e3423d':hp/max<=.5?'#f89528':'#26bf68';
