import {resolveAppearances} from './agenda.mjs';
export const bound=a=>a.bindMarker===true&&a.entity.kind==='markers'&&a.entity.owner===a.scene.id;
export function hours(a){
 const w=a.routine?.window;
 if(!w)return ({manual:'Manual',conditional:'Según requisitos',random:'Aleatoria'})[a.mode]||'Todo el día';
 const fmt=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 return w.start===w.end?'Todo el día':fmt(w.start)+' – '+fmt(w.end)+(w.end<w.start?' (+1 día)':'');
}
export function markerHours(c,scene,rows=c.forjaEntities?.appearances||[]){
 const rules=new Map();
 if(!rows.some(a=>bound(a)&&a.scene.id===scene))return rules;
 for(const {active,appearance:a} of resolveAppearances(c,rows)){
  if(!bound(a)||a.scene.id!==scene)continue;
  const r=rules.get(a.entity.id)||{active:false,slots:[]};
  r.active||=active;r.slots.push(hours(a));rules.set(a.entity.id,r);
 }
 return rules;
}
