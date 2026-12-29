import {choices,spread,shuffled} from './creature-model.mjs?v=7';

import {cardArt} from './creature-art.mjs?v=2';

const storageKey='forja.creature.decks.v1';
export function drawMemory(storage) {
 let state={cycles:[],recent:[]};
 try {
  storage??=globalThis.localStorage;
  const data=JSON.parse(storage?.getItem(storageKey)??'null');
  if(Array.isArray(data?.recent)&&Array.isArray(data?.cycles)&&data.cycles.every(x=>typeof x?.key==='string'&&Array.isArray(x.used)))state=data;
 }catch{} // In private mode the in-memory decks still work.
 const keyOf=(index,pool)=>index+'|'+pool.join('|');
 function order(index,pool,avoid){
  const key=keyOf(index,pool);
  const cycle=state.cycles.find(x=>x.key===key);
  const recent=state.recent[index];
  const fresh=pool.filter(x=>!cycle?.used.includes(x));
  // Start the next pass with a different card, including after a page reload.
  const available=fresh.length?fresh:pool;
  const different=available.filter(x=>x!==avoid&&x!==recent);
  if(different.length){
   // Several related attacks share artwork. Prefer a new illustration too.
   if(index===10&&recent){
    const distinct=different.filter(x=>cardArt(x)!==cardArt(recent));
    if(distinct.length)return shuffled(distinct);
   }
   return shuffled(different);
  }
  const alternate=pool.filter(x=>x!==avoid&&x!==recent);
  if(alternate.length)return shuffled(alternate);
  const fallback=pool.filter(x=>x!==avoid);
  return shuffled(fallback.length?fallback:pool);
 }
 function remember(index,pool,value){
  if(pool.length>1&&spread.includes(index)){
   const key=keyOf(index,pool);
   const cycle=state.cycles.find(x=>x.key===key);
   const used=cycle&&cycle.used.length<pool.length?cycle.used:[];
   state.cycles=[{key,used:[...new Set([...used,value])]},...state.cycles.filter(x=>x.key!==key)].slice(0,100);
  }
  state.recent[index]=value;
 }
 function save(){try{storage?.setItem(storageKey,JSON.stringify(state))}catch{}}
 function record(config,draw,from=0,previous=[]){
  for(let j=from;j<draw.length;j++){
   if(draw[j]!==previous[j])remember(spread[j],choices(config,draw.slice(0,j)),draw[j]);
  }
  save();
 }
 function offer(config,draw){
  return order(spread[draw.length],choices(config,draw));
 }
 function auto(index,pool){
  const value=order(index,pool)[0];remember(index,pool,value);return value;
 }
 return {order,offer,record,auto,save};
}
export const memory=drawMemory();
