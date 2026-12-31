import {openForjaDB,partyAction,listRecords} from './forja-db.mjs';
import {dmPlayer} from './party-items.mjs';
import {openChest} from './chest-ui.mjs';
export function notifyParty(campaignId,revision){
 window.dispatchEvent(new CustomEvent('forja-player-xp-changed',{detail:{campaignId,revision}}));
}
export async function dmChest(cid,id,coinsOnly=false){
 let db;
 try{
  db=await openForjaDB();
  const p=(await listRecords(db,cid,'players')).find(r=>r.id===id)?.value;
  if(!p)throw Error('Jugador no disponible.');
  openChest(dmPlayer({},p),async op=>{
   const connection=await openForjaDB();
   try{
    const result=await partyAction(connection,cid,id,op,true);
    notifyParty(cid,result.revision);return result.player;
   }finally{connection.close()}
  },true,coinsOnly);
 }catch(e){alert(e.message)}finally{db?.close()}
}
