export const icons=['torch','fire','lantern','magic'];
export function lightIcon(light){
 if(icons.includes(light?.iconType))return light.iconType;
 const name=String(light?.name||'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
 if(/hoguera|fogata|campfire|brasero/.test(name))return 'fire';
 if(/farol|linterna|lampara/.test(name))return 'lantern';
 if(/gema|fria|magia|magica|cristal/.test(name))return 'magic';
 if(/antorcha/.test(name))return 'torch';
 const rgb=parseInt(light?.color?.slice(1),16);
 return (rgb&255)>(rgb>>16)?'magic':'torch';
}
export function publicLights(lights,tokens,revealed){
 const ids=new Set(tokens.map(t=>t.id));
 return lights.filter(l=>l.intensity>0&&(!l.tokenId||ids.has(l.tokenId))&&revealed(l));
}
let sheet;
export function loadIcons(){
 if(!sheet){
  const img=new Image();
  img.src=new URL('../assets/creature-lights-wilds.webp',import.meta.url).href;
  sheet=img.decode().then(()=>img,()=>{sheet=null;return null});
 }
 return sheet;
}
export function drawLightIcon(ctx,img,l,x,y,r){
 ctx.save();if(l.when==="night")ctx.globalAlpha=l.nightFade??1;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
 ctx.fillStyle=l.color;ctx.fill();ctx.strokeStyle='#ffedbd';ctx.lineWidth=1.5;ctx.stroke();
 if(img){
  const w=img.naturalWidth/4,h=img.naturalHeight/4;
  ctx.clip();ctx.drawImage(img,icons.indexOf(lightIcon(l))*w+4,4,w-8,h-8,x-r,y-r,2*r,2*r);
 }
 ctx.restore();
}
