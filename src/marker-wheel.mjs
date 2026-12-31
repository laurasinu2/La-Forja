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
 const labelWidth=Math.min(186,width-16);
 const left=clamp(x-labelWidth/2,8,width-labelWidth-8);
 const opposite=sy>0?y:height-y;
 const top=opposite>=102?(sy>0?y-98:y+32):sy>0?y+outer+26:y-outer-94;
 return {inner,outer,point,size,left,top:clamp(top,5,height-73),labelWidth,
  inside(px,py){const dx=(px-x)*sx,dy=(py-y)*sy;
   return dx>=-30&&dy>=-30&&Math.hypot(dx,dy)<=outer+24||
    px>=left-12&&px<=left+labelWidth+12&&py>=Math.min(y,top)-12&&py<=Math.max(y,top+68)+12;
  }};
}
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
export function markerWheel(menu,x,y,groups,close){
 groups=groups.filter(g=>g.items.length);
 const g=geometry(x,y,innerWidth,innerHeight,groups.length);
 const outer=document.createElement('div'),caption=document.createElement('div'),label=document.createElement('div');
 const abort=new AbortController(),signal=abort.signal;
 menu.dispose=()=>abort.abort();
 menu.className='dm-wheel';menu.replaceChildren();
 menu.style.setProperty('--diameter',g.size+'px');
 caption.className='wheel-caption';caption.style.cssText='left:'+g.left+'px;top:'+g.top+'px;width:'+g.labelWidth+'px';
 caption.append(label);menu.append(caption);
 let current=null,leaveTimer,main=[];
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
  b.setAttribute('aria-label',item.label);b.disabled=!!item.disabled;
  if(item.active)b.setAttribute('aria-pressed','true');
  if(item.tone)b.dataset.tone=item.tone;
  return b;
 }
 function show(i,page=0){
  const group=groups[i],selected=main[i];
  current=i;main.forEach((b,k)=>b.setAttribute('aria-expanded',String(k===i)));
  outer.replaceChildren();caption.replaceChildren(label);
  const describe=item=>{label.textContent=group.summary?group.summary():item?.label||group.label};
  label.setAttribute('aria-live','polite');
  describe();if(group.control)caption.append(group.control);
  const items=group.items.length>7?group.items.slice(page*6,page*6+6):group.items.slice();
  if(group.items.length>7)items.push({label:'Más opciones',icon:'…',run:()=>show(i,(page+1)%Math.ceil(group.items.length/6))});
  const update=()=>{if(current!==i||signal.aborted)return;describe();for(const b of outer.children)if(b.available)b.disabled=!b.available()};
  arc(outer,g.outer,g.point(g.outer,0,items.length,selected.theta).theta,g.point(g.outer,items.length-1,items.length,selected.theta).theta);
  items.forEach((item,j)=>{
   const b=button(item,g.point(g.outer,j,items.length,selected.theta),false);
   b.available=item.available;
   b.onpointerenter=b.onfocus=()=>describe(item);b.onpointerleave=()=>describe();
   b.onclick=()=>item.run(update);
   outer.append(b);
  });
  update();
 }
 arc(menu,g.inner,g.point(g.inner,0,groups.length).theta,g.point(g.inner,groups.length-1,groups.length).theta);
 main=groups.map((group,i)=>{
  const pos=g.point(g.inner,i,groups.length),b=button(group,pos,true);
  b.theta=pos.theta;b.setAttribute('aria-expanded','false');
  b.onpointerenter=e=>{if(e.pointerType==='mouse'&&current!==i)show(i)};
  b.onclick=()=>{if(current!==i)show(i)};
  b.onfocus=()=>{if(current!==i)show(i)};
  b.onkeydown=e=>{if(['Enter','ArrowRight'].includes(e.key)){e.preventDefault();show(i);outer.querySelector('button:enabled')?.focus()}};
  menu.append(b);return b;
 });
 menu.append(outer);
 label.textContent=menu.getAttribute('aria-label');
 document.body.append(menu);menu.focus({preventScroll:true});
 function leave(){
  if(!leaveTimer)leaveTimer=setTimeout(()=>{if(!signal.aborted)close()},190);
 }
 document.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse')return;
  if(menu.contains(e.target)||g.inside(e.clientX,e.clientY)){clearTimeout(leaveTimer);leaveTimer=null}
  else leave();
 },{signal,capture:true});
 document.documentElement.addEventListener('pointerleave',leave,{signal});
 signal.addEventListener('abort',()=>clearTimeout(leaveTimer));
}
