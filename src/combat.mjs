/* Phase 10: turn order and campaign time, no separate wall clock. */
import {clockForCampaign,clockDate,advanceClock} from './campaign-clock.mjs';
import {planClockRules} from './narrative-engine.mjs';
import {numericCR,awardEncounterXP,isEnemy} from './dnd-encounter.mjs';
import {syncCombatMarkers,alreadyRewarded} from './marker-life.mjs?v=combat-life-1';
const clone=v=>structuredClone(v),check=(v,m)=>{if(!v)throw Error(m);};
const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
export function combatFor(c){return clone(c.forjaCombat??{version:1,active:false,sceneId:null,round:0,currentId:null,remaining:0,participants:[],history:[]});}
export function ordered(b){return [...b.participants].sort((a,z)=>z.initiative-a.initiative||a.order-z.order||a.id.localeCompare(z.id));}
export const defeated=p=>!!p&&!p.playerId&&isEnemy(p)&&p.hp===0;
const eligible=(p,round)=>!defeated(p)&&(p.joinsRound??1)<=round;
function validate(c,b){
 check(b.version===1&&typeof b.active==='boolean'&&int(b.round,0,100000000)&&int(b.remaining,0,600)&&Array.isArray(b.history)&&Array.isArray(b.participants)&&b.participants.length<=200,'Invalid combat');
 if(b.active)check(c.atlas?.scenes?.some(s=>s.id===b.sceneId)&&b.round>0&&b.participants.length&&(b.participants.some(p=>p.id===b.currentId)||b.currentId===null&&!b.participants.some(p=>eligible(p,b.round))),'Invalid active combat');
 const ids=new Set(),tokens=new Set(),markers=new Set();
 for(const p of b.participants){
  check(typeof p.id==='string'&&p.id&&!ids.has(p.id)&&typeof p.name==='string'&&p.name.trim()&&p.name.length<=100&&int(p.initiative,-1000,1000)&&int(p.order,0,100000000)&&int(p.maxHp,1,1000000)&&int(p.hp,0,p.maxHp)&&typeof p.condition==='string'&&p.condition.length<=500,'Invalid participant');ids.add(p.id);
  if(p.markerId!=null){check(typeof p.markerId==='string'&&!markers.has(p.markerId),'Duplicate marker');markers.add(p.markerId);}
  for(const [key,min,max] of [['ac',0,1000],['hitBonus',-1000,1000],['damageBonus',-1000,1000]])if(p[key]!=null)check(int(p[key],min,max),'Invalid '+key);
  if(p.side!=null)check(['player','ally','enemy'].includes(p.side),'Bando inválido');if(p.cr!=null)check(numericCR(p.cr)!==null,'VD inválido');if(p.xpOverride!=null)check(int(p.xpOverride,0,1000000000),'XP inválida');
  if(p.damageDice!=null)check(typeof p.damageDice==='string'&&p.damageDice.length<=160,'Invalid damage formula');
  if(p.tokenId!==null){check(typeof p.tokenId==='string'&&!tokens.has(p.tokenId),'Duplicate token');tokens.add(p.tokenId);if(b.active)check(c.forjaAtlas?.tokens?.some(t=>t.id===p.tokenId&&t.sceneId===b.sceneId),'Unknown combat token');}
 }
 return b;
}
function log(b,c,kind,extra={}){b.history.push({kind,round:b.round,at:clockForCampaign(c).seconds,...extra});}
function syncClock(c,clock){const n=planClockRules(c,clock).campaign;const d=clockDate(clock);n.gameCalendar={...n.gameCalendar,currentDay:d.day,daysPerMonth:clock.settings.daysPerMonth,startMonth:clock.settings.startMonth};return n;}
// Keep defeated enemies in the encounter for the XP dialog, not in initiative.
function advanceTurn(c,b,automatic=false){
 const order=ordered(b),index=order.findIndex(p=>p.id===b.currentId);
 const clock=clockForCampaign(c),blocked=clock.pending.some(p=>p.blocking);
 if(!automatic)check(!blocked,'Resolve blocking clock notice first');
 const next=order.slice(index+1).find(p=>eligible(p,b.round));
 if(next&&!b.remaining){
  log(b,c,'turnEnd',{id:b.currentId});b.currentId=next.id;
 }else if(!b.remaining&&!order.some(p=>eligible(p,b.round+1))){
  b.currentId=null;
 }else if(!automatic||(!blocked&&!b.remaining)){
  const r=advanceClock(clock,b.remaining||clock.settings.roundSeconds,'combatRound');
  c=syncClock(c,r.clock);b.remaining=r.remaining;
  if(r.remaining)log(b,c,'roundInterrupted',{remaining:r.remaining});
  else{
   log(b,c,'roundEnd');b.round++;
   b.currentId=order.find(p=>eligible(p,b.round))?.id??null;
  }
 }
 c.forjaCombat=b;
 return c;
}
export function skipDefeated(c){
 const b=c.forjaCombat;
 if(!b?.active)return c;
 if(b.currentId===null&&!b.remaining){
  b.currentId=ordered(b).find(p=>eligible(p,b.round))?.id??null;
  return c;
 }
 return defeated(b.participants.find(p=>p.id===b.currentId))?advanceTurn(c,b,true):c;
}
export function planCombat(campaign,op){
 let c=clone(campaign),b=combatFor(c);validate(c,b);
 if(op.type==='start'){
  check(!b.active,'Combat already active');check(c.atlas?.scenes?.some(s=>s.id===op.sceneId),'Unknown scene');
  check(Array.isArray(op.participants)&&op.participants.length>0,'Add participants first');
  b={...b,active:true,sceneId:op.sceneId,round:1,currentId:null,remaining:0,reward:null,difficulty:op.difficulty??null,encounterBudget:op.encounterBudget??null,participants:clone(op.participants).map((p,i)=>({...p,order:i}))};
  b.currentId=ordered(b)[0].id;log(b,c,'start');
  if(op.rememberProfiles){c.forjaCombatProfiles={...(c.forjaCombatProfiles||{})};for(const p of b.participants)if(p.markerId||p.tokenId){const key=p.tokenId?'token:'+p.tokenId:'marker:'+p.markerId,profile={...(c.forjaCombatProfiles[key]||{})};for(const field of ['maxHp','ac','hitBonus','damageDice','damageBonus']){if(!(p.generatedFields||[]).includes(field)&&p[field]!=null&&p[field]!=='')profile[field]=p[field];}if(!p.crAuto&&p.cr!=null)profile.cr=p.cr;if(p.xpOverride!=null)profile.xpOverride=p.xpOverride;else delete profile.xpOverride;if(Object.keys(profile).length)c.forjaCombatProfiles[key]=profile;}}
 }else{
  check(b.active,'No active combat');
  if(op.type==='finish'){
   check(!b.remaining,'Finish interrupted round first');
   if(op.xpAward){
    const {enemyIds,recipientIds}=op.xpAward;
    check(Array.isArray(enemyIds)&&Array.isArray(recipientIds),'Selección de XP inválida');
    check(!b.participants.some(p=>enemyIds.includes(p.id)&&alreadyRewarded(c,b,p)),'Este enemigo ya otorgó XP.');
    b.reward=awardEncounterXP(c,b.participants,enemyIds,recipientIds);
    check(b.reward.each>0,'No hay suficientes XP para repartir.');
    log(b,c,'xpAward',b.reward);
   }
   b.active=false;b.currentId=null;log(b,c,'finish');
  }
  else if(op.type==='update'){
   const p=b.participants.find(p=>p.id===op.id);check(p,'Unknown participant');
   const changed=[];for(const k of ['hp','maxHp','condition','ac','hitBonus','damageDice','damageBonus','cr','xpOverride','crAuto','autoZeroXP'])if(Object.hasOwn(op,k)&&p[k]!==op[k]){p[k]=op[k];changed.push(k);}
   if(op.rememberProfile){p.generatedFields=(p.generatedFields||[]).filter(k=>!changed.includes(k));if(p.markerId||p.tokenId){const key=p.tokenId?'token:'+p.tokenId:'marker:'+p.markerId,all={...(c.forjaCombatProfiles||{})},profile={...(all[key]||{})};for(const k of changed)if(['maxHp','ac','hitBonus','damageDice','damageBonus','cr','xpOverride'].includes(k)){if(p[k]==null||p[k]==='')delete profile[k];else profile[k]=p[k];}all[key]=profile;c.forjaCombatProfiles=all;}}
   log(b,c,'update',{id:p.id,hp:p.hp,condition:p.condition});
  }else if(op.type==='add'){
   check(!b.remaining,'Round interrupted');const p={...clone(op.participant),order:Math.max(-1,...b.participants.map(p=>p.order))+1};
   // Reinforcements join at the start of the next round, avoiding mid-round initiative skips.
   p.joinsRound=b.round+1;b.participants.push(p);log(b,c,'reinforcement',{id:p.id});
  }else if(op.type==='remove'){
   check(!b.remaining,'Round interrupted');check(op.id!==b.currentId,'Finish this participant turn first');check(b.participants.some(p=>p.id===op.id),'Unknown participant');
   b.participants=b.participants.filter(p=>p.id!==op.id);log(b,c,'remove',{id:op.id});
  }else if(op.type==='next'){
   c=advanceTurn(c,b);
  }else throw Error('Unknown combat operation');
 }
 syncCombatMarkers(c,b,op);
 c.forjaCombat=b;
 if(op.type!=='next')c=skipDefeated(c);
 validate(c,b);
 for(const unit of b.participants){
  if(!unit.playerId||!(op.type==='finish'||op.type==='update'&&op.id===unit.id&&('hp' in op||'maxHp' in op)))continue;
  const player=c.players?.find(p=>p.id===unit.playerId);
  if(player)player.stats={...player.stats,hp:unit.hp,maxhp:unit.maxHp};
 }
 return c;
}
