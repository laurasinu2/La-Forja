import {partySeats} from './party-seats.mjs';
import {newCharacter,rosterChanged} from './roster-model.mjs';
import {appendGenerated,readCandidateProfile,hashBlob,partyAction,partyScreen,readCandidateMedia,candidateRevision} from './forja-db.mjs';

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
async function register(db,cid,sceneId,data,valid){
 const id=data.request;
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)||typeof id!=='string')throw Error('Solicitud inválida.');
 const player=newCharacter(data.fields,id);
 let media=null;
 if(data.photo){
  if(typeof data.photo!=='string'||data.photo.length>5400||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(data.photo))throw Error('Retrato inválido.');
  const bytes=Uint8Array.from(atob(data.photo.split(',')[1]),x=>x.charCodeAt(0));
  const img=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}),{resizeWidth:128,resizeHeight:128});
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  canvas.getContext('2d').drawImage(img,0,0,128,128);img.close();
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));
  const key=player.imageId=crypto.randomUUID();
  media={id:key,blob,sha256:await hashBlob(blob),index:{id:key,name:'Retrato.jpg',type:blob.type,path:'media/'+key}};
 }
 const {profile,revision}=await readCandidateProfile(db),c=profile.campaigns.find(c=>c.id===cid);
 if(!c||!c.atlas?.scenes?.some(s=>s.id===sceneId))throw Error('El DM debe abrir una escena del Atlas.');
 if(c.players?.some(p=>p.id===id))return id;
 if(c.forjaCombat?.active)throw Error('Espera al final del combate para crear tu personaje.');
 if(c.players?.length>=30)throw Error('El grupo ya tiene 30 jugadores.');
 (c.players??=[]).push(player);
 if(!valid())throw Error('Espera a que el DM tenga el Atlas listo y vuelve a intentarlo.');
 const next=await appendGenerated(db,cid,revision,c,{campaignId:cid,kind:'players',owner:'',id},'manualFicha',media,sceneId);
 rosterChanged(cid,next);
 return id;
}
// Inventory and health changes are limited to the selected character.

export function playerOperation(data){
 if(data.action==='hp'&&Number.isSafeInteger(data.delta)&&Math.abs(data.delta)<=1000000)return {type:'hp',delta:data.delta};
 if(data.action==='remove'&&typeof data.itemId==='string'&&data.itemId.length<=128)return {type:'remove',itemId:data.itemId};
 throw Error('Acción no permitida.');
}
export function partyChannel(getState,emit){
 const seats=partySeats();let grace,seatStamp='';
 let last='';const photos=new Map();
 let cid='',selected='',revision=-1,epoch=0,queue=Promise.resolve(),portraitId='',photo='';
 function suspend(){
  epoch++;revision=-1;last='';clearTimeout(grace);
  grace=setTimeout(reset,30000);
 }
 function resume(){clearTimeout(grace);epoch++;revision=-1;last=''}
 function reset(){resume();seats.clear();seatStamp='';photos.clear();last='';cid=selected=portraitId=photo='';revision=-1}
 function exchange(data){
  const token=epoch;
  queue=queue.then(async()=>{
   if(token!==epoch)return;
   const state=getState(),db=state.db;
   if(!db)return;
   if(state.campaign&&cid&&state.campaign.id!==cid){reset();emit({type:'party',roster:[],player:null});return}
   if(!data&&revision===await candidateRevision(db)){
    if(JSON.stringify(await seats.occupied(cid))===seatStamp)return;
   }
   if(token!==epoch)return;
   const id=state.campaign?.id||cid;
   let message='',wanted=selected,denied=false;
   if(data?.action==='create'){
    if(!cid||!state.campaign||!state.scene||state.busy)throw Error('Espera a que el DM tenga el Atlas listo y vuelve a intentarlo.');
    const created=await register(db,cid,state.scene.id,data,()=>token===epoch&&getState().campaign?.id===cid&&getState().scene?.id===state.scene.id&&!getState().busy);
    if(token!==epoch)return;
    wanted=created;message='Personaje creado';
   }else if(data?.action==='pick'){
    if(typeof data.id!=='string')return;
    wanted=data.id;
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
   let result=await partyScreen(db,id,wanted);
   if(token!==epoch)return;
   if(result&&(wanted||selected)){
    if(wanted&&(!result.player||!await seats.take(result.cid,wanted))){
     denied=true;message='Ese personaje ya no está disponible. Elige otro.';
     result=await partyScreen(db,id,selected);
    }else if(!wanted)seats.clear();
   }
   if(token!==epoch)return;
   if(!result){reset();emit({type:'party',roster:[],player:null});return}
   cid=result.cid;
   selected=result.player?.id||'';
   if(!selected)seats.clear();
   const taken=await seats.occupied(cid);
   if(token!==epoch)return;
   seatStamp=JSON.stringify(taken);
   for(const p of result.roster)p.occupied=seats.busy(taken,cid,p.id);
   if(result.portrait!==portraitId){
    const src=photos.get(result.portrait)??await thumbnail(db,result.portrait);
    if(token!==epoch)return;
    portraitId=result.portrait;photo=src;
   }
   revision=result.revision;
   const stamp=JSON.stringify([result.roster,result.player,result.portrait]);
   if(!data&&stamp===last)return;
   last=stamp;
   const roster=[];
   const live=new Set(result.roster.map(p=>p.portrait));
   for(const key of photos.keys())if(!live.has(key))photos.delete(key);
   for(const {id,name,portrait} of result.roster){
    if(portrait&&!photos.has(portrait)){
     const thumb=portrait===portraitId?photo:await thumbnail(db,portrait);
     if(token!==epoch)return;
     photos.set(portrait,thumb);
    }
    if(token!==epoch)return;
    roster.push({id,name,occupied:seats.busy(taken,cid,id),photo:photos.get(portrait)||''});
   }
   emit({type:'party',roster,player:result.player,photo,message,cid,denied,picked:data?.action==='pick'&&!denied,created:data?.action==='create'&&!denied});
  }).catch(e=>{if(token===epoch){
   revision=-1;
   const safe=/^(Espera |El grupo |El DM |Usa dados|Revisa |Retrato inválido)/.test(e.message);
   emit({type:'party',error:safe?e.message:'No se pudo guardar. Comprueba el personaje y vuelve a intentarlo.'});
  }});
  return queue;
 }
 return {exchange,reset,suspend,resume};
}
