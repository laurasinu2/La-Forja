import {writeFichaImage,hashBlob} from './forja-db.mjs';
import {entityKey} from './entities.mjs';
export const IMAGE_KINDS=['entries','characters','creatures','creatureCategories','organisations','markerSheets','organisation.objects','players'];
export async function saveFichaImage(db,ref,revision,file=null,imageId=''){
 if(!IMAGE_KINDS.includes(ref.kind))throw Error('Tipo de ficha no compatible');
 let media=null;
 if(file){
  if(!(file instanceof Blob)||!['image/png','image/jpeg','image/webp','image/avif'].includes(file.type)||file.size<=0||file.size>25*1024*1024)throw Error('Selecciona PNG, JPEG, WebP o AVIF de hasta 25 MB');
  const bitmap=await createImageBitmap(file);try{if(bitmap.width*bitmap.height>50000000)throw Error('Imagen demasiado grande');}finally{bitmap.close();}
  imageId=crypto.randomUUID();const blob=new Blob([file],{type:file.type}),name=String(file.name||'Ficha').slice(0,200);
  media={id:imageId,index:{id:imageId,name,type:file.type,path:'media/'+imageId},blob,sha256:await hashBlob(blob)};
 }
 return writeFichaImage(db,JSON.parse(entityKey(ref)),revision,imageId,media);
}
