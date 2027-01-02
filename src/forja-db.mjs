import {receiveReward,changePlayer,publicPlayer,dmPlayer,playerName} from './party-items.mjs';
import {addPiece,detachPieces,adjustRecord} from './roster-model.mjs';
import {validateLore} from './lore-model.mjs?v=notes-4';
import {planTrash,planAtlasMarkerRemoval} from './trash-model.mjs';
import {editGeneratorTable} from './generator-templates.mjs';
import {blankCampaign,campaignName,newCampaignProfile} from './campaign-management.mjs';
/* ForjaDB candidate v1. Never opens or writes legacy storage. */
export const DB_NAME = 'forja-db-candidate-v1';
export const DB_VERSION = 1;
const GROUPS = [
 ['entries','entries'], ['scenes','atlas.scenes'], ['markerSheets','atlas.markerSheets'],
 ['missions','diary.missions'], ['chapters','history.chapters'], ['historyEvents','history.events'],
 ['creatures','world.creatures'], ['creatureCategories','world.creatureCategories'],
 ['characters','world.characters'], ['organisations','world.organisations'],
 ['players','players'], ['calendarEvents','calendarEvents'], ['trash','trash']
];
const PREFERENCES = ['view','selectedId','search','notebookChapterFilter','mindmapLocationFilter','mindmapLayouts','mindmapLayoutVersion'];
const PLAY_STATE = ['gameCalendar','dice','session'];
const STORES = ['meta','originals','profiles','campaigns','records','media','revisions'];
const copy = v => structuredClone(v);
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
function insist(ok,message){if(!ok)throw new Error(message);}
function pathGet(o,path){return path.split('.').reduce((a,k)=>a?.[k],o);}
function pathSet(o,path,value){const keys=path.split('.');const last=keys.pop();for(const k of keys)o=o[k];o[last]=value;}
export function equal(a,b){
 if(Object.is(a,b))return true;
 if(typeof a!==typeof b || !a || !b || typeof a!=='object' || Array.isArray(a)!==Array.isArray(b))return false;
 if(Array.isArray(a))return a.length===b.length && a.every((v,i)=>equal(v,b[i]));
 const keys=Object.keys(a);return keys.length===Object.keys(b).length && keys.every(k=>own(b,k)&&equal(a[k],b[k]));
}
function splitCollection(data,kind,campaignId,records,owner=''){
 insist(Array.isArray(data),'Invalid collection '+kind);
 const seen=new Set();
 return data.map((item,position)=>{
  insist(object(item)&&typeof item.id==='string'&&item.id.length>0,'Missing ID in '+kind);
  insist(!seen.has(item.id),'Duplicate ID in '+kind);seen.add(item.id);
  const value=copy(item);
  const children={};
  if(kind==='scenes' && own(value,'markers')){children.markers=splitCollection(value.markers,'markers',campaignId,records,item.id);delete value.markers;}
  if(kind==='missions' && own(value,'milestones')){children.milestones=splitCollection(value.milestones,'milestones',campaignId,records,item.id);delete value.milestones;}
  if(kind==='organisations')for(const field of ['members','hierarchyLevels','objects'])if(own(value,field)){children[field]=splitCollection(value[field],'organisation.'+field,campaignId,records,item.id);delete value[field];}
  const key=[campaignId,kind,owner,item.id];
  records.push({key,campaignId,kind,owner,id:item.id,position,value,children});
  return item.id;
 });
}
export function splitProfile(profile){
 insist(object(profile)&&Array.isArray(profile.campaigns)&&profile.campaigns.length,'Invalid profile');
 const root=copy(profile);delete root.campaigns;
 const campaigns=[],records=[],ids=new Set();
 for(const c of profile.campaigns){
  insist(object(c)&&typeof c.id==='string'&&c.id.length&&!ids.has(c.id),'Invalid campaign ID');ids.add(c.id);
  const value=copy(c),collections={};
  for(const [kind,path] of GROUPS){
   const parts=path.split('.'); const key=parts.pop();const parent=parts.length?pathGet(value,parts.join('.')):value;
   if(object(parent)&&own(parent,key)){collections[path]=splitCollection(parent[key],kind,c.id,records);delete parent[key];}
  }
  const preferences={},playState={};
  for(const [keys,section] of [[PREFERENCES,preferences],[PLAY_STATE,playState]])for(const key of keys)if(own(value,key)){section[key]=value[key];delete value[key];}
  campaigns.push({id:c.id,value,collections,preferences,playState});
 }
 insist(ids.has(profile.activeCampaignId),'Invalid active campaign');
 return {root,campaignIds:[...ids],campaigns,records};
}
export function joinProfile(parts){
 const byCampaign=new Map(parts.campaigns.map(c=>[c.id,c]));
 const byRecord=new Map(parts.records.map(r=>[JSON.stringify(r.key),r]));
 insist(byCampaign.size===parts.campaigns.length&&byRecord.size===parts.records.length&&new Set(parts.campaignIds).size===parts.campaignIds.length,'Duplicate database identity');
 const used=new Set();
 function restore(ids,cid,kind,owner=''){
  return ids.map(id=>{
   const key=JSON.stringify([cid,kind,owner,id]),r=byRecord.get(key);
   insist(r&&!used.has(key),'Missing or duplicate record '+kind);used.add(key);
   const v=copy(r.value);
   for(const [field,children] of Object.entries(r.children||{})){
    const childKind=kind==='organisations'?'organisation.'+field:field;
    v[field]=restore(children,cid,childKind,id);
   }
   return v;
  });
 }
 const result=copy(parts.root);
 result.campaigns=parts.campaignIds.map(id=>{
  const c=byCampaign.get(id);insist(c,'Missing campaign');
  const v=copy(c.value);
  for(const section of [c.preferences||{},c.playState||{}])for(const [key,value] of Object.entries(section)){insist(!own(v,key),'Duplicate campaign field');v[key]=copy(value);}
  for(const [kind,path] of GROUPS)if(own(c.collections,path))pathSet(v,path,restore(c.collections[path],id,kind));
  return v;
 });
 insist(used.size===parts.records.length&&byCampaign.size===parts.campaignIds.length,'Unreferenced database records');
 return result;
}
export function imageRefs(profile){
 const result=new Set(),stack=[profile];
 while(stack.length){const v=stack.pop();if(v&&typeof v==='object'){
  for(const [k,item] of Object.entries(v)){if(k==='imageId'&&typeof item==='string'&&item)result.add(item);else if(item&&typeof item==='object')stack.push(item);}
 }}
 return result;
}
export async function hashBlob(blob){
 insist(blob instanceof Blob,'Invalid binary');
 // One image at a time; no concatenation of the entire archive.
 const bytes=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
function req(r){return new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}
function done(tx){return new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error||new Error('Transaction aborted'));tx.onerror=()=>{};});}
async function run(db,names,mode,fn){
 const tx=db.transaction(names,mode),completion=done(tx);completion.catch(()=>{});
 try{const value=await fn(tx);await completion;return value;}
 catch(e){try{tx.abort();}catch{}await completion.catch(()=>{});throw e;}
}
export async function openForjaDB(name=DB_NAME){
 insist(typeof name==='string'&&name.startsWith('forja-db-candidate-'),'Refusing non-candidate DB name');
 return new Promise((ok,no)=>{
  const r=indexedDB.open(name,DB_VERSION);
  r.onupgradeneeded=()=>{
   const db=r.result;
   for(const [store,keyPath] of [['meta','key'],['originals','id'],['profiles','key'],['campaigns','id'],['records','key'],['media','id'],['revisions','revision']]){
    if(db.objectStoreNames.contains(store))continue;
    const s=db.createObjectStore(store,{keyPath});
    if(store==='records'){s.createIndex('byCampaign','campaignId');s.createIndex('byKind',['campaignId','kind']);s.createIndex('byOwner',['campaignId','kind','owner']);}
   }
  };
  r.onerror=()=>no(r.error);
  r.onblocked=()=>no(new Error('Candidate database blocked'));
  r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result);};
 });
}
async function prepareMedia(profile,media){
 const result=[],ids=new Set();
 for(const item of media){
  insist(object(item)&&typeof item.id==='string'&&item.id&&!ids.has(item.id),'Invalid or duplicate media ID');
  insist(item.blob instanceof Blob,'Missing media blob');ids.add(item.id);
  const sha256=await hashBlob(item.blob);
  if(item.sha256)insist(sha256===item.sha256,'Media digest mismatch');
  result.push({...copy(item),sha256});
 }
 for(const id of imageRefs(profile))insist(ids.has(id),'Missing referenced image: '+id);
 return result;
}
// Migration is explicit and one-shot. Original payload and all supplied media are retained.
export async function migrateCandidate(db,profile,media,originalZip=null){
 const source=copy(profile),parts=splitProfile(source);
 insist(equal(source,joinProfile(parts)),'Profile roundtrip failed');
 const binaries=await prepareMedia(source,media);
 return run(db,STORES,'readwrite',async tx=>{
  const s=n=>tx.objectStore(n);
  insist(!(await req(s('meta').get('head'))),'Candidate already initialized');
  s('originals').add({id:'source',profile:source,mediaIds:binaries.map(m=>m.id),originalZip,createdAt:Date.now()});
  s('profiles').add({key:'main',root:parts.root,campaignIds:parts.campaignIds});
  for(const c of parts.campaigns)s('campaigns').add(c);
  for(const r of parts.records)s('records').add(r);
  for(const m of binaries)s('media').add(m);
  s('revisions').add({revision:1,kind:'migration',at:Date.now()});
  s('meta').add({key:'head',revision:1,schema:DB_VERSION,activated:false});
  return {revision:1,campaigns:parts.campaigns.length,records:parts.records.length,media:binaries.length};
 });
}
export async function candidateRevision(db){
 return run(db,['meta'],'readonly',async tx=>(await req(tx.objectStore('meta').get('head')))?.revision??null);
}
// Create a blank installation only on explicit request; append never replaces imported campaigns.
export async function manageCampaign(db,expectedRevision,op){
 insist(op&&['create','rename','activate'].includes(op.type),'Invalid campaign operation');
 const now=new Date().toISOString();
 const created=op.type==='create'?blankCampaign(op.id,op.sceneId,op.name,now):null;
 if(expectedRevision===null){
  insist(created,'Create the first campaign before editing');
  const r=await migrateCandidate(db,newCampaignProfile(created),[]);
  return {revision:r.revision,campaignId:created.id};
 }
 const label=op.type==='rename'?campaignName(op.name):null;
 return run(db,['meta','profiles','campaigns','records','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),profiles=tx.objectStore('profiles'),campaigns=tx.objectStore('campaigns'),records=tx.objectStore('records'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head')),before=await req(profiles.get('main'));
  insist(head&&head.revision===expectedRevision&&before,'Revision conflict');
  const id=created?.id||op.campaignId;insist(typeof id==='string'&&id,'Invalid campaign ID');
  const existing=await req(campaigns.get(id));let priorCampaign=null,addedKeys=[];
  if(created){
   insist(!existing&&!before.campaignIds.includes(id),'Duplicate campaign ID');
   const parts=splitProfile(newCampaignProfile(created));campaigns.add(parts.campaigns[0]);
   for(const record of parts.records){records.add(record);addedKeys.push(record.key);}
   profiles.put({...before,root:{...before.root,activeCampaignId:id},campaignIds:[...before.campaignIds,id]});
  }else{
   insist(existing&&before.campaignIds.includes(id),'Unknown campaign');
   if(op.type==='rename'){
    priorCampaign=existing;campaigns.put({...existing,value:{...existing.value,campaignName:label,updatedAt:now}});
   }else profiles.put({...before,root:{...before.root,activeCampaignId:id}});
  }
  const revision=head.revision+1;
  history.add({revision,kind:'campaignManage',campaignId:id,action:op.type,beforeProfile:before,beforeCampaign:priorCampaign,addedKeys,at:Date.now()});
  meta.put({...head,revision});return {revision,campaignId:id};
 });
}
export async function undoCampaignManagement(db,expectedRevision){
 return run(db,['meta','profiles','campaigns','records','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),history=tx.objectStore('revisions'),campaigns=tx.objectStore('campaigns'),records=tx.objectStore('records');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const last=await req(history.get(head.revision));insist(last?.kind==='campaignManage'&&last.beforeProfile,'No latest campaign management operation');
  if(last.action==='create'){
   const existing=await req(records.index('byCampaign').getAll(last.campaignId));
   insist(existing.length===last.addedKeys.length&&existing.every(r=>last.addedKeys.some(k=>equal(k,r.key))),'Campaign has additional records');
   for(const key of last.addedKeys)records.delete(key);
   campaigns.delete(last.campaignId);
  }else if(last.action==='rename'){insist(last.beforeCampaign,'Missing prior campaign');campaigns.put(last.beforeCampaign);}
  else insist(last.action==='activate','Invalid undo action');
  tx.objectStore('profiles').put(last.beforeProfile);
  const revision=head.revision+1;history.add({revision,kind:'undoCampaignManage',undoes:last.revision,at:Date.now()});
  meta.put({...head,revision});return {revision,campaignId:last.beforeProfile.root.activeCampaignId};
 });
}
export async function readCandidate(db){
 return run(db,['meta','profiles','campaigns','records','media'],'readonly',async tx=>{
  const s=n=>tx.objectStore(n);
  const [head,p,campaigns,records,media]=await Promise.all(['meta','profiles','campaigns','records','media'].map(n=>n==='meta'?req(s(n).get('head')):n==='profiles'?req(s(n).get('main')):req(s(n).getAll())));
  insist(head&&p,'Candidate not initialized');
  return {revision:head.revision,profile:joinProfile({...p,campaigns,records}),media};
 });
}
export async function readOriginal(db){
 return run(db,['originals','media'],'readonly',async tx=>{
  const source=await req(tx.objectStore('originals').get('source'));insist(source,'No original');
  const media=source.media??await Promise.all(source.mediaIds.map(id=>req(tx.objectStore('media').get(id))));
  insist(media.every(Boolean),'Original media missing');return {profile:source.profile,media,originalZip:source.originalZip??null,detached:source.detached===true};
 });
}
export async function listRecords(db,campaignId,kind){
 return run(db,['records'],'readonly',tx=>req(tx.objectStore('records').index('byKind').getAll([campaignId,kind])));
}
// Optimistic revision check prevents stale tabs from silently overwriting.
// Only existing records can be edited in phase 2; structural operations belong to phase 3.
async function validateAttachedMedia(media){
 if(!media)return;
 insist(typeof media.id==='string'&&media.id&&media.blob instanceof Blob&&media.blob.size>0&&media.index?.id===media.id&&media.index.path==='media/'+media.id&&media.sha256===await hashBlob(media.blob),'Invalid attached portrait');
}
async function addAttachedMedia(tx,media,values){
 if(!media)return;
 insist(values.some(value=>value.imageId===media.id),'Portrait must belong to saved record');
 const images=tx.objectStore('media');insist(!(await req(images.getKey(media.id))),'Duplicate image ID');
 const existing=await req(images.getAll());const order=existing.reduce((n,m)=>Math.max(n,Number.isFinite(m.order)?m.order:-1),-1)+1;images.add({...media,order});
}
// Deposit and mark the source in the same revision, including newly generated records.
async function deposit(records,cid,value,previous,priorRows){
 const claim=value.forjaScale?.claimed;
 if(previous?.forjaScale?.claimed||!claim?.recipientId)return;
 const row=await req(records.get([cid,'players','',claim.recipientId]));
 insist(row,'El destinatario ya no existe.');
 const next=receiveReward(row.value,value,claim);
 claim.recipientName=playerName(row.value);
 priorRows.push(row);records.put({...row,value:next});
}
export async function partyAction(db,cid,id,op,dm=false){
 return run(db,['meta','campaigns','records','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),records=tx.objectStore('records'),campaigns=tx.objectStore('campaigns');
  const head=await req(meta.get('head')),before=await req(campaigns.get(cid));
  const row=await req(records.get([cid,'players','',id]));
  insist(before&&row&&(dm||row.value.active!==false),'Jugador no disponible.');
  const campaign=copy(before),value=copy(row.value);
  changePlayer(campaign.value,value,op,dm);
  const revision=head.revision+1;
  records.put({...row,value});
  if(op.type==='hp')campaigns.put(campaign);
  tx.objectStore('revisions').add({revision,kind:'partyItem',campaignId:cid,before,beforeRecords:[row],at:Date.now()});
  meta.put({...head,revision});return {revision,player:dm?dmPlayer(campaign.value,value):publicPlayer(campaign.value,value)};
 });
}
// The standalone screen receives just active names and the selected player's HUD.
export async function partyScreen(db,cid,id){
 return run(db,['profiles','campaigns','records','meta'],'readonly',async tx=>{
  cid||=(await req(tx.objectStore('profiles').get('main')))?.root.activeCampaignId;
  if(!cid)return null;
  const campaign=await req(tx.objectStore('campaigns').get(cid));
  if(!campaign)return null;
  const rows=await req(tx.objectStore('records').index('byKind').getAll([cid,'players']));
  const active=rows.map(r=>r.value).filter(p=>p.active!==false),p=active.find(p=>p.id===id);
  return {cid,revision:(await req(tx.objectStore('meta').get('head'))).revision,roster:active.map(p=>({id:p.id,name:playerName(p),portrait:p.imageId||''})),player:p?publicPlayer(campaign.value,p):null,portrait:p?.imageId||''};
 });
}
export async function updateRecord(db,key,expectedRevision,value,media=null){
 await validateAttachedMedia(media);
 insist(object(value)&&Array.isArray(key)&&key.length===4&&value.id===key[3],'Record identity cannot change');
 const next=copy(value);
 return run(db,['meta','records','revisions','media'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),records=tx.objectStore('records'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const before=await req(records.get(key));insist(before,'Unknown record');
  // Child collection membership is separately managed.
  insist(!Object.keys(before.children||{}).some(k=>own(next,k)),'Child collections cannot be overwritten');
  insist(Object.keys(before.value).every(k=>own(next,k)),'Existing fields cannot be omitted');
  await addAttachedMedia(tx,media,[next]);
  for(const id of imageRefs(next))insist(await req(tx.objectStore('media').getKey(id))!==undefined,'Missing referenced image');
  const revision=head.revision+1;
  const scaled=[];
  if(['entries','creatures','markerSheets'].includes(before.kind))await deposit(records,before.campaignId,next,before.value,scaled);
  if(before.kind==='players'&&(before.value.stats?.level!==next.stats?.level||before.value.level!==next.level||before.value.active!==next.active)){
   const rows=await req(records.index('byCampaign').getAll(before.campaignId));
   const prior=rows.filter(r=>r.kind==='players').map(r=>r.value);
   balanceRoster(records,rows,prior.map(v=>v.id===next.id?next:v),prior,scaled);
  }
  records.put({...before,value:next});
  history.add({revision,kind:'edit',campaignId:before.campaignId,key,before,...(scaled.length?{scaled}:{}),...(media?{addedMedia:[media.id]}:{}),at:Date.now()});
  meta.put({...head,revision});return revision;
 });
}
// Revert latest edit only; append a new revision, never delete history.
export async function undoLatest(db,campaignId,expectedRevision){
 return run(db,['meta','records','revisions','media'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),history=tx.objectStore('revisions'),records=tx.objectStore('records');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const last=await req(history.get(head.revision));
  insist(last?.kind==='edit'&&last.campaignId===campaignId,'No latest edit for this campaign');
  const revision=head.revision+1;
  records.put(last.before);for(const row of last.scaled||[])records.put(row);for(const id of last.addedMedia||[])tx.objectStore('media').delete(id);history.add({revision,kind:'undo',campaignId,undoes:last.revision,at:Date.now()});
  meta.put({...head,revision});return revision;
 });
}

// Serial candidate saves. Consumers show success only after the transaction resolves.
// A conflict stops the queue until an explicit reload/new queue is created.
export function createSaveQueue(db,initialRevision,writer=updateRecord){
 let revision=initialRevision,tail=Promise.resolve(),failure=null,pending=0;
 function save(key,value){
  const k=copy(key),v=copy(value);pending++;
  const task=tail.then(async()=>{if(failure)throw failure;try{revision=await writer(db,k,revision,v);return revision;}catch(e){failure=e;throw e;}}).finally(()=>{pending--;});
  tail=task.catch(()=>{});return task;
 }
 return {save,async flush(){await tail;if(failure)throw failure;return revision;},status(){return {revision,pending,error:failure?.message||null};}};
}

// Campaign extensions live inside the candidate profile, so standard export preserves them.
// Compare-and-swap is shared with record edits; the original snapshot is immutable.
// Tables are configuration, separate from generated records. Keep them in campaign ZIPs.
export async function writeGeneratorTable(db,campaignId,expectedRevision,templateId,key,rows){
 return run(db,['meta','campaigns','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const before=await req(campaigns.get(campaignId));insist(before,'Unknown campaign');
  const tables=editGeneratorTable(before.value.forjaGeneratorTables,templateId,key,rows);
  const revision=head.revision+1;campaigns.put({...before,value:{...before.value,forjaGeneratorTables:tables}});
  history.add({revision,kind:'generatorTables',campaignId,before,at:Date.now()});meta.put({...head,revision});return revision;
 });
}
export async function undoGeneratorTable(db,campaignId,expectedRevision){
 return run(db,['meta','campaigns','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const last=await req(history.get(head.revision));insist(last?.kind==='generatorTables'&&last.campaignId===campaignId,'No latest table edit for this campaign');
  const revision=head.revision+1;campaigns.put(last.before);history.add({revision,kind:'undoGeneratorTables',campaignId,undoes:last.revision,at:Date.now()});meta.put({...head,revision});return revision;
 });
}
export async function writeEntityExtensions(db,campaignId,expectedRevision,document){
 const value=copy(document);
 return run(db,['meta','campaigns','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const before=await req(campaigns.get(campaignId));insist(before,'Unknown campaign');
  const revision=head.revision+1;
  campaigns.put({...before,value:{...before.value,forjaEntities:value}});
  history.add({revision,kind:'entityExtensions',campaignId,before,at:Date.now()});
  meta.put({...head,revision});return revision;
 });
}
export async function undoEntityExtensions(db,campaignId,expectedRevision){
 return run(db,['meta','campaigns','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),history=tx.objectStore('revisions'),campaigns=tx.objectStore('campaigns');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const last=await req(history.get(head.revision));
  insist(last?.kind==='entityExtensions'&&last.campaignId===campaignId,'No latest entity edit for this campaign');
  const revision=head.revision+1;
  campaigns.put(last.before);history.add({revision,kind:'undoEntityExtensions',campaignId,undoes:last.revision,at:Date.now()});
  meta.put({...head,revision});return revision;
 });
}

// Clock saves update the legacy calendar day and candidate temporal state atomically.
// Read-only view for the entity browser. Keep the full profile API for
// backups, writers and the registry. Read the head and records atomically.
export async function readLibraryCampaign(db,preferred){
 return run(db,['meta','profiles','campaigns','records'],'readonly',async tx=>{
  const [head,p,campaigns]=await Promise.all([req(tx.objectStore('meta').get('head')),req(tx.objectStore('profiles').get('main')),req(tx.objectStore('campaigns').getAll())]);
  insist(head&&p,'Candidate not initialized');
  const id=p.campaignIds.includes(preferred)?preferred:p.root.activeCampaignId;
  const byId=new Map(campaigns.map(c=>[c.id,c]));
  const choices=p.campaignIds.map(id=>({id,campaignName:byId.get(id).value.campaignName}));
  const records=await req(tx.objectStore('records').index('byCampaign').getAll(id));
  const profile=joinProfile({root:{...p.root,activeCampaignId:id},campaignIds:[id],campaigns:[byId.get(id)],records});
  return {revision:head.revision,profile,choices};
 });
}
export async function readDMReputation(db,id){
 return run(db,['campaigns'],'readonly',async tx=>{
  const c=(await req(tx.objectStore('campaigns').get(id)))?.value;
  return {forjaReputation:c?.forjaReputation,forjaReputationLog:c?.forjaReputationLog};
 });
}
export async function readCandidateProfile(db){
 return run(db,['meta','profiles','campaigns','records'],'readonly',async tx=>{
  const [head,p,campaigns,records]=await Promise.all([req(tx.objectStore('meta').get('head')),req(tx.objectStore('profiles').get('main')),req(tx.objectStore('campaigns').getAll()),req(tx.objectStore('records').getAll())]);
  insist(head&&p,'Candidate not initialized');return {revision:head.revision,profile:joinProfile({...p,campaigns,records})};
 });
}
export async function writeCampaignClock(db,campaignId,expectedRevision,document,calendarPatch){
 const value=copy(document),patch=copy(calendarPatch);
 return run(db,['meta','campaigns','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const before=await req(campaigns.get(campaignId));insist(before,'Unknown campaign');
  const revision=head.revision+1;
  const playState={...before.playState,gameCalendar:{...(before.playState?.gameCalendar||{}),...patch}};
  campaigns.put({...before,value:{...before.value,forjaTime:value},playState});
  history.add({revision,kind:'clock',campaignId,before,at:Date.now()});meta.put({...head,revision});return revision;
 });
}
export async function undoCampaignClock(db,campaignId,expectedRevision){
 return run(db,['meta','campaigns','revisions','records'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const last=await req(history.get(head.revision));insist(last?.kind==='clock'&&last.campaignId===campaignId,'No latest clock edit for this campaign');
  const revision=head.revision+1;campaigns.put(last.before);for(const r of last.beforeRecords||[])tx.objectStore('records').put(r);history.add({revision,kind:'undoClock',campaignId,undoes:last.revision,at:Date.now()});meta.put({...head,revision});return revision;
 });
}

// Read one candidate image, without loading every multimedia record.
export async function readCandidateMedia(db,id){
 insist(typeof id==='string'&&id,'Media ID required');
 return run(db,['media'],'readonly',tx=>req(tx.objectStore('media').get(id)));
}

// Save rule effects and campaign extensions in one transaction. No structural changes here.
export async function writeNarrativeCampaign(db,campaignId,expectedRevision,campaign,kind='narrative'){
 insist(campaign.id===campaignId&&['narrative','clock','agenda','atlas','combat','session','fichaMove','storyEdit'].includes(kind),'Invalid narrative write');
 const parts=splitProfile({activeCampaignId:campaignId,campaigns:[campaign]}),next=parts.campaigns[0];
 return run(db,['meta','campaigns','records','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),records=tx.objectStore('records'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const before=await req(campaigns.get(campaignId));insist(before&&equal(before.collections,next.collections),'Structural change not allowed');
  const existing=await req(records.index('byCampaign').getAll(campaignId));
  const map=new Map(existing.map(r=>[JSON.stringify(r.key),r])),beforeRecords=[];
  insist(existing.length===parts.records.length,'Structural change not allowed');
  for(const r of parts.records){
   const old=map.get(JSON.stringify(r.key));insist(old&&equal(old.children,r.children)&&old.position===r.position,'Structural change not allowed');
   insist(Object.keys(old.value).every(k=>own(r.value,k)),'Existing fields cannot be omitted');
   if(!equal(old,r)){beforeRecords.push(old);records.put(r);}
  }
  const revision=head.revision+1;
  campaigns.put(next);history.add({revision,kind,campaignId,before,beforeRecords,at:Date.now()});meta.put({...head,revision});return revision;
 });
}
// Atomic, narrowly scoped map-instance removal with the standard Atlas undo.
export async function removeAtlasMarker(db,campaignId,revision,op){
 return run(db,['meta','campaigns','records','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),records=tx.objectStore('records'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===revision,'Revision conflict');
  const before=await req(campaigns.get(campaignId));insist(before,'Unknown campaign');
  const old=await req(records.index('byCampaign').getAll(campaignId));
  const profile=joinProfile({root:{activeCampaignId:campaignId},campaignIds:[campaignId],campaigns:[before],records:old});
  profile.campaigns[0]=planAtlasMarkerRemoval(profile.campaigns[0],op,new Date().toISOString());
  const parts=splitProfile(profile);insist(equal(joinProfile(parts),profile),'Atlas removal roundtrip failed');
  const next=parts.campaigns[0],nextMap=new Map(parts.records.map(r=>[JSON.stringify(r.key),r])),oldMap=new Map(old.map(r=>[JSON.stringify(r.key),r]));
  const removed=old.filter(r=>!nextMap.has(JSON.stringify(r.key)));
  insist(removed.length===1&&equal(removed[0].key,[campaignId,'markers',op.sceneId,op.markerId])&&parts.records.every(r=>oldMap.has(JSON.stringify(r.key))),'Unexpected Atlas removal');
  const changed=old.filter(r=>nextMap.has(JSON.stringify(r.key))&&!equal(r,nextMap.get(JSON.stringify(r.key))));
  for(const r of changed)records.put(nextMap.get(JSON.stringify(r.key)));
  records.delete(removed[0].key);campaigns.put(next);
  const nextRevision=revision+1;history.add({revision:nextRevision,kind:'atlas',campaignId,before,beforeRecords:[...changed,...removed],at:Date.now()});meta.put({...head,revision:nextRevision});return nextRevision;
 });
}
export async function undoNarrative(db,campaignId,expectedRevision){
 return run(db,['meta','campaigns','records','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const last=await req(history.get(head.revision));insist(last?.kind==='narrative'&&last.campaignId===campaignId,'No latest narrative edit for this campaign');
  const revision=head.revision+1;tx.objectStore('campaigns').put(last.before);for(const r of last.beforeRecords||[])tx.objectStore('records').put(r);
  history.add({revision,kind:'undoNarrative',campaignId,undoes:last.revision,at:Date.now()});meta.put({...head,revision});return revision;
 });
}

// Boards and newly published relations are committed together, with a reversible revision.
export async function writeBoards(db,campaignId,expectedRevision,document,entities){
 const boards=copy(document),links=copy(entities);
 return run(db,['meta','campaigns','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const before=await req(campaigns.get(campaignId));insist(before,'Unknown campaign');
  const value={...before.value,forjaBoards:boards};
  if(links!==null)value.forjaEntities=links;
  const revision=head.revision+1;campaigns.put({...before,value});
  history.add({revision,kind:'boards',campaignId,before,at:Date.now()});meta.put({...head,revision});meta.put({key:'boardsBackupPending',revision,changedAt:Date.now()});return revision;
 });
}
export async function undoBoards(db,campaignId,expectedRevision){
 return run(db,['meta','campaigns','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const last=await req(history.get(head.revision));insist(last?.kind==='boards'&&last.campaignId===campaignId,'No latest board edit for this campaign');
  const revision=head.revision+1;tx.objectStore('campaigns').put(last.before);history.add({revision,kind:'undoBoards',campaignId,undoes:last.revision,at:Date.now()});meta.put({...head,revision});meta.put({key:'boardsBackupPending',revision,changedAt:Date.now()});return revision;
 });
}

export async function undoAgenda(db,campaignId,expectedRevision){
 return run(db,['meta','campaigns','records','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const last=await req(history.get(head.revision));insist(last?.kind==='agenda'&&last.campaignId===campaignId,'No latest agenda edit for this campaign');
  const revision=head.revision+1;tx.objectStore('campaigns').put(last.before);for(const r of last.beforeRecords||[])tx.objectStore('records').put(r);
  history.add({revision,kind:'undoAgenda',campaignId,undoes:last.revision,at:Date.now()});meta.put({...head,revision});return revision;
 });
}

export async function undoAtlas(db,campaignId,expectedRevision){
 return run(db,['meta','campaigns','records','revisions','media'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const last=await req(history.get(head.revision));insist(last?.kind==='atlas'&&last.campaignId===campaignId,'No latest Atlas edit for this campaign');
  const revision=head.revision+1;tx.objectStore('campaigns').put(last.before);for(const r of last.beforeRecords||[])tx.objectStore('records').put(r);
  for(const key of last.addedKeys||[])tx.objectStore('records').delete(key);for(const id of last.addedMedia||[])tx.objectStore('media').delete(id);
  history.add({revision,kind:'undoAtlas',campaignId,undoes:last.revision,at:Date.now()});meta.put({...head,revision});return revision;
 });
}

export async function undoCombat(db,campaignId,expectedRevision){
 return run(db,['meta','campaigns','records','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const last=await req(history.get(head.revision));insist(last?.kind==='combat'&&last.campaignId===campaignId,'No latest combat edit for this campaign');
  const revision=head.revision+1;tx.objectStore('campaigns').put(last.before);for(const r of last.beforeRecords||[])tx.objectStore('records').put(r);
  history.add({revision,kind:'undoCombat',campaignId,undoes:last.revision,at:Date.now()});meta.put({...head,revision});return revision;
 });
}

// Append-only generation, including atomic batches. No existing records may change.
export function validateGeneratedAppend(before,old,next,all,newRefs,mode='generated'){
 insist(['generated','manualFicha'].includes(mode),'Invalid append mode');
 const paths={entries:'entries',characters:'world.characters',creatures:'world.creatures',organisations:'world.organisations',...(mode==='manualFicha'?{creatureCategories:'world.creatureCategories',players:'players',calendarEvents:'calendarEvents'}:{missions:'diary.missions'})};
 insist(Array.isArray(newRefs)&&newRefs.length>0&&newRefs.length<=50,'Invalid generation batch');
 const map=new Map(all.map(r=>[JSON.stringify(r.key),r])),keys=new Set(newRefs.map(r=>JSON.stringify([r.campaignId,r.kind,r.owner||'',r.id])));
 insist(keys.size===newRefs.length&&all.length===old.length+keys.size&&map.size===all.length,'Unexpected record count');
 for(const r of old)insist(!keys.has(JSON.stringify(r.key))&&equal(r,map.get(JSON.stringify(r.key))),'Existing record modified');
 const added=all.filter(r=>keys.has(JSON.stringify(r.key)));
 insist(added.length===keys.size,'Missing generated records');
 const expected=copy(before.collections);
 for(const r of added){
  insist(r.campaignId===before.id&&own(paths,r.kind)&&r.owner===''&&Object.values(r.children).every(x=>Array.isArray(x)&&x.length===0),'Unsupported generated record');
  const path=paths[r.kind];expected[path]??=[];expected[path].push(r.id);
 }
 insist(equal(next.collections,expected)&&equal(next.preferences,before.preferences)&&equal(next.playState,before.playState),'Unexpected collection change');
 const a=copy(before.value),b=copy(next.value);delete a.forjaEntities;delete b.forjaEntities;
 for(const k of ['world','diary'])if(!own(a,k)&&equal(b[k],{}))delete b[k];
 insist(equal(a,b),'Unexpected campaign change');
 return added;
}
function balanceRoster(records,rows,party,previous,changes){
 for(const row of rows){
  const value=adjustRecord(row.kind,row.value,party,previous);
  if(!equal(value,row.value)){changes.push(row);records.put({...row,value})}
 }
}
function spawnPlayer(next,c,p,sceneId){
 const scenes=c.atlas?.scenes||[];
 const scene=scenes.find(s=>s.id===(sceneId||c.atlas?.currentSceneId))||scenes[0];
 if(scene)addPiece(next.value.forjaAtlas??={version:1,tokens:[]},scene,p,crypto.randomUUID());
}
export async function appendGenerated(db,campaignId,expectedRevision,campaign,newRef,mode='generated',media=null,sceneId=''){
 await validateAttachedMedia(media);
 const refs=Array.isArray(newRef)?newRef:[newRef];
 insist(campaign.id===campaignId&&refs.every(r=>r.campaignId===campaignId),'Wrong campaign');
 const parts=splitProfile({activeCampaignId:campaignId,campaigns:[campaign]}),next=parts.campaigns[0];
 return run(db,['meta','campaigns','records','revisions','media'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),records=tx.objectStore('records'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const before=await req(campaigns.get(campaignId));insist(before,'Unknown campaign');
  const old=await req(records.index('byCampaign').getAll(campaignId)),added=validateGeneratedAppend(before,old,next,parts.records,refs,mode);
  await addAttachedMedia(tx,media,added.map(r=>r.value));
  for(const r of added)for(const imageId of imageRefs(r.value))insist(await req(tx.objectStore('media').get(imageId)),'Missing image');
  const beforeRecords=[];
  const recruits=added.filter(r=>r.kind==='players');
  if(recruits.length){
   insist(!campaign.forjaCombat?.active&&campaign.players.length<=30,'No se puede ampliar el grupo durante un combate ni superar 30 jugadores.');
   for(const row of recruits)if(row.value.active!==false)spawnPlayer(next,campaign,row.value,sceneId);
   balanceRoster(records,old,campaign.players,old.filter(r=>r.kind==='players').map(r=>r.value),beforeRecords);
  }
  for(const r of added)if(['entries','creatures'].includes(r.kind))await deposit(records,campaignId,r.value,null,beforeRecords);
  const revision=head.revision+1;for(const r of added)records.add(r);campaigns.put(next);history.add({revision,kind:mode,campaignId,before,beforeRecords,addedKeys:added.map(r=>r.key),...(media?{addedMedia:[media.id]}:{}),at:Date.now()});meta.put({...head,revision});return revision;
 });
}
export async function undoGenerated(db,campaignId,expectedRevision,mode='generated'){
 insist(['generated','manualFicha'].includes(mode),'Invalid undo mode');
 return run(db,['meta','campaigns','records','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const last=await req(history.get(head.revision));insist(last?.kind===mode&&last.campaignId===campaignId,'No latest generated record for this campaign');
  for(const row of last.beforeRecords||[])tx.objectStore('records').put(row);
  const revision=head.revision+1;for(const key of last.addedKeys??[last.addedKey])tx.objectStore('records').delete(key);
  tx.objectStore('campaigns').put(last.before);history.add({revision,kind:mode==='manualFicha'?'undoManualFicha':'undoGenerated',campaignId,undoes:last.revision,at:Date.now()});meta.put({...head,revision});return revision;
 });
}

// Recovery is restricted to empty binaries; the archived original is never changed.
export async function restoreEmptyMedia(db,expectedRevision,repairs){
 insist(Array.isArray(repairs)&&repairs.length>0,'No repairs');
 const seen=new Set(),prepared=[];
 for(const {before,after} of repairs){
  insist(before.id===after.id&&!seen.has(before.id)&&before.blob instanceof Blob&&before.blob.size===0&&after.blob instanceof Blob&&after.blob.size>0,'Invalid empty media repair');
  seen.add(before.id);
  insist(equal(before.index,after.index)&&before.sha256===await hashBlob(before.blob)&&after.sha256===await hashBlob(after.blob),'Repair digest or metadata mismatch');
  prepared.push({before,after});
 }
 return run(db,['meta','media','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),media=tx.objectStore('media'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  for(const {before,after} of prepared){
   const current=await req(media.get(before.id));
   insist(current&&current.blob instanceof Blob&&current.blob.size===0&&current.sha256===before.sha256&&equal(current.index,before.index),'Media changed; retry');
   media.put(after);
  }
  const revision=head.revision+1;history.add({revision,kind:'recoverEmptyMedia',ids:[...seen],at:Date.now()});meta.put({...head,revision});return revision;
 });
}

/* Atlas append, including a reciprocal portal and optional new destination. */
export function validateAtlasAppend(before,old,next,all,ref){
 insist(before.id===next.id&&ref.campaignId===before.id&&['scenes','markers','markerSheets'].includes(ref.kind),'Invalid Atlas append');
 const key=JSON.stringify([ref.campaignId,ref.kind,ref.owner||'',ref.id]),map=new Map(all.map(r=>[JSON.stringify(r.key),r])),added=map.get(key);
 const pack=ref.packIds;
 if(pack)insist(ref.kind==='markers'&&Array.isArray(pack)&&pack.length>=1&&pack.length<=50&&pack[0]===ref.id&&pack.every(id=>typeof id==='string'&&id),'Invalid variant group');
 const childIds=pack?pack.slice(1):ref.kind==='scenes'?(added?.children?.markers||[]):[],extraKeys=new Set([key,...childIds.map(id=>JSON.stringify([ref.campaignId,'markers',pack?ref.owner:ref.id,id]))]);
 let back,destination;
 if(ref.returnId){
  insist(!pack&&ref.kind==='markers'&&ref.destination&&ref.destination!==ref.owner&&added?.value.targetSceneId===ref.destination,'Invalid portal');
  const backKey=JSON.stringify([ref.campaignId,'markers',ref.destination,ref.returnId]);
  back=map.get(backKey);
  insist(back?.value.targetSceneId===ref.owner&&back.value.category==='portal'&&back.value.visibility===added.value.visibility&&Object.keys(back.children).length===0,'Invalid return marker');
  extraKeys.add(backKey);
  if(ref.newDestination){
   const destKey=JSON.stringify([ref.campaignId,'scenes','',ref.destination]);
   destination=map.get(destKey);
   insist(destination&&equal(destination.children,{markers:[ref.returnId]}),'Invalid new destination');
   extraKeys.add(destKey);
  }
 }
 insist(added&&childIds.length<=500&&extraKeys.size===1+childIds.length+Number(!!back)+Number(!!destination)&&all.length===old.length+extraKeys.size&&map.size===all.length&&!old.some(r=>extraKeys.has(JSON.stringify(r.key))),'Unexpected new records');
 const addedRecords=all.filter(r=>extraKeys.has(JSON.stringify(r.key)));
 insist(addedRecords.length===extraKeys.size&&addedRecords.every(r=>r===added||r===back||r===destination||(r.kind==='markers'&&r.owner===(pack?ref.owner:ref.id)&&r.campaignId===ref.campaignId&&Object.keys(r.children).length===0)),'Invalid duplicate scene children');
 if(pack)insist(addedRecords.every(r=>r.value.worldCreatureOverrides?.temporary===true&&r.value.visibility==='dm'),'Expected private temporary variants');
 const collections=copy(before.collections),changed=[];
 if(destination)collections['atlas.scenes'].push(ref.destination);
 if(ref.kind==='scenes'){insist(!ref.owner&&Object.keys(added.children).every(k=>k==='markers'),'Invalid scene record');collections['atlas.scenes']??=[];collections['atlas.scenes'].push(ref.id);}
 else if(ref.kind==='markerSheets'){
  insist(!ref.owner&&Object.keys(added.children).length===0&&typeof ref.linkMarker?.sceneId==='string'&&typeof ref.linkMarker?.markerId==='string','Invalid sheet record');
  collections['atlas.markerSheets']??=[];collections['atlas.markerSheets'].push(ref.id);
 }else insist(ref.owner&&Object.keys(added.children).length===0,'Invalid marker record');
 for(const r of old){
  const expected=copy(r);
  if(back&&r.kind==='scenes'&&r.id===ref.destination){expected.children.markers??=[];expected.children.markers.push(ref.returnId);changed.push(r);}
  if(ref.kind==='markers'&&r.kind==='scenes'&&r.id===ref.owner){expected.children.markers??=[];expected.children.markers.push(...(pack||[ref.id]));changed.push(r);}
  if(ref.kind==='markerSheets'&&r.kind==='markers'&&r.owner===ref.linkMarker.sceneId&&r.id===ref.linkMarker.markerId){
   insist(!r.value.sheetMode&&!r.value.primaryEntryId&&!r.value.internalSheetId&&added.value.category===r.value.category,'Existing sheet link or category mismatch');
   Object.assign(expected.value,{sheetMode:'internal',primaryEntryId:'',internalSheetId:ref.id});changed.push(r);
  }
  insist(equal(expected,map.get(JSON.stringify(r.key))),'Existing record modified');
 }
 insist(!['markers','markerSheets'].includes(ref.kind)||changed.length===(back&&!destination?2:1),'Missing marker owner');
 insist(equal(collections,next.collections)&&equal(before.preferences,next.preferences)&&equal(before.playState,next.playState),'Unexpected campaign change');
 const a=copy(before.value),b=copy(next.value);delete a.forjaEntities;delete b.forjaEntities;if(!own(a,'atlas')&&equal(b.atlas,{}))delete b.atlas;
 insist(equal(a,b),'Unexpected campaign fields');
 return {added,changed,addedRecords};
}
export async function appendAtlasRecord(db,campaignId,revision,campaign,ref,media=null){
 const parts=splitProfile({activeCampaignId:campaignId,campaigns:[campaign]}),next=parts.campaigns[0];
 if(media){insist((ref.kind==='scenes'||ref.newDestination&&ref.returnId)&&media.blob instanceof Blob&&media.blob.size>0&&media.sha256===await hashBlob(media.blob)&&media.index?.id===media.id&&media.index.path==='media/'+media.id,'Invalid new media');}
 return run(db,['meta','campaigns','records','media','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),records=tx.objectStore('records'),images=tx.objectStore('media'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===revision,'Revision conflict');
  const before=await req(campaigns.get(campaignId));insist(before,'Unknown campaign');
  const old=await req(records.index('byCampaign').getAll(campaignId)),{added,changed,addedRecords}=validateAtlasAppend(before,old,next,parts.records,ref);
  if(media){const scene=ref.newDestination?addedRecords.find(r=>r.kind==='scenes'&&r.id===ref.destination):added;insist(scene?.value.imageId===media.id&&!(await req(images.getKey(media.id))),'Invalid image identity');const existing=await req(images.getAll());const order=existing.reduce((n,m)=>Math.max(n,Number.isFinite(m.order)?m.order:-1),-1)+1;images.add({...media,order});}
  for(const r of addedRecords)for(const id of imageRefs(r.value))insist(await req(images.getKey(id))!==undefined,'Missing image');
  for(const r of changed)records.put(parts.records.find(x=>equal(x.key,r.key)));
  for(const r of addedRecords)records.add(r);campaigns.put(next);const nextRevision=revision+1;
  history.add({revision:nextRevision,kind:'atlas',campaignId,before,beforeRecords:changed,addedKeys:addedRecords.map(r=>r.key),addedMedia:media?[media.id]:[],at:Date.now()});meta.put({...head,revision:nextRevision});return nextRevision;
 });
}

export async function writeAtlasImage(db,campaignId,revision,campaign,sceneId,media,mode='image'){
 insist(['image','dungeon'].includes(mode),'Invalid map mode');
 insist(campaign.id===campaignId&&media.blob instanceof Blob&&media.blob.size>0&&media.sha256===await hashBlob(media.blob)&&media.index?.id===media.id&&media.index.path==='media/'+media.id,'Invalid map image');
 const parts=splitProfile({activeCampaignId:campaignId,campaigns:[campaign]}),next=parts.campaigns[0];
 return run(db,['meta','campaigns','records','media','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),records=tx.objectStore('records'),images=tx.objectStore('media'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===revision,'Revision conflict');
  const before=await req(campaigns.get(campaignId));insist(before&&equal(before,next),'Unexpected campaign change');
  const old=await req(records.index('byCampaign').getAll(campaignId)),map=new Map(parts.records.map(r=>[JSON.stringify(r.key),r]));
  insist(old.length===map.size,'Unexpected record count');
  let prior,replacement;
  for(const r of old){
   const n=map.get(JSON.stringify(r.key));insist(n,'Missing record');
   if(r.kind==='scenes'&&r.id===sceneId){const expected=copy(r);for(const k of ['imageId','imageName','imageType','imageWidth','imageHeight','rotationQuarterTurns',...(mode==='dungeon'?['sourceType','mapProject','updatedAt']:[])])expected.value[k]=n.value[k];insist(equal(expected,n)&&n.value.imageId===media.id,'Unexpected scene change');prior=r;replacement=n;}
   else insist(equal(r,n),'Existing record modified');
  }
  insist(prior&&!(await req(images.getKey(media.id))),'Invalid image identity');
  const existing=await req(images.getAll()),order=existing.reduce((n,m)=>Math.max(n,Number.isFinite(m.order)?m.order:-1),-1)+1;
  images.add({...media,order});records.put(replacement);const nextRevision=revision+1;
  history.add({revision:nextRevision,kind:'atlas',campaignId,before,beforeRecords:[prior],addedMedia:[media.id],at:Date.now()});meta.put({...head,revision:nextRevision});return nextRevision;
 });
}

export async function undoFichaOrganization(db,campaignId,expectedRevision,scope='all'){
 return run(db,['meta','campaigns','records','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),history=tx.objectStore('revisions'),records=tx.objectStore('records');
  const head=await req(meta.get('head'));insist(head&&head.revision===expectedRevision,'Revision conflict');
  const last=await req(history.get(head.revision));insist(last&&(scope==='story'?['storyAppend','storyEdit']:['manualFicha','fichaMove','organisationStructure','storyAppend','storyEdit']).includes(last.kind)&&last.campaignId===campaignId,'No latest manual organization change');
  tx.objectStore('campaigns').put(last.before);for(const r of last.beforeRecords||[])records.put(r);for(const key of last.addedKeys||[])records.delete(key);
  const revision=head.revision+1;history.add({revision,kind:'undoFichaOrganization',campaignId,undoes:last.revision,at:Date.now()});meta.put({...head,revision});return revision;
 });
}

/* Scoped structural writes: only one organisation and its child records. */
export function validateOrganisationWrite(before,old,next,all,orgId){
 insist(before.id===next.id&&equal(before.collections,next.collections)&&equal(before.preferences,next.preferences)&&equal(before.playState,next.playState),'Unexpected campaign structure');
 const a=copy(before.value),b=copy(next.value);delete a.forjaEntities;delete b.forjaEntities;insist(equal(a,b),'Unexpected campaign fields');
 const map=new Map(all.map(r=>[JSON.stringify(r.key),r])),prior=new Map(old.map(r=>[JSON.stringify(r.key),r]));
 const inOrg=r=>r.campaignId===before.id&&(r.kind==='organisations'&&r.id===orgId&&r.owner===''||['organisation.members','organisation.hierarchyLevels','organisation.objects'].includes(r.kind)&&r.owner===orgId);
 insist(map.size===all.length&&prior.size===old.length,'Duplicate record');
 const changed=[],added=[];
 for(const r of old){
  const n=map.get(JSON.stringify(r.key));insist(n,'Deletion not supported');
  if(equal(r,n))continue;
  insist(inOrg(r)&&inOrg(n)&&r.kind===n.kind&&r.id===n.id&&r.owner===n.owner&&r.position===n.position,'Unrelated record change');
  insist(Object.keys(r.value).every(k=>own(n.value,k)),'Existing fields omitted');
  if(r.kind==='organisations'){const v=copy(n.value);if(own(r.value,'updatedAt'))v.updatedAt=r.value.updatedAt;insist(equal(v,r.value),'Unrelated organisation field');}
  else insist(equal(r.children,n.children),'Unexpected child collections');
  changed.push(r);
 }
 for(const r of all)if(!prior.has(JSON.stringify(r.key))){insist(inOrg(r)&&r.kind!=='organisations'&&!Object.keys(r.children).length,'Unexpected new record');added.push(r);}
 insist(added.length<=1,'Only one new child per edit');
 const key=JSON.stringify([before.id,'organisations','',orgId]),o=prior.get(key),n=map.get(key);insist(o&&n,'Unknown organisation');
 for(const field of ['members','hierarchyLevels','objects']){
  const expected=[...(o.children[field]||[]),...added.filter(r=>r.kind==='organisation.'+field).map(r=>r.id)];
  insist(equal(n.children[field]||[],expected),'Unexpected child membership');
 }
 return {changed,added};
}
export async function writeOrganisation(db,campaignId,revision,campaign,orgId){
 const parts=splitProfile({activeCampaignId:campaignId,campaigns:[campaign]}),next=parts.campaigns[0];
 return run(db,['meta','campaigns','records','revisions','media'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),records=tx.objectStore('records'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===revision,'Revision conflict');
  const before=await req(campaigns.get(campaignId));insist(before,'Unknown campaign');
  const old=await req(records.index('byCampaign').getAll(campaignId)),{changed,added}=validateOrganisationWrite(before,old,next,parts.records,orgId);
  for(const r of [...added,...changed.map(r=>parts.records.find(n=>equal(n.key,r.key)))])for(const id of imageRefs(r.value))insist(await req(tx.objectStore('media').getKey(id))!==undefined,'Missing media');
  for(const r of changed)records.put(parts.records.find(n=>equal(n.key,r.key)));
  for(const r of added)records.add(r);
  campaigns.put(next);const nextRevision=revision+1;history.add({revision:nextRevision,kind:'organisationStructure',campaignId,before,beforeRecords:changed,addedKeys:added.map(r=>r.key),at:Date.now()});meta.put({...head,revision:nextRevision});return nextRevision;
 });
}

/* Atomic portrait update. Original and shared binaries are retained. */
export async function writeFichaImage(db,key,revision,imageId,media=null){
 insist(Array.isArray(key)&&key.length===4&&['entries','characters','creatures','creatureCategories','organisations','markerSheets','organisation.objects','players'].includes(key[1])&&typeof imageId==='string','Invalid portrait target');
 if(media)insist(media.id===imageId&&media.blob instanceof Blob&&media.blob.size>0&&media.index?.id===imageId&&media.index.path==='media/'+imageId&&media.sha256===await hashBlob(media.blob),'Invalid image');
 return run(db,['meta','records','media','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),records=tx.objectStore('records'),images=tx.objectStore('media'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===revision,'Revision conflict');
  const before=await req(records.get(key));insist(before,'Unknown ficha');
  if(media){
   insist(!(await req(images.getKey(imageId))),'Duplicate image ID');const all=await req(images.getAll());const order=all.reduce((n,m)=>Math.max(n,Number.isFinite(m.order)?m.order:-1),-1)+1;images.add({...media,order});
  }else if(imageId)insist(await req(images.getKey(imageId))!==undefined,'Unknown image');
  const value={...before.value,imageId};records.put({...before,value});
  const next=revision+1;history.add({revision:next,kind:'edit',campaignId:before.campaignId,key,before,addedMedia:media?[media.id]:[],at:Date.now()});meta.put({...head,revision:next});return next;
 });
}

export function validateStoryAppend(before,old,next,all,ref){
 const paths={chapters:'history.chapters',historyEvents:'history.events',missions:'diary.missions'};
 insist(before.id===next.id&&ref.campaignId===before.id&&([...Object.keys(paths),'milestones'].includes(ref.kind)),'Invalid story append');
 const key=JSON.stringify([ref.campaignId,ref.kind,ref.owner||'',ref.id]),map=new Map(all.map(r=>[JSON.stringify(r.key),r])),added=map.get(key);
 insist(added&&all.length===old.length+1&&map.size===all.length&&!old.some(r=>JSON.stringify(r.key)===key),'Expected one new story record');
 const collections=copy(before.collections),changed=[];
 if(ref.kind==='milestones')insist(ref.owner&&Object.keys(added.children).length===0,'Invalid milestone');
 else{insist(!ref.owner&&Object.values(added.children).every(x=>x.length===0),'Invalid root record');const path=paths[ref.kind];collections[path]??=[];collections[path].push(ref.id);}
 for(const r of old){
  const expected=copy(r);
  if(ref.kind==='milestones'&&r.kind==='missions'&&r.id===ref.owner){expected.children.milestones??=[];expected.children.milestones.push(ref.id);changed.push(r);}
  insist(equal(expected,map.get(JSON.stringify(r.key))),'Existing record modified');
 }
 insist(ref.kind!=='milestones'||changed.length===1,'Missing mission');
 insist(equal(collections,next.collections)&&equal(before.preferences,next.preferences)&&equal(before.playState,next.playState),'Unexpected collection change');
 const a=copy(before.value),b=copy(next.value);for(const k of ['diary','history'])if(!own(a,k)&&equal(b[k],{}))delete b[k];insist(equal(a,b),'Unexpected campaign change');
 return {added,changed};
}
export async function appendStory(db,campaignId,revision,campaign,ref){
 const parts=splitProfile({activeCampaignId:campaignId,campaigns:[campaign]}),next=parts.campaigns[0];
 return run(db,['meta','campaigns','records','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),records=tx.objectStore('records'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===revision,'Revision conflict');
  const before=await req(campaigns.get(campaignId));insist(before,'Unknown campaign');
  const old=await req(records.index('byCampaign').getAll(campaignId)),{added,changed}=validateStoryAppend(before,old,next,parts.records,ref);
  for(const r of changed)records.put(parts.records.find(n=>equal(n.key,r.key)));records.add(added);campaigns.put(next);
  const nextRevision=revision+1;history.add({revision:nextRevision,kind:'storyAppend',campaignId,before,beforeRecords:changed,addedKeys:[added.key],at:Date.now()});meta.put({...head,revision:nextRevision});return nextRevision;
 });
}

/* Plan from the committed snapshot inside the write transaction, not UI data.
   Archive and restore are the only structural operations in this writer. */
export async function writeTrash(db,campaignId,revision,op,now){
 return run(db,['meta','campaigns','records','media','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),records=tx.objectStore('records'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head'));insist(head&&head.revision===revision,'Revision conflict');
  const before=await req(campaigns.get(campaignId));insist(before,'Unknown campaign');
  const old=await req(records.index('byCampaign').getAll(campaignId));
  const profile=joinProfile({root:{activeCampaignId:campaignId},campaignIds:[campaignId],campaigns:[before],records:old});
  const original=profile.campaigns[0];
  const removing=op.action==='archive'&&op.kind==='players';
  // Keep history and previous awards intact. They are not live dependencies.
  const source=removing?copy(original):original;
  if(removing){
   detachPieces(source,op.id);
   for(const k of ['forjaReputation','forjaReputationLog','forjaMarkerLives','forjaCombatProfiles'])delete source[k];
   if(!source.forjaCombat?.active)delete source.forjaCombat;
   for(const v of [...(source.entries||[]),...(source.world?.creatures||[]),...(source.world?.characters||[]),...(source.atlas?.markerSheets||[])]){
    if(v.forjaScale?.playerId===op.id)v.forjaScale.playerId='';
    if(v.forjaScale?.claimed?.recipientId===op.id)delete v.forjaScale.claimed.recipientId;
   }
  }
  const planned=planTrash(source,op,now);
  if(removing){
   const {players,trash}=planned.campaign;
   planned.campaign={...original,players,trash};
   detachPieces(planned.campaign,op.id);
  }
  const nextProfile={...profile,campaigns:[planned.campaign]},parts=splitProfile(nextProfile),next=parts.campaigns[0];
  insist(equal(joinProfile(parts),nextProfile),'Trash roundtrip failed');
  const oldMap=new Map(old.map(r=>[JSON.stringify(r.key),r])),nextMap=new Map(parts.records.map(r=>[JSON.stringify(r.key),r]));
  const removed=old.filter(r=>!nextMap.has(JSON.stringify(r.key))),added=parts.records.filter(r=>!oldMap.has(JSON.stringify(r.key)));
  const ref=planned.ref,targetKey=[campaignId,ref.kind,ref.owner||'',ref.id],trashKey=[campaignId,'trash','',planned.trashId];
  const archiving=op.action==='archive',structure=archiving?removed:added,archive=archiving?added:removed;
  const root=structure.find(r=>equal(r.key,targetKey));
  insist(root&&archive.length===1&&equal(archive[0].key,trashKey),'Unexpected trash root');
  const expected=new Set([JSON.stringify(targetKey)]);
  for(const [field,ids] of Object.entries(root.children)){
   const kind=root.kind==='organisations'?'organisation.'+field:field;
   for(const id of ids)expected.add(JSON.stringify([campaignId,kind,root.id,id]));
  }
  insist(structure.length===expected.size&&structure.every(r=>expected.has(JSON.stringify(r.key))),'Unexpected trash children');
  for(const r of added)for(const id of imageRefs(r.value))insist(await req(tx.objectStore('media').getKey(id))!==undefined,'Missing image: '+id);
  const parentKind=ref.kind==='markers'?'scenes':ref.kind==='milestones'?'missions':ref.kind.startsWith('organisation.')?'organisations':null;
  const field=ref.kind.startsWith('organisation.')?ref.kind.split('.')[1]:ref.kind;
  const changed=[];
  for(const r of parts.records){
   const prior=oldMap.get(JSON.stringify(r.key));
   if(prior&&!equal(prior,r)){
    const permitted={...prior,position:r.position};
    if(parentKind&&r.kind===parentKind&&r.id===ref.owner){
     const children=copy(prior.children),ids=[...(children[field]||[])];
     if(archiving){const index=ids.indexOf(ref.id);insist(index>=0,'Missing child');ids.splice(index,1);}else{insist(!ids.includes(ref.id),'Duplicate child');ids.splice(root.position,0,ref.id);}
     children[field]=ids;permitted.children=children;
    }
    if(removing&&r.kind==='scenes')permitted.value=r.value;
    insist(equal(permitted,r),'Unexpected record change');changed.push(prior);records.put(r);
   }
  }
  for(const r of removed)records.delete(r.key);for(const r of added)records.add(r);
  if(ref.kind==='players'){
   if(!archiving&&root.value.active!==false)spawnPlayer(next,planned.campaign,root.value);
   balanceRoster(records,parts.records,planned.campaign.players,original.players,changed);
  }
  campaigns.put(next);
  const nextRevision=revision+1;history.add({revision:nextRevision,kind:op.action==='archive'?'trashArchive':'trashRestore',campaignId,before,beforeRecords:[...changed,...removed],addedKeys:added.map(r=>r.key),at:Date.now()});meta.put({...head,revision:nextRevision});
  return {revision:nextRevision,ref:planned.ref,trashId:planned.trashId};
 });
}

/* Cloud-folder backup metadata is independent of the campaign and exported profile. */
export async function readBoardsBackup(db){
 return run(db,['meta'],'readonly',async tx=>{const s=tx.objectStore('meta');return {pending:await req(s.get('boardsBackupPending')),config:await req(s.get('boardsBackupConfig'))};});
}
export async function configureBoardsBackup(db,handle){
 return run(db,['meta'],'readwrite',async tx=>{const s=tx.objectStore('meta'),head=await req(s.get('head'));if(!handle){s.delete('boardsBackupConfig');return;}
 const old=await req(s.get('boardsBackupConfig'));const config={key:'boardsBackupConfig',handle,filename:old?.filename||('La-Forja-candidata-'+crypto.randomUUID()+'.zip'),lastRevision:null,lastAt:null};s.put(config);if(head)s.put({key:'boardsBackupPending',revision:head.revision,changedAt:Date.now()});return config;});
}
export async function finishBoardsBackup(db,filename,revision){
 return run(db,['meta'],'readwrite',async tx=>{const s=tx.objectStore('meta'),config=await req(s.get('boardsBackupConfig')),pending=await req(s.get('boardsBackupPending'));if(config?.filename!==filename)return;
 s.put({...config,lastRevision:revision,lastAt:Date.now()});if(pending?.revision===revision)s.delete('boardsBackupPending');});
}

// A lore-only compare-and-swap permits simultaneous unrelated campaign edits.
export async function writeLore(db,campaignId,expected,document){
 const base=validateLore(expected),next=validateLore(document);
 return run(db,['meta','campaigns','revisions'],'readwrite',async tx=>{
  const meta=tx.objectStore('meta'),campaigns=tx.objectStore('campaigns'),history=tx.objectStore('revisions');
  const head=await req(meta.get('head')),before=await req(campaigns.get(campaignId));insist(head&&before,'Campaña no disponible');
  const current=validateLore(before.value.forjaLore);
  insist(equal(current,base),'LORE_CONFLICT');
  if(equal(current,next))return head.revision;
  const revision=head.revision+1;
  campaigns.put({...before,value:{...before.value,forjaLore:next}});
  history.add({revision,kind:'lore',campaignId,before,at:Date.now()});meta.put({...head,revision});meta.put({key:'boardsBackupPending',revision,changedAt:Date.now()});return revision;
 });
}

// Lore opens only campaign metadata and the selected book; no entity records or media.
export async function readLoreCampaigns(db,requestedId){
 return run(db,['meta','profiles','campaigns'],'readonly',async tx=>{
  const [head,p,campaigns]=await Promise.all([req(tx.objectStore('meta').get('head')),req(tx.objectStore('profiles').get('main')),req(tx.objectStore('campaigns').getAll())]);
  insist(head&&p,'No hay campaña importada. Abre Datos y copias.');
  const chosen=campaigns.find(c=>c.id===requestedId)||campaigns.find(c=>c.id===p.root.activeCampaignId)||campaigns[0];
  insist(chosen,'No hay campaña activa');
  return {revision:head.revision,campaigns:campaigns.map(c=>({id:c.id,campaignName:c.value.campaignName||c.id})),campaign:{id:chosen.id,campaignName:chosen.value.campaignName||chosen.id,forjaLore:validateLore(chosen.value.forjaLore)}};
 });
}

/* Explicit cloud workspace transfer. The browser DB remains the working copy.
 * Revision is local, never compared to another device's local revision. */
const CLOUD_CONFIG='cloudSyncConfig';
export async function readCloudSyncState(db){
 return run(db,['meta'],'readonly',async tx=>{const s=tx.objectStore('meta'),[head,config]=await Promise.all([req(s.get('head')),req(s.get(CLOUD_CONFIG))]);return {revision:head?.revision??null,config:config??null};});
}
export async function writeCloudSyncConfig(db,config){
 return run(db,['meta'],'readwrite',async tx=>{const s=tx.objectStore('meta');if(config)s.put({...config,key:CLOUD_CONFIG});else s.delete(CLOUD_CONFIG);});
}
export async function readCloudCheckpoint(db,first=false){
 return run(db,['originals'],'readonly',tx=>req(tx.objectStore('originals').get(first?'cloud-before-first-join':'cloud-checkpoint')));
}
export async function applyCloudSnapshot(db,expectedRevision,snapshot,media,config,previousLocalState={},firstJoin=false,{markDirty=false,kind='cloudImport',checkpointId='cloud-checkpoint'}={}){
 const profile=copy(snapshot.profile),parts=splitProfile(profile);
 insist(equal(profile,joinProfile(parts)),'El perfil no se puede reconstruir');
 const binaries=await prepareMedia(profile,media);
 return run(db,STORES,'readwrite',async tx=>{
  const s=n=>tx.objectStore(n),meta=s('meta'),head=await req(meta.get('head')),existing=await req(s('profiles').get('main'));
  insist((head?.revision??null)===expectedRevision,'La campaña cambió durante la descarga. No se ha reemplazado.');
  const oldMedia=await req(s('media').getAll());
  if(existing){
   const oldProfile=joinProfile({...existing,campaigns:await req(s('campaigns').getAll()),records:await req(s('records').getAll())});
   const checkpoint={id:checkpointId,profile:oldProfile,media:oldMedia,localState:copy(previousLocalState),createdAt:Date.now()};
   s('originals').put(checkpoint);
   if(firstJoin&&!await req(s('originals').get('cloud-before-first-join')))s('originals').put({...checkpoint,id:'cloud-before-first-join'});
   const original=await req(s('originals').get('source'));
   if(original){
    const oldById=new Map(oldMedia.map(m=>[m.id,m])),newById=new Map(binaries.map(m=>[m.id,m]));
    const retained=original.media??original.mediaIds.map(id=>oldById.get(id));
    insist(retained.every(Boolean),'No se pudo conservar la copia original');
    if(original.detached||retained.some(m=>newById.get(m.id)?.sha256!==m.sha256))s('originals').put({...original,media:retained,detached:true});
   }
  }else{
   s('originals').put({id:'source',profile,mediaIds:binaries.map(m=>m.id),media:binaries,originalZip:null,createdAt:Date.now(),detached:true});
  }
  s('profiles').put({key:'main',root:parts.root,campaignIds:parts.campaignIds});
  for(const name of ['campaigns','records','media'])s(name).clear();
  for(const c of parts.campaigns)s('campaigns').put(c);
  for(const r of parts.records)s('records').put(r);
  for(const m of binaries)s('media').put(m);
  const revision=(head?.revision??0)+1;
  s('revisions').put({revision,kind,snapshotId:snapshot.id||null,at:Date.now()});
  meta.put({...head,key:'head',revision,schema:DB_VERSION,activated:head?.activated??false});
  if(config)meta.put({...config,key:CLOUD_CONFIG,baseRevision:markDirty?null:revision});else meta.delete(CLOUD_CONFIG);
  return revision;
 });
}

export async function clearLastLocalCampaign(db,expectedRevision,campaignId,localState={}){
 return run(db,STORES,'readwrite',async tx=>{
  const s=n=>tx.objectStore(n),head=await req(s('meta').get('head')),p=await req(s('profiles').get('main'));
  insist(head&&head.revision===expectedRevision&&p?.campaignIds.length===1&&p.campaignIds[0]===campaignId,'La campaña cambió. Vuelve a intentarlo.');
  const media=await req(s('media').getAll()),profile=joinProfile({...p,campaigns:await req(s('campaigns').getAll()),records:await req(s('records').getAll())});
  s('originals').put({id:'local-management-checkpoint',profile,media,localState:copy(localState),createdAt:Date.now()});
  const original=await req(s('originals').get('source'));
  if(original){const byId=new Map(media.map(m=>[m.id,m])),retained=original.media??original.mediaIds.map(id=>byId.get(id));insist(retained.every(Boolean),'No se pudo conservar la copia original');s('originals').put({...original,id:'local-deletion-original',media:retained,detached:true});s('originals').delete('source');}
  // Leave the folder on OneDrive untouched and disconnect this now-empty browser.
  for(const n of ['meta','profiles','campaigns','records','media','revisions'])s(n).clear();
 });
}
export async function readManagementCheckpoint(db){
 return run(db,['originals'],'readonly',tx=>req(tx.objectStore('originals').get('local-management-checkpoint')));
}

export async function readCampaignManagementState(db){
 return run(db,['meta','profiles','campaigns'],'readonly',async tx=>{
  const meta=tx.objectStore('meta'),[head,config,profile,campaigns]=await Promise.all([req(meta.get('head')),req(meta.get(CLOUD_CONFIG)),req(tx.objectStore('profiles').get('main')),req(tx.objectStore('campaigns').getAll())]);
  const byId=new Map(campaigns.map(c=>[c.id,c]));
  return {revision:head?.revision??null,connected:!!config,active:profile?.root.activeCampaignId,campaigns:(profile?.campaignIds||[]).map(id=>({id,name:byId.get(id)?.value.campaignName||id}))};
 });
}
