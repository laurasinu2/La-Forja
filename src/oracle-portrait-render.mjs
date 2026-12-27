/* Image loading is shared by the final card and its test fixture. A missing
   IndexedDB blob, unavailable sprite or undecodable image must not leave the
   card blank or silently alter the saved encounter. */
import {cardArt,deckArt} from './oracle-model.mjs?v=portrait-10';
import {portraitById,choosePortrait,portraitContext,portraitChoice,PORTRAITS} from './oracle-portraits.mjs?v=11';

const dataImage=/^data:image\/(?:webp|png|jpeg|avif);base64,/i;
const assetURL=file=>new URL('../assets/'+file,import.meta.url).href;
function catalogSource(choice){
 const entry=portraitById(choice?.catalogId);if(!entry)return null;
 return {kind:'tile',file:entry.file,index:entry.index,cols:4,rows:2,square:false,label:entry.lineage+' · '+entry.vocation,choice:portraitChoice(entry,false)};
}
function themeSource(choice){
 const art=cardArt(choice?.deck,String(choice?.cardId));if(!art)return null;
 return {kind:'tile',file:art.file,index:art.index,cols:4,rows:6,square:true,label:'Ilustración de la tirada',choice:{kind:'oracleArt',deck:choice.deck,cardId:String(choice.cardId)}};
}
function primarySource(p,name){
 if(!p)return null;
 if(p.kind==='existing'&&typeof p.imageId==='string'&&p.imageId)return {kind:'saved',imageId:p.imageId,label:name||'Retrato guardado'};
 if(p.kind==='upload'&&typeof p.data==='string'&&dataImage.test(p.data))return {kind:'image',url:p.data,label:name||'Retrato propio'};
 if(p.kind==='catalog')return catalogSource(p);
 if(p.kind==='oracleArt')return themeSource(p);
 if(p.kind==='random'&&Number.isInteger(Number(p.index))&&p.index>=0&&p.index<20)return themeSource({deck:p.index<10?'lineage':'vocation',cardId:String(p.index%10)});
 return null;
}
function sourceKey(source){
 if(source.kind==='tile')return source.file+':'+source.index;
 if(source.kind==='saved')return 'saved:'+source.imageId;
 return source.url;
}
export function portraitSources(draft){
 const p=draft.portrait,original=primarySource(p,draft.name),same=catalogSource(p);
 // The suggested replacement remains stable while editing the story. Other
 // possible sources are tried only if the preferred source cannot be decoded.
 const suggested=primarySource(choosePortrait(draft,null,()=>0),draft.name);
 const alternate=primarySource(choosePortrait(draft,p,()=>0),draft.name);
 const drawn=(draft.cards||[]).map(c=>themeSource(c)).find(Boolean);
 const base=deckArt('lineage');
 const classic={kind:'tile',file:'oracle-scenes-v1.webp',index:base.index,cols:4,rows:6,square:true,label:'Ilustración del oráculo'};
 const sources=[original,same,suggested,alternate,drawn,catalogSource(portraitChoice(PORTRAITS[0])),classic].filter(Boolean);
 const seen=new Set();return sources.filter(s=>{const key=sourceKey(s);if(seen.has(key))return false;seen.add(key);return true;});
}
export function portraitRenderKey(draft){
 const p=draft.portrait||{};
 // Upload data may be substantial; the source itself is required for a stable
 // comparison because two files can have identical names.
 return JSON.stringify([p.kind,p.catalogId,p.imageId,p.deck,p.cardId,p.index,p.data,portraitContext(draft)]);
}
export function createMediaURLCache(readMedia,{create=blob=>URL.createObjectURL(blob),revoke=url=>URL.revokeObjectURL(url)}={}){
 const entries=new Map();
 function get(id){
  if(typeof id!=='string'||!id)return Promise.resolve(null);
  if(entries.has(id))return entries.get(id);
  const pending=Promise.resolve().then(()=>readMedia(id)).then(record=>{
   let blob=record?.blob;
   if(!(blob instanceof Blob)||!blob.size)return null;
   // Some imported backups keep the MIME type in the media index only.
   if(!blob.type&&record.index?.type?.startsWith('image/'))blob=new Blob([blob],{type:record.index.type});
   return create(blob);
  }).catch(()=>null);
  entries.set(id,pending);
  pending.then(url=>{
   if(entries.get(id)===pending&&!url)entries.delete(id); // a temporary failure must be retryable
  });
  return pending;
 }
 function forget(id){
  const pending=entries.get(id);if(!pending)return;
  entries.delete(id);pending.then(url=>{if(url)revoke(url);});
 }
 function dispose(){for(const id of [...entries.keys()])forget(id);}
 return {get,forget,dispose};
}
export function loadPortraitImage(url,timeoutMs=9000){
 return new Promise((resolve,reject)=>{
  const img=new Image();let done=false;
  const timer=setTimeout(()=>finish(false),timeoutMs);
  function finish(ok){
   if(done)return;done=true;clearTimeout(timer);img.onload=img.onerror=null;
   if(ok&&img.naturalWidth&&img.naturalHeight)resolve(img);
   else {img.removeAttribute('src');reject(Error('No se pudo cargar el retrato'));}
  }
  img.onload=()=>finish(true);img.onerror=()=>finish(false);img.src=url;
 });
}
export async function resolvePortrait(draft,{getMediaURL=async()=>null,resolveAsset=assetURL,loadImage=loadPortraitImage,forgetMedia=()=>{},isCurrent=()=>true}={}){
 const sources=portraitSources(draft),failedFiles=new Set();
 for(let i=0;i<sources.length;i++){
  const source=sources[i];if(!isCurrent())return null;if(source.kind==='tile'&&failedFiles.has(source.file))continue;
  try{
   const url=source.kind==='saved'?await getMediaURL(source.imageId):source.kind==='tile'?resolveAsset(source.file):source.url;
   if(!isCurrent())return null;if(!url)throw Error('Imagen no disponible');
   const image=await loadImage(url);
   if(!isCurrent())return null;
   return {source,image,fallback:i>0||!primarySource(draft.portrait,draft.name)};
  }catch{if(source.kind==='saved')forgetMedia(source.imageId);if(source.kind==='tile')failedFiles.add(source.file);}
 }
 return null;
}
export async function paintFinalPortrait(host,draft,{onState=()=>{},...options}={}){
 const state=(kind,text,choice=null)=>{host.dataset.portraitState=kind;onState({kind,text,choice});};
 const loading=document.createElement('span');loading.className='oracle-portrait-loading';loading.textContent='Cargando retrato…';loading.setAttribute('role','status');host.replaceChildren(loading);
 state('loading','');
 // The renderer inserts the art host before invoking us. Ignore late results
 // if the modal has rendered a different portrait in the meantime.
 const current=()=>host.isConnected;
 const result=await resolvePortrait(draft,{...options,isCurrent:current});
 if(!current())return;
 if(!result){loading.textContent='Retrato no disponible';state('unavailable','No se pudo cargar la imagen. Reintenta o elige otro retrato.');return;}
 const {source,image,fallback}=result;image.alt=source.label||draft.name||'Retrato';
 if(source.kind==='tile'){
  const tile=document.createElement('span');tile.className='oracle-final-tile'+(source.square?' oracle-final-tile-square':'');
  image.style.width=source.cols*100+'%';image.style.height=source.rows*100+'%';
  image.style.left=-(source.index%source.cols)*100+'%';image.style.top=-Math.floor(source.index/source.cols)*100+'%';
  tile.append(image);host.replaceChildren(tile);
 }else host.replaceChildren(image);
 if(fallback){state('fallback',draft.portrait?.kind==='existing'?'El retrato guardado no se pudo abrir. Se muestra una alternativa sin modificar la ficha.':'No se pudo cargar el retrato elegido. Se muestra una alternativa.',source.choice||null);}
 else state('ready','');
}
