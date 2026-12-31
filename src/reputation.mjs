// Private campaign state, separate from the public player sheet and token payload.
export const reputationKey=(token,player)=>player?.id?'player:'+player.id:'token:'+token.id;
const clamp=n=>Math.max(-100,Math.min(100,n));
export function reputation(c,key){
 const n=c.forjaReputation?.[key];
 return Number.isInteger(n)?clamp(n):0;
}
export function changeReputation(c,key,delta){
 if(!Number.isInteger(delta)||!delta||Math.abs(delta)>200)throw Error('Indica entre 1 y 200 puntos.');
 const value=clamp(reputation(c,key)+delta);
 return {...c,forjaReputation:{...c.forjaReputation,[key]:value}};
}
export const signedReputation=n=>n>0?'+'+n:String(n);

export function reputationRing(button,n){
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
 button.append(svg);
 const label=button.title+' · Reputación '+signedReputation(n);
 button.title=label;button.setAttribute('aria-label',label);
}
