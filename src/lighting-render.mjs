import {ambient,resolvedLights,blockingWalls,lightPolygon,lightPosition} from './lighting.mjs';
function shape(ctx,polygon){ctx.beginPath();for(const [i,p] of polygon.entries())i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);ctx.closePath();}
function gradient(ctx,x,y,r,alpha){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(0,0,0,'+alpha+')');g.addColorStop(.65,'rgba(0,0,0,'+alpha*.8+')');g.addColorStop(1,'rgba(0,0,0,0)');return g;}
export function fogMask(scene,w,h){
 const mask=document.createElement('canvas');mask.width=w;mask.height=h;const m=mask.getContext('2d');
 m.fillStyle='#000';if(scene.fogBase!=='revealed')m.fillRect(0,0,w,h);
 for(const z of scene.fogZones||[]){if(z.revealed)m.globalCompositeOperation='destination-out';else m.globalCompositeOperation='source-over';m.fillRect(z.x*w,z.y*h,z.width*w,z.height*h);}
 for(const s of scene.fogStrokes||[]){m.globalCompositeOperation=s.mode==='reveal'?'destination-out':'source-over';m.beginPath();m.arc(s.x*w,s.y*h,Math.max(0,s.radius*Math.min(w,h)),0,Math.PI*2);m.fill();}
 return mask;
}
export function renderLighting(canvas,c,scene,doc,preview=false,time=0,observerId=null,size=null,showGuides=!preview){
 const rect=size||canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
 const scale=Math.min(1,1400/Math.max(rect.width,rect.height)),w=Math.max(1,Math.round(rect.width*scale)),h=Math.max(1,Math.round(rect.height*scale));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);
 const {darkness}=ambient(c,doc),walls=blockingWalls(doc),lights=resolvedLights(c,scene,doc);
 ctx.fillStyle='rgba(0,0,0,'+(preview?darkness:darkness*(Number.isFinite(doc.dmDarkness)?Math.min(1,Math.max(0,doc.dmDarkness)):.45))+')';ctx.fillRect(0,0,w,h);
 function reveal(source,radius,strength,polygon=null){
  const r=radius*Math.min(w,h),x=source.x*w,y=source.y*h;
  ctx.save();shape(ctx,polygon||lightPolygon(source,walls,w,h,r));ctx.clip();ctx.globalCompositeOperation='destination-out';ctx.fillStyle=gradient(ctx,x,y,r,strength);ctx.fillRect(x-r,y-r,2*r,2*r);ctx.restore();
 }
 const polygons=new Map();for(const l of lights){const polygon=lightPolygon(l,walls,w,h,l.radius*Math.min(w,h));polygons.set(l.id,polygon);reveal(l,l.radius,l.intensity*(l.flicker? .92+.08*Math.sin(time/140+l.x*20):1),polygon);}
 if(doc.enabled&&preview&&observerId){
  const v=doc.darkvision.find(v=>v.tokenId===observerId),t=c.forjaAtlas?.tokens?.find(t=>t.id===observerId&&t.sceneId===scene.id);
  if(v&&t&&Number.isFinite(v.radius)&&v.radius>0)reveal(t,v.radius,.8);
 }
 for(const l of lights){
  const r=l.radius*Math.min(w,h),x=l.x*w,y=l.y*h;
  ctx.save();shape(ctx,polygons.get(l.id));ctx.clip();
  const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,l.color+'38');g.addColorStop(1,l.color+'00');ctx.globalAlpha=l.intensity;ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);ctx.restore();
 }
 // Restrict the selected observer's preview to line of sight. Without an observer,
 // this remains a shared illumination overview, not an authorized player view.
 if(preview&&observerId){
  const t=c.forjaAtlas?.tokens?.find(t=>t.id===observerId&&t.sceneId===scene.id);
  if(t){const mask=document.createElement('canvas');mask.width=w;mask.height=h;const m=mask.getContext('2d');m.fillStyle='#000';m.fillRect(0,0,w,h);m.globalCompositeOperation='destination-out';shape(m,lightPolygon(t,walls,w,h,Math.hypot(w,h)*2));m.fill();ctx.drawImage(mask,0,0);}
 }
 // Legacy fog sits above light; never reveals old covered areas.
 if(preview&&doc.applyFog)ctx.drawImage(fogMask(scene,w,h),0,0);
 if(showGuides&&!preview){
  ctx.lineWidth=2;for(const wall of doc.walls){ctx.strokeStyle=wall.kind==='window'?'#76cbe7':wall.open?'#7ed39c':'#d99a70';ctx.setLineDash(wall.open||wall.kind==='window'?[5,4]:[]);ctx.beginPath();ctx.moveTo(wall.a.x*w,wall.a.y*h);ctx.lineTo(wall.b.x*w,wall.b.y*h);ctx.stroke();}ctx.setLineDash([]);
  for(const l of doc.lights){const p=lightPosition(c,scene,l);if(!p)continue;ctx.beginPath();ctx.arc(p.x*w,p.y*h,4,0,Math.PI*2);ctx.fillStyle=l.color;ctx.fill();ctx.strokeStyle='#fff';ctx.stroke();}
 }
}
