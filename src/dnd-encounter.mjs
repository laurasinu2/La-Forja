/* D&D 5e (2024): official encounter XP budgets, CR XP, advancement.
 * Facts from D&D Basic Rules (2024), DM's Toolbox, How to Use a Monster,
 * and Creating a Character. Generated monster stats are original estimates,
 * not official monster stat blocks or a complete individual CR calculator.
 * https://www.dndbeyond.com/sources/dnd/br-2024/dms-toolbox
 * https://www.dndbeyond.com/sources/dnd/br-2024/how-to-use-a-monster
 * https://www.dndbeyond.com/sources/dnd/br-2024/creating-a-character
 */
export const CR_VALUES=[0,.125,.25,.5,...Array.from({length:30},(_,i)=>i+1)];
const CR_XP=[10,25,50,100,200,450,700,1100,1800,2300,2900,3900,5000,5900,7200,8400,10000,11500,13000,15000,18000,20000,22000,25000,33000,41000,50000,62000,75000,90000,105000,120000,135000,155000];
const BUDGETS=[[50,75,100],[100,150,200],[150,225,400],[250,375,500],[500,750,1100],[600,1000,1400],[750,1300,1700],[1000,1700,2100],[1300,2000,2600],[1600,2300,3100],[1900,2900,4100],[2200,3700,4700],[2600,4200,5400],[2900,4900,6200],[3300,5400,7800],[3800,6100,9800],[4500,7200,11700],[5000,8700,14200],[5500,10700,17200],[6400,13200,22000]];
const ADVANCEMENT=[0,300,900,2700,6500,14000,23000,34000,48000,64000,85000,100000,120000,140000,165000,195000,225000,265000,305000,355000];
export function numericCR(v){if(v===null||v===undefined||String(v).trim()==='')return null;const t=String(v).trim().replace(',','.'),n=({'1/8':.125,'1/4':.25,'1/2':.5})[t]??Number(t);return CR_VALUES.includes(n)?n:null;}
export function crLabel(cr){return ({'.125':'1/8','0.125':'1/8','0.25':'1/4','0.5':'1/2'})[String(cr)]??String(cr??'—');}
export function crXP(cr){const i=CR_VALUES.indexOf(numericCR(cr));return i>=0?CR_XP[i]:0;}
export function dndLevel(v){const n=Number(v);return Number.isInteger(n)&&n>=1?Math.min(n,20):1;}
export function playerLevel(p){return dndLevel(p?.stats?.level||p?.level||1);}
const whole=v=>v!==null&&v!==undefined&&v!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=0&&Number(v)<=1e9?Number(v):null;
export function xpProgress(p,value=p?.forjaExperience){const l=playerLevel(p);return {current:whole(value?.current)??ADVANCEMENT[l-1],goal:whole(value?.goal)??(ADVANCEMENT[l]??ADVANCEMENT[19])};}
export function nextLevelXP(p){return ADVANCEMENT[playerLevel(p)]??ADVANCEMENT[19];}
export function partyFor(c,rows){const pcs=c.players||[],ids=new Set(rows.filter(p=>p.side==='player'||p.playerId).map(p=>p.playerId).filter(Boolean)),selected=pcs.filter(p=>ids.has(p.id)),unlinked=rows.filter(p=>p.side==='player'&&!p.playerId);
 const players=selected.length||unlinked.length?selected:pcs.filter(p=>p.active!==false);
 return {players,levels:[...players.map(playerLevel),...unlinked.map(p=>dndLevel(p.level))]};
}
export function encounterBudget(c,rows,difficulty='moderate',override=null){
 const party=partyFor(c,rows),levels=party.levels.length?party.levels:[1],i=({low:0,moderate:1,high:2})[difficulty]??1;
 return levels.reduce((sum,l)=>sum+BUDGETS[dndLevel(override??l)-1][i],0);
}
export function isEnemy(p){return p.side?p.side==='enemy':!p.playerId;}
export function participantXP(p){return isEnemy(p)?whole(p.xpOverride)??crXP(p.cr):0;}
export function assignChallenge(c,rows,difficulty='moderate',override=null){
 const budget=encounterBudget(c,rows,difficulty,override),unknown=rows.filter(p=>isEnemy(p)&&(numericCR(p.cr)===null||p.crAuto)),fixed=rows.filter(p=>isEnemy(p)&&!unknown.includes(p)).reduce((sum,p)=>sum+participantXP(p),0);
 let remaining=Math.max(0,budget-fixed-unknown.reduce((sum,p)=>sum+(whole(p.xpOverride)??0),0));
 for(const p of unknown){
  const flex=whole(p.xpOverride)===null;
  const share=flex?remaining/Math.max(1,unknown.slice(unknown.indexOf(p)).filter(q=>whole(q.xpOverride)===null).length):whole(p.xpOverride);
  const ceiling=flex?Math.floor(share):share;
  let cr=0;for(const value of CR_VALUES){if(crXP(value)<=ceiling)cr=value;else break;}
  p.cr=cr;p.crAuto=true;
  // CR 0 may award 0 XP; use that official alternative if the budget is exhausted.
  p.autoZeroXP=flex&&ceiling<10;
  if(flex)remaining=Math.max(0,remaining-(p.autoZeroXP?0:crXP(cr)));
 }
 return {budget,total:rows.reduce((sum,p)=>sum+rewardXP(p),0)};
}
export function rewardXP(p){return isEnemy(p)&&p.autoZeroXP&&whole(p.xpOverride)===null?0:participantXP(p);}
export function awardEncounterXP(c,participants,enemyIds,recipientIds){
 const enemySet=new Set(enemyIds),recipientSet=new Set(recipientIds);
 if(enemySet.size!==enemyIds.length||recipientSet.size!==recipientIds.length)throw Error('Selección de XP duplicada');
 const enemies=participants.filter(p=>enemySet.has(p.id)&&isEnemy(p));if(enemies.length!==enemySet.size)throw Error('Enemigo no válido');
 const players=(c.players||[]).filter(p=>recipientSet.has(p.id));if(!players.length||players.length!==recipientSet.size)throw Error('Selecciona jugadores válidos para repartir XP');
 const total=enemies.reduce((a,p)=>a+rewardXP(p),0),each=Math.floor(total/players.length);
 for(const p of players){const previous=xpProgress(p);if(previous.current+each>1e9)throw Error('Límite de experiencia alcanzado');p.forjaExperience={...p.forjaExperience,current:previous.current+each,goal:previous.goal};}
 return {total,each,recipients:players.map(p=>p.id),enemies:enemies.map(p=>p.id)};
}
