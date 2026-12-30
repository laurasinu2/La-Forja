import {clockForCampaign,clockDate} from './campaign-clock.mjs';
export const seasons=['Primavera','Verano','Otoño','Invierno'];
export const moons=['Luna nueva','Creciente','Cuarto creciente','Gibosa creciente','Luna llena','Gibosa menguante','Cuarto menguante','Menguante'];
export const skies=['Despejado','Lluvia','Nieve','Niebla','Viento','Tormenta'];
const climates=[[0,1,3,0,1,4,0],[0,0,0,5,0,4,0],[1,3,4,5,0,1,3],[2,3,2,4,0,2,0]];
export function cycle(c,doc={},seconds){
 const clock=c.forjaTime||clockForCampaign(c),cfg=doc.worldCycle||{},s=clock.settings;
 const d=clockDate(Number.isFinite(seconds)?{...clock,seconds:Math.floor(seconds)}:clock);
 const season=Math.floor((d.month-1)*4/s.monthsPerYear),moon=Math.floor(((d.day-1)%28)*8/28);
 const shift=cfg.seasonal?[0,1,0,-1][season]:0;
 let dawn=Math.max(0,s.dawnHour-shift),dusk=Math.min(s.hoursPerDay,s.duskHour+shift);
 if(dusk<=dawn){dawn=s.dawnHour;dusk=s.duskHour}
 const key=d.day*3+Math.floor(d.hour*3/s.hoursPerDay);
 const weather=cfg.weather==='auto'?(doc.mode==='cave'?0:climates[season][key%7]):Number(cfg.weather)||0;
 return {season,moon,weather,dawn,dusk};
}
export function mapVersion(c,scene){
 if(!scene)return null;
 const doc=scene.forjaLighting||{},cfg=doc.worldCycle;
 if(!cfg)return scene.imageId;
 const id=cfg.eventId&&c.history?.events?.some(e=>e.id===cfg.eventId&&e.status==='occurred')&&cfg.after||cfg.maps?.[cycle(c,doc).season];
 return (id&&c.atlas.scenes.find(s=>s.id===id)?.imageId)||scene.imageId;
}
export function allowedByCycle(c,scene,m){
 const doc=scene.forjaLighting,rule=doc?.worldCycle?.rules?.find(r=>r.id===m.id);
 if(!rule)return true;
 const state=cycle(c,doc);
 return ['season','moon','weather'].every(k=>rule[k]==null||rule[k]===state[k]);
}
export function cycleKey(c,id){
 const scene=c.atlas?.scenes?.find(s=>s.id===id);
 return scene?.forjaLighting?.worldCycle?[cycle(c,scene.forjaLighting),mapVersion(c,scene)]:null;
}
