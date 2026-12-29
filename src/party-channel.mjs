import {partyAction,partyScreen,readCandidateMedia,candidateRevision} from './forja-db.mjs';

async function thumbnail(db,id){
 if(!id)return '';
 let image;
 try{
  const row=await readCandidateMedia(db,id);
  image=await createImageBitmap(row.blob);
  const c=document.createElement('canvas'),side=Math.min(image.width,image.height);
  c.width=c.height=112;
  c.getContext('2d').drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,112,112);
  return c.toDataURL('image/jpeg',.76);
 }catch{return ''}finally{image?.close()}
}
// A connected screen can request only these two mutations on its selected character.
export function playerOperation(data){
 if(data.action==='hp'&&Number.isSafeInteger(data.delta)&&Math.abs(data.delta)<=1000000)return {type:'hp',delta:data.delta};
 if(data.action==='remove'&&typeof data.itemId==='string'&&data.itemId.length<=128)return {type:'remove',itemId:data.itemId};
 throw Error('Acción no permitida.');
}
export function partyChannel(getState,emit){
 let last='';
 let cid='',selected='',revision=-1,epoch=0,queue=Promise.resolve(),portraitId='',photo='';
 function reset(){epoch++;last='';cid=selected=portraitId=photo='';revision=-1}
 function exchange(data){
  const token=epoch;
  queue=queue.then(async()=>{
   if(token!==epoch)return;
   const state=getState(),db=state.db;
   if(!db)return;
   if(state.campaign&&cid&&state.campaign.id!==cid){reset();emit({type:'party',roster:[],player:null});return}
   if(!data&&revision===await candidateRevision(db))return;
   const id=state.campaign?.id||cid;
   let message='';
   if(data?.action==='pick'){
    if(typeof data.id!=='string')return;
    if(data.id!==selected){selected=data.id;photo=portraitId=''}
   }else if(data){
    if(!selected||data.id!==selected||!cid||state.busy)throw Error('Espera y vuelve a intentarlo.');
    const op=playerOperation(data);
    const saved=await partyAction(db,cid,selected,op);
    window.dispatchEvent(new CustomEvent('forja-player-xp-changed',{detail:{campaignId:cid,revision:saved.revision}}));
    if(typeof BroadcastChannel==='function'){
     const sync=new BroadcastChannel('forja-party-change');
     sync.postMessage({campaignId:cid,revision:saved.revision});sync.close();
    }
    message=op.type==='hp'?'Vida actualizada':'Objeto eliminado';
   }
   const result=await partyScreen(db,id,selected);
   if(token!==epoch)return;
   if(!result){reset();emit({type:'party',roster:[],player:null});return}
   cid=result.cid;
   if(!result.player)selected='';
   if(result.portrait!==portraitId){
    const src=await thumbnail(db,result.portrait);
    if(token!==epoch)return;
    portraitId=result.portrait;photo=src;
   }
   revision=result.revision;
   const stamp=JSON.stringify([result.roster,result.player,result.portrait]);
   if(!data&&stamp===last)return;
   last=stamp;
   emit({type:'party',roster:result.roster,player:result.player,photo,message});
  }).catch(()=>{if(token===epoch){revision=-1;emit({type:'party',error:'No se pudo guardar. Comprueba el personaje y vuelve a intentarlo.'})}});
  return queue;
 }
 return {exchange,reset};
}
