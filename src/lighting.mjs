/* Per-scene lighting, independent of stored map pixels and legacy fog. */

import {cycle} from './world-cycle.mjs';
import {clockForCampaign,daySeconds} from './campaign-clock.mjs';
import {evaluateCondition,narrativeFor} from './narrative-engine.mjs';
const copy=v=>structuredClone(v),check=(v,m)=>{if(!v)throw Error(m);};
const range=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
const validPosition=p=>p&&range(p.x,0,1)&&range(p.y,0,1);
const id=v=>typeof v==='string'&&v.length>0&&v.length<=200;
export const DEFAULT_LIGHT_FALLOFF=.8;
export const FLICKER_LEVELS=Object.freeze({
 off:{label:'Sin parpadeo',depth:0,period:2400},
 subtle:{label:'Leve',depth:.08,period:2800},
 soft:{label:'Suave',depth:.16,period:2300},
 medium:{label:'Medio',depth:.28,period:1900},
 strong:{label:'Intenso',depth:.44,period:1500}
});
export function flickerLevel(light){return light?.flickerLevel&&Object.hasOwn(FLICKER_LEVELS,light.flickerLevel)?light.flickerLevel:light?.flicker?'soft':'off';}
export function flickerFactor(light,time=0){
 const {depth,period}=FLICKER_LEVELS[flickerLevel(light)];if(!depth)return 1;
 let hash=0;for(const ch of String(light?.id||''))hash=(Math.imul(hash,31)+ch.charCodeAt(0))>>>0;
 const phase=(hash%1000)/1000*Math.PI*2,t=(Number.isFinite(time)?time:0)/period*Math.PI*2;
 // Two gentle, unsynchronised oscillations, bounded by the chosen intensity.
 const wave=.5+.3*Math.sin(t+phase)+.2*Math.sin(t*.61+phase*1.7);
 return 1-depth*Math.max(0,Math.min(1,wave));
}
export const REFERENCE_DARKNESS=.53;
export function radiusFromPointer(rect,origin,clientX,clientY){const side=Math.min(rect.width,rect.height);if(!(side>0))return .005;const dx=clientX-(rect.left+origin.x*rect.width),dy=clientY-(rect.top+origin.y*rect.height);return Math.max(.005,Math.min(2,Math.round(Math.hypot(dx,dy)/side*200)/200));}
export function lightFalloff(light){return range(light?.falloff,.1,2)?light.falloff:DEFAULT_LIGHT_FALLOFF;}
export function lightReach(light){return light.radius*(1+lightFalloff(light));}
// Full intensity within the configured radius; smoothstep to zero outside it.
export function lightWeight(distance,radius,falloff=DEFAULT_LIGHT_FALLOFF){if(radius<=0)return 0;const t=Math.max(0,Math.min(1,(distance-radius)/(radius*falloff)));return 1-t*t*(3-2*t);}
export function defaultLighting(){return {version:1,enabled:true,mode:'clock',dayDarkness:0,nightDarkness:REFERENCE_DARKNESS,dmDarkness:.45,applyFog:true,lights:[],walls:[],darkvision:[]};}
export function lightingFor(scene){const base=defaultLighting(),saved=scene?.forjaLighting;if(!saved)return base;const result={...base,...copy(saved)};for(const k of ['lights','walls','darkvision'])if(!Array.isArray(result[k]))result[k]=[];return result;}
export function validateLighting(c,scene,doc){
 check(doc?.version===1&&typeof doc.enabled==='boolean'&&['clock','day','night','cave'].includes(doc.mode)&&[doc.dayDarkness,doc.nightDarkness,doc.dmDarkness].every(v=>range(v,0,1))&&typeof doc.applyFog==='boolean','Invalid lighting settings');
 for(const [key,max] of [['lights',64],['walls',256],['darkvision',32]]){check(Array.isArray(doc[key])&&doc[key].length<=max,'Lighting limit: '+key);const seen=new Set();for(const item of doc[key]){check(id(item.id)&&!seen.has(item.id),'Duplicate lighting ID');seen.add(item.id);}}
 const tokenExists=t=>c.forjaAtlas?.tokens?.some(x=>x.id===t&&x.sceneId===scene.id);
 for(const l of doc.lights){
  check(id(l.name)&&validPosition(l)&&range(l.radius,.005,2)&&range(l.intensity,0,1)&&/^#[0-9a-f]{6}$/i.test(l.color)&&typeof l.enabled==='boolean'&&typeof l.flicker==='boolean'&&['always','night','day'].includes(l.when),'Invalid light');
  check(l.falloff===undefined||range(l.falloff,.1,2),'Invalid light falloff');
  check(l.flickerLevel===undefined||Object.hasOwn(FLICKER_LEVELS,l.flickerLevel),'Invalid flicker level');
  check(l.tokenId===null||tokenExists(l.tokenId),'Unknown light token');
  if(l.condition)evaluateCondition(c,narrativeFor(c),l.condition);
 }
 for(const w of doc.walls)check(validPosition(w.a)&&validPosition(w.b)&&(w.a.x!==w.b.x||w.a.y!==w.b.y)&&['wall','door','window','secret'].includes(w.kind)&&typeof w.open==='boolean','Invalid barrier');
 for(const v of doc.darkvision)check(tokenExists(v.tokenId)&&range(v.radius,.005,2)&&!doc.darkvision.some(x=>x!==v&&x.tokenId===v.tokenId),'Invalid darkvision');
 return copy(doc);
}
export function ambient(c,doc){
 let night=doc.mode==='cave'||doc.mode==='night';
 let daylight=night?0:1,phase=doc.mode==='cave'?'Cueva':night?'Noche':'Día';
 if(doc.mode==='clock'){
  const clock=c.forjaTime||clockForCampaign(c),s=clock.settings;
  const t=(Number.isFinite(doc.liveSeconds)?doc.liveSeconds:clock.seconds)%daySeconds(s);
  const solar=doc.worldCycle?.seasonal?cycle(c,doc,doc.liveSeconds):null;
  const dawn=(solar?.dawn??s.dawnHour)*3600,dusk=(solar?.dusk??s.duskHour)*3600;
  night=t<dawn||t>=dusk;
  const span=Math.min(3600,(dusk-dawn)/2);
  daylight=Math.max(0,Math.min(1,(t-dawn)/span,(dusk-t)/span));
  phase=night?'Noche':t<dawn+span?'Amanecer':t>=dusk-span?'Anochecer':'Día';
 }
 const value=daylight===1?doc.dayDarkness:daylight===0?doc.nightDarkness:
  doc.nightDarkness*(1-daylight)+doc.dayDarkness*daylight;
 const darkness=doc.enabled&&Number.isFinite(value)?Math.min(1,Math.max(0,value)):0;
 // At the exact start of dusk the first frame still has zero darkness.
 const lampsOn=darkness>0||(doc.enabled&&phase==='Anochecer'&&doc.nightDarkness>doc.dayDarkness);
 return {night,phase,darkness,lampsOn};
}
export function lightPosition(c,scene,light){if(!light.tokenId)return validPosition(light)?{x:light.x,y:light.y}:null;const t=c.forjaAtlas?.tokens?.find(t=>t.id===light.tokenId&&t.sceneId===scene.id);return validPosition(t)?{x:t.x,y:t.y}:null;}
export function resolvedLights(c,scene,doc){
 // Retain legacy 'when' in storage, but the scene now controls every lamp.
 if(!doc.enabled||!ambient(c,doc).lampsOn)return [];
 return doc.lights.flatMap(l=>{
  if(!l.enabled||!range(l.radius,.005,2)||!range(l.intensity,0,1)||!/^#[0-9a-f]{6}$/i.test(l.color)||l.intensity===0)return [];
  try{if(l.condition&&!evaluateCondition(c,narrativeFor(c),l.condition))return [];}catch{return [];}
  const p=lightPosition(c,scene,l);
  return p?[{...l,...p}]:[];
 });
}
export function blockingWalls(doc){return doc.walls.filter(w=>validPosition(w?.a)&&validPosition(w?.b)&&(w.kind==='wall'||w.kind!=='window'&&!w.open));}
const cross=(ax,ay,bx,by)=>ax*by-ay*bx;
// Ray segments calculated in aspect-correct pixel units, not normalized squares.
export function rayDistance(origin,dx,dy,walls,radius){
 let nearest=radius;
 for(const {a,b} of walls){
  const sx=b.x-a.x,sy=b.y-a.y,den=cross(dx,dy,sx,sy);
  if(Math.abs(den)<1e-10)continue;
  const qx=a.x-origin.x,qy=a.y-origin.y,t=cross(qx,qy,sx,sy)/den,u=cross(qx,qy,dx,dy)/den;
  if(t>1e-6&&t<nearest&&u>=-1e-8&&u<=1+1e-8)nearest=t;
 }
 return nearest;
}
export function lightPolygon(source,walls,width,height,radius){
 const origin={x:source.x*width,y:source.y*height},scaled=walls.map(w=>({a:{x:w.a.x*width,y:w.a.y*height},b:{x:w.b.x*width,y:w.b.y*height}})).filter(({a,b})=>Math.min(a.x,b.x)<=origin.x+radius&&Math.max(a.x,b.x)>=origin.x-radius&&Math.min(a.y,b.y)<=origin.y+radius&&Math.max(a.y,b.y)>=origin.y-radius);
 const angles=Array.from({length:96},(_,i)=>i*Math.PI/48);
 for(const w of scaled)for(const p of [w.a,w.b]){const a=Math.atan2(p.y-origin.y,p.x-origin.x);angles.push(a-1e-5,a,a+1e-5);}
 const tau=Math.PI*2;
 return angles.map(a=>(a+tau)%tau).sort((a,b)=>a-b).map(a=>{const dx=Math.cos(a),dy=Math.sin(a),d=rayDistance(origin,dx,dy,scaled,radius);return {x:origin.x+dx*d,y:origin.y+dy*d};});
}
export function planLighting(campaign,sceneId,doc){
 const c=copy(campaign),scene=c.atlas?.scenes?.find(s=>s.id===sceneId);check(scene,'Unknown scene');
 scene.forjaLighting=validateLighting(c,scene,doc);return c;
}
