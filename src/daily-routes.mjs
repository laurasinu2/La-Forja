import {normalizeWalk,beforeSlot,walkingLeg,walkPosition} from './walk-path.mjs';
import {allowedByCycle} from './world-cycle.mjs';
import {clockForCampaign} from './campaign-clock.mjs';
import {markerHours} from './marker-hours.mjs';
import {markerRequirements} from './session-model.mjs';

export const stamp=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
export const slotText=s=>stamp(s.start)+' – '+stamp(s.end)+(s.end<s.start?' (+1 día)':'');
export const dayLength=c=>(c.forjaTime||clockForCampaign(c)).settings.hoursPerDay*60;
export const minuteNow=c=>Math.floor((c.forjaTime||clockForCampaign(c)).seconds/60)%dayLength(c);
export const parts=(s,limit)=>s.start<s.end?[[s.start,s.end]]:[[s.start,limit],[0,s.end]].filter(([a,b])=>b>a);
export const contains=(s,t)=>s.start<s.end?t>=s.start&&t<s.end:t>=s.start||t<s.end;
export const routeFor=(c,owner,id)=>c.forjaDailyRoutes?.find(r=>r.owner===owner&&r.id===id)?.slots||[];
export function setRoute(c,owner,id,slots){
 const scenes=c.atlas?.scenes||[],limit=dayLength(c),ranges=[];
 const home=scenes.find(s=>s.id===owner);
 if(!home?.markers?.some(m=>m.id===id))throw Error('No se encuentra el marcador original.');
 const clean=slots.map(({start,end,sceneId,x,y,note,walk})=>{
  if(![start,end].every(Number.isInteger)||start<0||start>=limit||end<0||end>limit||start===end)throw Error('Revisa la hora inicial y final.');
  for(const [a,b] of parts({start,end},limit)){
   if(ranges.some(([p,q])=>a<q&&b>p))throw Error('El horario se solapa con otra franja. Ajusta las horas.');
   ranges.push([a,b]);
  }
  if(!scenes.some(s=>s.id===sceneId)||![x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))throw Error('Elige un punto válido en el mapa.');
  if(typeof note!=='string'||note.length>2000)throw Error('La nota admite hasta 2000 caracteres.');
  return {start,end:end||limit,sceneId,x,y,note:note.trim(),...(walk?{walk:normalizeWalk(walk)}:{})};
 }).sort((a,b)=>a.start-b.start);
 const origin={...home.markers.find(m=>m.id===id),sceneId:owner};
 for(const s of clean)if(s.walk){
  const from=beforeSlot(clean,s,origin,limit);
  if(!from){delete s.walk;continue}
  if(s.walk.minutes>((s.end-s.start+limit)%limit||limit))throw Error('El recorrido dura más que la franja.');
  if(from!==origin||clean.some(a=>a.start===s.end%limit))s.walk.returnHome=false;
 }
 const routes=(c.forjaDailyRoutes||[]).filter(r=>r.owner!==owner||r.id!==id);
 if(clean.length)routes.push({owner,id,slots:clean});
 return {...c,forjaDailyRoutes:routes};
}
export function activity(c,r){
 const t=minuteNow(c),limit=dayLength(c),slots=r.slots.filter(s=>c.atlas.scenes.some(a=>a.id===s.sceneId));
 const current=slots.find(s=>contains(s,t));
 if(current)return current;
 const spans=slots.flatMap(s=>parts(s,limit));
 const start=Math.max(0,...spans.map(s=>s[1]).filter(b=>b<=t));
 const end=Math.min(limit,...spans.map(s=>s[0]).filter(a=>a>t));
 return {sceneId:r.owner,start,end,note:'En su ubicación habitual.'};
}
export function routineSignature(c,sid){
 return (c.forjaDailyRoutes||[]).filter(r=>r.owner===sid||r.slots.some(s=>s.sceneId===sid)).map(r=>activity(c,r));
}
export function routePoints(c,scene,dm=false,seconds){
 const routes=c.forjaDailyRoutes;
 if(!routes?.length)return scene.markers||[];
 const points=[...(scene.markers||[])];
 for(const r of routes){
  if(r.owner!==scene.id&&!r.slots.some(s=>s.sceneId===scene.id))continue;
  const home=c.atlas.scenes.find(s=>s.id===r.owner),m=home?.markers?.find(x=>x.id===r.id);
  if(!m)continue;
  const timed=Number.isFinite(seconds)&&c.forjaTime?{...c,forjaTime:{...c.forjaTime,seconds}}:c;
  const current=activity(timed,r),atHome=!r.slots.includes(current);
  const leg=walkingLeg(r,current,m,dayLength(c));
  const pos=leg&&walkPosition(leg,(timed.forjaTime||clockForCampaign(timed)).seconds,dayLength(c));
  const local=r.owner===scene.id;
  const hidden=!allowedByCycle(c,home,m)||markerHours(c,r.owner).get(m.id)?.active===false;
  const blocked=markerRequirements(c,m,r.owner).length>0;
  if(local){
   const i=points.findIndex(p=>p.id===r.id);
   if(i>=0){
    if(!dm&&(!atHome||hidden))points.splice(i,1);
    else if(dm)points[i]={...m,...(atHome&&pos||{}),daily:{walk:atHome&&pos?leg:null,owner:r.owner,id:r.id,current,home:true,away:!atHome||hidden}};
    else points[i]={...m,...pos};
   }
  }
  if(!dm&&(hidden||blocked))continue;
  const places=new Map();
  r.slots.forEach((s,i)=>{
   if(s.sceneId!==scene.id||(!dm&&s!==current))return;
   const key=s.x+','+s.y;
   if(places.has(key)&&s!==current)return;
   places.set(key,{...m,id:'routine:'+JSON.stringify([r.owner,r.id,i]),x:s.x,y:s.y,...(s===current&&pos||{}),daily:{walk:s===current&&pos?leg:null,owner:r.owner,id:r.id,current,home:false,away:s!==current||hidden,blocked}});
  });
  for(const p of places.values()){
   if(local&&!p.daily.walk&&p.x===m.x&&p.y===m.y&&dm){
    const base=points.find(x=>x.id===r.id);
    if(base&&!p.daily.away)base.daily.away=false;
   }else points.push(p);
  }
 }
 return points;
}
