import {generateCombatStats,participantFromMarker,playerForMarker} from './session-battle-model.mjs';
import {target,attachScale,difficulties} from './level-rewards.mjs';
import {numericCR,crXP} from './dnd-encounter.mjs';

const empty=v=>v==null||typeof v==='string'&&!v.trim();
const pick=(xs,r)=>xs[Math.floor(r()*xs.length)];
const sign=v=>v>=0?'+'+v:String(v);
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
function randomFor(key){
 let n=7;
 for(const ch of key)n=(Math.imul(n,31)+ch.charCodeAt(0))>>>0;
 return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
}
// Match anatomy before habitat. An unknown beast always gets a physical attack.
const profiles=[
 [/lobo|lob[ao]s?\b|canino|perro|zorro|hiena/, 'Cánido',['Mordisco al flanco','Presa de mandíbula','Derribo en carrera'],'Sigue rastros por el olor','Rodea a su presa antes de atacar','Pierde el rastro al cruzar agua corriente'],
 [/serpiente|cobra|víbora|pitón|culebra/,'Serpiente',['Dentellada veloz','Golpe de cola'],'Percibe vibraciones del suelo','Ataca desde un escondite','Necesita cubrirse tras atacar'],
 [/escorpi|araña|arácnido|cangrejo/,'Artrópodo',['Presa articulada','Embestida de caparazón'],'Detecta pasos por vibración','Se oculta entre grietas','Las articulaciones quedan expuestas al girar'],
 [/águila|búho|halcón|lechuza|cuervo|ave\b/,'Ave',['Picotazo','Garras en picado','Golpe de alas'],'Distingue movimiento a gran distancia','Ataca en picado y recupera altura','Maniobra con dificultad en espacios estrechos'],
 [/g[oó]lem|constructo|autómata|elemental/,'Constructo',['Impacto sísmico','Puño arrollador','Pisotón'],'Resiste los empujones','Bloquea el paso y protege su núcleo','Al golpear deja su núcleo expuesto'],
 [/ciervo|toro|bisonte|cabra|alce|rinoceronte|jabalí/,'Bestia',['Carga frontal','Testarazo','Pisotón'],'Mantiene el equilibrio en terreno difícil','Toma distancia para cargar','Gira con dificultad durante la carga'],
 [/dragón|draco|guiverno/,'Dragón',['Barrido de cola','Garra desgarradora','Mordisco profundo'],'Detecta intrusos en su guarida','Mantiene a sus rivales a distancia','El vientre queda expuesto al erguirse'],
 [/oso|tigre|león|pantera|felino|lince/,'Bestia',['Zarpazo','Dentellada','Presa brutal'],'Detecta presas ocultas','Salta sobre el objetivo más cercano','Tras saltar tarda en recuperar la guardia'],
 [/espectro|fantasma|espíritu/,'Espíritu',['Toque espectral','Lamento helado'],'Se funde con la penumbra','Surge de las sombras','La luz intensa delata su posición'],
 [/kraken|pulpo|calamar/,'Bestia marina',['Abrazo tentacular','Latigazo'],'Percibe corrientes cercanas','Arrastra a su presa hacia aguas profundas','Pierde alcance en aguas poco profundas'],
 [/humano|orco|goblin|bandido|duende|elfo|soldado|caballero|enano|pnj/,'Humanoide',['Golpe de guardia','Ataque en carrera','Finta rápida'],'Reconoce las intenciones de su rival','Busca cobertura y flanquea','Abre la guardia tras una finta'],
 [/.*/,'Bestia',['Embestida','Golpe lateral','Choque frontal'],'Percibe movimientos a corta distancia','Espera una apertura y ataca','Se expone al fallar una acometida']
];
function anatomy(v,npc=false){
 const name=[v.type,v.name].join(' ').toLowerCase();
 return profiles.slice(0,-1).find(([re])=>re.test(name))||profiles.at(npc?-2:-1);
}
export function completeBeast(c,source){
 const v=structuredClone(source),s=v.stats??={},players=c.players||[],cfg=v.forjaScale||{difficulty:'moderate',enabled:true};
 const t=target(players,cfg),cr=numericCR(s.cr)??t.cr,rand=randomFor(c.id+'|'+v.id),roll=generateCombatStats({cr},t.reference,rand);
 const habitat=c.world?.creatureCategories?.find(x=>x.id===v.categoryId)?.name||'';
 const [,type,moves,sense,tactic,weak]=anatomy(v),patch={};
 function fill(obj,k,val){if(empty(obj[k])){obj[k]=val;patch[(obj===s?'stats.':'')+k]=val;}}
 const elite=cfg.difficulty==='challenge';
 fill(s,'maxhp',Math.max(Number(s.hp)||0,elite?Math.ceil(roll.maxHp*1.65):roll.maxHp));fill(s,'hp',Number(s.maxhp));
 fill(s,'ac',elite?Math.max(roll.ac,15+Math.floor(cr/3)):roll.ac);
 fill(s,'cr',String(cr));fill(s,'xp',crXP(cr));fill(s,'speed',pick([25,30,35,40],rand));
 fill(s,'proficiency',2+Math.floor(Math.max(0,cr-1)/4));
 const keys=['str','dex','con','int','wis','cha'];
 const bases=[12,13,12,type==='Humanoide'?11:4,12,8];
 keys.forEach((k,i)=>fill(s,k,bases[i]+Math.floor(rand()*5)+(i<3?Math.min(7,Math.floor(cr/3)+(elite?3:0)):0)));
 fill(s,'initiative',Math.floor((s.dex-10)/2));
 fill(v,'modifiers',keys.map((k,i)=>['FUE','DES','CON','INT','SAB','CAR'][i]+' '+sign(Math.floor((s[k]-10)/2))).join(' · '));
 fill(v,'type',type);fill(v,'disposition',pick(['neutral','enemy'],rand));
 fill(v,'description',(habitat?'Hábitat: '+habitat+'. ':'')+pick(['Vigila los límites de su territorio.','Protege su refugio de intrusos.','Se mueve con cautela al detectar extraños.'],rand));
 fill(v,'abilities',sense+'.');fill(v,'combatStyle',tactic+'.');
 fill(v,'nonAggression',pick(['Permite el paso si se mantiene la distancia.','No persigue a quien se retira de su territorio.','Evita combatir si dispone de una vía de escape.'],rand));
 fill(v,'reactions',pick(['Retrocede tras recibir un golpe.','Cambia de objetivo si lo rodean.','Busca cobertura al sufrir un ataque a distancia.'],rand));
 fill(v,'notes','Debilidad: '+weak+'.');
 if(!v.attack?.name&&!v.attack?.damageDice&&!v.attacks?.length)fill(v,'actions',pick(moves,rand)+': '+sign(roll.hitBonus+(elite?2:0))+' al ataque. Daño '+roll.damageDice+sign(roll.damageBonus+(elite?2:0))+'.');
 if(!v.forjaScale)attachScale(v,players,{...cfg,habitat});
 return {value:v,patch,changed:!source.forjaScale||!!Object.keys(patch).length};
}
export function variantSource(c,m){
 if(!m||m.targetSceneId||playerForMarker(c,m)||m.token?.tokenType==='player')return null;
 if(m.token||m.appearanceId){
  const link=portableLink(c,m);
  return link?variantSource(c,link):null;
 }
 const find=(arr,id)=>id&&arr?.find(x=>x.id===id);
 const internal=find(c.atlas?.markerSheets,m.internalSheetId),entry=find(c.entries,m.primaryEntryId);
 const world=find(m.worldRefType==='creature'?c.world?.creatures:m.worldRefType==='character'?c.world?.characters:null,m.worldRefId);
 if(world)return world;
 if(entry&&(entry.type==='creatures'||entry.oracleEncounter?.character||entry.oracleEncounter?.type==='npc'))return entry;
 if(internal&&internal.kind==='creature')return internal;
 if(m.primaryEntryId||m.internalSheetId||m.worldRefId)return null;
 return ['npc','merchant','enemy','ally','creature'].includes(m.category)?m:null;
}
export function variant(c,m,id,sceneId,difficulty){
 const source=variantSource(c,m);if(!source)throw Error('Elige un marcador de PNJ o criatura.');
 const r=randomFor(id),p=participantFromMarker(c,m),scale=difficulty?{difficulty}:source.forjaScale||{difficulty:'moderate'},t=target(c.players||[],scale);
 const base=generateCombatStats({...p,cr:p.cr??t.cr},t.reference,r);
 if(difficulty){
  if(!Object.hasOwn(difficulties,difficulty))throw Error('Dificultad no válida');
  const tier=Object.keys(difficulties).indexOf(difficulty);
  const cr=t.cr,expected=cr<1?({0:3,.125:7,.25:13,.5:22})[cr]:35+19*(cr-1);
  const sides=cr<.25?4:cr<1?6:8;
  Object.assign(base,{cr,maxHp:Math.max(2,Math.round(expected*[.85,1,1.15,1.65][tier]*(.96+r()*.08))),
   ac:11+Math.floor(cr/3)+tier,hitBonus:2+Math.floor(cr/2)+tier,
   damageDice:Math.max(1,Math.round((cr<1?3:6+cr*3.2)/(sides/2+.5)))+'d'+sides,damageBonus:Math.floor(cr/3)+tier+1});
 }
 const npc=m.worldRefType==='character'||['npc','merchant','ally'].includes(m.category);
 const [,type,moves]=anatomy(source,npc);
 const profiles=[['Veloz',-.09,1,1,-1],['Robusto',.16,1,-1,1],['Feroz',.08,-1,1,2],['Ágil',-.06,1,2,-1]];
 const siblings=(c.atlas?.scenes||[]).find(s=>s.id===sceneId)?.markers||[];
 const related=siblings.filter(x=>x.worldCreatureOverrides?.temporary&&
   (m.worldRefId?x.worldRefType===m.worldRefType&&x.worldRefId===m.worldRefId:m.primaryEntryId?x.primaryEntryId===m.primaryEntryId:m.internalSheetId?x.internalSheetId===m.internalSheetId:x.category===m.category));
 const counts=profiles.map(([role])=>related.filter(x=>x.worldCreatureOverrides.profile===role).length);
 const profile=pick(profiles.filter((_,i)=>counts[i]===Math.min(...counts)),r);
 const maxhp=base.maxHp===1?2:clamp(base.maxHp+Math.sign(profile[1])*Math.max(1,Math.round(base.maxHp*Math.abs(profile[1]))),1,1000000);
 const hitBonus=base.hitBonus+profile[3],damageBonus=base.damageBonus+profile[4];
 const custom=base.attackName&&!moves.includes(base.attackName);
 const options=moves.filter(x=>x!==base.attackName);
 const fresh=options.filter(x=>!related.some(y=>y.worldCreatureOverrides.attack?.name===x));
 const name=custom?base.attackName.split(' · ')[0].slice(0,44)+' · '+profile[0]:pick(fresh.length?fresh:options,r);
 const attack={name,hitBonus,damageDice:base.damageDice,damageBonus};
 return {temporary:true,difficultyKey:scale.difficulty,profile:profile[0],type:source.type||type,difficulty:difficulties[scale.difficulty]||'Medio',
  stats:{...source.stats,maxhp,hp:maxhp,ac:clamp(base.ac+profile[2],1,1000),cr:String(base.cr),xp:difficulty?t.xp:p.xpOverride??crXP(base.cr)},
  attack,attacks:[attack],actions:name+': '+sign(hitBonus)+' al ataque. Daño '+attack.damageDice+sign(damageBonus)+'.'};
}

export function portableLink(c,m){
 const ref=m.appearanceRef||m.token?.entityRef;
 if(!ref||ref.campaignId&&ref.campaignId!==c.id)return null;
 const common={id:m.id,name:m.name,category:'npc'};
 if(ref.kind==='entries')return {...common,primaryEntryId:ref.id,sheetMode:'notebook'};
 if(ref.kind==='markerSheets')return {...common,internalSheetId:ref.id,sheetMode:'internal'};
 if(!['characters','creatures'].includes(ref.kind))return null;
 const creature=ref.kind==='creatures';
 return {...common,category:creature?'creature':'npc',worldRefType:creature?'creature':'character',worldRefId:ref.id};
}
