import {awardEncounterXP,crXP,isEnemy,rewardXP} from './dnd-encounter.mjs';

const groups={creature:'creatures',character:'characters',organisation:'organisations'};
export function lifeTarget(m){
 return {kind:m.token?'token':m.appearanceId?'appearance':'marker',id:m.token?.id||m.appearanceId||m.id};
}
export function lifeKey(sceneId,target){
 return JSON.stringify([sceneId,target.kind,target.id]);
}
export function lifeRecord(c,sceneId,target){
 const key=lifeKey(sceneId,target);
 const row=c.forjaMarkerLives?.find(r=>r.key===key);
 const b=c.forjaCombat;
 if(!row?.award&&b?.sceneId===sceneId&&b.reward?.each>0){
  const unit=battleUnit(b,target);
  if(unit&&b.reward.enemies?.includes(unit.id))return {...row,key,award:b.reward};
 }
 return row;
}
function battleUnit(b,target){
 return b.participants.find(p=>target.kind==='token'?p.tokenId===target.id:p.markerId===(target.kind==='appearance'?'appearance:':'')+target.id);
}
export function worldSheet(c,m){
 if(m.token?.playerId)return null;
 if(m.worldCreatureOverrides?.temporary)return m.worldCreatureOverrides;
 const ref=m.appearanceRef||m.token?.entityRef||m.entityRef;
 if(ref?.campaignId&&ref.campaignId!==c.id)return null;
 const kind=groups[m.worldRefType]||ref?.kind;
 const id=m.worldRefId||ref?.id;
 if(Object.values(groups).includes(kind))return c.world?.[kind]?.find(x=>x.id===id);
 const entry=c.entries?.find(x=>x.id===(kind==='entries'?id:m.primaryEntryId));
 return entry?.oracleEncounter?entry:null;
}
export function sheetXP(sheet){
 const loot=sheet.loot?.find?.(row=>/^(xp|px)$/i.test(row.name?.trim()))?.quantity;
 for(const n of [sheet.stats?.xp,sheet.xp,sheet.experiencePoints,loot,sheet.oracleEncounter?.character?.xp,sheet.forjaScale?.xp]){
  if(n!=null&&String(n).trim()!==''&&Number.isSafeInteger(+n)&&+n>=0)return +n;
 }
 return crXP(sheet.stats?.cr??sheet.stats?.challengeRating??sheet.cr??sheet.forjaScale?.cr);
}
export function lifeMarker(c,sceneId,target){
 const scene=c.atlas?.scenes?.find(s=>s.id===sceneId);
 if(!scene)return;
 if(target.kind==='marker')return scene.markers?.find(m=>m.id===target.id);
 if(target.kind==='token'){
  const token=c.forjaAtlas?.tokens?.find(t=>t.id===target.id&&t.sceneId===sceneId);
  if(token)return {token,visibility:token.visibility};
 }
 if(target.kind==='appearance'){
  const a=c.forjaEntities?.appearances?.find(a=>a.id===target.id&&a.scene.id===sceneId&&!a.legacyMarker);
  if(a)return {appearanceRef:a.entity,visibility:a.projectionVisible?a.projectionVisibility==='lit'?'lit':'visible':'dm'};
 }
}
export function lifeVisibility(c,op){
 const m=lifeMarker(c,op.sceneId,op.target),record=lifeRecord(c,op.sceneId,op.target);
 if(!m||(!worldSheet(c,m)&&!record?.dead&&!fightingEnemy(c,op.sceneId,op.target))||typeof op.dead!=='boolean'||!!record?.dead===op.dead)throw Error('Revisa el estado y la ficha del marcador.');
 const visibility=op.dead?'dm':record.previous;
 const {kind,id}=op.target;
 const change=kind==='marker'?{type:'editMarker',markerId:id,patch:{visibility}}:{type:kind+'Visibility',id,visibility};
 return {...change,sceneId:op.sceneId};
}
// Apply to the private copy returned by the Atlas planner, before its single revision write.
export function recordLife(before,next,op){
 const {sceneId,target,dead,xp,recipients}=op;
 const key=lifeKey(sceneId,target),old=lifeRecord(before,sceneId,target);
 const row={key,dead,previous:dead?lifeMarker(before,sceneId,target).visibility||'dm':old.previous,award:old?.award||null};
 const battle=next.forjaCombat;
 const unit=battle?.active&&battle.sceneId===sceneId?battleUnit(battle,target):null;
 if(dead){
  if(!Number.isSafeInteger(xp)||xp<0||xp>1e9)throw Error('Cantidad de XP no válida.');
  if(xp){
   if(row.award)throw Error('Este marcador ya otorgó XP.');
   row.award=awardEncounterXP(next,[{id:key,side:'enemy',xpOverride:xp}],[key],recipients);
   if(!row.award.each)throw Error('No hay suficientes XP para repartir.');
  }
  if(unit&&!unit.playerId){
   unit.markerPreviousHp=unit.hp;
   unit.hp=0;
   if(row.award)unit.markerXpPaid=true;
  }
 }else if(unit&&!unit.playerId&&unit.markerPreviousHp!=null){
  if(unit.hp===0)unit.hp=Math.min(unit.maxHp,Math.max(1,unit.markerPreviousHp));
  delete unit.markerPreviousHp;
 }
 next.forjaMarkerLives=[...(next.forjaMarkerLives||[]).filter(r=>r.key!==key),row];
 return next;
}

// Resolve the map instance, never the shared World template.
function combatTarget(c,sid,p){
 if(p.tokenId)return {kind:'token',id:p.tokenId};
 if(!p.markerId)return null;
 const target={kind:'marker',id:p.markerId};
 if(p.markerId.startsWith('appearance:')&&!lifeMarker(c,sid,target))
  return {kind:'appearance',id:p.markerId.slice(11)};
 return target;
}
export function alreadyRewarded(c,b,p){
 const target=combatTarget(c,b.sceneId,p);
 return !!p.markerXpPaid||!!(target&&lifeRecord(c,b.sceneId,target)?.award);
}
export function fightingEnemy(c,sid,target){
 const b=c.forjaCombat;
 const p=b?.active&&b.sceneId===sid?battleUnit(b,target):null;
 return !!p&&!p.playerId&&isEnemy(p);
}
function setVisibility(c,sid,target,m,value){
 if(target.kind==='token'){m.token.visibility=value;return}
 const apps=c.forjaEntities?.appearances||[];
 if(target.kind==='appearance'){
  const a=apps.find(a=>a.id===target.id);
  a.projectionVisible=value!=='dm';
  if(value==='lit')a.projectionVisibility='lit';
  return;
 }
 m.visibility=value;
 for(const a of apps)if(a.legacyMarker?.owner===sid&&a.legacyMarker.id===target.id)
  a.visibility=value==='visible'?'public':value;
}

// Mutate only planCombat's private copy. Life, visibility and awards share its revision.
export function syncCombatMarkers(c,b,op){
 const sid=b.sceneId;
 for(const p of b.participants){
  if(p.playerId||!isEnemy(p))continue;
  const target=combatTarget(c,sid,p);
  if(!target)continue;
  const m=lifeMarker(c,sid,target);
  if(!m||m.token?.playerId||m.token?.tokenType==='player'||m.playerId||m.appearanceRef?.kind==='players')continue;
  const old=lifeRecord(c,sid,target),key=lifeKey(sid,target);
  if(old?.award)p.markerXpPaid=true;
  const entering=op.type==='start'||(op.type==='add'&&op.participant.id===p.id);
  if(entering&&old?.dead){p.markerPreviousHp=p.hp||p.maxHp;p.hp=0;}
  const fallen=p.hp===0&&!old?.dead;
  const healed=old?.dead&&p.hp>0&&op.type==='update'&&op.id===p.id&&'hp' in op;
  const paid=op.type==='finish'&&b.reward?.each>0&&b.reward.enemies.includes(p.id)&&rewardXP(p)>0;
  if(!fallen&&!healed&&!paid&&!(entering&&old?.award))continue;
  const record={key,previous:m.visibility||'dm',dead:false,award:null,...old};
  if(fallen){
   record.previous=m.visibility||'dm';record.dead=true;
   const prior=c.forjaCombat?.active&&c.forjaCombat.participants.find(x=>x.id===p.id);
   p.markerPreviousHp=prior?.hp||p.maxHp;
   setVisibility(c,sid,target,m,'dm');
  }else if(healed){
   record.dead=false;delete p.markerPreviousHp;
   setVisibility(c,sid,target,m,record.previous||'dm');
  }
  if(paid){
   p.markerXpPaid=true;
   record.award={total:rewardXP(p),recipients:b.reward.recipients,enemies:[p.id]};
  }
  c.forjaMarkerLives=[...(c.forjaMarkerLives||[]).filter(r=>r.key!==key),record];
 }
}
