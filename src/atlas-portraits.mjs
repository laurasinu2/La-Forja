/* Resolve the actual linked ficha and decode one small portrait per image. */
const find=(rows,id)=>id&&(rows||[]).find(x=>x.id===id);
const imageOf=record=>typeof record?.imageId==='string'&&record.imageId.trim()?record.imageId:'';
const worldKinds={character:'characters',creature:'creatures',organisation:'organisations'};
function appearanceRecord(c,ref){
 if(!ref)return null;
 if(ref.kind==='entries')return find(c.entries,ref.id);
 if(ref.kind==='players')return find(c.players,ref.id);
 if(ref.kind==='markerSheets')return find(c.atlas?.markerSheets,ref.id);
 if(['characters','creatures','organisations'].includes(ref.kind))return find(c.world?.[ref.kind],ref.id);
 if(ref.kind==='missions')return find(c.diary?.missions,ref.id);
 if(ref.kind==='organisation.objects')return find(find(c.world?.organisations,ref.owner)?.objects,ref.id);
 return null;
}
export function markerPortraitId(c,m){
 if(!c||!m)return '';
 const t=m.token;if(t){return imageOf(find(c.players,t.playerId))||imageOf(t);}
 if(m.appearanceRef){const portrait=imageOf(appearanceRecord(c,m.appearanceRef));if(portrait)return portrait;}
 const main=m.sheetMode==='internal'?find(c.atlas?.markerSheets,m.internalSheetId):m.sheetMode==='notebook'?find(c.entries,m.primaryEntryId):find(c.atlas?.markerSheets,m.internalSheetId)||find(c.entries,m.primaryEntryId);
 const linkedWorld=find(c.world?.[worldKinds[m.worldRefType]],m.worldRefId);
 return imageOf(main)||imageOf(linkedWorld)||imageOf(m)||
  (m.relatedEntryIds?.length===1?imageOf(find(c.entries,m.relatedEntryIds[0])):'')||
  (m.diaryRefs?.length===1?imageOf(find(c.diary?.missions,m.diaryRefs[0].missionId)):'');
}
// Map images must never be treated as player portraits.
export function projectionPortraitId(c,m){const id=markerPortraitId(c,m);return id&&!(c.atlas?.scenes||[]).some(s=>s.imageId===id)?id:'';}
export function createPortraitCache(readMedia,{size=160,limit=384,parallel=4}={}){
 const entries=new Map(),queue=[];let active=0,epoch=0;
 function trim(){for(const [id,e] of entries){if(entries.size<=limit)break;if(e.ready)entries.delete(id);}}
 function pump(){while(active<parallel&&queue.length){const job=queue.shift();if(job.epoch!==epoch){job.resolve(null);continue;}active++;decode(job.id).then(result=>{if(job.epoch!==epoch){job.resolve(null);return;}job.entry.value=result;job.entry.ready=true;job.resolve(result);trim();}).finally(()=>{active--;pump();});}}
 async function decode(id){
  let bitmap=null,url=null;
  try{
   const media=await readMedia(id);if(!media?.blob||!media.blob.size)return null;
   try{bitmap=await createImageBitmap(media.blob);}catch{
    url=URL.createObjectURL(media.blob);bitmap=new Image();bitmap.src=url;await bitmap.decode();
   }
   const w=bitmap.naturalWidth||bitmap.width,h=bitmap.naturalHeight||bitmap.height,side=Math.min(w,h);if(!side)return null;
   const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
   const ctx=canvas.getContext('2d');if(!ctx)return null;ctx.drawImage(bitmap,(w-side)/2,(h-side)/2,side,side,0,0,size,size);
   return {canvas,src:canvas.toDataURL('image/png')};
  }catch{return null;}finally{if(typeof bitmap?.close==='function')bitmap.close();if(url)URL.revokeObjectURL(url);}
 }
 function get(id){
  if(!id)return Promise.resolve(null);
  if(entries.has(id)){const entry=entries.get(id);entries.delete(id);entries.set(id,entry);return entry.promise;}
  const entry={ready:false,value:null,promise:null};entry.promise=new Promise(resolve=>{queue.push({id,entry,resolve,epoch});});entries.set(id,entry);pump();return entry.promise;
 }
 return {get,peek:id=>entries.get(id)?.value||null,clear(){epoch++;entries.clear();while(queue.length)queue.shift().resolve(null);}};
}
