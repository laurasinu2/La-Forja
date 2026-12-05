import {readCandidateProfile,hashBlob,writeAtlasImage} from './forja-db.mjs';
import {planDungeon} from './dungeon-model.mjs';
export async function saveDungeon(db,campaignId,revision,sceneId,project,blob,meta){
 const snapshot=await readCandidateProfile(db);if(snapshot.revision!==revision)throw Error('Revision conflict: exporta el proyecto antes de recargar.');
 const c=snapshot.profile.campaigns.find(c=>c.id===campaignId);if(!c)throw Error('Unknown campaign');
 if(!(blob instanceof Blob)||blob.type!=='image/png'||blob.size<=0||blob.size>50*1024*1024)throw Error('PNG inválido');
 const bitmap=await createImageBitmap(blob);let width,height;try{width=bitmap.width;height=bitmap.height;}finally{bitmap.close();}
 if(width!==meta.width||height!==meta.height)throw Error('PNG dimensions differ');
 const id=crypto.randomUUID(),name=String(meta.name||'mazmorra.png').slice(0,200),type='image/png';
 const media={id,index:{id,name,type,path:'media/'+id},blob,sha256:await hashBlob(blob)};
 return writeAtlasImage(db,campaignId,revision,planDungeon(c,sceneId,project,{id,name,type,width,height,now:new Date().toISOString()}),sceneId,media,'dungeon');
}
