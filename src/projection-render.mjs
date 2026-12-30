import {clearPath} from './player-movement.mjs';
import {animationWorld} from './atlas-animations.mjs';
import {drawObjects} from './atlas-objects.mjs';
import {loadIcons,drawLightIcon,publicLights} from './light-icons.mjs';
import {lightingFor,ambient,resolvedLights} from './lighting.mjs?v=light7';
import {renderLighting,fogMask} from './lighting-render.mjs?v=light7';
import {publicTokens,publicMarkers,visiblePixel,markerVisiblePixel,redactPixels,projectionTokenPreview} from './projection-model.mjs?v=light-visibility-1';
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
export async function makeProjection(c,scene,image,settings,time=0,loadPortrait=null,dragPreview=null){
 const animated=animationWorld(c,scene);c=animated.campaign;scene=animated.scene;
 // Apply the transient position before rendering lights, fog and portraits.
 // Mobile lights and darkvision resolve the same temporary token position.
 c=projectionTokenPreview(c,scene.id,dragPreview,settings.tokens);
 if(!image.complete||!image.naturalWidth||!image.naturalHeight)throw Error('Mapa no disponible');
 const scale=Math.min(1,1400/Math.max(image.naturalWidth,image.naturalHeight)),w=Math.max(1,Math.round(image.naturalWidth*scale)),h=Math.max(1,Math.round(image.naturalHeight*scale));
 const output=canvas(w,h),ctx=output.getContext('2d',{alpha:false});
 const overlay=canvas(w,h),lighting={...lightingFor(scene),liveSeconds:settings.liveSeconds,applyFog:false};
 renderLighting(overlay,c,scene,lighting,true,time,settings.observer||null,{width:w,height:h});
 const fog=fogMask(scene,w,h),f=fog.getContext('2d').getImageData(0,0,w,h).data,l=overlay.getContext('2d').getImageData(0,0,w,h).data;
 ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);if(settings.objects===true)drawObjects(ctx,scene,w,h,true);ctx.drawImage(overlay,0,0);
 // Fail closed on any fog coverage or strong darkness. Do not send recoverable darkened pixels.
 const pixels=ctx.getImageData(0,0,w,h),data=pixels.data;
 redactPixels(data,l,f);
 ctx.putImageData(pixels,0,0);
 // Only resolve portraits after applying both publication requirements and the
 // light/fog masks. The popup receives the flattened, re-redacted bitmap only.
 const coords=m=>{const x=Math.min(w-1,Math.round(m.x*w)),y=Math.min(h-1,Math.round(m.y*h));return {x,y,i:(y*w+x)*4};};
 const {darkness}=ambient(c,lighting);
 const revealed=m=>{const {i}=coords(m);return markerVisiblePixel(m,l[i+3],f[i+3],darkness);};
 const markers=settings.markers===false?[]:publicMarkers(c,scene,settings.portraits===true,settings.routeTime).filter(revealed),tokens=settings.markers===false?[]:publicTokens(c,scene.id,settings.tokens,settings.portraits===true).filter(revealed);
 const lamps=publicLights(resolvedLights(c,scene,lighting),tokens,revealed);
 const sheet=lamps.length?await loadIcons():null;
 for(const lamp of lamps){
  if(lamp.tokenId)continue;
  const {x,y}=coords(lamp);
  drawLightIcon(ctx,sheet,lamp,x,y,Math.max(6,Math.min(w,h)*.014));
 }
 const portraits=new Map();if(settings.portraits===true&&loadPortrait){const ids=new Set([...markers,...tokens].map(m=>m.portraitId).filter(Boolean));await Promise.all([...ids].map(async id=>{try{const p=await loadPortrait(id);if(p?.canvas)portraits.set(id,p.canvas);}catch{}}));}
 function drawPortrait(marker,x,y,radius,stroke){const picture=portraits.get(marker.portraitId);if(!picture)return false;ctx.save();ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.clip();ctx.drawImage(picture,x-radius,y-radius,radius*2,radius*2);ctx.restore();ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(1.5,radius*.1);ctx.stroke();return true;}
 for(const m of markers){
  const x=Math.min(w-1,Math.round(m.x*w)),y=Math.min(h-1,Math.round(m.y*h)),i=(y*w+x)*4;
  if(!visiblePixel(l[i+3],f[i+3]))continue;
  const radius=Math.max(6,Math.min(w,h)*(portraits.has(m.portraitId) ? .021 : .014))*Math.min(3,Math.max(.6,m.size));
  ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fillStyle=({npc:'#725025',enemy:'#823d40',ally:'#427858',merchant:'#896731',mission:'#876629',secret:'#6f557d'})[m.category]||'#725025';ctx.fill();ctx.strokeStyle='#fff4d8';ctx.lineWidth=Math.max(1,radius*.1);ctx.stroke();
  const hasPortrait=drawPortrait(m,x,y,radius,'#fff4d8');ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';if(!hasPortrait){ctx.font=Math.max(9,radius*1.25)+'px sans-serif';ctx.fillText(m.icon,x,y,radius*1.65);}ctx.textBaseline='alphabetic';
  if(settings.names&&m.name){ctx.font='bold 14px sans-serif';ctx.lineWidth=3;ctx.strokeStyle='#000';ctx.strokeText(m.name,x,y-radius-4);ctx.fillText(m.name,x,y-radius-4);}
 }
 const visibleIds=[];
 for(const t of tokens){
  const x=Math.min(w-1,Math.round(t.x*w)),y=Math.min(h-1,Math.round(t.y*h)),i=(y*w+x)*4;
  if(!visiblePixel(l[i+3],f[i+3]))continue;visibleIds.push(t.id);
  const radius=Math.max(5,Math.min(w,h)*(portraits.has(t.portraitId) ? .021 : .014));ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fillStyle=t.color;ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();drawPortrait(t,x,y,radius,'#fff');
  const carried=lamps.filter(l=>l.tokenId===t.id);
  carried.forEach((lamp,i)=>{
   const a=-Math.PI/4+i*2*Math.PI/carried.length;
   drawLightIcon(ctx,sheet,lamp,x+radius*Math.cos(a),y+radius*Math.sin(a),Math.max(4,radius*.48));
  });
  if(settings.names){ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#000';ctx.strokeText(t.name,x,y-radius-4);ctx.fillStyle='#fff';ctx.fillText(t.name,x,y-radius-4);}
 }
 // Reapply redaction after labels/tokens so nothing spills into a covered region.
 const final=ctx.getImageData(0,0,w,h);
 redactPixels(final.data,l,f,true);
 ctx.putImageData(final,0,0);
 const frame=await new Promise((resolve,reject)=>output.toBlob(b=>b?resolve(b):reject(Error('No se pudo componer la proyección')),'image/png'));
 return {frame,visibleIds,canTravel:(from,to)=>clearPath(from,to,lighting,f,w,h)};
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
