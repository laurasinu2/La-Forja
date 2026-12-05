/* Local projection: explicit publication, never serialize a campaign. */
import {validPosition} from './atlas-model.mjs';
import {clockForCampaign,clockDate} from './campaign-clock.mjs';
export function publicTokens(c,sceneId,allowed){
 const ids=new Set(allowed);
 return (c.forjaAtlas?.tokens||[]).filter(t=>t.sceneId===sceneId&&ids.has(t.id)&&validPosition(t)).map(t=>({id:t.id,name:String(t.name).slice(0,100),x:t.x,y:t.y,color:/^#[0-9a-f]{6}$/i.test(t.color)?t.color:'#668e82'}));
}
export function publicHeader(c,showTime){
 if(!showTime)return '';
 const d=clockDate(clockForCampaign(c));return 'Día '+d.day+' · '+String(d.hour).padStart(2,'0')+':'+String(d.minute).padStart(2,'0');
}
export function movementRequest(c,sceneId,tokenId,point,frameId,expectedFrame){
 if(!tokenId||frameId!==expectedFrame||!validPosition(point))throw Error('Solicitud caducada o inválida');
 const t=c.forjaAtlas?.tokens?.find(t=>t.id===tokenId&&t.sceneId===sceneId);
 if(!t)throw Error('Ficha no autorizada');
 return {type:'token',token:{...t,x:point.x,y:point.y}};
}
export function visiblePixel(alpha,fogAlpha){return Number.isFinite(alpha)&&alpha<=166&&fogAlpha===0;}

export function redactPixels(data,light,fog){
 if(data.length!==light.length||data.length!==fog.length||data.length%4!==0)throw Error('Invalid projection mask');
 for(let i=0;i<data.length;i+=4){if(!visiblePixel(light[i+3],fog[i+3])){data[i]=0;data[i+1]=0;data[i+2]=0;}data[i+3]=255;}
 return data;
}
