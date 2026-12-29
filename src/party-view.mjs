// Coordinates are map fractions. The camera never writes back to the tokens.
export function partyFrame(points,w,h,baseW,baseH,zoom){
 if(!points.length||Math.min(w,h,baseW,baseH)<=0)return null;
 const x=points.map(p=>p.x),y=points.map(p=>p.y);
 const l=Math.min(...x),r=Math.max(...x),t=Math.min(...y),b=Math.max(...y);
 const limit=(size,span)=>span>0?(size-72)/span:Infinity;
 return {center:{x:(l+r)/2,y:(t+b)/2},zoom:Math.min(zoom,Math.max(1,Math.min(limit(w,(r-l)*baseW),limit(h,(b-t)*baseH))))};
}

export function outsideParty(points,map,view){
 return points.flatMap(p=>{
  const x=map.left+p.x*map.width-view.left,y=map.top+p.y*map.height-view.top;
  const dx=x<0?-1:x>view.width?1:0,dy=y<0?-1:y>view.height?1:0;
  return dx||dy?[{...p,dx,dy,arrow:'↖↑↗←·→↙↓↘'[(dy+1)*3+dx+1]}]:[];
 });
}
