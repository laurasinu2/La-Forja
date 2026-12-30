import {projectionPortraitId} from './atlas-portraits.mjs?v=portrait-1';
/* Local projection: explicit publication, never serialize a campaign. */
import {validPosition,tokenIsPublic} from './atlas-model.mjs?v=light-visibility-1';
import {allowedByCycle} from './world-cycle.mjs';
import {routePoints} from './daily-routes.mjs';
import {markerHours} from './marker-hours.mjs';
import {appearanceMarkers} from './agenda.mjs?v=light-visibility-1';
import {markerRequirements} from './session-model.mjs';
import {clockForCampaign,clockDate} from './campaign-clock.mjs';
export function publicTokens(c,sceneId,allowed,portraits=false){
 const ids=new Set(allowed??(c.forjaAtlas?.tokens||[]).filter(tokenIsPublic).map(t=>t.id));
 return (c.forjaAtlas?.tokens||[]).filter(t=>t.sceneId===sceneId&&tokenIsPublic(t)&&ids.has(t.id)&&validPosition(t)).map(t=>({id:t.id,name:String(t.name).slice(0,100),x:t.x,y:t.y,color:/^#[0-9a-f]{6}$/i.test(t.color)?t.color:'#668e82',...(t.visibility==='lit'?{visibility:'lit'}:{}),...(portraits?{portraitId:projectionPortraitId(c,{token:t})}:{})}));
}
// A drag preview changes only the coordinates of an explicitly public token.
 // No private positions or mutable campaign data are sent to the player window.
export function projectionTokenPreview(c,sceneId,draft,allowed){
 if(!draft||!validPosition(draft.position))return c;
 const tokens=c.forjaAtlas?.tokens||[],token=tokens.find(t=>t.id===draft.id&&t.sceneId===sceneId);
 if(!token||!tokenIsPublic(token)||(Array.isArray(allowed)&&!allowed.includes(token.id)))return c;
 const {x,y}=draft.position;if(token.x===x&&token.y===y)return c;
 return {...c,forjaAtlas:{...c.forjaAtlas,tokens:tokens.map(t=>t===token?{...t,x,y}:t)}};
}
export function publicHeader(c,showTime){
 if(!showTime)return '';
 const d=clockDate(clockForCampaign(c));return 'Día '+d.day+' · '+String(d.hour).padStart(2,'0')+':'+String(d.minute).padStart(2,'0');
}
export function movementRequest(c,sceneId,tokenId,point,frameId,expectedFrame){
 if(!tokenId||frameId!==expectedFrame||!validPosition(point))throw Error('Solicitud caducada o inválida');
 const t=c.forjaAtlas?.tokens?.find(t=>t.id===tokenId&&t.sceneId===sceneId);
 if(!t||!tokenIsPublic(t))throw Error('Ficha no autorizada');
 return {type:'token',token:{...t,x:point.x,y:point.y}};
}
export function visiblePixel(alpha,fogAlpha){return Number.isFinite(alpha)&&alpha<=166&&fogAlpha===0;}
// Conditional markers are visible only where the actual light mask is brighter than ambient.
export function markerVisiblePixel(marker,alpha,fogAlpha,ambientDarkness){
 if(!visiblePixel(alpha,fogAlpha))return false;
 return marker?.visibility!=='lit'||ambientDarkness<=.4||alpha<=Math.round(ambientDarkness*255)-2;
}

export function redactPixels(data,light,fog,smooth=false){
 if(data.length!==light.length||data.length!==fog.length||data.length%4!==0)throw Error('Invalid projection mask');
 for(let i=0;i<data.length;i+=4){if(!visiblePixel(light[i+3],fog[i+3])){data[i]=0;data[i+1]=0;data[i+2]=0;}else if(smooth&&light[i+3]>120){const t=Math.min(1,(light[i+3]-120)/46),factor=1-t*t*(3-2*t);for(let n=0;n<3;n++)data[i+n]=Math.round(data[i+n]*factor);}data[i+3]=255;}
 return data;
}

/* Only explicit portraits/illustrations of the current campaign.
   Never offer a scene's background as an unmasked presentation. */
export function presentationChoices(profile,campaignId){
 const c=profile?.campaigns?.find(c=>c.id===campaignId);if(!c)return [];
 const maps=new Set((profile.campaigns||[]).flatMap(x=>(x.atlas?.scenes||[]).map(s=>s.imageId))),out=[];
 function add(kind,list,owner=''){
  for(const item of list||[])if(typeof item.imageId==='string'&&item.imageId&&!maps.has(item.imageId)&&typeof item.id==='string'&&item.id){
   out.push({key:JSON.stringify([kind,owner,item.id]),imageId:item.imageId,label:String(item.name||item.characterName||item.id).slice(0,160)});
  }
 }
 add('entries',c.entries);add('players',c.players);add('characters',c.world?.characters);add('creatures',c.world?.creatures);add('organisations',c.world?.organisations);add('markerSheets',c.atlas?.markerSheets);
 for(const o of c.world?.organisations||[])add('organisation.objects',o.objects,o.id);
 return out.sort((a,b)=>a.label.localeCompare(b.label,'es')||a.key.localeCompare(b.key));
}

/* Explicit catalogue publication: no other fields from the private record. */
export function merchantPresentation(c,key){
 let ref;try{ref=JSON.parse(key);}catch{return null;}
 if(!Array.isArray(ref)||ref.length!==3)return null;
 const [kind,owner,id]=ref;
 const rows=kind==='entries'?c?.entries:kind==='markerSheets'?c?.atlas?.markerSheets:kind==='characters'?c?.world?.characters:kind==='creatures'?c?.world?.creatures:kind==='organisations'?c?.world?.organisations:null;
 if(owner||!Array.isArray(rows))return null;
 const item=rows.find(x=>x.id===id);if(!Array.isArray(item?.vendorItems)||!item.vendorItems.length)return null;
 return {title:String(item.name||item.title||'Comercio').slice(0,160),items:item.vendorItems.filter(x=>x&&typeof x==='object').slice(0,500).map(x=>({name:String(x.name||'Artículo').slice(0,200),amount:Number.isFinite(Number(x.priceAmount))?Number(x.priceAmount):0,currency:String(x.currency||'gp').slice(0,12),description:typeof x.description==='string'?x.description.slice(0,3000):''}))};
}

/* Static and animated scene markers: use the DM's saved visibility and requirements. */
export function publicMarkers(c,scene,portraits=false,routeTime){
 const dynamic=scene&&c.forjaEntities?.appearances?appearanceMarkers(c,c.forjaEntities.appearances,scene.id).filter(m=>m.appearanceActive):[];
 const rules=scene?markerHours(c,scene.id):new Map();
 return [...(scene?routePoints(c,scene,false,routeTime):[]).filter(m=>rules.get(m.id)?.active!==false),...dynamic].filter(m=>m&&allowedByCycle(c,scene,m)&&validPosition(m)&&['visible','discovered','lit'].includes(m.visibility)&&!markerRequirements(c,m,scene.id).length).map(m=>{
  const npc=['npc','enemy','ally','merchant','appearance'].includes(m.category);
  // A creature's private name is never revealed automatically; use its public alias.
  return {x:m.x,y:m.y,icon:String(m.icon||'●').slice(0,12),name:String(m.alias||(npc?'':m.name)||'').slice(0,100),category:String(m.category||''),...(m.visibility==='lit'?{visibility:'lit'}:{}),size:Number.isFinite(m.mapSize)?Math.max(.25,Math.min(8,m.mapSize)):1,...(portraits?{portraitId:projectionPortraitId(c,m)}:{})};
 });
}
