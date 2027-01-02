// Quarter-circle DM menu. Positions are screen pixels, independent of atlas zoom.
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function geometry(x,y,width,height,count){
 const sx=x>width/2?-1:1,sy=y>height/2?-1:1;
 const room=Math.min(Math.max(x,width-x),Math.max(y,height-y));
 // Use the full quadrant except when a button would cross the viewport edge.
 const tight=Math.min(x,y,width-x,height-y)<18;
 const edge=tight ? .18 : .015;
 const base=(count>=6?108:count===5?86:68)+(tight?22:0);
 const extent=Math.max(base+40,tight?154:128);
 const scale=Math.min(1,room/(extent+20)),outer=extent*scale,inner=base*scale;
 const size=30*scale;
 function point(radius,i,total,around=Math.PI/4){
  const range=Math.PI/2-2*edge;
  const step=Math.min(range/Math.max(1,total-1),radius===inner ? .6 : .33);
  const span=step*(total-1),theta=clamp(around-span/2,edge,Math.PI/2-edge-span)+step*i;
  return {x:x+sx*radius*Math.cos(theta),y:y+sy*radius*Math.sin(theta),theta};
 }
 const repRadius=outer;
 return {inner,outer,repRadius,point,size,
  inside(px,py,radius=outer){const dx=(px-x)*sx,dy=(py-y)*sy;
   return dx>=-30&&dy>=-30&&Math.hypot(dx,dy)<=radius+24;
  }};
}

// Try adjacent sides first, then move just far enough to clear other controls.
export function floatingBox(anchor,w,h,width,height,avoid,gap=6){
 const cx=(anchor.left+anchor.right)/2,cy=(anchor.top+anchor.bottom)/2;
 let best,score=Infinity;
 for(const extra of [0,12,28,48,76,108,144]){
  const d=gap+extra;
  for(const shift of [0,-.45,.45]){
   const x=cx-w/2+w*shift,y=cy-h/2+h*shift;
   for(const [a,b] of [[anchor.right+d,y],[anchor.left-d-w,y],[x,anchor.top-d-h],[x,anchor.bottom+d]]){
    const left=clamp(a,5,width-w-5),top=clamp(b,5,height-h-5);
    const box={left,top,right:left+w,bottom:top+h};
    const overlap=r=>Math.max(0,Math.min(box.right,r.right+3)-Math.max(left,r.left-3))*
     Math.max(0,Math.min(box.bottom,r.bottom+3)-Math.max(top,r.top-3));
    if(overlap(anchor))continue;
    const cost=extra+Math.abs(shift)*10+Math.abs(left-a)+Math.abs(top-b)+
     avoid.reduce((sum,r)=>sum+overlap(r)*(r.soft?1:100),0);
    if(cost<score){score=cost;best=box}
    if(!score)return best;
   }
  }
 }
 return best||{left:5,top:5,right:w+5,bottom:h+5};
}
const tips={
 marker:'Visibilidad y opciones del marcador',reputation:'Cambiar reputación',bag:'Abrir opciones de mochila',
 sheet:'Ver opciones de ficha',light:'Gestionar iluminación',time:'Horarios y recorridos',
 'Solo DM':'Ocultar a los jugadores',Visible:'Mostrar a los jugadores','Con luz':'Mostrar solo si recibe luz',
 Monedas:'Editar monedas',Pertenencias:'Ver pertenencias',Tesoro:'Consultar recompensas'
};
const paths={
 marker:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 reputation:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5ZM8 11l3 3 5-6',
 bag:'M9 6V4a3 2 0 0 1 6 0v2M5 21h14q2 0 2-3l-1-8q-1-5-8-5t-8 5L3 18q0 3 2 3ZM7 21v-7q0-2 2-2h6q2 0 2 2v7M8 15h8M9 8v1m6-1v1',
 sheet:'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15M5 9h4m-4 4h4m6-4h4m-4 4h4',
 light:'M9 18c0-5-4-5-4-10a7 7 0 0 1 14 0c0 5-4 5-4 10ZM10 21h4m-2-4v-6m-2-2 2 2 2-2',
 time:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 coins:'M13 14a5 5 0 1 1-10 0 5 5 0 1 1 10 0M10 8a6 6 0 1 1 5 7m-1-9h3v4h-3z',
 eye:'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 hidden:'M3 3l18 18M9 6q7-2 13 6l-3 3M5 8l-3 4q6 8 13 6',
 move:'M2 12h20m-3-3 3 3-3 3M5 9l-3 3 3 3m7-13v20m-3-3 3 3 3-3M9 5l3-3 3 3',
 edit:'M4 16 17 3l4 4L8 20l-5 1ZM14 6l4 4',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1'
};
function icon(b,key){
 if(!paths[key]){b.textContent=key;return}
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 p.setAttribute('d',paths[key]);svg.append(p);b.append(svg);
}
export function lifeBox(x,y,r,w,h,width,height,avoid){
 const left=x>width/2?x+r+10:x-r-10-w,top=y-h/2;
 const box={left,top,right:left+w,bottom:top+h};
 if(left>=5&&top>=5&&box.right<=width-5&&box.bottom<=height-5&&
   !avoid.some(a=>a.left<box.right&&box.left<a.right&&a.top<box.bottom&&box.top<a.bottom))return box;
 return floatingBox({left:x-r,right:x+r,top:y-r,bottom:y+r},w,h,width,height,avoid,10);
}
export function markerWheel(menu,x,y,groups,close,life=null,reach=30){
 groups=groups.filter(g=>g.items.length);
 const g=geometry(x,y,innerWidth,innerHeight,groups.length);
 const outer=document.createElement('div'),caption=document.createElement('div'),label=document.createElement('div');
 const abort=new AbortController(),signal=abort.signal;
 menu.dispose=()=>abort.abort();
 menu.className='dm-wheel';menu.replaceChildren();
 menu.style.setProperty('--diameter',g.size+'px');
 const tip=document.createElement('span');
 tip.className='wheel-tip';tip.setAttribute('role','tooltip');tip.hidden=true;
 caption.className='wheel-caption';caption.style.width=Math.min(186,innerWidth-16)+'px';
 caption.hidden=true;menu.append(caption,tip);
 let current=null,leaveTimer,main=[],options=[],panel=null,hovered=null,radius=g.outer;
 const around=(p,r)=>({left:p.x-r,right:p.x+r,top:p.y-r,bottom:p.y+r});
 const center=around({x,y},reach);
 let healthBox=null;
 const nearby=[...document.querySelectorAll('#markers .f-marker,.combat-tip')].map(n=>n.getBoundingClientRect())
  .filter(r=>r.width&&r.height&&r.right>x-400&&r.left<x+400&&r.bottom>y-400&&r.top<y+400)
  .map(({left,right,top,bottom})=>({left,right,top,bottom,soft:true}));
 function locate(node,anchor,gap){
  const avoid=[center,...main.map(b=>b.bounds),...options.map(b=>b.bounds),...nearby];
  if(panel)avoid.push(panel);
  if(healthBox)avoid.push(healthBox);
  const box=floatingBox(anchor,node.offsetWidth,node.offsetHeight,innerWidth,innerHeight,avoid,gap);
  node.style.left=box.left+'px';node.style.top=box.top+'px';return box;
 }
 function hint(b){
  hovered=b;tip.textContent=b.help;tip.hidden=false;
  locate(tip,b.bounds,6);
 }
 function hide(b){if(hovered===b){hovered=null;tip.hidden=true}}
 function arc(host,radius,start,end){
  if(end<=start)return;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const line=document.createElementNS(svg.namespaceURI,'path');
  const at=t=>[x+Math.sign(innerWidth/2-x||1)*radius*Math.cos(t),y+Math.sign(innerHeight/2-y||1)*radius*Math.sin(t)];
  const sweep=(innerWidth/2>=x)===(innerHeight/2>=y)?1:0;
  line.setAttribute('d','M'+at(start)+' A'+radius+' '+radius+' 0 0 '+sweep+' '+at(end));
  svg.setAttribute('aria-hidden','true');svg.setAttribute('class','wheel-line');svg.append(line);host.append(svg);
 }
 function button(item,pos,primary){
  const b=document.createElement('button');b.type='button';b.className=primary?'wheel-main':'wheel-option';
  b.style.left=pos.x+'px';b.style.top=pos.y+'px';icon(b,item.icon);
  b.bounds=around(pos,g.size/2);
  b.help=primary?tips[item.icon]||item.label:tips[item.label]||item.label;
  b.onpointerleave=b.onblur=()=>hide(b);
  b.setAttribute('aria-label',item.label);b.disabled=!!item.disabled;
  if(item.active)b.setAttribute('aria-pressed','true');
  if(item.tone)b.dataset.tone=item.tone;
  return b;
 }
 function show(i,page=0){
  const group=groups[i],selected=main[i];
  current=i;main.forEach((b,k)=>b.setAttribute('aria-expanded',String(k===i)));
  hide(hovered);panel=null;options=[];radius=group.control?g.repRadius:g.outer;
  outer.replaceChildren();caption.replaceChildren(label);caption.hidden=!group.control;
  const describe=()=>{label.textContent=group.summary?.()||group.label};
  label.setAttribute('aria-live','polite');
  describe();if(group.control)caption.append(group.control);
  const items=group.items.length>7?group.items.slice(page*6,page*6+6):group.items.slice();
  if(group.items.length>7)items.push({label:'Más opciones',icon:'…',run:()=>show(i,(page+1)%Math.ceil(group.items.length/6))});
  const update=()=>{if(current!==i||signal.aborted)return;describe();for(const b of outer.children)if(b.available)b.disabled=!b.available()};
  arc(outer,radius,g.point(radius,0,items.length,selected.theta).theta,g.point(radius,items.length-1,items.length,selected.theta).theta);
  items.forEach((item,j)=>{
   const b=button(item,g.point(radius,j,items.length,selected.theta),false);
   b.available=item.available;
   b.onpointerenter=b.onfocus=()=>hint(b);options.push(b);
   b.onclick=()=>item.run(update);
   outer.append(b);
  });
  update();
  placeLife();
  if(group.control)panel=locate(caption,center,26);
 }
 arc(menu,g.inner,g.point(g.inner,0,groups.length).theta,g.point(g.inner,groups.length-1,groups.length).theta);
 main=groups.map((group,i)=>{
  const pos=g.point(g.inner,i,groups.length),b=button(group,pos,true);
  b.theta=pos.theta;b.setAttribute('aria-expanded','false');
  b.onpointerenter=e=>{if(e.pointerType==='mouse'){if(current!==i)show(i);hint(b)}};
  b.onclick=()=>{if(current!==i)show(i)};
  b.onfocus=()=>{if(current!==i)show(i);hint(b)};
  b.onkeydown=e=>{if(['Enter','ArrowRight'].includes(e.key)){e.preventDefault();show(i);outer.querySelector('button:enabled')?.focus()}};
  menu.append(b);return b;
 });
 menu.append(outer);

 document.body.append(menu);menu.focus({preventScroll:true});
 function placeLife(){
  if(!life)return;
  healthBox=lifeBox(x,y,reach,life.offsetWidth,life.offsetHeight,innerWidth,innerHeight,
   [...main.map(b=>b.bounds),...options.map(b=>b.bounds),...nearby]);
  life.style.left=healthBox.left+'px';life.style.top=healthBox.top+'px';
 }
 if(life){menu.append(life);placeLife()}
 function leave(){
  if(!leaveTimer)leaveTimer=setTimeout(()=>{if(!signal.aborted)close()},190);
 }
 document.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse')return;
  const toPanel=panel&&e.clientX>=Math.min(x,panel.left)-10&&e.clientX<=Math.max(x,panel.right)+10&&
    e.clientY>=Math.min(y,panel.top)-10&&e.clientY<=Math.max(y,panel.bottom)+10;
  const toLife=healthBox&&e.clientX>=Math.min(x,healthBox.left)-8&&e.clientX<=Math.max(x,healthBox.right)+8&&
    e.clientY>=Math.min(y,healthBox.top)-8&&e.clientY<=Math.max(y,healthBox.bottom)+8;
  if(menu.contains(e.target)||toLife||toPanel||g.inside(e.clientX,e.clientY,radius)){clearTimeout(leaveTimer);leaveTimer=null}
  else leave();
 },{signal,capture:true});
 document.documentElement.addEventListener('pointerleave',leave,{signal});
 signal.addEventListener('abort',()=>clearTimeout(leaveTimer));
}
