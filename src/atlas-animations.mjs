/* Atlas routes are evaluated from the campaign clock, never wall-clock writes. */
import {clockForCampaign,daySeconds} from './campaign-clock.mjs';
const check=(ok,message)=>{if(!ok)throw Error(message);};
const finite=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
const point=p=>p&&finite(p.x,0,1)&&finite(p.y,0,1);
const same=(a,b)=>a.kind===b.kind&&a.id===b.id;
export const animationKey=t=>t.kind+':'+t.id;
export function animationsFor(scene){return Array.isArray(scene?.forjaAnimations)?scene.forjaAnimations:[];}
export function animationTarget(c,scene,t){
 if(!t||!scene)return null;
 if(t.kind==='marker')return (scene.markers||[]).find(m=>m.id===t.id&&point(m))||null;
 if(t.kind==='token')return (c.forjaAtlas?.tokens||[]).find(m=>m.id===t.id&&m.sceneId===scene.id&&point(m))||null;
 if(t.kind==='light')return (scene.forjaLighting?.lights||[]).find(l=>l.id===t.id&&!l.tokenId&&point(l))||null;
 return null;
}
export function animationFor(scene,t){return animationsFor(scene).find(a=>a.targets?.some(x=>same(x,t)))||null;}
function dayIntervals(schedule,day){
 if(schedule.always)return [[0,day]];
 const start=schedule.start*60,end=schedule.end*60;
 return start<end?[[start,end]]:[[0,end],[start,day]];
}
function activeTotal(t,schedule,day){
 if(t<=0)return 0;const periods=dayIntervals(schedule,day),days=Math.floor(t/day),within=t%day;
 return days*periods.reduce((sum,[a,b])=>sum+b-a,0)+periods.reduce((sum,[a,b])=>sum+Math.max(0,Math.min(within,b)-a),0);
}
export function inAnimationHours(a,seconds,day){const time=((seconds%day)+day)%day;return dayIntervals(a.schedule,day).some(([start,end])=>time>=start&&time<end);}
export function animationElapsed(a,seconds,day){return Math.max(0,a.elapsedBase+(a.paused?0:Math.max(0,activeTotal(seconds,a.schedule,day)-activeTotal(a.epoch,a.schedule,day))));}
function segments(a){
 const path=a.mode==='loop'?[...a.path,a.path[0]]:a.path,scaleX=Math.max(1,a.aspect),scaleY=Math.max(1,1/a.aspect);
 const out=[];let total=0;
 for(let i=1;i<path.length;i++){const p=path[i-1],q=path[i],length=Math.hypot((q.x-p.x)*scaleX,(q.y-p.y)*scaleY);if(length>1e-8){out.push({p,q,length,start:total});total+=length;}}
 return {out,total};
}
export function animationPosition(a,seconds,day){
 const {out,total}=segments(a);if(!total)return a.path[0];
 let distance=animationElapsed(a,seconds,day)*a.speed/6000;
 if(a.mode==='pingpong'){distance%=2*total;if(distance>total)distance=2*total-distance;}
 else if(a.mode==='loop')distance%=total;else distance=Math.min(distance,total);
 const seg=out.find(s=>distance<=s.start+s.length)||out.at(-1),f=Math.max(0,Math.min(1,(distance-seg.start)/seg.length));return {x:seg.p.x+(seg.q.x-seg.p.x)*f,y:seg.p.y+(seg.q.y-seg.p.y)*f};
}
export function animationMoving(a,seconds,day){if(a.paused||!inAnimationHours(a,seconds,day)||seconds<a.epoch)return false;return a.mode!=='once'||animationElapsed(a,seconds,day)*a.speed/6000<segments(a).total;}
export function animationFrame(c,scene,seconds=null){
 const clock=c.forjaTime||clockForCampaign(c),day=daySeconds(clock.settings),time=seconds??clock.seconds,positions=new Map();
 for(const a of animationsFor(scene)){try{if(!Array.isArray(a.targets)||a.path?.length<2)continue;const p=animationPosition(a,time,day);if(!point(p))continue;for(const t of a.targets){if(!animationTarget(c,scene,t))continue;positions.set(animationKey(t),{x:Math.max(0,Math.min(1,p.x+t.offsetX)),y:Math.max(0,Math.min(1,p.y+t.offsetY))});}}catch{}}
 return positions;
}
export function animationWorld(c,scene,seconds=null,positions=null){
 const map=positions||animationFrame(c,scene,seconds);if(!map.size)return {campaign:c,scene,positions:map};
 const tokens=(c.forjaAtlas?.tokens||[]).map(t=>t.sceneId===scene.id?{...t,...map.get(animationKey({kind:'token',id:t.id}))}:t);
 const lights=(scene.forjaLighting?.lights||[]).map(l=>({...l,...map.get(animationKey({kind:'light',id:l.id}))}));
 const nextScene={...scene,markers:(scene.markers||[]).map(m=>({...m,...map.get(animationKey({kind:'marker',id:m.id}))})),...(scene.forjaLighting?{forjaLighting:{...scene.forjaLighting,lights}}:{})};
 return {campaign:{...c,forjaAtlas:{...c.forjaAtlas,tokens}},scene:nextScene,positions:map};
}
function validateRoute(c,scene,a,day){
 check(typeof a.id==='string'&&a.id&&typeof a.name==='string'&&a.name.trim()&&a.name.length<=100,'Nombre de animación obligatorio');
 check(Array.isArray(a.targets)&&a.targets.length>=1&&a.targets.length<=50&&Array.isArray(a.path)&&a.path.length>=2&&a.path.length<=200&&a.path.every(point),'Selecciona objetos y dibuja al menos dos puntos (máximo 200)');
 check(finite(a.aspect,.02,50)&&finite(a.speed,.1,1000)&&['once','loop','pingpong'].includes(a.mode)&&segments(a).total>0,'Recorrido o velocidad inválida');
 check(a.schedule&&typeof a.schedule.always==='boolean'&&Number.isInteger(a.schedule.start)&&Number.isInteger(a.schedule.end)&&finite(a.schedule.start,0,day/60-1)&&finite(a.schedule.end,0,day/60-1)&&(a.schedule.always||a.schedule.start!==a.schedule.end),'Horario inválido');
 const seen=new Set();for(const t of a.targets){const key=animationKey(t);check(!seen.has(key)&&animationTarget(c,scene,t)&&finite(t.offsetX,-1,1)&&finite(t.offsetY,-1,1),'Marcador, ficha o luz no disponible');seen.add(key);check(a.path.every(p=>finite(p.x+t.offsetX,-1e-8,1+1e-8)&&finite(p.y+t.offsetY,-1e-8,1+1e-8)),'El recorrido del grupo sale del mapa');}
}
export function planAnimation(campaign,sceneId,op){
 const c=structuredClone(campaign),scene=c.atlas?.scenes?.find(s=>s.id===sceneId);check(scene,'Escena no disponible');
 const clock=clockForCampaign(c),day=daySeconds(clock.settings),list=animationsFor(scene),now=clock.seconds;
 const limit=now+5*clock.settings.speeds[clock.activity];const at=Number.isFinite(op.at)?Math.max(now,Math.min(limit,op.at)):now;
 if(op.action==='save'){
  check(Array.isArray(op.routes)&&op.routes.length>0&&op.routes.length<=50,'No hay recorridos');
  const ids=new Set(),targetKeys=new Set(),next=[];
  for(const raw of op.routes){
   const route={id:raw.id,name:raw.name,targets:structuredClone(raw.targets),path:structuredClone(raw.path),aspect:raw.aspect,speed:raw.speed,mode:raw.mode,schedule:structuredClone(raw.schedule),epoch:now,elapsedBase:0,paused:false};
   validateRoute(c,scene,route,day);check(!ids.has(route.id),'Identificador duplicado');ids.add(route.id);
   for(const t of route.targets){const key=animationKey(t);check(!targetKeys.has(key),'Un objeto solo puede tener un recorrido');targetKeys.add(key);}
   next.push(route);
  }
  // Existing grouped routes must be intentionally replaced as a group, not partially lost.
  for(const old of list){const overlap=old.targets?.some(t=>targetKeys.has(animationKey(t)));if(overlap)check(old.targets.every(t=>targetKeys.has(animationKey(t))),'Selecciona todos los miembros del grupo existente o elimina su recorrido antes');}
  const keep=list.filter(a=>!ids.has(a.id)&&!a.targets?.some(t=>targetKeys.has(animationKey(t))));check(keep.length+next.length<=200,'Demasiados recorridos en esta escena');scene.forjaAnimations=[...keep,...next];
 }else{
  const a=list.find(a=>a.id===op.id);check(a,'Animación no encontrada');
  if(op.action==='remove')scene.forjaAnimations=list.filter(x=>x.id!==op.id);
  else if(op.action==='pause'||op.action==='resume'){if(op.action==='pause'&&!a.paused){a.elapsedBase=animationElapsed(a,at,day);a.epoch=at;a.paused=true;}else if(op.action==='resume'&&a.paused){a.epoch=at;a.paused=false;}scene.forjaAnimations=list;}
  else throw Error('Acción de animación no válida');
 }
 return c;
}
