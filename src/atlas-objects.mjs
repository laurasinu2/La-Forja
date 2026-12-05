/* Legacy Atlas overlay format: normalized endpoints and explicit visibility. */
export const OBJECT_TYPES=Object.freeze({text:'Texto',line:'Línea',arrow:'Flecha',rect:'Rectángulo',circle:'Elipse'});
const check=(v,m)=>{if(!v)throw Error(m);};
const point=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<=1&&y>=0&&y<=1;
export function validObject(o){
 return !!o&&typeof o.id==='string'&&!!o.id&&Object.hasOwn(OBJECT_TYPES,o.kind)&&point(o.x1,o.y1)&&point(o.x2,o.y2)&&typeof o.text==='string'&&o.text.length<=500&&(o.kind!=='text'||!!o.text.trim())&&(o.kind==='text'||Math.hypot(o.x2-o.x1,o.y2-o.y1)>=.008)&&(!(o.kind==='rect'||o.kind==='circle')||(o.x1!==o.x2&&o.y1!==o.y2));
}
export function planObjects(campaign,sceneId,op){
 const c=structuredClone(campaign),s=c.atlas?.scenes?.find(s=>s.id===sceneId);check(s,'Unknown scene');
 s.objects??=[];check(Array.isArray(s.objects),'Invalid scene objects');
 const old=s.objects.find(o=>o.id===op.id);
 if(op.action==='add'){
  const o=op.object;check(validObject(o)&&!s.objects.some(x=>x.id===o.id)&&s.objects.length<2000,'Objeto inválido o límite alcanzado');
  s.objects.push({id:o.id,kind:o.kind,x1:o.x1,y1:o.y1,x2:o.x2,y2:o.y2,text:o.text,visibleToPlayers:false});
 }else if(op.action==='visibility'){
  check(old&&typeof op.value==='boolean','Invalid object visibility');old.visibleToPlayers=op.value;
 }else if(op.action==='text'){
  check(old&&old.kind==='text'&&typeof op.value==='string'&&op.value.trim()&&op.value.length<=500,'Invalid text');old.text=op.value;
 }else if(op.action==='remove'){
  check(old,'Unknown object');s.objects=s.objects.filter(o=>o.id!==op.id);
 }else throw Error('Unknown object operation');
 return c;
}
export function drawableObjects(scene,publicOnly=false){
 return (Array.isArray(scene?.objects)?scene.objects:[]).filter(o=>validObject(o)&&(!publicOnly||o.visibleToPlayers===true));
}
export function drawObjects(ctx,scene,w,h,publicOnly=false){
 const scale=Math.max(1,Math.min(w,h)/400);
 ctx.save();ctx.lineWidth=2*scale;ctx.lineCap='round';ctx.lineJoin='round';
 for(const o of drawableObjects(scene,publicOnly)){
  const x=o.x1*w,y=o.y1*h,x2=o.x2*w,y2=o.y2*h;
  ctx.strokeStyle=o.visibleToPlayers===true?'#f1d18c':'#f29a79';ctx.fillStyle=ctx.strokeStyle;
  ctx.beginPath();
  if(o.kind==='text'){ctx.font='bold '+Math.max(12,14*scale)+'px sans-serif';ctx.textBaseline='middle';ctx.lineWidth=4*scale;ctx.strokeStyle='#151515';ctx.strokeText(o.text,x,y);ctx.fillText(o.text,x,y);ctx.lineWidth=2*scale;continue;}
  if(o.kind==='rect')ctx.rect(Math.min(x,x2),Math.min(y,y2),Math.abs(x2-x),Math.abs(y2-y));
  else if(o.kind==='circle')ctx.ellipse((x+x2)/2,(y+y2)/2,Math.abs(x2-x)/2,Math.abs(y2-y)/2,0,0,Math.PI*2);
  else {ctx.moveTo(x,y);ctx.lineTo(x2,y2);}
  ctx.stroke();
  if(o.kind==='arrow'){const a=Math.atan2(y2-y,x2-x),r=9*scale;ctx.beginPath();ctx.moveTo(x2,y2);ctx.lineTo(x2-r*Math.cos(a-.5),y2-r*Math.sin(a-.5));ctx.lineTo(x2-r*Math.cos(a+.5),y2-r*Math.sin(a+.5));ctx.closePath();ctx.fill();}
 }
 ctx.restore();
}
