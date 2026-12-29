/* Private battle preparation: linked data has priority; missing fields receive editable, level-scaled suggestions. */
import {parseDiceFormula,formulaResult} from './play-model.mjs';
import {numericCR,dndLevel,playerLevel} from './dnd-encounter.mjs';
const int=(v,min,max)=>v!==''&&v!==null&&v!==undefined&&Number.isInteger(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
const find=(xs,id)=>xs?.find(x=>x.id===id);
export function markerCombatKey(m){return m.token?'token:'+m.token.id:'marker:'+m.id;}
export function playerForMarker(c,m){
 const players=c.players||[],ref=m.appearanceRef||m.token?.entityRef||m.entityRef,explicit=ref?.kind==='players'?ref.id:m.playerId||m.token?.playerId;
 if(explicit)return find(players,explicit)||null;
 if(m.worldRefId||m.internalSheetId||m.primaryEntryId||ref)return null;
 const n=String(m.name||m.alias||'').trim().toLowerCase();if(!n)return null;
 const matches=players.filter(p=>[p.characterName,p.name].some(v=>typeof v==='string'&&v.trim().toLowerCase()===n));return matches.length===1?matches[0]:null;
}
function refData(c,ref){if(!ref)return null;return find(({players:c.players,characters:c.world?.characters,creatures:c.world?.creatures,entries:c.entries,markerSheets:c.atlas?.markerSheets})[ref.kind],ref.id)||null;}
function attackData(data){
 const s=data?.stats||{},a=data?.attacks?.[0]||data?.attack||{};
 let hit=int(a?.hitBonus??a?.toHit??a?.attackBonus??s.hitBonus??s.attackBonus??data?.hitBonus??data?.attackBonus,-1000,1000);
 let dice=String(a?.damageDice??s.damageDice??data?.damageDice??''),bonus=int(a?.damageBonus??s.damageBonus??data?.damageBonus,-1000,1000);
 const text=[data?.actions,data?.combatStyle,data?.modifiers].filter(v=>typeof v==='string').join('\n');
 if(hit===null){const m=text.match(/([+-]\s*\d+)\s*(?:al\s+(?:ataque|impactar|acierto)|to hit|a golpear)/i)||text.match(/(?:bonificador de (?:ataque|acierto)|ataque|impacto)\s*[:=]?\s*([+-]\s*\d+)/i);if(m)hit=int(m[1].replace(/\s/g,''),-1000,1000);}
 if(!dice){const m=text.match(/\b(\d+d\d+)\s*([+-]\s*\d+)?\b/i);if(m){dice=m[1];if(bonus===null&&m[2])bonus=int(m[2].replace(/\s/g,''),-1000,1000);}}
 if(dice){try{const terms=parseDiceFormula(dice);if(bonus===null&&terms.some(t=>t.kind==='number'))bonus=0;}catch{dice='';}}
 const attackName=String(a?.name||data.attackName||text.match(/^([^:\n]{1,60}):\s*[+-]\s*\d+/)?.[1]||'').trim();
 return {attackName,hitBonus:hit,damageDice:dice,damageBonus:bonus};
}
// Legacy sheets also store one weapon per line and sometimes one shared damage line.
function markerAttacks(data){
 if(data.attacks?.length&&Array.isArray(data.attacks)){
  const rows=data.attacks.filter(Boolean);
  if(!rows.length)return [attackData({...data,attacks:null})];
  return rows.map((attack,i)=>attackData(i?{attack}:{...data,attack,attacks:null}));
 }
 const base=attackData(data);
 if(data.attack||typeof data.actions!=='string')return [base];
 const lines=data.actions.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 const shared=lines.find(line=>/^daño\s*:?\s*\d+d\d+/i.test(line));
 const list=[];
 for(const line of lines){
  const m=line.match(/^([^:+\d]{1,60}?)\s*:?\s+([+-]\s*\d+)\b/i);
  if(!m||/^(daño|acierto|impacto|bonificador)$/i.test(m[1].trim()))continue;
  const row=attackData({actions:line+' '+(shared||''),attackName:m[1],hitBonus:m[2].replace(/\s/g,'')});
  if(!list.length){
   row.hitBonus=base.hitBonus??row.hitBonus;
   if(!row.damageDice){row.damageDice=base.damageDice;row.damageBonus=base.damageBonus}
  }
  list.push(row);
 }
 return list.length?list:[base];
}
export function participantFromMarker(c,m){
 const player=playerForMarker(c,m),ref=m.appearanceRef||m.token?.entityRef||m.entityRef,world= m.worldRefType==='character'?find(c.world?.characters,m.worldRefId):m.worldRefType==='creature'?find(c.world?.creatures,m.worldRefId):null;
 const internal=find(c.atlas?.markerSheets,m.internalSheetId),entry=find(c.entries,m.primaryEntryId)||((m.relatedEntryIds||[]).length===1?find(c.entries,m.relatedEntryIds[0]):null);
 const name=String(m.name||m.alias||'').trim().toLowerCase(),named=m.token&&name&&!ref&&!player?[...(c.world?.characters||[]),...(c.world?.creatures||[]),...(c.atlas?.markerSheets||[])].filter(x=>String(x.name||'').trim().toLowerCase()===name):[];
 const primary=player||refData(c,ref)|| (m.sheetMode==='internal'?internal:m.sheetMode==='notebook'?entry:null)||world||internal||entry||(named.length===1?named[0]:null);
 const data={...primary,...m.worldCreatureOverrides,...m.token,...m,stats:{...(primary?.stats||{}),...(m.worldCreatureOverrides?.stats||{}),...(m.token?.stats||{}),...(m.stats||{})}},s=data.stats,prev=c.forjaCombatProfiles?.[markerCombatKey(m)]||{},[attack,...extraAttacks]=markerAttacks(data);
 const hp=int(s.hp,0,1000000),max=int(s.maxhp??s.maxHp,1,1000000)??(hp>0?hp:null)??int(prev.maxHp,1,1000000);
 return {id:markerCombatKey(m),name:String(m.name||player?.characterName||primary?.name||'Participante').slice(0,100),markerId:m.token?null:m.id,tokenId:m.token?.id||null,playerId:player?.id||null,side:player||m.token?.tokenType==='player'?'player':data.disposition==='ally'?'ally':'enemy',level:player?playerLevel(player):null,cr:[s.cr,s.challengeRating,data.cr,data.challengeRating,data.challenge,prev.cr].map(numericCR).find(v=>v!==null)??null,crAuto:false,xpOverride:[s.xp,data.xp,data.experiencePoints,prev.xpOverride].map(v=>int(v,0,1000000000)).find(v=>v!==null)??null,initiative:null,initiativeModifier:int(s.initiative,-1000,1000),maxHp:max,hp:hp===null?max:Math.min(hp,max??hp),ac:int(s.ac,0,1000)??int(prev.ac,0,1000),attackName:attack.attackName,extraAttacks,hitBonus:attack.hitBonus??int(prev.hitBonus,-1000,1000),damageDice:attack.damageDice||prev.damageDice||'',damageBonus:attack.damageBonus??int(prev.damageBonus,-1000,1000),condition:'',source:primary?'Ficha: '+(primary.name||primary.characterName||m.name):'Sin ficha de estadísticas'};
}
export function participantFromPlayer(c,p){return {...participantFromMarker(c,{id:'player:'+p.id,name:p.characterName||p.name,playerId:p.id,stats:p.stats}),id:'player:'+p.id,markerId:null};}

// Reference level: selected PCs first; otherwise active campaign PCs, then level 1.
// Rounded party average avoids scaling every enemy to the single highest-level PC.
export function battleLevel(c,rows=[]){
 const pcs=c.players||[],ids=new Set(rows.map(p=>p.playerId).filter(Boolean));
 const levels=players=>players.map(p=>int(p.stats?.level,1,100)??int(p.level,1,100)).filter(n=>n!==null);
 const chosen=levels(pcs.filter(p=>ids.has(p.id))),active=levels(pcs.filter(p=>p.active!==false)),all=levels(pcs);
 const values=chosen.length?chosen:active.length?active:all;
 return values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length):1;
}
const battleFields=['maxHp','hp','ac','hitBonus','damageDice','damageBonus'];
const absent=(p,k)=>p[k]===null||p[k]===undefined||p[k]==='';
export function generateCombatStats(p,level,random=Math.random,{reroll=false}={}){
 level=int(level,1,100)??1;
 const pick=(min,max)=>Math.floor(Math.max(0,Math.min(.999999999,random()))*(max-min+1))+min;
 const already=new Set(p.generatedFields||[]),next={...p};
 const needs=k=>absent(next,k)||(reroll&&already.has(k));
 const generated=new Set(already);
 const set=(k,v)=>{next[k]=v;generated.add(k);};
 // PCs receive a modest adventurer fallback, enemies vary independently by level.
 const pc=p.side==='player'||p.side==='ally'||!!p.playerId,cr=numericCR(p.cr)??0,expected=pc?9+(level-1)*6:cr<1?({0:3,.125:7,.25:13,.5:22})[cr]:35+(cr-1)*19;
 // Original, approximate stat profiles calibrated to the assigned challenge;
 // the 2024 rules do not provide a unique monster-stat generator.
 if(needs('maxHp')){
  const low=Math.max(1,Math.floor(expected*.78)),high=Math.max(low,Math.ceil(expected*1.25));
  const knownHp=!needs('hp')?int(next.hp,0,1000000):null;
  set('maxHp',Math.max(1,knownHp??0,pick(low,high)));
 }
 if(needs('hp'))set('hp',next.maxHp);
 // Keep any real current HP or user edit valid if regenerated maximum changes.
 if(typeof next.hp==='number'&&typeof next.maxHp==='number'&&next.hp>next.maxHp){
  if(generated.has('maxHp'))next.maxHp=next.hp;else if(generated.has('hp'))next.hp=next.maxHp;
 }
 if(needs('ac'))set('ac',Math.min(25,pc?11+Math.floor((level-1)/4)+pick(0,3):11+Math.floor(cr/3)+pick(0,2)));
 if(needs('hitBonus'))set('hitBonus',pc?2+Math.floor((level-1)/4)+Math.floor((level-1)/6)+pick(0,2):2+Math.floor(cr/2)+pick(0,2));
 if(needs('damageDice')){if(pc)set('damageDice',(1+Math.floor((level-1)/6))+'d'+[6,8,10][pick(0,2)]);else{const sides=cr<=.125?[2,4][pick(0,1)]:cr<=.5?[4,6][pick(0,1)]:[6,8,10][pick(0,2)],count=cr<1?1:Math.max(1,Math.round((6+cr*3.2)/(sides/2+.5)));set('damageDice',count+'d'+sides);}}
 if(needs('damageBonus'))set('damageBonus',pc?1+Math.floor((level-1)/5)+pick(0,2):cr<.25?pick(0,1):1+Math.floor(cr/3)+pick(0,2));
 return {...next,generatedFields:battleFields.filter(k=>generated.has(k)),generationLevel:level};
}
export function editGeneratedField(p,key,value){
 p[key]=value;
 p.generatedFields=(p.generatedFields||[]).filter(k=>k!==key);
}
export function validateBattleDraft(rows){
 if(!rows.length)throw Error('Selecciona al menos un participante.');
 return rows.map(p=>{
  const initiative=int(p.initiative,-1000,1000),maxHp=int(p.maxHp,1,1000000),hp=int(p.hp,0,maxHp??0);
  if(initiative===null||maxHp===null||hp===null)throw Error('Completa iniciativa y PG válidos de '+p.name);
  const optional=(v,min,max,label)=>{if(v===null||v===undefined||v==='')return null;const n=int(v,min,max);if(n===null)throw Error(label+' no válido de '+p.name);return n;};
  const ac=optional(p.ac,0,1000,'CA'),hitBonus=optional(p.hitBonus,-1000,1000,'Acierto'),damageBonus=optional(p.damageBonus,-1000,1000,'Daño');
  const damageDice=String(p.damageDice||'').trim();if(damageDice)parseDiceFormula(damageDice);
  const cr=numericCR(p.cr),xpOverride=optional(p.xpOverride,0,1000000000,'XP');if(p.side==='enemy'&&cr===null)throw Error('Selecciona el VD de '+p.name);return {...p,initiative,maxHp,hp,ac,hitBonus,damageDice,damageBonus,cr,xpOverride,condition:p.condition||''};
 });
}
export function attackResult(attacker,target,random){
 if(attacker.hitBonus==null||target.ac==null)throw Error('Define el bonificador de acierto y la CA antes de tirar.');
 const roll=random(20),total=roll+attacker.hitBonus,hit=roll===20||roll!==1&&total>=target.ac;
 let damage=null;if(hit&&attacker.damageDice){const formula=attacker.damageDice+(attacker.damageBonus==null?'':attacker.damageBonus>=0?'+'+attacker.damageBonus:String(attacker.damageBonus));damage=Math.max(0,formulaResult(formula,random).total);}
 return {roll,total,hit,damage,critical:roll===20};
}
