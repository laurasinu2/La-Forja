/* Session summaries and quick actions. All selectors are DM-private. */
import {clockForCampaign,advanceClock,setActivity,waitUntil} from './campaign-clock.mjs';
import {combatFor,ordered} from './combat.mjs';
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
export function sessionMissions(c,sceneId){
 const scene=c.atlas?.scenes?.find(s=>s.id===sceneId),markerIds=new Set((scene?.markers||[]).map(m=>m.id)),refs=new Set((scene?.markers||[]).flatMap(m=>(m.diaryRefs||[]).map(r=>r.missionId)));
 const pinned=new Set(c.session?.pinnedMissionIds||[]);
 return (c.diary?.missions||[]).filter(m=>pinned.has(m.id)||refs.has(m.id)||(m.atlasSceneIds||[]).includes(sceneId)||(m.atlasMarkerIds||[]).some(id=>markerIds.has(id))||(m.milestones||[]).some(h=>h.atlasSceneId===sceneId||markerIds.has(h.atlasMarkerId))).map(m=>({id:m.id,title:m.title||m.id,status:m.status,pinned:pinned.has(m.id),milestones:(m.milestones||[]).map(h=>({id:h.id,title:h.title||h.name||h.id,status:h.status}))}));
}
export function sessionCombat(c,sceneId){
 const b=combatFor(c);
 return {active:b.active,here:b.active&&b.sceneId===sceneId,sceneId:b.sceneId,round:b.round,remaining:b.remaining,currentId:b.currentId,participants:ordered(b)};
}
export function sessionClock(c,op){
 const clock=clockForCampaign(c);
 if(op.type==='activity'){check(!c.forjaCombat?.active,'Combate activo');return setActivity(clock,op.activity);}
 if(op.type==='advance'){check(!c.forjaCombat?.active,'Combate activo: termina turnos');check(Number.isSafeInteger(op.seconds)&&op.seconds>=0,'Invalid advance');return advanceClock(clock,op.seconds,op.reason||'manual').clock;}
 if(op.type==='wait'){check(!c.forjaCombat?.active,'Combate activo: termina turnos');check(['dawn','dusk'].includes(op.target),'Hora no válida');return waitUntil(clock,op.target==='dawn'?clock.settings.dawnHour:clock.settings.duskHour%clock.settings.hoursPerDay).clock;}
 throw Error('Unknown clock action');
}
export function diceResult(count,sides,modifier,random){
 check(Number.isInteger(count)&&count>=1&&count<=100&&[4,6,8,10,12,20,100].includes(sides)&&Number.isInteger(modifier)&&Math.abs(modifier)<=10000,'Invalid dice');
 const rolls=Array.from({length:count},()=>{const v=random(sides);check(Number.isInteger(v)&&v>=1&&v<=sides,'Invalid roll');return v;});
 return {count,sides,modifier,rolls,total:rolls.reduce((sum,v)=>sum+v,modifier)};
}
export function parseDiceFormula(expression){
 check(typeof expression==='string'&&expression.length<=160,'Fórmula de dados inválida (máximo 160 caracteres)');
 const source=expression.trim().replace(/[−–—]/g,'-').replace(/\s+/g,'');
 check(source,'Escribe una fórmula con dados');
 const normalized=/^[+-]/.test(source)?source:'+'+source,pattern=/([+-])(?:(\d*)d(\d+)|(\d+))/gi,terms=[];
 let cursor=0,totalDice=0,match;
 while((match=pattern.exec(normalized))){
  check(match.index===cursor,'Fórmula inválida: usa, por ejemplo, 2d6 + 1d4 - 2');
  const sign=match[1]==='-'?-1:1;
  if(match[3]){
   const count=Number(match[2]||1),sides=Number(match[3]);
   check(Number.isInteger(count)&&count>=1&&count<=100&&Number.isInteger(sides)&&sides>=2&&sides<=10000,'Cada término admite 1–100 dados de 2–10000 caras');
   totalDice+=count;check(totalDice<=500,'Máximo 500 dados por fórmula');terms.push({kind:'dice',sign,count,sides});
  }else{
   const value=Number(match[4]);check(Number.isSafeInteger(value)&&value<=1000000,'Modificador demasiado grande');terms.push({kind:'number',sign,value});
  }
  cursor=pattern.lastIndex;
 }
 check(cursor===normalized.length&&totalDice>0,'La fórmula debe contener al menos un dado');return terms;
}
export function formulaResult(expression,random){
 const terms=parseDiceFormula(expression).map(t=>t.kind==='number'?t:{...t,rolls:Array.from({length:t.count},()=>{const v=random(t.sides);check(Number.isInteger(v)&&v>=1&&v<=t.sides,'Invalid roll');return v;})});
 const total=terms.reduce((s,t)=>s+t.sign*(t.kind==='number'?t.value:t.rolls.reduce((a,b)=>a+b,0)),0);
 return {format:'formula-v1',expression:expression.trim(),terms,total};
}
export function rollText(roll){
 if(roll.format==='formula-v1')return roll.terms.map((t,i)=>(t.sign<0?'− ':i?'+ ':'')+(t.kind==='number'?t.value:t.rolls.length===1?t.rolls[0]:'('+t.rolls.join(' + ')+')')).join(' ')+' = '+roll.total;
 return roll.rolls.join(', ')+' + ('+roll.modifier+') = '+roll.total;
}
export function rollFormula(roll){return roll.format==='formula-v1'?roll.expression:roll.count+'d'+roll.sides+(roll.modifier>=0?'+':'')+roll.modifier;}
export function recordSessionRoll(c,roll){
 let expected;
 if(roll.format==='formula-v1'){
  check(Array.isArray(roll.terms),'Invalid formula terms');
  const rolls=roll.terms.flatMap(t=>t?.kind==='dice'&&Array.isArray(t.rolls)?t.rolls:[]);
  let i=0;expected=formulaResult(roll.expression,()=>rolls[i++]);
  check(i===rolls.length&&JSON.stringify(expected.terms)===JSON.stringify(roll.terms)&&expected.total===roll.total,'Invalid formula roll result');
 }else{
  expected=diceResult(roll.count,roll.sides,roll.modifier,(()=>{let i=0;return ()=>roll.rolls[i++];})());
  check(expected.total===roll.total&&roll.rolls.length===roll.count,'Invalid roll result');
 }
 const next=structuredClone(c),doc=next.forjaSession??{version:1,rolls:[]};
 check(doc.version===1&&Array.isArray(doc.rolls),'Invalid session log');
 doc.rolls.push({...expected,at:clockForCampaign(c).seconds});doc.rolls=doc.rolls.slice(-100);next.forjaSession=doc;return next;
}
export function quickLog(c){
 const items=[];
 for(const h of c.forjaNarrative?.history||[])items.push({at:h.at??0,label:(h.title||'Regla')+' · '+h.kind});
 for(const h of c.forjaCombat?.history||[])items.push({at:h.at??0,label:'Combate · Ronda '+h.round+' · '+h.kind});
 for(const h of c.forjaSession?.rolls||[])items.push({at:h.at,label:rollFormula(h)+' = '+h.total});
 return items.sort((a,b)=>b.at-a.at).slice(0,30);
}

/* Original session fields are edited explicitly and remain DM-private. */
export function editSession(c,op){
 const next=structuredClone(c);next.session??={};
 check(next.session&&typeof next.session==='object'&&!Array.isArray(next.session),'Formato anterior de sesión no compatible');
 if(op.type==='note'){
  check(typeof op.note==='string'&&op.note.length<=20000,'Nota demasiado larga');
  check((next.session.note??'')===op.previous,'La nota cambió: descarta el borrador y vuelve a cargarla');
  next.session.note=op.note;
 }else if(op.type==='pin'){
  check(typeof op.id==='string'&&op.id&&typeof op.pinned==='boolean','Misión no válida');
  const ids=next.session.pinnedMissionIds??[];
  check(Array.isArray(ids)&&ids.every(id=>typeof id==='string'),'Formato anterior de misiones fijadas no compatible');
  if(op.pinned){check((next.diary?.missions||[]).some(m=>m.id===op.id),'Misión desconocida');next.session.pinnedMissionIds=ids.includes(op.id)?ids:[...ids,op.id];}
  else next.session.pinnedMissionIds=ids.filter(id=>id!==op.id);
 }else throw Error('Unknown session action');
 return next;
}
