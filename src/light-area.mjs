import {REFERENCE_DARKNESS,blockingWalls,lightPolygon,lightReach} from './lighting.mjs?v=live-drag-1';
import {renderLighting} from './lighting-render.mjs?v=light7';

// Keep the scale fixed while the radius changes. Crop only in detail mode.
export function previewFrame(width,height,w,h,point,detail){
 const scale=detail?Math.max(width/w,height/h,Math.min(width,height)/(.62*Math.min(w,h))):Math.min(width/w,height/h);
 const offset=(box,size,p)=>size<=box?(box-size)/2:Math.min(0,Math.max(box-size,box/2-p*size));
 return {x:offset(width,w*scale,point.x),y:offset(height,h*scale,point.y),width:w*scale,height:h*scale};
}
export function paintArea(canvas,mask,image,campaign,scene,doc,light,detail){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h||!image.naturalWidth)return;
 const ratio=Math.min(2,globalThis.devicePixelRatio||1);
 if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
 }
 const box=previewFrame(w,h,image.naturalWidth,image.naturalHeight,light,detail);
 // Isolate this light against the scene’s night setting, even in a daylight scene.
 const sample={...doc,enabled:true,mode:'night',nightDarkness:doc.nightDarkness??REFERENCE_DARKNESS,applyFog:false,darkvision:[],lights:[light]};
 renderLighting(mask,campaign,scene,sample,true,performance.now(),null,{width:box.width*ratio,height:box.height*ratio},false);
 const ctx=canvas.getContext('2d');
 ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
 ctx.save();ctx.translate(box.x,box.y);
 ctx.drawImage(image,0,0,box.width,box.height);
 ctx.drawImage(mask,0,0,box.width,box.height);
 ctx.beginPath();ctx.rect(0,0,box.width,box.height);ctx.clip();
 const side=Math.min(box.width,box.height),walls=blockingWalls(sample);
 ctx.shadowColor='#000';ctx.shadowBlur=3;ctx.lineWidth=1.5;
 for(const outer of [true,false]){
  const radius=(outer?lightReach(light):light.radius)*side;
  const points=lightPolygon(light,walls,box.width,box.height,radius);
  ctx.strokeStyle=outer?'#fff':light.color;ctx.setLineDash(outer?[5,4]:[]);
  ctx.beginPath();for(const p of points)ctx.lineTo(p.x,p.y);ctx.closePath();ctx.stroke();
 }
 ctx.beginPath();ctx.arc(light.x*box.width,light.y*box.height,4,0,Math.PI*2);
 ctx.fillStyle=light.color;ctx.fill();ctx.strokeStyle='#fff';ctx.stroke();ctx.restore();
}
