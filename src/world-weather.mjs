// Local, decorative overlay. No scene data is needed by the player.
export function weatherLayer(img){
 let kind=0,frame=0,last=0;
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 canvas.setAttribute('aria-hidden','true');
 canvas.style.cssText='position:fixed;pointer-events:none;display:none;z-index:1;max-width:none';
 img.after(canvas);
 const particles=Array.from({length:220},()=>[Math.random(),Math.random(),.35+.65*Math.random()]);
 const mod=x=>x-Math.floor(x);
 function draw(t){
  if(!kind)return;
  frame=requestAnimationFrame(draw);
  if(t-last<41)return;last=t;
  const r=img.getBoundingClientRect(),outer=img.closest('#mapViewport')||img.parentElement,clip=outer.getBoundingClientRect();
  const x=Math.max(0,r.left,clip.left),y=Math.max(0,r.top,clip.top),w=Math.ceil(Math.min(innerWidth,r.right,clip.right)-x),h=Math.ceil(Math.min(innerHeight,r.bottom,clip.bottom)-y);
  if(w<=0||h<=0||img.hidden||!img.complete){canvas.style.display='none';return}
  Object.assign(canvas.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px',display:'block'});
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  ctx.clearRect(0,0,w,h);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,time=reduced?0:t/1000;
  if(kind===3){
   for(let i=0;i<8;i++){
    const a=mod(i*.32+time*.018)*w,b=mod(i*.57)*h;
    const g=ctx.createRadialGradient(a,b,0,a,b,Math.max(w,h)*.48);
    g.addColorStop(0,'#c7d7da33');g.addColorStop(1,'#c7d7da00');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
   }
   return;
  }
  ctx.fillStyle=kind===5?'#0c193444':kind===2?'#cee8ff0d':'#3760790a';ctx.fillRect(0,0,w,h);
  if(kind===5&&!reduced&&time%12<.22){ctx.fillStyle='rgba(210,230,255,'+.32*(1-time%12/.22)+')';ctx.fillRect(0,0,w,h)}
  const snow=kind===2,wind=kind===4;
  for(let i=0;i<(wind?35:kind===5?220:120);i++){
   const [u,v,s]=particles[i],a=mod(u+time*s*(wind?.38:snow?.024:.1))*w,b=mod(v+time*s*(wind?.02:snow?.09:.91))*h;
   ctx.beginPath();
   if(snow){ctx.fillStyle='#f7fbffbf';ctx.arc(a+8*Math.sin(time+u*50),b,2.4*s,0,2*Math.PI);ctx.fill()}
   else{ctx.strokeStyle=wind?'#fff5cd50':'#c3dfff72';ctx.lineWidth=s*1.35;ctx.moveTo(a,b);ctx.lineTo(a+(wind?52:4)*s,b+(wind?4:19)*s);ctx.stroke()}
  }
 }
 return value=>{
  const next=Number.isInteger(value)&&value>=1&&value<=5?value:0;
  if(kind===next)return;
  kind=next;cancelAnimationFrame(frame);canvas.style.display='none';
  if(kind)frame=requestAnimationFrame(draw);
 };
}
