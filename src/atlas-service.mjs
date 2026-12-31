import {skipDefeated} from './combat.mjs?v=compact-turns-1';
import {readCandidateProfile,writeNarrativeCampaign,appendAtlasRecord,hashBlob,writeAtlasImage,removeAtlasMarker} from './forja-db.mjs';
import {campaignDocument,validateCampaignDocument} from './entity-service.mjs';
import {planAtlasCreate,renameAtlas,editMarker,editScene,replaceSceneImage} from './atlas-authoring.mjs?v=light-visibility-1';
import {planObjects} from './atlas-objects.mjs';
import {planAtlas} from './atlas-model.mjs?v=light-visibility-1';
import {lifeVisibility,lifeRecord,recordLife,lifeMarker,worldSheet,lifeKey} from './marker-life.mjs?v=combat-life-1';
export async function saveAtlas(db,campaignId,revision,operation){
 if(operation.type==='removeMarker')return removeAtlasMarker(db,campaignId,revision,operation);
 const snapshot=await readCandidateProfile(db);if(snapshot.revision!==revision)throw Error('Revision conflict');
 const campaign=snapshot.profile.campaigns.find(c=>c.id===campaignId);if(!campaign)throw Error('Unknown campaign');
 const {registry,document}=campaignDocument(snapshot.profile,campaignId);
 const life=operation.type==='markerLife'?operation:null;
 if(life)operation=lifeVisibility(campaign,life);
 let next=operation.type==='objects'?planObjects(campaign,operation.sceneId,operation):operation.type==='editMarker'?editMarker(campaign,operation):operation.type==='editScene'?editScene(campaign,operation):['renameScene','renameMarker'].includes(operation.type)?renameAtlas(campaign,operation):planAtlas(campaign,registry,document,operation);
 if(life)next=skipDefeated(recordLife(campaign,next,life));
 else if(['editMarker','appearanceVisibility','tokenVisibility','token'].includes(operation.type)){
  const target={kind:operation.type==='editMarker'?'marker':operation.type==='appearanceVisibility'?'appearance':'token',id:operation.markerId||operation.token?.id||operation.id};
  const sid=operation.sceneId,record=lifeRecord(campaign,sid,target);
  if(record){
   const prev=lifeMarker(campaign,sid,target),m=lifeMarker(next,sid,target);
   if(worldSheet(campaign,prev)?.id!==worldSheet(next,m)?.id||prev.worldRefType!==m.worldRefType){
    next.forjaMarkerLives=(next.forjaMarkerLives||[]).filter(r=>r.key!==lifeKey(sid,target));
   }else if(record.dead&&m.visibility!=='dm')throw Error('Marca como vivo el marcador antes de mostrarlo.');
  }
 }
 if(next.forjaEntities)validateCampaignDocument(registry,campaignId,next.forjaEntities);
 return writeNarrativeCampaign(db,campaignId,revision,next,'atlas');
}

export async function createAtlasRecord(db,campaignId,revision,op,file=null){
 const snapshot=await readCandidateProfile(db);if(snapshot.revision!==revision)throw Error('Revision conflict');
 let media=null;
 if(file){
  if((op.type!=='createScene'&&!op.newScene)||!['image/png','image/jpeg','image/webp','image/avif'].includes(file.type)||file.size<=0||file.size>50*1024*1024)throw Error('Imagen PNG, JPEG, WebP o AVIF de hasta 50 MB requerida');
  // Decode before committing; the original binary is stored without conversion.
  const bitmap=await createImageBitmap(file);let width,height;try{width=bitmap.width;height=bitmap.height;if(width*height>100000000)throw Error('Imagen demasiado grande');}finally{bitmap.close();}
  const id=crypto.randomUUID(),name=String(file.name||'Mapa').slice(0,200),blob=new Blob([file],{type:file.type});
  media={id,index:{id,name,type:file.type,path:'media/'+id},blob,sha256:await hashBlob(blob)};
  const image={id,name,type:file.type,width,height};
  op=op.newScene?{...op,newScene:{...op.newScene,media:image}}:{...op,media:image};
 }else if(op.media||op.newScene?.media)throw Error('Selecciona una imagen nueva o deja la escena sin mapa');
 const planned=planAtlasCreate(snapshot.profile,campaignId,op,new Date().toISOString());
 const next=await appendAtlasRecord(db,campaignId,revision,planned.profile.campaigns.find(c=>c.id===campaignId),planned.ref,media);
 return {revision:next,ref:planned.ref};
}

export async function replaceAtlasImage(db,campaignId,revision,sceneId,file){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const campaign=s.profile.campaigns.find(c=>c.id===campaignId);if(!campaign)throw Error('Unknown campaign');
 if(!file||!['image/png','image/jpeg','image/webp','image/avif'].includes(file.type)||file.size<=0||file.size>50*1024*1024)throw Error('Imagen PNG, JPEG, WebP o AVIF de hasta 50 MB requerida');
 const bitmap=await createImageBitmap(file);let width,height;try{width=bitmap.width;height=bitmap.height;if(width*height>100000000)throw Error('Imagen demasiado grande');}finally{bitmap.close();}
 const id=crypto.randomUUID(),name=String(file.name||'Mapa').slice(0,200),blob=new Blob([file],{type:file.type});
 const media={id,index:{id,name,type:file.type,path:'media/'+id},blob,sha256:await hashBlob(blob)};
 return writeAtlasImage(db,campaignId,revision,replaceSceneImage(campaign,sceneId,{id,name,type:file.type,width,height}),sceneId,media);
}
