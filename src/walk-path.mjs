import {animationPosition} from './atlas-animations.mjs';

export const pointOK=p=>p&&[p.x,p.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1);
export function beforeSlot(slots,s,home,limit){
 const previous=slots.find(other=>other!==s&&other.end%limit===s.start);
 const origin=previous||home;
 if(!pointOK(origin)||origin.sceneId!==s.sceneId||!pointOK(s)||s.start===0&&s.end===limit)return null;
 return origin;
}
export function normalizeWalk(w){
 if(!w)return null;
 if(!Number.isInteger(w.minutes)||w.minutes<1||w.minutes>2880||
  !Array.isArray(w.via)||w.via.length>198||!w.via.every(pointOK)||!Number.isFinite(w.aspect)||w.aspect<=0)
  throw Error('Revisa el tiempo y los puntos del recorrido.');
 return {minutes:w.minutes,aspect:w.aspect,via:w.via.map(({x,y})=>({x,y})),returnHome:!!w.returnHome};
}
export function walkPosition(w,seconds,limit){
 const period=limit*60;
 const elapsed=((seconds-w.start*60)%period+period)%period;
 const duration=w.minutes*60;
 if(elapsed>=duration)return null;
 const {path,aspect}=w;
 let distance=0;
 for(let i=1;i<path.length;i++){
  distance+=Math.hypot((path[i].x-path[i-1].x)*Math.max(1,aspect),(path[i].y-path[i-1].y)*Math.max(1,1/aspect));
 }
 return animationPosition({mode:'once',path,aspect,speed:6000*distance/duration,schedule:{always:true},epoch:0,elapsedBase:0},elapsed,period);
}
export function walkingLeg(r,current,m,limit){
 const home={x:m.x,y:m.y,sceneId:r.owner};
 const returning=!r.slots.includes(current);
 const prev=r.slots.find(a=>a.end===current.start)??r.slots.at(-1);
 const s=returning?(prev?.walk?.returnHome?prev:null):current;
 if(!s?.walk)return null;
 const origin=beforeSlot(r.slots,s,home,limit);
 if(!origin)return null;
 const path=[{x:origin.x,y:origin.y},...s.walk.via,{x:s.x,y:s.y}];
 if(!returning)return {...s.walk,start:s.start,path};
 if(origin!==home||s.sceneId!==home.sceneId||r.slots.some(a=>a.start===s.end%limit))return null;
 const gap=Math.min(...r.slots.map(a=>(a.start-s.end+limit)%limit||limit));
 return {...s.walk,start:s.end%limit,path:path.reverse(),minutes:Math.min(gap,s.walk.minutes)};
}
