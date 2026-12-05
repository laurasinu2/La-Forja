/* Additive Atlas authoring; preserve existing scene/marker fields and references. */
import {validPosition} from './atlas-model.mjs';
import {buildRegistry,entityKey} from './entities.mjs';
import {legacyExtensions,validateCampaignDocument} from './entity-service.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
const find=(a,id)=>(a||[]).find(x=>x.id===id);
const name=v=>{check(typeof v==='string'&&v.trim()&&v.trim().length<=100,'Nombre inválido');return v.trim();};
export const MARKER_TYPES=Object.freeze({world:'◉',city:'♜',shop:'⚖',tavern:'♨',castle:'♖',tower:'♝',ruins:'⚿',dungeon:'⌘',road:'⤳',port:'⚓',temple:'☩',camp:'⌂',treasure:'▣',danger:'⚠',combat:'⚔',creature:'◆',npc:'●',merchant:'⚖',secret:'✦',mission:'⚑',chest:'▤',portal:'◈',poi:'✦',place:'⌖'});
export function planAtlasCreate(profile,campaignId,op,now){
 const next=structuredClone(profile),c=find(next.campaigns,campaignId);check(c,'Unknown campaign');
 c.atlas??={scenes:[]};c.atlas.scenes??=[];
 check(typeof op.id==='string'&&op.id&&typeof now==='string','Invalid ID/date');
 let ref;
 if(op.type==='createScene'){
  check(!find(c.atlas.scenes,op.id)&&(!op.parentId||find(c.atlas.scenes,op.parentId)),'Invalid scene or parent');
  const media=op.media??null;
  if(media)check(typeof media.id==='string'&&media.id&&typeof media.name==='string'&&typeof media.type==='string'&&Number.isInteger(media.width)&&media.width>0&&Number.isInteger(media.height)&&media.height>0,'Invalid image');
  c.atlas.scenes.push({id:op.id,name:name(op.name),parentSceneId:op.parentId||'',imageId:media?.id||'',imageName:media?.name||'',imageType:media?.type||'',imageWidth:media?.width||1600,imageHeight:media?.height||900,rotationQuarterTurns:0,sourceType:'image',mapProject:null,discovered:false,unlockEventId:'',worldRefType:'',worldRefId:'',markers:[],objects:[],fogBase:'covered',fogOpacity:1,fogStrokes:[],fogZones:[],createdAt:now,updatedAt:now});
  ref={campaignId,kind:'scenes',owner:'',id:op.id};
 }else if(op.type==='createMarker'){
  const s=find(c.atlas.scenes,op.sceneId);check(s&&!find(s.markers,op.id)&&validPosition(op.position),'Invalid marker or scene');
  check(Object.hasOwn(MARKER_TYPES,op.category)&&['dm','visible','discovered'].includes(op.visibility),'Invalid marker category or visibility');
  check(!op.targetSceneId||find(c.atlas.scenes,op.targetSceneId),'Unknown target scene');
  check(!op.entryId||find(c.entries,op.entryId),'Unknown notebook entry');
  s.markers??=[];s.markers.push({id:op.id,name:name(op.name),alias:'',x:op.position.x,y:op.position.y,category:op.category,icon:MARKER_TYPES[op.category],visibility:op.visibility,unlockEventId:'',targetSceneId:op.targetSceneId||'',relatedEntryIds:op.entryId?[op.entryId]:[],disposition:'neutral',mapSize:1,size:42,autoOpenDmSheet:false,worldRefType:'',worldRefId:'',diaryRefs:[],sheetMode:op.entryId?'notebook':'',primaryEntryId:op.entryId||'',internalSheetId:'',worldCreatureOverrides:{}});
  ref={campaignId,kind:'markers',owner:s.id,id:op.id};
 }else throw Error('Unknown creation operation');
 // If the extensions have already been persisted, append only the newly derived links.
 if(c.forjaEntities){
  const registry=buildRegistry(next),derived=legacyExtensions(next,campaignId,registry).document;
  const key=entityKey(ref),ids=new Set(c.forjaEntities.relations.map(r=>r.id));
  for(const r of derived.relations)if(entityKey(r.from)===key&&!ids.has(r.id)){c.forjaEntities.relations.push(r);ids.add(r.id);}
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
