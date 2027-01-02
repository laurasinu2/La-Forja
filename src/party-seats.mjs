// One DM projection per channel. Web Locks coordinate all DM tabs on this origin.
const key=(campaign,id)=>'forja-seat:'+JSON.stringify([campaign,id]);
export function partySeats(locks=globalThis.navigator?.locks){
 let current='',release,version=0;
 function clear(){version++;release?.();release=null;current=''}
 async function take(cid,id){
  if(!id){clear();return true}
  const name=key(cid,id);
  if(current===name)return true;
  if(!locks)throw Error('El DM necesita un navegador con Web Locks y HTTPS.');
  const ticket=++version;
  return new Promise((resolve,reject)=>{
   locks.request(name,{ifAvailable:true},lock=>{
    if(!lock||ticket!==version){resolve(false);return}
    release?.();current=name;
    return new Promise(done=>{release=done;resolve(true)});
   }).catch(reject);
  });
 }
 async function occupied(cid){
  const prefix='forja-seat:['+JSON.stringify(cid)+',';
  const {held}=locks?await locks.query():{held:[]};
  return held.map(l=>l.name).filter(n=>n!==current&&n.startsWith(prefix)).sort();
 }
 return {clear,take,occupied,busy:(names,cid,id)=>names.includes(key(cid,id))};
}
