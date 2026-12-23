import {animationWorld} from './atlas-animations.mjs';
import {drawObjects} from './atlas-objects.mjs';
import {lightingFor} from './lighting.mjs?v=light7';
import {renderLighting,fogMask} from './lighting-render.mjs?v=light7';
import {publicTokens,publicMarkers,visiblePixel,redactPixels} from './projection-model.mjs?v=marker-visibility-1';
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
export async function makeProjection(c,scene,image,settings,time=0){
 const animated=animationWorld(c,scene);c=animated.campaign;scene=animated.scene;
 if(!image.complete||!image.naturalWidth||!image.naturalHeight)throw Error('Mapa no disponible');
 const scale=Math.min(1,1400/Math.max(image.naturalWidth,image.naturalHeight)),w=Math.max(1,Math.round(image.naturalWidth*scale)),h=Math.max(1,Math.round(image.naturalHeight*scale));
 const output=canvas(w,h),ctx=output.getContext('2d',{alpha:false});
 const overlay=canvas(w,h),lighting={...lightingFor(scene),applyFog:false};
 renderLighting(overlay,c,scene,lighting,true,time,settings.observer||null,{width:w,height:h});
 const fog=fogMask(scene,w,h),f=fog.getContext('2d').getImageData(0,0,w,h).data,l=overlay.getContext('2d').getImageData(0,0,w,h).data;
 ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);if(settings.objects===true)drawObjects(ctx,scene,w,h,true);ctx.drawImage(overlay,0,0);
 // Fail closed on any fog coverage or strong darkness. Do not send recoverable darkened pixels.
 const pixels=ctx.getImageData(0,0,w,h),data=pixels.data;
 redactPixels(data,l,f);
 ctx.putImageData(pixels,0,0);
 // Markers are composited onto the same player-safe bitmap as the map.
 if(settings.markers!==false)for(const m of publicMarkers(c,scene)){
  const x=Math.min(w-1,Math.round(m.x*w)),y=Math.min(h-1,Math.round(m.y*h)),i=(y*w+x)*4;
  if(!visiblePixel(l[i+3],f[i+3]))continue;
  const radius=Math.max(6,Math.min(w,h)*.014)*Math.min(3,Math.max(.6,m.size));
  ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fillStyle=({npc:'#725025',enemy:'#823d40',ally:'#427858',merchant:'#896731',mission:'#876629',secret:'#6f557d'})[m.category]||'#725025';ctx.fill();ctx.strokeStyle='#fff4d8';ctx.lineWidth=Math.max(1,radius*.1);ctx.stroke();
  ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=Math.max(9,radius*1.25)+'px sans-serif';ctx.fillText(m.icon,x,y,radius*1.65);ctx.textBaseline='alphabetic';
  if(settings.names&&m.name){ctx.font='bold 14px sans-serif';ctx.lineWidth=3;ctx.strokeStyle='#000';ctx.strokeText(m.name,x,y-radius-4);ctx.fillText(m.name,x,y-radius-4);}
 }
 const visibleIds=[];
 for(const t of settings.markers===false?[]:publicTokens(c,scene.id,settings.tokens)){
  const x=Math.min(w-1,Math.round(t.x*w)),y=Math.min(h-1,Math.round(t.y*h)),i=(y*w+x)*4;
  if(!visiblePixel(l[i+3],f[i+3]))continue;visibleIds.push(t.id);
  ctx.beginPath();ctx.arc(x,y,Math.max(5,Math.min(w,h)*.014),0,Math.PI*2);ctx.fillStyle=t.color;ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
  if(settings.names){ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#000';ctx.strokeText(t.name,x,y-14);ctx.fillStyle='#fff';ctx.fillText(t.name,x,y-14);}
 }
 // Reapply redaction after labels/tokens so nothing spills into a covered region.
 const final=ctx.getImageData(0,0,w,h);
 redactPixels(final.data,l,f,true);
 ctx.putImageData(final,0,0);
 const frame=await new Promise((resolve,reject)=>output.toBlob(b=>b?resolve(b):reject(Error('No se pudo componer la proyección')),'image/png'));
 return {frame,visibleIds};
}

export async function makePresentation(blob){
 if(!(blob instanceof Blob)||blob.size<1||blob.size>50*1024*1024||!['image/png','image/jpeg','image/webp','image/avif'].includes(blob.type))throw Error('Imagen de presentación no compatible');
 const bitmap=await createImageBitmap(blob);
 try{
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>100000000)throw Error('Dimensiones de imagen inválidas');
  const scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height)),w=Math.max(1,Math.round(bitmap.width*scale)),h=Math.max(1,Math.round(bitmap.height*scale));
  const output=canvas(w,h),ctx=output.getContext('2d',{alpha:false});ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);ctx.drawImage(bitmap,0,0,w,h);
  const frame=await new Promise((ok,no)=>output.toBlob(b=>b?ok(b):no(Error('No se pudo componer la imagen')),'image/png'));
  return frame;
 }finally{bitmap.close();}
}
