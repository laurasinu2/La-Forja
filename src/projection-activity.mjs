// A heartbeat is transport traffic, not interaction. Only send a boolean,
// never pointer coordinates or typed keys.
export const IDLE_MS=60*60*1000;
export function trackActivity(target,onActive){
 for(const type of ['pointermove','pointerdown','keydown','wheel','touchstart'])
  target.addEventListener(type,onActive,{capture:true,passive:true});
}
export function idleCurtain(element,clock=Date.now){
 let last=clock();
 const wake=()=>{last=clock();if(!element.hidden)element.hidden=true};
 return {wake,check(){if(clock()-last>=IDLE_MS)element.hidden=false}};
}
