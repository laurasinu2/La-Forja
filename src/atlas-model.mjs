/* Phase 8: non-destructive Atlas operations and coordinate helpers. */
import {entityKey,entityRef} from './entities.mjs';
import {narrativeFor,validateNarrative} from './narrative-engine.mjs';
import {validateRoutine} from './agenda.mjs?v=light-visibility-1';
import {planAnimation} from './atlas-animations.mjs';
import {planLighting,lightingFor,validateLighting} from './lighting.mjs?v=light7';
const clone=v=>structuredClone(v),check=(ok,msg)=>{if(!ok)throw Error(msg);};
const find=(a,id)=>(a||[]).find(x=>x.id===id);
export function scenePath(c,id){
 const path=[],seen=new Set();let s=find(c.atlas?.scenes,id);
 while(s&&!seen.has(s.id)){seen.add(s.id);path.unshift(s);s=find(c.atlas?.scenes,s.parentSceneId);}
 return path;
}
export function sceneRequirements(c,id){
 const s=find(c.atlas?.scenes,id);if(!s)return [{id,title:'Escena no encontrada',status:'missing'}];
 const results=[],seen=new Set();let current=s;
 const overrides=c.forjaNarrative?.unlocks||[];
 while(current){
  if(seen.has(current.id)){results.push({id:current.id,title:'Ciclo de escenas',status:'invalid'});break;}seen.add(current.id);
  const forced=overrides.find(x=>entityKey(x.ref)===entityKey(entityRef(c.id,'scenes',current.id)))?.value;
  const e=find(c.history?.events,current.unlockEventId);
  if(forced===false)results.push({id:current.id,title:current.name||'Escena',status:'manual'});
  else if(forced!==true&&current.unlockEventId&&e?.status!=='occurred')results.push({id:current.unlockEventId,title:e?.title||'Suceso no encontrado',status:e?.status||'missing'});
  if(!current.parentSceneId)break;
  const parent=find(c.atlas?.scenes,current.parentSceneId);
  if(!parent){results.push({id:current.parentSceneId,title:'Escena superior no encontrada',status:'missing'});break;}current=parent;
 }
 return results;
}
export function normalPoint(rect,x,y){
 check(rect.width>0&&rect.height>0&&Number.isFinite(x)&&Number.isFinite(y),'Invalid map coordinates');
 return {x:Math.max(0,Math.min(1,(x-rect.left)/rect.width)),y:Math.max(0,Math.min(1,(y-rect.top)/rect.height))};
}
export function validPosition(p){return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;}
export function groupMarkers(markers,width,height,radius=35){
 check(width>0&&height>0&&radius>0,'Invalid map size');
 const groups=[];
 for(const m of markers){
  if(!validPosition(m))continue;
  const group=groups.find(g=>Math.hypot((g.x-m.x)*width,(g.y-m.y)*height)<=radius);
  if(group)group.items.push(m);else groups.push({x:m.x,y:m.y,items:[m]});
 }
 return groups;
}
export function atlasDocument(c){return clone(c.forjaAtlas??{version:1,tokens:[]});}
export function tokenIsPublic(t){return !!t&&['visible','discovered','lit'].includes(t.visibility);}
export function isPlayerToken(t){return !!t&&(t.tokenType==='player'||(t.tokenType===undefined&&typeof t.playerId==='string'&&t.playerId.length>0));}
export function isFollowingPlayer(t){return isPlayerToken(t)&&t.followScenes!==false;}
export function validateAtlas(c,doc){
 check(doc?.version===1&&Array.isArray(doc.tokens)&&doc.tokens.length<=1000,'Invalid Atlas document');
 const seen=new Set(),players=new Set();
 for(const t of doc.tokens){check(typeof t.id==='string'&&t.id&&!seen.has(t.id)&&typeof t.name==='string'&&t.name.trim()&&t.name.length<=100&&find(c.atlas?.scenes,t.sceneId)&&validPosition(t)&&/^#[0-9a-f]{6}$/i.test(t.color),'Invalid token');seen.add(t.id);if(t.tokenType!==undefined)check(['normal','player'].includes(t.tokenType),'Tipo de ficha móvil inválido');if(t.playerId!=null){check((t.tokenType===undefined||t.tokenType==='player')&&typeof t.playerId==='string'&&!players.has(t.playerId),'El jugador ya tiene una ficha móvil');players.add(t.playerId);}if(t.visibility!==undefined)check(['dm','visible','discovered','lit'].includes(t.visibility),'Visibilidad de ficha inválida');if(t.followScenes!==undefined)check(typeof t.followScenes==='boolean'&&(!t.followScenes||isPlayerToken(t)),'Solo las fichas de jugador pueden viajar automáticamente');}
 return clone(doc);
}
// Same persisted fog representation as the legacy Atlas.
// Interpolate in map pixels; radius is relative to the shorter side.
export function fogSegment(from,to,radius,width,height,limit=8000){
 check(validPosition(from)&&validPosition(to)&&Number.isFinite(radius)&&radius>=.005&&radius<=1&&Number.isFinite(width)&&width>0&&Number.isFinite(height)&&height>0&&Number.isInteger(limit)&&limit>=0,'Invalid fog segment');
 const distance=Math.hypot((to.x-from.x)*width,(to.y-from.y)*height);
 if(distance===0)return [];
 const spacing=radius*Math.min(width,height)*.28;
 const steps=Math.ceil(distance/spacing);
 check(steps<=limit,'Fog stroke limit reached');
 return Array.from({length:steps},(_,i)=>({x:from.x+(to.x-from.x)*(i+1)/steps,y:from.y+(to.y-from.y)*(i+1)/steps}));
}
export function planFog(campaign,sceneId,op){
 const c=clone(campaign),scene=find(c.atlas?.scenes,sceneId);check(scene,'Unknown scene');
 const strokes=scene.fogStrokes??[],zones=scene.fogZones??[];
 check(Array.isArray(strokes)&&Array.isArray(zones),'Invalid existing fog data');
 if(op.action==='stroke'||op.action==='brush'){
  const points=op.action==='stroke'?[op.position]:op.points;
  check(Array.isArray(points)&&points.length>0&&points.length<=8000&&points.every(validPosition)&&['reveal','hide'].includes(op.mode)&&Number.isFinite(op.radius)&&op.radius>=.005&&op.radius<=1,'Invalid fog brush');
  check(strokes.length+points.length<=8000,'Fog stroke limit reached; reset deliberately instead of dropping old strokes');
  scene.fogStrokes=[...strokes,...points.map(p=>({mode:op.mode,x:p.x,y:p.y,radius:op.radius}))];
 }else if(op.action==='zone'){
  check(typeof op.id==='string'&&op.id&&!zones.some(z=>z.id===op.id)&&validPosition(op.a)&&validPosition(op.b)&&op.a.x!==op.b.x&&op.a.y!==op.b.y&&zones.length<1000,'Invalid fog zone');
  check(typeof op.name==='string'&&op.name.trim()&&op.name.length<=100,'Invalid zone name');
  scene.fogZones=[...zones,{id:op.id,name:op.name,x:Math.min(op.a.x,op.b.x),y:Math.min(op.a.y,op.b.y),width:Math.abs(op.a.x-op.b.x),height:Math.abs(op.a.y-op.b.y),revealed:false}];
 }else if(op.action==='toggleZone'){
  const zone=find(zones,op.id);check(zone&&typeof op.revealed==='boolean','Unknown fog zone');zone.revealed=op.revealed;
 }else if(op.action==='removeZone'){
  check(find(zones,op.id),'Unknown fog zone');scene.fogZones=zones.filter(z=>z.id!==op.id);
 }else if(op.action==='reset'){
  check(['covered','revealed'].includes(op.base),'Invalid fog base');
  scene.fogBase=op.base;scene.fogStrokes=[];scene.fogZones=zones.map(z=>({...z,revealed:op.base==='revealed'}));
 }else if(op.action==='opacity'){
  check(Number.isFinite(op.value)&&op.value>=0&&op.value<=1,'Invalid fog opacity');scene.fogOpacity=op.value;
 }else throw Error('Unknown fog operation');
 return c;
}

// Party movement is one atomic Atlas write. It never relocates static/NPC markers.
export function planPartyTravel(campaign,sceneId,fromSceneId=null){
 const c=clone(campaign),destination=find(c.atlas?.scenes,sceneId);check(destination,'Escena de destino no disponible');
 const doc=atlasDocument(c),moving=doc.tokens.filter(t=>isFollowingPlayer(t)&&t.sceneId!==sceneId);
 const movingIds=new Set(moving.map(t=>t.id)),combat=c.forjaCombat;
 check(!combat?.active||!combat.participants.some(p=>movingIds.has(p.tokenId)),'Termina el combate antes de trasladar a los jugadores que participan en él.');
 const clamp=v=>Math.max(.04,Math.min(.96,v)),origins=new Map();
 for(const t of moving){const origin=find(c.atlas?.scenes,t.sceneId);check(origin,'Escena de origen no disponible');check(!(origin.forjaAnimations||[]).some(a=>a.targets?.some(x=>x.kind==='token'&&x.id===t.id)),'Quita el recorrido del jugador antes de trasladar al grupo.');if(!origins.has(origin.id))origins.set(origin.id,origin);}
 // Prefer a reciprocal scene portal; otherwise spawn at the center.
 // Use a compact grid of separate positions offset from that portal.
 const portal=(destination.markers||[]).find(m=>m.targetSceneId===fromSceneId&&validPosition(m))||
  (destination.markers||[]).find(m=>origins.has(m.targetSceneId)&&validPosition(m));
 const center=portal?{x:clamp(portal.x+(portal.x<.55?.075:-.075)),y:clamp(portal.y)}:{x:.5,y:.5};
 const occupied=doc.tokens.filter(t=>t.sceneId===sceneId).map(t=>({x:t.x,y:t.y})),step=Math.min(.06,.8/Math.max(3,Math.ceil(Math.sqrt(moving.length+occupied.length))));
 // Search the entire normalized map, nearest to the entry point first.
 const cells=[];for(let x=.04;x<=.961;x+=step)for(let y=.04;y<=.961;y+=step)cells.push({x,y});
 cells.sort((a,b)=>Math.hypot(a.x-center.x,a.y-center.y)-Math.hypot(b.x-center.x,b.y-center.y));
 const preferred=[center,...cells];let cursor=0;
 for(const t of moving){
  let pos;while(cursor<preferred.length){const p=preferred[cursor++];if(occupied.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>=step*.8)&&(!portal||Math.hypot(p.x-portal.x,p.y-portal.y)>=.035)){pos=p;break;}}
  check(pos,'No hay espacio suficiente para colocar al grupo.');occupied.push(pos);
  t.sceneId=sceneId;t.x=pos.x;t.y=pos.y;
 }
 c.forjaAtlas=validateAtlas(c,doc);
 // Follow the physical token with its lights and darkvision; leave ambient
 // settings, barriers and all static lights exactly as they were.
 let targetLighting=null;
 for(const origin of origins.values()){
  if(!origin.forjaLighting)continue;
  const source=lightingFor(origin),lights=source.lights.filter(l=>movingIds.has(l.tokenId)),vision=source.darkvision.filter(v=>movingIds.has(v.tokenId));
  if(!lights.length&&!vision.length)continue;
  targetLighting??=lightingFor(destination);
  source.lights=source.lights.filter(l=>!movingIds.has(l.tokenId));source.darkvision=source.darkvision.filter(v=>!movingIds.has(v.tokenId));
  for(const light of lights){const token=find(doc.tokens,light.tokenId);targetLighting.lights.push({...light,x:token.x,y:token.y});}
  targetLighting.darkvision.push(...vision);
  origin.forjaLighting=validateLighting(c,origin,source);
 }
 if(targetLighting)destination.forjaLighting=validateLighting(c,destination,targetLighting);
 c.atlas.currentSceneId=sceneId;return c;
}
export function planAtlas(campaign,registry,entities,op){
 if(op.type==='travelParty')return planPartyTravel(campaign,op.sceneId,op.fromSceneId);
 const c=clone(campaign),scene=find(c.atlas?.scenes,op.sceneId);check(scene,'Unknown scene');
 if(op.type==='fog')return planFog(c,scene.id,op);
 if(op.type==='lighting')return planLighting(c,scene.id,op.document);
 if(op.type==='animation'){if(op.action==='save')check(!(op.routes||[]).some(a=>a.targets?.some(t=>t.kind==='token'&&isFollowingPlayer(find(c.forjaAtlas?.tokens,t.id)))),'Desactiva el seguimiento entre escenas antes de asignar un recorrido al jugador.');return planAnimation(c,scene.id,op);}
 if(op.type==='navigate')c.atlas.currentSceneId=scene.id;
 else if(op.type==='discover'){check(typeof op.value==='boolean','Invalid discovery');scene.discovered=op.value;}
 else if(op.type==='unlock'){
  const ref=op.markerId?entityRef(c.id,'markers',op.markerId,scene.id):entityRef(c.id,'scenes',scene.id);
  check(!op.markerId||find(scene.markers,op.markerId),'Unknown marker');
  check(op.value===null||typeof op.value==='boolean','Invalid override');
  const d=narrativeFor(c),key=entityKey(ref);
  d.unlocks=d.unlocks.filter(x=>entityKey(x.ref)!==key);
  if(op.value!==null)d.unlocks.push({ref,value:op.value});
  d.history.push({kind:'atlasOverride',title:'Intervención DM',ref,value:op.value,at:c.forjaTime?.seconds??null});
  c.forjaNarrative=validateNarrative(c,d);
 }else if(op.type==='place'){
  check(validPosition(op.position),'Invalid position');
  if(op.appearanceId){
   const doc=clone(entities),a=find(doc.appearances,op.appearanceId);
   check(a&&a.scene.id===scene.id&&!a.legacyMarker,'Unknown or legacy appearance');
   a.position={x:op.position.x,y:op.position.y};validateRoutine(c,registry,a);c.forjaEntities=doc;
  }else{
   const m=find(scene.markers,op.markerId);check(m,'Unknown marker');m.x=op.position.x;m.y=op.position.y;
   if(c.forjaEntities)for(const a of c.forjaEntities.appearances||[])if(a.legacyMarker?.owner===scene.id&&a.legacyMarker.id===m.id)a.position={x:op.position.x,y:op.position.y};
  }
 }else if(op.type==='tokenVisibility'){
  const visibility=op.visibility??(typeof op.visible==='boolean'?(op.visible?'visible':'dm'):null);check(['dm','visible','lit'].includes(visibility),'Visibilidad inválida');const doc=atlasDocument(c),t=find(doc.tokens,op.id);check(t&&t.sceneId===scene.id,'Ficha móvil no disponible');t.visibility=visibility;c.forjaAtlas=validateAtlas(c,doc);
 }else if(op.type==='appearanceVisibility'){
  const visibility=op.visibility??(typeof op.visible==='boolean'?(op.visible?'visible':'dm'):null);check(['dm','visible','lit'].includes(visibility),'Visibilidad inválida');const doc=clone(entities),a=find(doc.appearances,op.id);check(a&&a.scene.id===scene.id&&!a.legacyMarker,'Aparición no disponible');a.projectionVisible=visibility!=='dm';if(visibility==='lit')a.projectionVisibility='lit';else delete a.projectionVisibility;validateRoutine(c,registry,a);c.forjaEntities=doc;
 }else if(op.type==='token'){
  const doc=atlasDocument(c),t=clone(op.token);check(t.sceneId===scene.id,'Wrong token scene');
  const old=find(doc.tokens,t.id);check(!old||old.sceneId===scene.id,'Token belongs to other scene');
  if(t.playerId!=null&&(!old||old.playerId!==t.playerId))check(find(c.players,t.playerId),'La ficha del jugador no está disponible');
  if(isFollowingPlayer(t))check(!(scene.forjaAnimations||[]).some(a=>a.targets?.some(x=>x.kind==='token'&&x.id===t.id)),'Quita el recorrido de animación antes de activar el seguimiento entre escenas.');
  if(old)Object.assign(old,t);else doc.tokens.push(t);c.forjaAtlas=validateAtlas(c,doc);
 }else if(op.type==='removeToken'){
  check(!c.forjaCombat?.active||!c.forjaCombat.participants.some(p=>p.tokenId===op.id),'Remove participant from combat first');
  const doc=atlasDocument(c);check(find(doc.tokens,op.id)?.sceneId===scene.id,'Unknown token');const old=find(doc.tokens,op.id);doc.tokens=doc.tokens.filter(t=>t.id!==op.id);c.forjaAtlas=validateAtlas(c,doc);
  if(scene.forjaLighting){for(const l of scene.forjaLighting.lights||[])if(l.tokenId===old.id){l.tokenId=null;l.x=old.x;l.y=old.y;l.enabled=false;}scene.forjaLighting.darkvision=(scene.forjaLighting.darkvision||[]).filter(v=>v.tokenId!==old.id);}
 }else throw Error('Unknown Atlas operation');
 return c;
}
