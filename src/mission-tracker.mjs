import {planStory} from './story-model.mjs';
import {editSession} from './play-model.mjs';
import {readCandidateProfile,writeNarrativeCampaign} from './forja-db.mjs';

const missions=c=>c?.diary?.missions||[];
const closed=m=>['failed','completed'].includes(m.status);
const active=m=>['active','info'].includes(m.status);
const pinned=c=>c?.session?.pinnedMissionIds||[];
export function markerMissions(c,m,sceneId){
 const refs=[m.appearanceRef,m.entityRef,m.token?.entityRef].filter(r=>r&&(!r.campaignId||r.campaignId===c.id));
 const ids=new Set((m.diaryRefs||[]).map(r=>r.missionId));
 for(const r of refs){
  if(r.kind==='missions')ids.add(r.id);
  if(r.kind==='milestones')ids.add(r.owner);
 }
 const entries=new Set([m.primaryEntryId,...refs.filter(r=>r.kind==='entries').map(r=>r.id)].filter(Boolean));
 for(const e of c.entries||[])if(entries.has(e.id))ids.add(e.diaryMissionId);
 return missions(c).filter(q=>q.id&&(ids.has(q.id)||entries.has(q.entryId)||
  (m.id&&((q.atlasMarkerIds||[]).includes(m.id)||q.milestones?.some(h=>h.atlasMarkerId===m.id&&(!h.atlasSceneId||h.atlasSceneId===sceneId))))));
}
export function nextStep(q){
 const steps=q.milestones||[];
 return steps.find(h=>h.status==='active')||steps.find(h=>!closed(h));
}
export function missionList(c){
 const byId=new Map(missions(c).filter(q=>!closed(q)).map(q=>[q.id,q]));
 const followed=[];
 for(const id of [...pinned(c)].reverse())if(byId.has(id)){followed.push(byId.get(id));byId.delete(id);}
 return {followed,all:[...followed,...[...byId.values()].filter(active)]};
}
export function planTracking(c,op){
 const q=missions(c).find(q=>q.id===op.id);
 if(!q||closed(q))throw Error('Esta misión ya no está disponible.');
 const change=(kind,id,value,owner='')=>planStory(c,{action:'status',kind,id,value,owner},new Date().toISOString()).campaign;
 if(op.type==='follow'){
  if(op.pinned&&!active(q))c=change('missions',q.id,'active');
  c=editSession(c,{type:'pin',id:q.id,pinned:op.pinned});
  if(op.pinned)c.session.pinnedMissionIds=[...pinned(c).filter(id=>id!==q.id),q.id];
  return c;
 }
 if(op.type!=='tick'||!pinned(c).includes(q.id)||(nextStep(q)?.id??null)!==op.step)
  throw Error('El hito ha cambiado. Revisa la misión.');
 if(op.step)return change('milestones',op.step,'completed',q.id);
 return editSession(change('missions',q.id,'completed'),{type:'pin',id:q.id,pinned:false});
}
async function save(db,id,rev,op){
 const s=await readCandidateProfile(db);
 if(s.revision!==rev||id!==op.campaignId)throw Error('La campaña ha cambiado. Actualiza el Atlas.');
 const next=planTracking(s.profile.campaigns.find(c=>c.id===id),op);
 await writeNarrativeCampaign(db,id,rev,next,'storyEdit');
}

function node(tag,cls,text){
 const n=document.createElement(tag);n.className=cls;
 if(text)n.textContent=text;
 return n;
}
function button(cls,text,label,fn){
 const b=node('button',cls,text);b.type='button';b.title=label;b.setAttribute('aria-label',label);
 b.onclick=fn;return b;
}
export function createMissionTracker({getState,open,transact,pause}){
 const shortcut=document.querySelector('[data-desk-shortcut="missions"]');
 const stack=node('aside','quest-stack'),dialog=node('dialog','quest-index'),list=node('div','quest-list');
 stack.setAttribute('aria-label','Misiones en seguimiento');
 stack.setAttribute('aria-live','polite');
 document.querySelector('.atlas-map-column').append(stack);
 const header=node('header',''),title=node('strong','','Misiones activas');
 header.append(title,button('','×','Cerrar misiones',()=>dialog.close()));
 dialog.setAttribute('aria-label','Misiones activas');dialog.append(header,list);document.body.append(dialog);
 const note=node('div','quest-notice');note.setAttribute('role','status');stack.before(note);
 let pending=false,last='',listKey='',timer;
 function notify(message){
  if(dialog.open)dialog.append(note);else stack.before(note);note.textContent=message;clearTimeout(timer);timer=setTimeout(()=>note.textContent='',4500);
 }
 function show(q){
  if(pending||getState().busy)return;
  if(dialog.open)dialog.close();
  open(q);
 }
 async function update(op,card){
  const {campaign,busy}=getState();
  if(pending||busy||!campaign)return;
  pending=true;note.textContent='';
  try{
   let error;
   const ok=await transact(async(db,id,rev)=>{
    try{await save(db,id,rev,{...op,campaignId:campaign.id});}catch(e){error=e;}
   });
   if(error)throw error;
   if(!ok)return;
   if(card){
    card.classList.add('quest-out');
    await Promise.all(card.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{})));
   }
  }catch(e){notify(e.message);}
  finally{pending=false;render();}
 }
 function follow(id,pinned){return update({type:'follow',id,pinned});}
 function row(q,index=false){
  const h=nextStep(q),name=q.title||'Sin título',task=h?.title|| (h?'Hito sin título':'Finalizar misión');
  const box=node('div','quest-row'),desc=h?.description||h?.infoText||(!h&&!q.milestones?.length?q.description:'');
  const text=button('quest-text','',name+' · '+task+(desc?' — '+desc:''),()=>show(q));
  text.append(node('b','',name),node('span','',task));
  if(desc)text.append(node('small','',desc));
  box.append(text);
  if(index){
   const ids=pinned(getState().campaign),on=ids.includes(q.id);
   if(on&&!ids.slice(-3).includes(q.id))box.append(button('','↑','Mostrar primero',()=>follow(q.id,true)));
   box.append(button('',on?'Dejar de seguir':'Seguir',on?'Dejar de seguir '+name:'Seguir '+name,()=>follow(q.id,!on)));
  }else{
   box.append(button('quest-tick','✓',h?'Completar '+task:'Finalizar '+name,()=>update({type:'tick',id:q.id,step:h?.id??null},box)),
    button('quest-unpin','×','Dejar de seguir '+name,()=>follow(q.id,false)));
  }
  return box;
 }
 function render(){
  if(pending)return;
  const {campaign,scene}=getState(),{followed,all}=missionList(campaign);
  shortcut.disabled=!scene;
  shortcut.textContent='⚑ Misiones · '+all.length;
  shortcut.title='Ver todas las misiones activas';
  const visible=scene?followed.slice(0,3):[];
  const key=JSON.stringify([campaign?.id,visible.map(q=>[q.id,q.title,q.description,nextStep(q)])]);
  if(key!==last){
   last=key;
   const old=new Map([...stack.children].map(n=>[n.dataset.key,n]));
   const cards=visible.map(q=>{
    const k=JSON.stringify([campaign.id,q.id,q.title,q.description,nextStep(q)]);
    const n=old.get(k)||row(q);
    n.classList.toggle('quest-new',!old.has(k));n.dataset.key=k;return n;
   });
   stack.replaceChildren(...cards);
  }
  if(dialog.open){
   const current=JSON.stringify([campaign?.id,pinned(campaign),all.map(q=>[q.id,q.title,q.description,nextStep(q)])]);
   if(listKey===current)return;
   listKey=current;
   title.textContent='Misiones activas · '+all.length;
   list.replaceChildren(...all.map(q=>row(q,true)));
   if(!all.length)list.append(node('p','','Haz clic derecho en un marcador de misión y elige «Seguir misión».'));
  }
 }
 dialog.onclose=()=>{note.textContent='';stack.before(note);};
 shortcut.onclick=()=>{if(!pending&&!getState().busy){pause();dialog.showModal();render();}};
 return {render,follow,isPinned:id=>pinned(getState().campaign).includes(id),canFollow:q=>!closed(q)};
}
