export function imageBounds(image){
 const r=image.getBoundingClientRect();
 const scale=Math.min(r.width/image.naturalWidth,r.height/image.naturalHeight);
 const width=image.naturalWidth*scale,height=image.naturalHeight*scale;
 return {width,height,left:r.left+(r.width-width)/2,top:r.top+(r.height-height)/2};
}
export function mapPoint(bounds,x,y){
 const point={x:(x-bounds.left)/bounds.width,y:(y-bounds.top)/bounds.height};
 return point.x>=0&&point.x<=1&&point.y>=0&&point.y<=1?point:null;
}
export function mountPiece(image,button,send){
 const ring=document.createElement('button'),notice=document.createElement('div');
 ring.type='button';ring.id='pieceRing';ring.hidden=true;
 ring.setAttribute('aria-label','Mover mi ficha');ring.title='Arrastra tu ficha o pulsa para elegir destino';
 notice.id='pieceNotice';notice.hidden=true;notice.setAttribute('role','status');
 document.body.append(ring,notice);
 let piece=null,frame='',drag=null,armed=false,selected='',timer,waiting=false;
 function message(text){
  clearTimeout(timer);notice.textContent=text;notice.hidden=false;
  timer=setTimeout(()=>notice.hidden=true,3200);
 }
 function place(){
  if(!piece||image.hidden||!image.naturalWidth||drag){if(!drag)ring.hidden=true;return}
  const r=imageBounds(image),area=image.parentElement.getBoundingClientRect();
  const x=r.left+piece.x*r.width,y=r.top+piece.y*r.height;
  ring.hidden=!r.width||x<area.left||x>area.right||y<area.top||y>area.bottom;
  ring.style.left=x+'px';ring.style.top=y+'px';
  ring.style.width=ring.style.height=Math.max(36,Math.min(r.width,r.height)*.05)+'px';
 }
 function arm(value){
  armed=value;image.dataset.move=String(value);ring.dataset.active=String(value);
  button.textContent=armed?'Cancelar movimiento':piece?'Mover ficha':'Solicitar movimiento';
 }
 let pending=0,last=-Infinity;
 function preview(point){send({type:'move-preview',id:frame,playerId:piece?.playerId,point})}
 function flush(){
  clearTimeout(pending);pending=0;
  if(!drag?.moved)return;
  last=performance.now();preview(drag.point);
  pending=setTimeout(flush,2000);
 }
 function endDrag(abort){
  clearTimeout(pending);pending=0;last=-Infinity;
  if(abort&&drag?.moved)preview(null);
  drag=null;
 }
 function reset(){
  endDrag(true);
  drag=null;piece=null;waiting=false;frame='';ring.hidden=true;notice.hidden=true;
  button.hidden=true;button.disabled=false;arm(false);
 }
 function update(data){
  if(!data.canMove||data.piece&&data.piece.playerId!==selected){reset();return}
  if(data.id!==frame){
   reset();piece=data.piece||null;frame=data.id;button.hidden=false;arm(false);
  }
  place();
 }
 function submit(x,y){
  if(!frame||waiting)return;
  const point=mapPoint(imageBounds(image),x,y);
  arm(false);place();
  if(!point){if(piece)preview(null);message('Elige un punto dentro del mapa.');return}
  waiting=true;button.disabled=true;button.textContent=piece?'Moviendo…':'Solicitud enviada';
  send({type:'move',id:frame,playerId:piece?.playerId,point});
 }
 button.onclick=()=>{if(frame&&!waiting){arm(!armed);if(armed)message('Pulsa el destino en el mapa.');else notice.hidden=true}};
 image.onclick=e=>{if(armed)submit(e.clientX,e.clientY)};
 ring.onpointerdown=e=>{
  if(e.button!==0||waiting||!piece||drag)return;
  e.preventDefault();ring.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
 };
 ring.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
  drag.moved=true;
  drag.point=mapPoint(imageBounds(image),e.clientX,e.clientY);
  clearTimeout(pending);
  const wait=40-(performance.now()-last);
  if(wait<=0)flush();else pending=setTimeout(flush,wait);
  ring.dataset.active='true';
  ring.style.left=e.clientX+'px';ring.style.top=e.clientY+'px';
 };
 ring.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const moved=drag.moved;endDrag(false);
  if(moved)submit(e.clientX,e.clientY);else button.click();
 };
 ring.onclick=e=>{if(e.detail===0)button.click()};
 function cancel(){endDrag(true);arm(false);notice.hidden=true;place()}
 ring.onlostpointercapture=ring.onpointercancel=()=>{if(drag)cancel()};
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&(armed||drag))cancel()});
 image.addEventListener('load',place);
 image.parentElement.addEventListener('scroll',place,{passive:true});
 new ResizeObserver(place).observe(image);
 window.addEventListener('resize',place);
 return {reset,update,select(id){if(id!==selected){reset();selected=id}},
  error(data){if(data.id===frame){waiting=false;button.disabled=false;arm(false);place();message(data.message)}}};
}
