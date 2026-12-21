import {ambient,resolvedLights,blockingWalls,lightPolygon,lightPosition,lightFalloff,lightWeight} from './lighting.mjs?v=light6';
function shape(ctx,polygon){ctx.beginPath();for(const [i,p] of polygon.entries())i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);ctx.closePath();}
function gradient(ctx,x,y,radius,falloff,strength,color=null){
 const outer=radius*(1+falloff),g=ctx.createRadialGradient(x,y,0,x,y,outer),rgba=a=>color?color+Math.round(Math.max(0,Math.min(1,a))*255).toString(16).padStart(2,'0'):'rgba(0,0,0,'+a+')';
 g.addColorStop(0,rgba(strength));g.addColorStop(radius/outer,rgba(strength));
 for(let step=1;step<=12;step++){const d=radius*(1+falloff*step/12);g.addColorStop(step===12?1:Math.min(1,d/outer),rgba(strength*lightWeight(d,radius,falloff)));}
 return g;
}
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
 const opacity=preview?darkness:darkness*(Number.isFinite(doc.dmDarkness)?Math.min(1,Math.max(0,doc.dmDarkness)):.45);
 ctx.fillStyle='rgba(0,0,0,'+opacity+')';ctx.fillRect(0,0,w,h);
 function reveal(source,radius,strength,falloff=.35,color=null){
  const r=radius*Math.min(w,h),outer=r*(1+falloff),x=source.x*w,y=source.y*h;
  if(r<=0||strength<=0)return;
  ctx.save();shape(ctx,lightPolygon(source,walls,w,h,outer));ctx.clip();
  ctx.globalCompositeOperation='destination-out';ctx.fillStyle=gradient(ctx,x,y,r,falloff,strength);ctx.fillRect(x-outer,y-outer,2*outer,2*outer);
  // Tint is bounded by the darkness just removed, so it cannot make a pixel
  // darker than the ambient (including overlapping lights or an entirely bright day).
  if(color&&opacity>0){ctx.globalCompositeOperation='source-over';ctx.fillStyle=gradient(ctx,x,y,r,falloff,opacity*strength*.12,color);ctx.fillRect(x-outer,y-outer,2*outer,2*outer);}
  ctx.restore();
 }
 for(const l of lights)reveal(l,l.radius,l.intensity*(l.flicker ? .92+.08*Math.sin(time/140+l.x*20) : 1),lightFalloff(l),l.color);
 if(doc.enabled&&preview&&observerId){
  const v=doc.darkvision.find(v=>v.tokenId===observerId),t=c.forjaAtlas?.tokens?.find(t=>t.id===observerId&&t.sceneId===scene.id);
  if(v&&t&&Number.isFinite(v.radius)&&v.radius>0)reveal(t,v.radius,.8);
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
