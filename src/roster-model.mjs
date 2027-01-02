import {attachScale,rescale} from './level-rewards.mjs';

export const attributes={str:'FUE',dex:'DES',con:'CON',int:'INT',wis:'SAB',cha:'CAR'};
export function newCharacter(input,id,imageId='',now=new Date().toISOString()){
 const text=(key,max,required=false)=>{
  const raw=input[key]??'';
  if(typeof raw!=='string'||raw.length>max||required&&!raw.trim())throw Error('Revisa los campos obligatorios.');
  return raw.trim();
 };
 const num=(key,min,max)=>{
  const n=input[key];
  if(!Number.isInteger(n)||n<min||n>max)throw Error('Revisa los valores de la ficha.');
  return n;
 };
 const stats={level:num('level',1,20),maxhp:num('maxhp',1,1000000),ac:num('ac',0,100),speed:num('speed',0,1000)};
 stats.hp=stats.maxhp;
 for(const k of Object.keys(attributes))stats[k]=num(k,1,30);
 stats.initiative=Math.floor((stats.dex-10)/2);
 const attack={name:text('attack',80,true),hitBonus:num('hit',-100,100),damageDice:text('dice',10,true),damageBonus:num('bonus',-100,100)};
 if(!/^[1-9]\d?d(?:4|6|8|10|12|20|100)$/.test(attack.damageDice))throw Error('Usa dados como 1d8 o 2d6.');
 const characterName=text('characterName',70,true);
 return {id,characterName,name:text('name',60)||characterName,role:text('role',60),imageId,imageFit:'cover',imageFocusX:50,imageFocusY:50,
  description:text('description',400),equipment:text('equipment',250),objective:text('objective',250,true),stats,attack,active:true,notes:'',createdAt:now,updatedAt:now};
}
export function addPiece(doc,scene,player,id){
 if(doc.tokens.some(t=>t.playerId===player.id))return;
 if(doc.tokens.length>=1000)throw Error('El Atlas está lleno.');
 const taken=[...doc.tokens.filter(t=>t.sceneId===scene.id),...(scene.markers||[])];
 const origin=taken.find(t=>t.playerId&&t.x>.15&&t.x<.85&&t.y>.15&&t.y<.85)||{x:.5,y:.5};
 let best,space=-1;
 for(let i=0;i<320;i++){
  const r=.055*Math.sqrt(i),x=origin.x+Math.cos(i*2.4)*r,y=origin.y+Math.sin(i*2.4)*r;
  if(x<.04||y<.04||x>.96||y>.96)continue;
  const distance=taken.reduce((d,t)=>Number.isFinite(t.x)&&Number.isFinite(t.y)?Math.min(d,Math.hypot(x-t.x,y-t.y)):d,1);
  if(distance>space){best={x,y};space=distance}
  if(space>=.052)break;
 }
 doc.tokens.push({id,sceneId:scene.id,...best,tokenType:'player',playerId:player.id,name:player.characterName||player.name,
  followScenes:true,color:'#58bdae',visibility:'visible'});
}
export function detachPieces(c,id){
 const ids=new Set(c.forjaAtlas?.tokens?.filter(t=>t.playerId===id).map(t=>t.id));
 if(!ids.size)return;
 c.forjaAtlas.tokens=c.forjaAtlas.tokens.filter(t=>!ids.has(t.id));
 for(const scene of c.atlas?.scenes||[]){
  const lights=scene.forjaLighting;
  if(lights)for(const key of ['lights','darkvision'])if(lights[key])lights[key]=lights[key].filter(l=>!ids.has(l.tokenId));
  if(scene.forjaAnimations)scene.forjaAnimations=scene.forjaAnimations.filter(a=>{
   if(!a.targets?.some(t=>t.kind==='token'&&ids.has(t.id)))return true;
   a.targets=a.targets.filter(t=>t.kind!=='token'||!ids.has(t.id));return a.targets.length;
  });
 }
}
export function adjustRecord(kind,value,party,previous){
 const variant=kind==='markers'&&value.worldCreatureOverrides?.temporary;
 if(!variant&&!['entries','creatures','characters','markerSheets'].includes(kind))return value;
 let item=variant?value.worldCreatureOverrides:value;
 if(item.forjaScale?.enabled===false)return value;
 if(item.forjaScale?.playerId&&!party.some(p=>p.id===item.forjaScale.playerId)){
  item=structuredClone(item);item.forjaScale.playerId='';
 }
 if(!item.forjaScale&&!item.oracleEncounter&&(variant||kind==='creatures'||kind==='characters')&&Number(item.stats?.maxhp||item.stats?.maxHp||item.stats?.hp)>0){
  item=structuredClone(item);
  item.stats.maxhp=Number(item.stats.maxhp||item.stats.maxHp||item.stats.hp);
  attachScale(item,previous,{difficulty:item.difficultyKey||'moderate'});
 }
 const next=rescale(item,party,previous);
 return variant?{...value,worldCreatureOverrides:next}:next;
}

export function rosterChanged(campaignId,revision){
 const detail={campaignId,revision};
 window.dispatchEvent(new CustomEvent('forja-roster-change',{detail}));
 if(typeof BroadcastChannel==='function'){
  const channel=new BroadcastChannel('forja-roster');channel.postMessage(detail);channel.close();
 }
}
