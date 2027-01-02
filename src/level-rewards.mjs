/*
Esta obra incluye material procedente del documento de referencia del sistema 5.2.1 (“SRD 5.2.1”) de
Wizards of the Coast LLC, disponible en https://www.dndbeyond.com/srd. La licencia sobre el SRD 5.2.1 se
concede de acuerdo con la licencia internacional de atribución/reconocimiento 4.0 de Creative Commons,
disponible en https://creativecommons.org/licenses/by/4.0/legalcode.
*/
// Homebrew progression on top of the existing D&D encounter budget.
// Treasure price reference: Spanish SRD 5.2.1, p. 224 (Wizards of the Coast,
// CC BY 4.0, https://creativecommons.org/licenses/by/4.0/). The d6 tables,
// probabilities, material prices and level thresholds are original house rules.
import {CR_VALUES,crXP,numericCR,playerLevel,encounterBudget} from './dnd-encounter.mjs';
export const difficulties={low:'Fácil',moderate:'Medio',high:'Alto',challenge:'Desafío'};
export function target(players,config){
 const chosen=players.find(p=>p.id===config.playerId);
 const active=players.filter(p=>p.active!==false);
 const party=chosen?[chosen]:active.length?active:players;
 const level=Math.round(party.reduce((s,p)=>s+playerLevel(p),0)/(party.length||1))||1;
 const elite=config.difficulty==='challenge';
 const budget=Math.floor(encounterBudget({players:party},party.map(p=>({playerId:p.id,side:'player'})),elite?'high':config.difficulty)*(elite?1.5:1));
 const cr=CR_VALUES.filter(n=>crXP(n)<=budget).at(-1)??0;
 return {reference:level,budget,cr,xp:crXP(cr)};
}
const hpBase=cr=>cr<1?({0:3,.125:7,.25:13,.5:22})[cr]:35+19*(cr-1);
const cap=(v,min,max)=>Math.min(max,Math.max(min,v));
const finite=(v,fallback)=>v!==''&&v!=null&&Number.isFinite(+v)?+v:fallback;
const sign=v=>(v>=0?'+':'')+v;
const hitPattern=/([+-]\d+) al ataque\. Daño (\d+)d(\d+)([+-]\d+)/i;
function combatBase(v,cr){
 const s=v.stats||{},a=v.attack||{},m=String(v.actions||'').match(hitPattern);
 const dice=String(a.damageDice||'').match(/^(\d+)d(\d+)$/i);
 return {cr,hp:finite(s.maxhp,hpBase(cr)),ac:finite(s.ac,12+Math.floor(cr/3)),
  hit:finite(a.hitBonus,Number(m?.[1]||3)),count:Number(dice?.[1]||m?.[2]||1),
  sides:Number(dice?.[2]||m?.[3]||6),bonus:finite(a.damageBonus,Number(m?.[4]||1)),actions:v.actions||''};
}
export function attachScale(value,players,settings,old=value.forjaScale){
 const cfg={difficulty:Object.hasOwn(difficulties,settings.difficulty)?settings.difficulty:'moderate',playerId:settings.playerId||'',enabled:settings.enabled!==false};
 const t=target(players,cfg);
 if(value.oracleEncounter?.character?.levelOverride!=null)t.reference=value.oracleEncounter.character.levelOverride;
 const cr=numericCR(value.stats?.cr)??t.cr;
 const base={...combatBase(value,cr),difficulty:cfg.difficulty};
 const currency=value.loot?.find(x=>(old?.coins?x.id===old.coins:!old&&settings.generated)&&x.name==='gp'&&x.quantity===Math.max(1,Math.ceil(crXP(cr)/25)));
 value.forjaScale={...cfg,...t,base,coins:currency?.id,seed:old?.seed||settings.seed||value.id||crypto.randomUUID(),habitat:settings.habitat||old?.habitat||'',
  treasure:settings.treasure==='hoard'?'hoard':'personal',roll:settings.roll||0,wealth:settings.wealth||old?.wealth||0,claimed:old?.claimed||null};
 if(!currency)delete value.forjaScale.coins;
 return value;
}
export function rescale(value,players,previous=players){
 const pc=value.oracleEncounter?.character;
 if(value.oracleEncounter&&((value.oracleEncounter.state||'prepared')!=='prepared'||!pc||pc.levelOverride!=null))return value;
 if(!value.forjaScale&&!pc)return value;
 if(value.forjaScale?.enabled===false)return value;
 if((value.forjaScale||pc).playerId&&!players.some(p=>p.id===(value.forjaScale||pc).playerId))return value;
 const v=structuredClone(value);
 if(!v.forjaScale)attachScale(v,previous,pc);
 const scale=v.forjaScale,t=target(players,scale);
 if(scale.budget===t.budget&&scale.reference===t.reference)return value;
 const b=scale.base,s=v.stats??={},d=t.cr-b.cr;
 const weights={low:.88,moderate:1,high:1.12,challenge:1.4};
 const baseDifficulty=b.difficulty||scale.difficulty;
 const factor=pc?1:weights[scale.difficulty]/weights[baseDifficulty];
 const elite=pc?0:Number(scale.difficulty==='challenge')-Number(baseDifficulty==='challenge');
 const max=cap(Math.round(b.hp*hpBase(t.cr)/hpBase(b.cr)*factor),1,1000000);
 const oldMax=finite(s.maxhp,b.hp),hp=finite(s.hp,oldMax);
 s.hp=hp===0?0:cap(Math.round(max*hp/Math.max(1,oldMax)),1,max);
 s.maxhp=max;s.cr=pc?t.cr:String(t.cr);s.xp=t.xp;
 s.ac=cap(b.ac+elite+Math.floor(t.cr/3)-Math.floor(b.cr/3),0,1000);
 if(!pc)s.proficiency=2+Math.floor(Math.max(0,t.cr-1)/4);
 const hit=b.hit+elite+Math.floor(t.cr/2)-Math.floor(b.cr/2);
 const count=cap(b.count+Math.round(d*3.2/(b.sides/2+.5)),1,99);
 const dice=count+'d'+b.sides,bonus=b.bonus+elite+Math.floor(t.cr/3)-Math.floor(b.cr/3);
 if(pc){
  s.level=t.reference;
  Object.assign(v.oracleEncounter.character,t,{level:s.level,hp:max,ac:s.ac,hitBonus:hit,damageDice:dice,damageBonus:bonus});
  v.attack={...v.attack,hitBonus:hit,damageDice:dice,damageBonus:bonus};
 }else if(hitPattern.test(b.actions)){
  v.actions=b.actions.replace(hitPattern,sign(hit)+' al ataque. Daño '+dice+sign(bonus));
 }
 if(!pc&&v.attack){
  Object.assign(v.attack,{hitBonus:hit,damageDice:dice,damageBonus:bonus});
  if(v.attacks?.length)Object.assign(v.attacks[0],{hitBonus:hit,damageDice:dice,damageBonus:bonus});
 }
 const coin=scale.coins&&v.loot?.find(x=>x.id===scale.coins&&x.name==='gp');
 if(coin&&coin.quantity===Math.max(1,Math.ceil(scale.xp/25)))coin.quantity=Math.max(1,Math.ceil(t.xp/25));
 Object.assign(scale,t);
 return v;
}
// Return only affected records. The database writes these with the player in one revision.
export function partyChanges(rows,prior,next){
 const players=rows.filter(r=>r.kind==='players').map(r=>r.value);
 const party=players.map(p=>p.id===prior.id?next:p),changed=[];
 for(const row of rows){
  if(row.kind!=='creatures'&&row.kind!=='entries')continue;
  const value=rescale(row.value,party,players);
  if(value!==row.value)changed.push({row,value});
 }
 return changed;
}
const material=[
 [/lobo|fenrir|hiena|zorro|lince|jaguar|\boso\b|fénec/i,['Mechón para un señuelo','Colmillo intacto','Piel para un manto']],
 [/serpiente|víbora|cobra|pitón|escorpión|araña|tarántula/i,['Muestra para antídoto','Frasco de toxina','Tejido resistente']],
 [/gólem|autómata|constructo|gárgola|titán/i,['Fragmento tallado','Engranaje rúnico','Núcleo mineral']],
 [/dragón|draco|dracón|guiverno/i,['Escama iridiscente','Colmillo de dragón','Placa para armadura']],
 [/búho|águila|fénix|ave /i,['Pluma de vuelo','Garra curva','Plumaje para flechas']],
 [/kraken|pulpo|calamar/i,['Saco de tinta','Ventosa gigante','Pico córneo']],
 [/tiburón|ballena|medusa|morena|cangrejo|marin/i,['Muestra salina','Concha del fondo','Fragmento de coral']],
 [/fantasma|espectr|ánima|banshee|no muerto/i,['Polvo de vigilia','Eco en un frasco','Velo mortuorio']],
 [/ent de|dríade|planta|roble|ceiba/i,['Semillas dormidas','Resina aromática','Esqueje ancestral']],
 [/lagarto|varano|caimán|cocodrilo|reptil/i,['Escama dorsal','Diente aserrado','Cuero impermeable']],
 [/humanoide|explorador|nómada|vigía|bandido/i,['Provisiones','Herramientas de viaje','Insignia del gremio']]
];
const discoveries=[
 ['Aguja de nácar','Apunta al último lugar donde dormiste.'],
 ['Botas de humo','Una vez por descanso largo permiten retirarse sin provocar ataques de oportunidad.'],
 ['Lente de ecos','Durante un minuto revela huellas invisibles en un radio de 9 m. Un uso al día.'],
 ['Broche del vigía','Una vez al día intercambia tu posición con un aliado voluntario que veas a 18 m.'],
 ['Manto de los mil caminos','Una vez al día abre un portal de regreso al último santuario visitado.']
];
const relics=[
 ['Farol del secreto','La llama cambia de color si alguien pronuncia tu nombre a menos de 9 m.'],
 ['Guantes del trepador','Durante diez minutos trepas a tu velocidad normal. Un uso al día.'],
 ['Espada de resonancia','Una vez por turno, al acertar con ella inflige 1d6 adicional de trueno.'],
 ['Escudo del juramento','Como reacción reduce en 3d8 el daño de un aliado adyacente. Tres usos al amanecer.'],
 ['Bastón del alba','Una vez por descanso largo restaura 6d8 PG a cada aliado a 9 m.']
];
const magic=[
 ['Broche de luz tenue','Ilumina 3 m durante una hora al día.'],
 ['Capa del paso leve','Una vez al día permite repetir una prueba de Sigilo.'],
 ['Anillo del refugio','Como reacción, +2 a la CA contra un ataque una vez por descanso largo.'],
 ['Vara del umbral','Una vez al día transporta a su portador hasta 18 m a un punto visible.'],
 ['Corona del último aliento','Una vez al amanecer evita caer a 0 PG y deja al portador con 1 PG.']
];
export function rewards(value){
 const s=value.forjaScale;
 if(!s)return [];
 const level=s.reference,hoard=s.treasure==='hoard',cr=numericCR(value.stats?.cr)??s.cr;
 const text=[value.type,value.name].join(' ');
 const parts=value.oracleEncounter?['Mapa anotado','Sello de correspondencia','Diario con un secreto']:(material.find(([re])=>re.test(value.type||''))||material.find(([re])=>re.test(text)))?.[1]||['Rastro de la presa','Muestra para alquimia','Trofeo de caza'];
 const place=hoard?'En el tesoro acumulado':/humanoide|bandido/i.test(text)||value.oracleEncounter?'Entre sus pertenencias':'Cerca de la guarida';
 let seed=0;for(const c of String(s.seed))seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0;
 const d100=s.wealth||1+seed%100;
 const amount=Math.max(1,Math.round((crXP(cr)/40+level)*(hoard?4:1)*(.75+d100/200)));
 const habitat=s.habitat||'la región';
 const clue=['El grabado también aparece en una puerta sellada.','Alguien del lugar lo busca desde hace años.','Tiene la marca de un taller desaparecido.','Una inscripción revela el nombre de quien lo perdió.','Un mercader reconocerá su procedencia.'][seed%5];
 const gem=['Malaquita','Ámbar','Ópalo','Zafiro','Diamante'];
 const art=['Medallón grabado','Relieve de plata','Ídolo de jade','Máscara esmaltada','Corona enjoyada'];
 const tier=[1,5,11,17].filter(n=>level>=n).length-1;
 const rarity=cap(tier+Number((hoard||s.difficulty==='challenge')&&d100>=60),0,4);
 const item=[magic,discoveries,relics][(seed+d100)%3][rarity],price=[100,400,4000,40000,200000][rarity];
 const rank=['Común','Infrecuente','Raro','Muy raro','Legendario'][rarity];
 const find=amount>=10&&d100<=55?gem[[10,50,100,500,1000].filter(x=>amount>=x).length-1]:amount>=25?art[[25,250,750,2500,7500].filter(x=>amount>=x).length-1]:'Piedra pulida';
 const rows=[
  [parts[0],value.oracleEncounter?'Una pista sobre su procedencia.':'Permite preparar un cebo o una muestra de estudio.',Math.ceil(amount*.2)],
  [parts[1],'Un artesano de '+habitat+' reconoce su origen.',Math.ceil(amount*.45)],
  [parts[2],'Material para fabricar equipo o negociar un favor.',Math.ceil(amount*.7)],
  [amount+' po',place+', en una bolsa abandonada.',amount],
  [find,place+'. '+clue,amount],
  [item[0],place+' · '+rank+(rarity>=2?' · Requiere sintonización':'')+'. '+item[1],price]
 ];
 return rows.map(([name,detail,gold],i)=>({face:i+1,name,detail,gold,d100}));
}

export function configure(value,players,settings){
 const old=value.forjaScale;
 if(!settings||(!settings.enabled&&!old&&!settings.difficulty))return value;
 const pc=value.oracleEncounter?.character;
 const difficulty=settings.difficulty||old?.difficulty||pc?.difficulty||'moderate';
 const cfg={...old,...settings,difficulty,playerId:pc?.playerId??settings.playerId??old?.playerId??''};
 const changed=!old||difficulty!==old.difficulty||cfg.playerId!==old.playerId||cfg.enabled&&!old.enabled;
 let v=structuredClone(value);
 if(!old||changed){
  attachScale(v,players,cfg);
  if(!old&&!pc&&settings.initialDifficulty)v.forjaScale.base.difficulty=settings.initialDifficulty;
  if(old?.base&&old.enabled&&!pc)v.forjaScale.base={...old.base,difficulty:old.base.difficulty||old.difficulty};
 }
 else Object.assign(v.forjaScale,{enabled:cfg.enabled,treasure:cfg.treasure,roll:cfg.roll,wealth:cfg.wealth||old.wealth||0});
 if(changed&&cfg.enabled&&!pc&&(!settings.generated||old)){
  v.forjaScale.budget=-1;
  v=rescale(v,players);
 }
 const s=v.forjaScale;
 if(settings.claim&&s.roll&&!s.claimed){
  s.claimed=rewards(v)[s.roll-1];
  if(settings.recipientId)s.claimed.recipientId=settings.recipientId;
 }
 return v;
}
