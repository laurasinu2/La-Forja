import {configure} from './level-rewards.mjs';
import {planManualFicha} from './ficha-authoring.mjs';
import {appendGenerated,hashBlob} from './forja-db.mjs';
import {categoryName} from './habitats.mjs';
export function planCreature(profile,id,category,name,patch,imageId='',settings=null){
 const now=new Date().toISOString(),refs=[];
 category=categoryName(category);
 let cat=profile.campaigns.find(c=>c.id===id).world?.creatureCategories?.find(x=>categoryName(x.name)===category);
 if(!cat){
  const created=planManualFicha(profile,id,{kind:'creatureCategories',id:crypto.randomUUID(),name:category},now);
  profile=created.profile;cat=created.ref;refs.push(cat);
 }
 const result=planManualFicha(profile,id,{kind:'creatures',id:crypto.randomUUID(),categoryId:cat.id,name,patch},now);
 const campaign=result.profile.campaigns.find(c=>c.id===id);
 const list=campaign.world.creatures;
 list.at(-1).imageId=imageId;
 if(settings)list[list.length-1]=configure(list.at(-1),campaign.players||[],settings);
 refs.push(result.ref);return {campaign,refs,ref:result.ref};
}
export async function storeCreature(db,snapshot,id,category,name,patch,blob,settings=null){
 let media=null;
 if(blob){
  if(!['image/png','image/webp','image/jpeg','image/avif'].includes(blob.type)||blob.size>25*1024*1024)throw Error('Imagen no válida o superior a 25 MB');
  const bm=await createImageBitmap(blob);bm.close();
  const key=crypto.randomUUID();media={id:key,index:{id:key,name:name.slice(0,150),type:blob.type,path:'media/'+key},blob,sha256:await hashBlob(blob)};
 }
 const {campaign,refs,ref}=planCreature(snapshot.profile,id,category,name,patch,media?.id,settings);
 await appendGenerated(db,id,snapshot.revision,campaign,refs,'manualFicha',media);return ref;
}
