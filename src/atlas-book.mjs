import {volumes,encounters,showBook,closeBook} from './world-book.mjs?v=4';
import {TYPES,cardArt} from './oracle-model.mjs?v=portrait-10';
import {readCandidateMedia} from './forja-db.mjs';
const types={creatures:'Bestiario',characters:'Personajes',organisations:'Organizaciones',entries:'Encuentros'};
const links={creatures:'creature',characters:'character',organisations:'organisation',entries:'entry'};
const states={prepared:'Preparado',used:'Utilizado',archived:'Archivado'};
const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n};
export const reference=row=>JSON.stringify([links[row.entry?'entries':row.kind],row.id]);
export function atlasVolumes(c,kind){
 if(kind==='entries'){
  const rows=(c.entries||[]).filter(x=>x.oracleEncounter?.version===1&&x.oracleEncounter.state!=='archived')
    .sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
  return encounters(rows,TYPES,states);
 }
 return volumes(c,kind,'',true);
}
export function openAtlasBook(c,db,value,onChoose){
 const [type,id]=JSON.parse(value||'[]');
 const initial=Object.keys(links).find(k=>links[k]===type&&(k!=='entries'||c.entries?.some(x=>x.id===id&&x.oracleEncounter)))||'creatures';
 const dialog=el('dialog'),bar=el('div'),tabs=el('nav'),host=el('div'),close=el('button','Cerrar ×');
 dialog.className='atlas-book';dialog.setAttribute('aria-label','Elegir ficha del tomo');
 tabs.setAttribute('aria-label','Tipo de ficha');bar.className='atlas-book-bar';
 close.type='button';close.onclick=()=>dialog.close();
 bar.append(tabs,close);dialog.append(bar,host);
 const urls=new Set();let generation=0;
 function release(){generation++;for(const src of urls)URL.revokeObjectURL(src);urls.clear()}
 async function art(pic,row){
  const stamp=generation;
  if(row.entry){
   for(const card of row.entry.oracleEncounter.cards||[]){
    const data=cardArt(card.deck,card.cardId);if(!data)continue;
    const sprite=el('span');sprite.className='oracle-card-picture';
    sprite.style.backgroundImage='url("'+new URL('../assets/'+data.file,import.meta.url).href+'")';
    sprite.style.backgroundPosition=data.x+'% '+data.y+'%';pic.append(sprite);break;
   }
  }
  if(!row.imageId)return;
  try{
   const media=await readCandidateMedia(db,row.imageId);
   if(stamp!==generation||!dialog.open||!media?.blob?.type?.startsWith('image/'))return;
   const img=el('img'),url=URL.createObjectURL(media.blob);urls.add(url);
   img.alt='';img.decoding='async';img.onerror=()=>img.remove();img.src=url;pic.append(img);
  }catch{/* Leave the printed sigil if artwork is unavailable. */}
 }
 let current='';
 function display(kind){
  if(current===kind)return;
  current=kind;
  for(const tab of tabs.children)tab.setAttribute('aria-pressed',String(tab.dataset.kind===kind));
  const groups=atlasVolumes(c,kind);
  const target=kind===initial&&id?{id,kind:kind==='entries'?undefined:kind}:null;
  showBook(host,groups,{title:types[kind],campaignId:c.id,key:JSON.stringify(['atlas',c.id,kind]),
   focus:target,art,release,picking:true,open:row=>{
    if(!row.id||!dialog.open)return;
    dialog.close();onChoose(reference(row));
   }});
 }
 for(const [kind,title] of Object.entries(types)){
  const b=el('button',title);b.type='button';b.dataset.kind=kind;b.onclick=()=>display(kind);tabs.append(b);
 }
 dialog.onkeydown=event=>event.stopPropagation();
 dialog.onclose=()=>{closeBook(host);release();dialog.remove()};
 document.body.append(dialog);dialog.showModal();display(initial);
}
