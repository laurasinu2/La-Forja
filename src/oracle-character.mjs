/* Original, editable NPC profiles using the same D&D 2024 budget and stat engine as Atlas combat. */
import {encounterBudget,CR_VALUES,crXP,numericCR,dndLevel,playerLevel} from './dnd-encounter.mjs';
import {generateCombatStats} from './session-battle-model.mjs';
export const DIFFICULTIES={low:'Fácil',moderate:'Medio',high:'Alto',challenge:'Desafío'};
const VOCATION_CLASS={Alquimista:['Mago'],Guardián:['Guerrero','Paladín'],Explorador:['Explorador'],Oráculo:['Clérigo','Brujo'],Artífice:['Mago'],Sanador:['Clérigo','Druida'],Bardo:['Bardo'],Hechicero:['Hechicero'],Mercader:['Pícaro','Bardo'],Vigía:['Explorador','Guerrero']};
const CLASS_ATTACK={'Bárbaro':'Golpe furioso','Bardo':'Descarga resonante','Clérigo':'Impacto sagrado','Druida':'Espinas salvajes','Explorador':'Disparo certero','Guerrero':'Tajo marcial','Hechicero':'Estallido elemental','Mago':'Proyectil arcano','Monje':'Golpe veloz','Paladín':'Golpe radiante','Pícaro':'Estocada precisa','Brujo':'Descarga oscura'};
export const CLASSES=['Bárbaro','Bardo','Clérigo','Druida','Explorador','Guerrero','Hechicero','Mago','Monje','Paladín','Pícaro','Brujo'];
export function oracleParty(campaign,playerId=''){
 const all=campaign?.players||[],active=all.filter(p=>p.active!==false),selected=all.find(p=>p.id===playerId);
 return selected?[selected]:active.length?active:all;
}
export function oracleReference(campaign,playerId=''){
 const levels=oracleParty(campaign,playerId).map(playerLevel);
 return levels.length?Math.round(levels.reduce((a,b)=>a+b,0)/levels.length):1;
}
export function oracleBudget(campaign,difficulty='moderate',playerId='',levelOverride=null){
 const party=oracleParty(campaign,playerId),rows=party.map(p=>({playerId:p.id,side:'player'}));
 const budget=encounterBudget(campaign||{},rows,difficulty==='challenge'?'high':difficulty,levelOverride);
 return difficulty==='challenge'?Math.floor(budget*1.5):budget;
}
export function randomPortrait(previous=-1,random=Math.random){
 const pool=Array.from({length:20},(_,i)=>i).filter(i=>i!==previous);
 return pool[Math.min(pool.length-1,Math.max(0,Math.floor(random()*pool.length)))];
}
export function createOracleCharacter(campaign,cards=[],options={},random=Math.random){
 const difficulty=Object.hasOwn(DIFFICULTIES,options.difficulty)?options.difficulty:'moderate',playerId=options.playerId||'';
 const reference=options.levelOverride==null?oracleReference(campaign,playerId):dndLevel(options.levelOverride);
 const budget=oracleBudget(campaign,difficulty,playerId,options.levelOverride??null);
 const cr=CR_VALUES.filter(v=>crXP(v)<=budget).at(-1)??0;
 const p=generateCombatStats({side:'enemy',cr},reference,random);
 const vocation=cards.find(c=>c.deck==='vocation')?.title||'',choices=VOCATION_CLASS[vocation]||CLASSES,className=options.className||choices[Math.min(choices.length-1,Math.floor(random()*choices.length))];
 return {difficulty,playerId,levelOverride:options.levelOverride??null,reference,budget,level:reference,className,vocation,hp:p.maxHp,ac:p.ac,cr,xp:crXP(cr),hitBonus:p.hitBonus,damageDice:p.damageDice,damageBonus:p.damageBonus,attackName:options.attackName||CLASS_ATTACK[className]||'Ataque'};
}
export function validateOracleCharacter(p){
 if(!p)return null;
 const n=(v,min,max,label)=>{if(v===''||v==null||!Number.isInteger(Number(v))||Number(v)<min||Number(v)>max)throw Error(label+' no válido');return Number(v);};
 const cr=numericCR(p.cr);if(cr===null)throw Error('VD no válido');
 const attackName=String(p.attackName||'Ataque').trim().slice(0,100),className=String(p.className||'').trim().slice(0,120),damageDice=String(p.damageDice||'').trim();
 if(!className||!attackName||!/^\d{1,2}d(?:2|4|6|8|10|12|20|100)$/i.test(damageDice)||Number(damageDice.split(/d/i)[0])<1)throw Error('Completa clase, ataque y dados (por ejemplo 2d6)');
 return {...p,className,attackName,level:n(p.level,1,20,'Nivel'),hp:n(p.hp,1,1000000,'Vida'),ac:n(p.ac,0,1000,'CA'),cr,xp:n(p.xp,0,1000000000,'XP'),hitBonus:n(p.hitBonus,-1000,1000,'Acierto'),damageDice,damageBonus:n(p.damageBonus,-1000,1000,'Daño')};
}
export function characterFields(value,p){
 if(!p){if(!value.oracleEncounter?.character)return value;return {...value,stats:{...(value.stats||{}),level:null,hp:null,maxhp:null,ac:null,cr:null,xp:null},attack:{...(value.attack||{}),name:"",hitBonus:null,damageDice:"",damageBonus:null}};}
 p=validateOracleCharacter(p);
 return {...value,stats:{...(value.stats||{}),level:p.level,hp:p.hp,maxhp:p.hp,ac:p.ac,cr:p.cr,xp:p.xp},attack:{...(value.attack||{}),name:p.attackName,hitBonus:p.hitBonus,damageDice:p.damageDice,damageBonus:p.damageBonus}};
}
