/* Additive Atlas authoring; preserve existing scene/marker fields and references. */
import {variant} from './bestiary-variants.mjs';
import {validPosition} from './atlas-model.mjs?v=light-visibility-1';
import {buildRegistry,entityKey} from './entities.mjs';
import {legacyExtensions,validateCampaignDocument} from './entity-service.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
const find=(a,id)=>(a||[]).find(x=>x.id===id);
const name=v=>{check(typeof v==='string'&&v.trim()&&v.trim().length<=100,'Nombre inválido');return v.trim();};
export const MARKER_TYPES=Object.freeze({note:'✎',world:'◉',city:'♜',shop:'⚖',tavern:'♨',castle:'♖',tower:'♝',ruins:'⚿',dungeon:'⌘',road:'⤳',port:'⚓',temple:'☩',camp:'⌂',treasure:'▣',danger:'⚠',combat:'⚔',creature:'◆',npc:'●',merchant:'⚖',secret:'✦',mission:'⚑',chest:'▤',portal:'◈',poi:'✦',place:'⌖'});
export const MARKER_SHEET_KINDS=Object.freeze({npc:'creature',merchant:'creature',creature:'creature',enemy:'creature',ally:'creature',secret:'secret',mission:'mission',treasure:'container',chest:'container'});
export function canCreateMarkerSheet(marker){
 return !!marker&&Object.hasOwn(MARKER_SHEET_KINDS,marker.category)&&!marker.sheetMode&&!marker.primaryEntryId&&!marker.internalSheetId;
}
function noteText(value){
 check(typeof value==='string'&&value.trim()&&value.length<=4000,'Escribe una nota de hasta 4000 caracteres.');
 return value.trim();
}
function newMarkerSheet(id,category,label,now){
 return {id,markerId:'',category,kind:MARKER_SHEET_KINDS[category],name:name(label),imageId:'',description:'',communication:'',personality:{traits:[],fullEnabled:false},
  stats:Object.fromEntries(['hp','maxhp','ac','speed','initiative','proficiency','str','dex','con','int','wis','cha'].map(k=>[k,''])),
  modifiers:'',abilities:'',combatStyle:'',nonAggression:'',actions:'',reactions:'',
  secret:{reveal:'',clues:'',checkType:'perception',dc:'',success:'',failure:'',discovered:false},
  mission:{status:'notStarted',giver:'',objective:'',secondary:'',reward:'',notes:'',stages:[]},
  container:{cp:0,sp:0,gp:0,pp:0,locked:false,lockDc:'',key:'',trapped:false,trapCheck:'perception',trapDc:'',trapEffect:'',disarmDc:''},
  loot:[],vendorItems:[],createdAt:now,updatedAt:now,orphanedAt:''};
}
export function planAtlasCreate(profile,campaignId,op,now){
 const next=structuredClone(profile),c=find(next.campaigns,campaignId);check(c,'Unknown campaign');
 c.atlas??={scenes:[]};c.atlas.scenes??=[];
 check(typeof op.id==='string'&&op.id&&typeof now==='string','Invalid ID/date');
 let ref;
 if(op.newScene){
  check(op.type==='createMarker'&&!op.pack&&op.targetSceneId===op.newScene.id&&typeof op.newScene.id==='string'&&op.newScene.id,'Destino nuevo inválido');
  appendOne({...op.newScene,type:'createScene'});
 }
 if(op.pack){
  check(['duplicateMarker','createMarker'].includes(op.type)&&op.variant&&Array.isArray(op.pack)&&op.pack.length>0&&op.pack.length<=50&&op.pack[0].id===op.id,'Grupo de variantes no válido');
  const ids=[];
  for(const {id,name,position} of op.pack){
   check(typeof id==='string'&&id,'Falta el identificador de la copia');
   appendOne({...op,id,name,position});ids.push(id);
  }
  ref={...ref,id:ids[0],packIds:ids};
 }else appendOne(op);
 if(op.type==='createMarker'&&op.targetSceneId&&!op.pack&&op.targetSceneId!==op.sceneId){
  const origin=find(c.atlas.scenes,op.sceneId),dest=find(c.atlas.scenes,op.targetSceneId);
  if(!(dest.markers||[]).some(m=>m.targetSceneId===origin.id&&validPosition(m))){
   const forward=ref;
   const occupied=[...(dest.markers||[]),...(c.forjaAtlas?.tokens||[]).filter(t=>t.sceneId===dest.id)].filter(validPosition);
   let position={x:.5,y:.88},best=-1;
   for(let i=0;i<99;i++){
    const x=.5+(i%11%2?1:-1)*Math.ceil(i%11/2)*.08,y=.88-Math.floor(i/11)*.095;
    const distance=occupied.reduce((min,m)=>Math.min(min,Math.hypot((x-m.x)*(dest.imageWidth||1600),(y-m.y)*(dest.imageHeight||900))),Infinity);
    if(distance>best){position={x,y};best=distance}
    if(distance>=62)break;
   }
   appendOne({type:'createMarker',id:'back-'+op.id,sceneId:dest.id,targetSceneId:origin.id,category:'portal',
    visibility:op.visibility,position,name:('Volver a '+(origin.name||'la escena anterior')).slice(0,100)});
   ref={...forward,returnId:ref.id,destination:dest.id,newDestination:!!op.newScene};
  }
 }
 function appendOne(op){
 if(op.type==='createMarkerSheet'){
  const s=find(c.atlas.scenes,op.sceneId),m=find(s?.markers,op.markerId);
  check(canCreateMarkerSheet(m),'El marcador debe admitir una ficha interna y no tener ficha principal. Desvincula la anterior explícitamente.');
  c.atlas.markerSheets??=[];check(Array.isArray(c.atlas.markerSheets)&&!find(c.atlas.markerSheets,op.id),'Invalid sheet ID');
  c.atlas.markerSheets.push(newMarkerSheet(op.id,m.category,op.name,now));
  Object.assign(m,{sheetMode:'internal',primaryEntryId:'',internalSheetId:op.id});
  ref={campaignId,kind:'markerSheets',owner:'',id:op.id,linkMarker:{sceneId:s.id,markerId:m.id}};
 }else if(op.type==='duplicateScene'){
  const source=find(c.atlas.scenes,op.sourceId);
  check(source&&!find(c.atlas.scenes,op.id),'Invalid source or new scene ID');
  check(source.sourceType!=='dungeon'&&!source.mapProject,'Duplicate dungeon projects in their own editor');
  const originals=op.copyMarkers?(source.markers||[]):[];
  check(originals.length<=500&&Array.isArray(op.markerIds)&&op.markerIds.length===originals.length&&new Set(op.markerIds).size===op.markerIds.length&&op.markerIds.every(id=>typeof id==='string'&&id&&!originals.some(m=>m.id===id)),'Invalid duplicate marker IDs');
  const markers=originals.map((m,i)=>{
   const copy=structuredClone(m);
   copy.id=op.markerIds[i];copy.visibility='dm';copy.autoOpenDmSheet=false;
   // Mission links and creature overrides belong to the original encounter.
   copy.diaryRefs=[];copy.worldCreatureOverrides={};
   return copy;
  });
  const scene={id:op.id,name:name(op.name),parentSceneId:source.parentSceneId||'',imageId:source.imageId||'',imageName:source.imageName||'',imageType:source.imageType||'',imageWidth:source.imageWidth||1600,imageHeight:source.imageHeight||900,rotationQuarterTurns:source.rotationQuarterTurns||0,sourceType:'image',mapProject:null,discovered:false,unlockEventId:'',worldRefType:'',worldRefId:'',markers,objects:[],fogBase:'covered',fogOpacity:1,fogStrokes:[],fogZones:[],createdAt:now,updatedAt:now};
  check(!scene.parentSceneId||find(c.atlas.scenes,scene.parentSceneId),'Unknown parent');
  c.atlas.scenes.push(scene);
  ref={campaignId,kind:'scenes',owner:'',id:op.id};
 }else if(op.type==='duplicateMarker'){
  const s=find(c.atlas.scenes,op.sceneId),m=find(s?.markers,op.sourceId);
  check(m&&!find(s.markers,op.id)&&validPosition(op.position),'Invalid marker duplication');
  const copy=structuredClone(m);
  Object.assign(copy,{id:op.id,name:name(op.name),x:op.position.x,y:op.position.y,visibility:'dm',autoOpenDmSheet:false,diaryRefs:[],worldCreatureOverrides:{}});
  if(op.variant){
   copy.worldCreatureOverrides=variant(c,m,copy.id,s.id,op.difficulty);
   // Direct combat fields on older map pins otherwise outrank the local sheet.
   for(const k of ['stats','attack','attacks','actions','playerId'])delete copy[k];
  }
  s.markers.push(copy);ref={campaignId,kind:'markers',owner:s.id,id:op.id};
 }else if(op.type==='createScene'){
  check(!find(c.atlas.scenes,op.id)&&(!op.parentId||find(c.atlas.scenes,op.parentId)),'Invalid scene or parent');
  const media=op.media??null;
  if(media)check(typeof media.id==='string'&&media.id&&typeof media.name==='string'&&typeof media.type==='string'&&Number.isInteger(media.width)&&media.width>0&&Number.isInteger(media.height)&&media.height>0,'Invalid image');
  c.atlas.scenes.push({id:op.id,name:name(op.name),parentSceneId:op.parentId||'',imageId:media?.id||'',imageName:media?.name||'',imageType:media?.type||'',imageWidth:media?.width||1600,imageHeight:media?.height||900,rotationQuarterTurns:0,sourceType:'image',mapProject:null,discovered:false,unlockEventId:'',worldRefType:'',worldRefId:'',markers:[],objects:[],fogBase:'covered',fogOpacity:1,fogStrokes:[],fogZones:[],createdAt:now,updatedAt:now});
  ref={campaignId,kind:'scenes',owner:'',id:op.id};
 }else if(op.type==='createMarker'){
  const s=find(c.atlas.scenes,op.sceneId);check(s&&!find(s.markers,op.id)&&validPosition(op.position),'Invalid marker or scene');
  check(Object.hasOwn(MARKER_TYPES,op.category)&&['dm','visible','discovered','lit'].includes(op.visibility),'Invalid marker category or visibility');
  check(!op.targetSceneId||find(c.atlas.scenes,op.targetSceneId),'Unknown target scene');
  check(!op.entryId||find(c.entries,op.entryId),'Unknown notebook entry');
  const worldType=op.worldRefType||'',worldId=op.worldRefId||'';
  check(typeof worldType==='string'&&typeof worldId==='string'&&(!worldType&&!worldId||Object.hasOwn(WORLD_LINK_KINDS,worldType)&&!!worldId),'Invalid world link');
  const world=worldType?find(c.world?.[WORLD_LINK_KINDS[worldType]],worldId):null;
  check(!worldType||world,'Unknown world entity');
  const linked=world||find(c.entries,op.entryId)||find(c.atlas.scenes,op.targetSceneId);
  const markerName=typeof op.name==='string'&&op.name.trim()?op.name:name(String(linked?.name||linked?.title||'').slice(0,100));
  const disposition=['neutral','ally','enemy'].includes(world?.disposition)?world.disposition:'neutral';
  s.markers??=[];s.markers.push({id:op.id,name:name(markerName),alias:'',x:op.position.x,y:op.position.y,category:op.category,icon:MARKER_TYPES[op.category],visibility:op.visibility,unlockEventId:'',targetSceneId:op.targetSceneId||'',relatedEntryIds:op.entryId?[op.entryId]:[],disposition,mapSize:1,size:42,autoOpenDmSheet:false,worldRefType:worldType,worldRefId:worldId,diaryRefs:[],sheetMode:op.entryId?'notebook':'',primaryEntryId:op.entryId||'',internalSheetId:'',worldCreatureOverrides:{}});
  if(op.category==='note')s.markers.at(-1).noteText=noteText(op.noteText);
  if(op.variant){
   const marker=s.markers.at(-1);
   if(op.internalSheetId){
    check(find(c.atlas.markerSheets,op.internalSheetId)?.kind==='creature','Ficha interna no disponible');
    marker.internalSheetId=op.internalSheetId;marker.sheetMode='internal';
   }
   marker.worldCreatureOverrides=variant(c,marker,op.id,s.id,op.difficulty);
  }
  ref={campaignId,kind:'markers',owner:s.id,id:op.id};
 }else throw Error('Unknown creation operation');
 }
 // If the extensions have already been persisted, append only the newly derived links.
 if(c.forjaEntities){
  const registry=buildRegistry(next),derived=legacyExtensions(next,campaignId,registry).document;
  const keys=new Set([entityKey(ref)]),ids=new Set(c.forjaEntities.relations.map(r=>r.id));
  if(ref.returnId){
   keys.add(entityKey({campaignId,kind:'markers',owner:ref.destination,id:ref.returnId}));
   if(ref.newDestination)keys.add(entityKey({campaignId,kind:'scenes',owner:'',id:ref.destination}));
  }
  for(const id of ref.packIds||[])keys.add(entityKey({...ref,id}));
  if(ref.kind==='scenes')for(const m of find(c.atlas.scenes,ref.id).markers||[])keys.add(entityKey({campaignId,kind:'markers',owner:ref.id,id:m.id}));
  if(ref.kind==='markerSheets')keys.add(entityKey({campaignId,kind:'markers',owner:ref.linkMarker.sceneId,id:ref.linkMarker.markerId}));
  for(const r of derived.relations)if(keys.has(entityKey(r.from))&&!ids.has(r.id)&&(ref.kind!=='markerSheets'||r.type==='ficha interna'&&r.to.id===ref.id)){c.forjaEntities.relations.push(r);ids.add(r.id);}
  const appearanceIds=new Set(c.forjaEntities.appearances.map(a=>a.id));
  for(const a of derived.appearances)if(ref.kind!=='markerSheets'&&a.legacyMarker&&keys.has(entityKey(a.legacyMarker))&&!appearanceIds.has(a.id)){c.forjaEntities.appearances.push(a);appearanceIds.add(a.id);}
  c.forjaEntities=validateCampaignDocument(registry,campaignId,c.forjaEntities);
 }
 return {profile:next,ref};
}
export function renameAtlas(c,op){
 const next=structuredClone(c),s=find(next.atlas?.scenes,op.sceneId);check(s,'Unknown scene');
 if(op.type==='renameScene')s.name=name(op.name);
 else if(op.type==='renameMarker'){
  const m=find(s.markers,op.markerId);check(m,'Unknown marker');m.name=name(op.name);
  if(Object.hasOwn(op,'alias')){check(typeof op.alias==='string'&&op.alias.length<=60,'Alias inválido');m.alias=op.alias;}
 }else throw Error('Unknown rename');
 return next;
}

export const WORLD_LINK_KINDS=Object.freeze({character:'characters',creature:'creatures',organisation:'organisations'});
export function hasLocalCreatureData(marker){
 const v=marker.worldCreatureOverrides;
 return v!=null&&(typeof v!=='object'||Array.isArray(v)||Object.keys(v).length>0);
}
export function editMarker(campaign,op){
 const c=structuredClone(campaign),s=find(c.atlas?.scenes,op.sceneId),m=find(s?.markers,op.markerId);check(m,'Unknown marker');
 const p=op.patch||{};
 check(Object.keys(p).every(k=>['name','alias','noteText','category','visibility','disposition','mapSize','unlockEventId','targetSceneId','sheetLink','relatedEntryIds','worldLink'].includes(k)),'Unsupported marker field');
 if(Object.hasOwn(p,'name'))m.name=name(p.name);
 if(Object.hasOwn(p,'alias')){check(typeof p.alias==='string'&&p.alias.length<=60,'Alias inválido');m.alias=p.alias;}
 if(Object.hasOwn(p,'category')){check(Object.hasOwn(MARKER_TYPES,p.category),'Invalid category');if(p.category!==m.category){m.category=p.category;m.icon=MARKER_TYPES[p.category];}}
 if(Object.hasOwn(p,'noteText')||p.category==='note')m.noteText=noteText(p.noteText??m.noteText);
 if(Object.hasOwn(p,'visibility')){check(['dm','visible','discovered','lit'].includes(p.visibility),'Invalid visibility');m.visibility=p.visibility;}
 if(Object.hasOwn(p,'disposition')){check(['neutral','ally','enemy'].includes(p.disposition),'Invalid disposition');m.disposition=p.disposition;}
 if(Object.hasOwn(p,'mapSize')){check(Number.isFinite(p.mapSize)&&p.mapSize>=.25&&p.mapSize<=8,'Invalid size');m.mapSize=p.mapSize;}
 for(const [key,list] of [['unlockEventId',c.history?.events],['targetSceneId',c.atlas?.scenes]]){
  if(Object.hasOwn(p,key)){check(typeof p[key]==='string'&&(!p[key]||find(list,p[key])||p[key]===m[key]),'Unknown reference');m[key]=p[key];}
 }
 if(Object.hasOwn(p,'sheetLink')){
  const link=p.sheetLink;check(link&&Object.keys(link).every(k=>['mode','id'].includes(k))&&['','notebook','internal'].includes(link.mode)&&typeof link.id==='string','Invalid sheet link');
  if(link.mode==='notebook')check(link.id&&find(c.entries,link.id),'Unknown notebook entry');
  else if(link.mode==='internal')check(link.id&&find(c.atlas?.markerSheets,link.id),'Unknown internal sheet');
  else check(!link.id,'Unexpected sheet ID');
  m.sheetMode=link.mode;m.primaryEntryId=link.mode==='notebook'?link.id:'';m.internalSheetId=link.mode==='internal'?link.id:'';
 }
 if(Object.hasOwn(p,'relatedEntryIds')){
  const ids=p.relatedEntryIds,prior=Array.isArray(m.relatedEntryIds)?m.relatedEntryIds:[];
  check(Array.isArray(ids)&&ids.length<=1000&&new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string'&&id&&(find(c.entries,id)||prior.includes(id))),'Invalid related entries');
  m.relatedEntryIds=[...ids];
 }
 if((Object.hasOwn(p,'sheetLink')||Object.hasOwn(p,'relatedEntryIds'))&&m.sheetMode==='notebook'&&m.primaryEntryId){
  m.relatedEntryIds??=[];check(Array.isArray(m.relatedEntryIds),'Invalid existing related entries');
  if(!m.relatedEntryIds.includes(m.primaryEntryId))m.relatedEntryIds.push(m.primaryEntryId);
 }
 let worldChanged=false;
 if(Object.hasOwn(p,'worldLink')){
  const w=p.worldLink;
  check(w&&Object.keys(w).every(k=>['type','id','resetOverrides'].includes(k))&&typeof w.id==='string'&&(w.type===''||Object.hasOwn(WORLD_LINK_KINDS,w.type))&&(w.resetOverrides===undefined||typeof w.resetOverrides==='boolean'),'Invalid world link');
  if(w.type)check(w.id&&find(c.world?.[WORLD_LINK_KINDS[w.type]],w.id),'Unknown world entity');
  else check(!w.id,'Unexpected world ID');
  worldChanged=w.type!==(m.worldRefType||'')||w.id!==(m.worldRefId||'');
  if(worldChanged){
   check(!c.forjaCombat?.active,'Finaliza el combate antes de cambiar la referencia de Mundo');
   check(!hasLocalCreatureData(m)||w.resetOverrides===true,'Confirma el reinicio de los datos locales de la criatura');
   Object.assign(m,{worldRefType:w.type,worldRefId:w.id,worldCreatureOverrides:{}});
  }
 }
 if(c.forjaEntities){
  const profile={activeCampaignId:c.id,campaigns:[c]},registry=buildRegistry(profile),derived=legacyExtensions(profile,c.id,registry).document;
  const key=entityKey({campaignId:c.id,kind:'markers',owner:s.id,id:m.id}),d=c.forjaEntities;
  const types=new Set();
  if(Object.hasOwn(p,'targetSceneId'))types.add('acceso');
  if(Object.hasOwn(p,'sheetLink'))for(const type of ['ficha vinculada','ficha interna'])types.add(type);
  if(worldChanged)types.add('representa');
  if(types.size){
   // Replace only the relevant derived links; independently authored relations survive.
   d.relations=d.relations.filter(r=>!(entityKey(r.from)===key&&types.has(r.type)&&r.id.startsWith('["legacy",'+JSON.stringify(r.type)+',')));
   const ids=new Set(d.relations.map(r=>r.id));
   for(const r of derived.relations)if(entityKey(r.from)===key&&types.has(r.type)&&!ids.has(r.id)){d.relations.push(r);ids.add(r.id);}
  }
  if(worldChanged){
   const canonicalId=JSON.stringify(['legacy-appearance',s.id,m.id]);
   const linked=d.appearances.filter(a=>a.legacyMarker&&entityKey(a.legacyMarker)===key);
   const canonicalFields=['id','entity','scene','position','mode','visibility','legacyMarker','unlockEventId'];
   check(linked.every(a=>a.id===canonicalId&&Object.keys(a).every(k=>canonicalFields.includes(k))),'La aparición vinculada contiene personalizaciones; revisa Entidades antes de cambiarla');
   d.appearances=d.appearances.filter(a=>!linked.includes(a));
   for(const a of derived.appearances)if(a.id===canonicalId){
    check(!d.appearances.some(x=>x.id===a.id),'Appearance ID collision');
    d.appearances.push(a);
   }
  }
  for(const a of d.appearances||[])if(a.legacyMarker&&entityKey(a.legacyMarker)===key){
   if(Object.hasOwn(p,'visibility'))a.visibility=m.visibility==='dm'?'dm':m.visibility==='visible'?'public':m.visibility==='lit'?'lit':'discovered';
   if(Object.hasOwn(p,'unlockEventId')){a.unlockEventId=m.unlockEventId;a.mode=m.unlockEventId?'conditional':'manual';}
  }
  c.forjaEntities=validateCampaignDocument(registry,c.id,d);
 }
 return c;
}
export function canReparentScene(campaign,sceneId,parentId){
 const scenes=campaign.atlas?.scenes||[];
 if(!find(scenes,sceneId)||typeof parentId!=='string')return false;
 const seen=new Set([sceneId]);let id=parentId;
 while(id){if(seen.has(id))return false;seen.add(id);const parent=find(scenes,id);if(!parent)return false;id=parent.parentSceneId||'';}
 return true;
}
export function editScene(campaign,op){
 const c=structuredClone(campaign),s=find(c.atlas?.scenes,op.sceneId),p=op.patch||{};
 check(s&&Object.keys(p).every(k=>['parentSceneId','unlockEventId'].includes(k)),'Invalid scene edit');
 const parentChanged=Object.hasOwn(p,'parentSceneId')&&p.parentSceneId!==(s.parentSceneId||'');
 const requirementChanged=Object.hasOwn(p,'unlockEventId')&&p.unlockEventId!==(s.unlockEventId||'');
 if(parentChanged||requirementChanged)check(!c.forjaCombat?.active,'Finaliza el combate antes de modificar requisitos o jerarquía');
 if(parentChanged){check(canReparentScene(c,s.id,p.parentSceneId),'Escena superior inválida o ciclo de jerarquía');s.parentSceneId=p.parentSceneId;}
 if(requirementChanged){
  check(typeof p.unlockEventId==='string'&&(!p.unlockEventId||find(c.history?.events,p.unlockEventId)),'Unknown history event');
  s.unlockEventId=p.unlockEventId;
 }
 if(parentChanged&&c.forjaEntities){
  const profile={activeCampaignId:c.id,campaigns:[c]},registry=buildRegistry(profile),derived=legacyExtensions(profile,c.id,registry).document;
  const key=entityKey({campaignId:c.id,kind:'scenes',owner:'',id:s.id}),d=c.forjaEntities;
  const isDerived=r=>entityKey(r.from)===key&&r.type==='subescena'&&r.id.startsWith('["legacy","subescena",');
  d.relations=d.relations.filter(r=>!isDerived(r));const ids=new Set(d.relations.map(r=>r.id));
  for(const r of derived.relations)if(isDerived(r)&&!ids.has(r.id))d.relations.push(r);
  c.forjaEntities=validateCampaignDocument(registry,c.id,d);
 }
 return c;
}
export function replaceSceneImage(campaign,sceneId,media){
 const c=structuredClone(campaign),s=find(c.atlas?.scenes,sceneId);check(s,'Unknown scene');
 check(s.sourceType!=='dungeon'&&!s.mapProject,'Edit the dungeon project separately');
 check(!c.forjaCombat?.active||c.forjaCombat.sceneId!==sceneId,'Finish combat before replacing its map');
 check(typeof media?.id==='string'&&media.id&&media.id!==s.imageId&&typeof media.name==='string'&&typeof media.type==='string'&&Number.isInteger(media.width)&&media.width>0&&Number.isInteger(media.height)&&media.height>0,'Invalid image');
 const geometry=(s.markers||[]).length||(s.objects||[]).length||(s.fogStrokes||[]).length||(s.fogZones||[]).length||(s.forjaLighting?.lights||[]).length||(s.forjaLighting?.walls||[]).length||(c.forjaAtlas?.tokens||[]).some(t=>t.sceneId===sceneId)||(c.forjaEntities?.appearances||[]).some(a=>a.scene?.id===sceneId&&a.position);
 if(geometry&&s.imageId)check(s.imageWidth>0&&s.imageHeight>0&&Math.abs(media.width/media.height/(s.imageWidth/s.imageHeight)-1)<.01,'Map proportions differ; preserve geometry by choosing the same aspect ratio');
 Object.assign(s,{imageId:media.id,imageName:media.name,imageType:media.type,imageWidth:media.width,imageHeight:media.height,rotationQuarterTurns:0});
 return c;
}

