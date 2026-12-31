import {clockDate,clockForCampaign} from './campaign-clock.mjs';
// Private campaign state, separate from the public player sheet and token payload.
export const reputationKey=(token,player)=>player?.id?'player:'+player.id:'token:'+token.id;
const clamp=n=>Math.max(-100,Math.min(100,n));
export function reputation(c,key){
 const n=c.forjaReputation?.[key];
 return Number.isInteger(n)?clamp(n):0;
}
export function changeReputation(c,key,delta,reason="",day=clockDate(clockForCampaign(c)).day){
 if(!Number.isInteger(delta)||!delta||Math.abs(delta)>200)throw Error('Indica entre 1 y 200 puntos.');
 const before=reputation(c,key),value=clamp(before+delta);
 if(value===before)return c;
 if(typeof reason!=='string'||reason.length>500||!Number.isSafeInteger(day)||day<1)throw Error('Registro de reputación inválido.');
 const log=[...(c.forjaReputationLog?.[key]||[]),{day,delta:value-before,balance:value,reason:reason.trim()}];
 return {...c,forjaReputationLog:{...c.forjaReputationLog,[key]:log},forjaReputation:{...c.forjaReputation,[key]:value}};
}
export const signedReputation=n=>n>0?'+'+n:String(n);

export function reputationColor(n){
 const amount=Math.abs(clamp(n))/100;
 const end=n<0?[255,48,48]:[0,205,85];
 return 'rgb('+end.map(channel=>Math.round(255+(channel-255)*amount)).join(',')+')';
}

export function lastChangeText(entry){
 if(!entry)return 'Sin cambios registrados';
 return signedReputation(entry.delta)+' · '+(entry.reason?.trim()||'Sin motivo indicado');
}

function bindReputationTip(dot,button,n,last){
 let tip,frame,title;
 function hide(){
  if(!tip)return;
  cancelAnimationFrame(frame);
  tip.remove();tip=null;
  button.title=title;
 }
 dot.addEventListener('pointerenter',e=>{
  if(tip||e.buttons||e.pointerType==='touch'||button.dataset.contextOpen==='true')return;
  title=button.title;button.title='';
  tip=document.createElement('div');
  tip.className='dm-reputation-tip';
  tip.setAttribute('role','tooltip');
  const head=document.createElement('strong');
  head.textContent='Reputación '+signedReputation(n);
  head.style.color=reputationColor(n);
  tip.append(head,document.createTextNode(lastChangeText(last)));
  document.body.append(tip);
  function place(){
   if(!dot.isConnected||!dot.matches(':hover')||button.dataset.contextOpen==='true')return hide();
   const r=dot.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
   const left=Math.max(6,Math.min(innerWidth-w-6,(r.left+r.right-w)/2));
   const top=r.top>=h+14?r.top-h-8:Math.max(6,Math.min(innerHeight-h-6,r.bottom+8));
   tip.style.left=left+'px';tip.style.top=top+'px';
   frame=requestAnimationFrame(place);
  }
  place();
 });
 for(const event of ['pointerleave','pointerdown','pointercancel'])dot.addEventListener(event,hide);
}

export function reputationRing(button,n,last){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 100 100');
 svg.setAttribute('class','dm-reputation');
 svg.setAttribute('aria-hidden','true');
 function path(d,color,width){
  const p=document.createElementNS(ns,'path');
  p.setAttribute('d',d);p.setAttribute('stroke',color);
  p.setAttribute('stroke-width',width);p.setAttribute('vector-effect','non-scaling-stroke');
  svg.append(p);
 }
 // Leave 36 degrees open at the foot of the portrait.
 const track='M36.094 92.798 A45 45 0 1 1 63.906 92.798';
 path(track,'#101317da',4);
 path(track,'#e6ddc35c',2);
 if(n){
  const angle=n*1.62*Math.PI/180;
  path('M50 5 A45 45 0 0 '+(n>0?1:0)+' '+(50+45*Math.sin(angle))+' '+(50-45*Math.cos(angle)),n>0?'#42e487':'#ff5858',2.8);
 }
 path('M50 2 L50 8','#ffedbe',1.8);
 const dot=document.createElementNS(ns,'circle');
 dot.setAttribute('cx','50');dot.setAttribute('cy','50');dot.setAttribute('r','36');
 dot.setAttribute('fill',reputationColor(n));dot.setAttribute('stroke','#101317');
 dot.setAttribute('stroke-width','12');svg.append(dot);
 bindReputationTip(dot,button,n,last);
 button.append(svg);
 const label=button.title+' · Reputación '+signedReputation(n);
 button.title=label;button.setAttribute('aria-label',label);
}

export function reputationHistory(c,id){
 const key='player:'+id,log=c.forjaReputationLog?.[key]||[];
 const box=document.createElement('details'),head=document.createElement('summary'),list=document.createElement('div');
 box.style.cssText='margin:8px 0;padding:8px 10px;border:1px solid #bd985450;border-radius:8px;min-width:0;grid-column:1/-1';
 head.style.cssText='cursor:pointer;color:#eac48b;font-size:13px;font-weight:600';
 head.textContent='Reputación '+signedReputation(reputation(c,key))+' · Historial ('+log.length+')';
 list.style.cssText='max-height:230px;overflow:auto;font-size:13px;overflow-wrap:anywhere';
 box.append(head,list);
 if(!log.length)list.textContent='Aún no hay cambios registrados.';
 box.ontoggle=()=>{
  if(!box.open||list.childElementCount)return;
  for(const entry of [...log].reverse()){
   const row=document.createElement('div'),delta=document.createElement('strong'),reason=document.createElement('div');
   row.style.cssText='border-top:1px solid #ffffff20;margin-top:8px;padding-top:7px;line-height:1.55';
   delta.style.color=entry.delta>0?'#62d999':'#ff9191';
   delta.textContent=signedReputation(entry.delta);
   reason.textContent=entry.reason||'Sin motivo indicado';
   row.append('Día '+entry.day+' · ',delta,' · Saldo '+signedReputation(entry.balance),reason);list.append(row);
  }
 };
 return box;
}
