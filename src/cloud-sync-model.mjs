/* OneDrive folder protocol. The pointer is published last; immutable snapshots
 * and content-addressed binaries remain usable as recovery versions. */
export const CLOUD_VERSION=1;
export const CLOUD_FOLDER='La Forja - sincronizacion';
export const CLOUD_POINTER='actual.json';
export const CLOUD_SNAPSHOTS='versiones';
export const CLOUD_MEDIA='imagenes';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const SHA=/^[a-f0-9]{64}$/;
export function check(value,message){if(!value)throw Error(message);}
export function validRef(ref){return !!ref&&UUID.test(ref.id)&&SHA.test(ref.sha256);}
export function sameRef(a,b){return a==null&&b==null||!!a&&!!b&&a.id===b.id&&a.sha256===b.sha256;}
export function validatePointer(p){
 check(p&&p.version===CLOUD_VERSION&&UUID.test(p.workspaceId)&&validRef(p.head),'El índice de OneDrive no es compatible o está incompleto.');
 return p;
}
export function localKey(key,campaignIds){
 return campaignIds.some(id=>key==='forja.atlas.developerScene:'+id||key==='forja-oracle-drafts-v1:'+id);
}
export function validateLocalState(state,campaignIds){
 check(state&&typeof state==='object'&&!Array.isArray(state),'Preferencias de campaña no válidas');
 const entries=Object.entries(state);check(entries.length<=campaignIds.length*2,'Preferencias de campaña no válidas');
 for(const [k,v] of entries)check(localKey(k,campaignIds)&&typeof v==='string'&&v.length<=5_500_000,'Preferencia de campaña no permitida');
 return Object.fromEntries(entries.sort(([a],[b])=>a.localeCompare(b)));
}
export function localStateFor(storage,campaignIds){
 const state={};
 for(const id of campaignIds)for(const prefix of ['forja.atlas.developerScene:','forja-oracle-drafts-v1:']){
  const k=prefix+id,v=storage.getItem(k);if(v!==null)state[k]=v;
 }
 return validateLocalState(state,campaignIds);
}
export function validateSnapshot(s,ref,workspaceId){
 check(s&&s.version===CLOUD_VERSION&&s.workspaceId===workspaceId&&UUID.test(s.workspaceId)&&s.id===ref.id&&UUID.test(s.id),'Versión de OneDrive no válida');
 check(s.parent===null||validRef(s.parent)&&s.parent.id!==s.id,'Antecesor no válido');
 check(typeof s.createdAt==='string'&&Number.isFinite(Date.parse(s.createdAt))&&s.profile&&Array.isArray(s.profile.campaigns)&&s.profile.campaigns.length>0&&Array.isArray(s.media),'Versión incompleta');
 const ids=new Set(),campaignIds=s.profile.campaigns.map(c=>c.id);check(campaignIds.every(id=>typeof id==='string'&&id)&&new Set(campaignIds).size===campaignIds.length&&campaignIds.includes(s.profile.activeCampaignId),'Campañas no válidas');
 for(const m of s.media){
  check(m&&typeof m.id==='string'&&m.id&&!ids.has(m.id)&&SHA.test(m.sha256)&&Number.isSafeInteger(m.size)&&m.size>=0&&typeof m.type==='string'&&m.index?.id===m.id&&typeof m.index.name==='string'&&typeof m.index.type==='string'&&m.index.path==='media/'+m.id&&Number.isFinite(m.order),'Índice de imágenes no válido');ids.add(m.id);
 }
 s.localState=validateLocalState(s.localState||{},campaignIds);return s;
}
export function chooseSyncAction({revision,localHash,config,remote}){
 if(!config)return 'disconnected';
 if(remote&&remote.workspaceId!==config.workspaceId)return 'wrong-workspace';
 if(config.pending&&remote&&sameRef(remote.head,config.pending.head))return 'finish-pending';
 const remoteHead=remote?.head??null;
 if(!remoteHead&&config.baseHead)return 'missing-remote';
 const dirty=revision!==config.baseRevision||localHash!==config.baseLocalHash;
 if(sameRef(remoteHead,config.baseHead))return revision===null?'empty':dirty||!remoteHead?'push':'clean';
 return dirty?'conflict':'pull';
}
export function snapshotMedia(media){
 return [...media].sort((a,b)=>(a.order??0)-(b.order??0)).map((m,i)=>({id:m.id,sha256:m.sha256,size:m.blob.size,type:m.blob.type||m.index?.type||'',order:Number.isFinite(m.order)?m.order:i,index:m.index??{id:m.id,name:m.name||m.id,type:m.blob.type||m.type||'',path:'media/'+m.id}}));
}

// Merge complete campaigns by stable IDs, never blend individual records from
// competing versions of the same campaign. Keep media belonging to each choice.
export function campaignChoices(local,incoming){
 const a=new Map((local?.profile.campaigns||[]).map(c=>[c.id,c])),b=new Map((incoming?.profile.campaigns||[]).map(c=>[c.id,c]));
 return [...new Set([...a.keys(),...b.keys()])].map(id=>({id,local:a.get(id)||null,incoming:b.get(id)||null}));
}
function referencedImages(campaigns){
 const result=new Set(),stack=[...campaigns];while(stack.length){const v=stack.pop();if(v&&typeof v==='object')for(const [k,item] of Object.entries(v)){if(k==='imageId'&&typeof item==='string'&&item)result.add(item);else if(item&&typeof item==='object')stack.push(item);}}return result;
}
export function combineCampaignSnapshots(local,incoming,choices){
 const rows=campaignChoices(local,incoming),chosen={local:[],incoming:[]};check(choices instanceof Map,'Selección no válida');
 for(const r of rows){const source=choices.get(r.id);check(['local','incoming','omit'].includes(source)&& (source==='omit'||r[source]),'Elige qué hacer con cada campaña.');if(source!=='omit')chosen[source].push(r[source]);}
 const campaigns=[...chosen.local,...chosen.incoming];check(campaigns.length,'Conserva al menos una campaña.');
 const root=(chosen.local.length?local:incoming).profile,active=[root.activeCampaignId,local?.profile.activeCampaignId,incoming?.profile.activeCampaignId].find(id=>campaigns.some(c=>c.id===id))||campaigns[0].id;
 const profile={...structuredClone(root),activeCampaignId:active,campaigns:structuredClone(campaigns)};
 const localState={};for(const source of ['local','incoming']){const snap=source==='local'?local:incoming,ids=chosen[source].map(c=>c.id);if(!ids.length)continue;for(const [k,v] of Object.entries(snap.localState||{}))if(localKey(k,ids))localState[k]=v;}
 // Images may be shared by campaigns. Unique media are retained, including
 // unassigned library files. Refuse ambiguous binary IDs instead of corrupting maps.
 const used={local:referencedImages(chosen.local),incoming:referencedImages(chosen.incoming)},media=new Map();
 for(const source of ['local','incoming']){
  const snap=source==='local'?local:incoming;if(!chosen[source].length)continue;
  for(const item of snap.media){const prior=media.get(item.id);
   if(prior&&prior.item.sha256!==item.sha256){
    check(!(used[prior.source].has(item.id)&&used[source].has(item.id)),'Dos campañas usan imágenes distintas con el mismo identificador. Selecciona una sola versión de las campañas afectadas.');
    if(!used[source].has(item.id))continue;
   }
   if(!prior||prior.item.sha256!==item.sha256)media.set(item.id,{item,source});
  }
 }
 for(const id of referencedImages(campaigns))check(media.has(id),'Falta una imagen de las campañas seleccionadas: '+id);
 return {profile,media:[...media.values()].map(({item},order)=>({...item,order})),localState:validateLocalState(localState,campaigns.map(c=>c.id))};
}
