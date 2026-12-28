import {signatures,fieldcraft,natures,attitudes,tactics} from './creature-cards.mjs?v=1';
import {createOracleCharacter} from './oracle-character.mjs';
export const habitats=['Bosque','Bosque sombrío','Nieve','Montañas','Desierto','Pantano','Cueva/ruinas','Praderas','Selva','Costa','Océano','Ciudades','Subterráneo','Volcánico','Planos mágicos','Cualquier entorno'];
// Sprite order, family, habitat indices, signature moves, gift, sense, response.
export const additions=[
 ['Jabalí','Bestia',[0,1,3,5,7,8],['Carga de colmillos','Embestida de barro'],'Colmillo curvo','Huele raíces enterradas','Arremete si le cierran el paso'],
 ['Zorro ártico','Bestia',[2,3],['Dentellada polar','Mordisco al tobillo'],'Pelaje de invierno','Localiza presas bajo la nieve','Se esconde en un ventisquero'],
 ['Águila real','Bestia',[0,2,3,4,7,9],['Garras en picado','Picotazo certero'],'Pluma de vuelo','Distingue siluetas a gran altura','Remonta el vuelo tras esquivar'],
 ['Hiena','Bestia',[4,7,11],['Mandíbula trituradora','Mordisco al flanco'],'Muela estriada','Reconoce llamadas de su clan','Llama a la manada al sufrir daño'],
 ['Murciélago gigante','Bestia',[0,1,6,8,11,12],['Mordisco en vuelo','Aletazo'],'Membrana de ala','Ecolocalización','Cambia de rumbo al oír un proyectil'],
 ['Rana arborícola','Bestia',[0,5,8],['Lengua prensil','Salto aplastante'],'Resina adhesiva','Trepa por superficies húmedas','Salta a una rama cercana'],
 ['Tiburón martillo','Bestia',[9,10],['Barrido de cabeza','Mordisco ascendente'],'Diente serrado','Percibe impulsos eléctricos','Gira hacia la fuente de vibración'],
 ['Morena','Bestia',[9,10],['Doble dentellada','Mordisco de arrecife'],'Mandíbula faríngea','Detecta presas en grietas','Se repliega entre las rocas'],
 ['Dríade','Feérico',[0,1,5,8,14],['Látigo de zarzas','Espinas de rosal'],'Semilla de luna','Escucha las raíces','Se funde con la corteza'],
 ['Fénix','Elemental',[3,4,13,14],['Ala de fuego','Lluvia de brasas'],'Pluma de ascua','Ve a través del humo','Deja una estela de brasas'],
 ['Minotauro','Monstruosidad',[3,6,7,12,13],['Cornada','Hacha de laberinto'],'Cuerno tallado','Memoriza cada bifurcación','Baja los cuernos ante una carga'],
 ['Ondina','Elemental',[5,9,10,14],['Golpe de marea','Chorro a presión'],'Perla de corriente','Siente cambios en la corriente','Se dispersa en espuma'],
 ['Ent','Planta',[0,1,5,8,14],['Puño de roble','Raíz constrictora'],'Ámbar del bosque','Reconoce pasos por las raíces','Levanta un muro de ramas'],
 ['Elemental de hielo','Elemental',[2,3,14],['Aguja de hielo','Ráfaga glacial'],'Cristal de escarcha','Percibe el calor corporal','Forma una barrera de hielo'],
 ['Gárgola','Constructo',[3,6,11,12,13],['Garras de granito','Ala de piedra'],'Fragmento de obsidiana','Imita una estatua','Pliega sus alas como escudo'],
 ['Banshee','No muerto',[1,2,5,6,11,12,14],['Lamento espectral','Susurro de ultratumba'],'Velo funerario','Escucha las últimas palabras de los muertos','Se desvanece al oír su nombre']
];
const original=['Lobo','Oso','Lince','Búho','Araña','Víbora','Escorpión','Cocodrilo','Tiburón','Pulpo','Serpiente marina','Cangrejo','Explorador','Gólem','Dragón','Caballero espectral'];
export const species=[...original,...additions.map(x=>x[0])];
const ranges=['012345','012345','0123','012346','356','3457b','03456','02356','123457','389ab','89ab','345','456','356','0123456789ab','0123456789ab'];
export const decks=['Tipo','Linaje','Tamaño','Naturaleza','Actitud','Conducta','Atributos','Defensa','Habilidades','Estilo de combate','Acciones','Reacciones','No agresión','Debilidad','Botín'];
const traits=['Se oculta entre la maleza','Ve entre sombras densas','Rastrea sobre la nieve','Avanza por cornisas','Resiste el calor seco','Ignora el barro profundo','Se orienta por los ecos','Detecta pasos en la hierba','Se camufla entre lianas','Reconoce el cambio de marea','Percibe vibraciones en el agua','Distingue pasos entre el bullicio','Se orienta sin luz','Resiste las cenizas','Detecta portales cercanos','Reconoce huellas recientes'];
const parts=['Colmillos','Garras','Garras','Garras','Quelíceros','Colmillos','Aguijón','Mandíbulas','Mandíbulas','Tentáculos','Colmillos','Pinzas','Acero','Núcleo','Escamas','Ectoplasma'];
const families=['Bestia','Humanoide','Constructo','Dragón','No muerto'];
const family=i=>additions[i-original.length]?.[1]??(i<12?families[0]:families[i-11]);
export function candidates(config,a){
 const {habitat,style,difficulty}=config,elite=difficulty==='challenge';
 const [attack,,sense,tactic,response,gift]=signatures[a[1]]||[];
 const base=standard(config,a);
 switch(a.length){
 case 2:return elite&&base.includes('Grande')?base.filter(x=>['Grande','Enorme'].includes(x)):base;
 case 3:return base.concat(natures[style==='Quimérico'?2:style==='Natural'||a[1]==='Explorador'?0:1]);
 case 4:return elite?['Hostil','Desafiante',...attitudes.slice(0,4)]:base.concat(attitudes);
 case 5:return elite?['Defiende su refugio','Persigue intrusos','Acecha en silencio','Patrulla en grupo']:base;
 case 6:return elite?['Robusto','Feroz']:base;
 case 8:return base.concat(sense,fieldcraft[habitats.indexOf(habitat)]);
 case 9:return elite?[tactic,...tactics]:base.concat(tactic);
 case 10:return base.concat(attack);
 case 11:return elite?[response,...base.filter(x=>!x.startsWith('Se aparta')&&!x.startsWith('Retrocede'))]:base.concat(response);
 case 14:return (elite?base.filter(x=>x!=='Sin botín'):base).concat(gift);
 default:return base;
 }
}
function standard({habitat,style},a){
 const h=habitats.indexOf(habitat),sea=h===10;
 const pool=[...ranges[h]].map(v=>parseInt(v,16));
 if(!sea)pool.push(12);
 if(style!=='Natural')pool.push(...(sea?[14,15]:[13,14,15]));
 const i=species.indexOf(a[1]),hands=[12,15].includes(i),armor=[6,7,11,13,14,28,29,30].includes(i),magic=style!=='Natural',social=['Aliado','Curioso','Protector','Juguetón','Tolerante'].includes(a[4]);
 const extra=additions[i-original.length],beast=family(i)==='Bestia';
 additions.forEach(([name,type,zones],k)=>{
  if((h===15||zones.includes(h))&&(magic||type==='Bestia'))pool.push(original.length+k);
 });
 switch(a.length){
 case 0:return [...new Set(pool.map(family))];
 case 1:return pool.filter(k=>family(k)===a[0]).map(k=>species[k]);
 case 2:return [17,21].includes(i)?['Diminuto','Pequeño']:hands?['Mediano','Grande']:[1,7,8,10,13,14,22,26,28].includes(i)?['Grande','Enorme']:['Pequeño','Mediano','Grande'];
 case 3:return style==='Quimérico'?['Espinas de cristal','Dos cabezas','Mirada de basilisco','Sangre de tormenta','Ojos de ópalo','Piel de espejo']:!magic||i===12?['De la frontera','Errante','Ancestral','Del crepúsculo','De la aurora']:['Del eclipse','De la niebla','De las runas','Del umbral','Del solsticio','Del velo estelar'];
 case 4:return ['Territorial','Hostil','Curioso','Aliado','Receloso','Cauteloso','Protector','Desafiante'];
 case 5:return social?['Guía a los perdidos','Vigila a los viajeros','Busca compañía','Escolta a las crías','Custodia un lugar de paso']:['Defiende su refugio','Acecha en silencio','Patrulla en grupo','Persigue intrusos','Vigila desde un escondite','Sigue a los heridos'];
 case 6:return ['Ágil','Robusto','Perceptivo','Feroz','Astuto','Veloz'];
 case 7:return [...(hands?['Cota de malla','Escudo','Cuero endurecido']:armor?['Coraza natural','Placas reforzadas']:['Reflejos','Instinto defensivo','Quiebro evasivo']),...(magic?['Velo arcano','Barrera de runas']:[])];
 case 8:return [...(extra?[extra[5]]:[traits[h]]),...(hands?['Rastrea huellas','Conoce rutas secretas']:['Distingue presas inmóviles','Presiente una emboscada']),...(magic?['Visión etérea','Detecta magia residual']:[])];
 case 9:return [a[6]==='Veloz'?'Hostiga en movimiento':'Espera una apertura',social?'Protege a sus aliados':'Ataca por sorpresa',a[5]==='Patrulla en grupo'?'Rodea en grupo':'Golpea y retrocede',...(a[6]==='Robusto'?['Bloquea el paso']:[])];
 case 10:return extra?extra[3]:hands?['Arco largo','Espada corta','Lanza','Daga curva','Maza de hierro']:i===13?['Puño de piedra','Impacto sísmico','Pisotón']:i===9?['Presa tentacular','Latigazo']:i===11?['Pinzamiento','Presa de tenaza']:i===6?['Aguijón','Pinzamiento']:i===3?['Picotazo','Garra en picado']:['Mordisco','Dentellada rápida','Mordisco de presa',...([0,1,2,7,14].includes(i)?['Zarpazo']:[]),...([4,5].includes(i)?['Mordisco venenoso']:[]),...(i===14?[sea?'Aliento de vapor':'Aliento de fuego']:[])];
 case 11:return [...(extra?[extra[6]]:[]),'Se aparta al recibir daño','Retrocede al fallar el rival',...(a[7]==='Escudo'?['Interpone el escudo']:[]),...(a[5]==='Patrulla en grupo'?['Alerta al grupo']:[])];
 case 12:return [social?'Acepta compañía tranquila':'Respeta una retirada lenta','Dejar libre su paso','Evitar el contacto visual',...(hands?['Negociar una tregua']:beast?['Ofrecer alimento','Alejarse de sus crías']:['Mostrar el sello de su guardián'])];
 case 13:return ['Se distrae con destellos','Confunde ecos con amenazas','Se obsesiona con la primera amenaza','Pierde interés si no hay movimiento',...(magic?['Pierde el rastro ante símbolos sagrados']:[])];
 case 14:return hands?['Bolsa de monedas','Mapa de rutas','Insignia del clan','Llave de bronce','Diario de viaje']:['Rastro hacia un escondite',extra?.[4]??parts[i],...(magic?['Esencia '+(/^del? /i.test(a[3])?'':'de ')+a[3].toLowerCase()]:[]),'Sin botín'];
 default:return [];
 }
}
// The visible spread contains only decisions that shape the creature.
export const spread=[1,3,4,10];
export function choices(config,draw){
 if(!draw.length)return candidates(config,[]).flatMap(type=>candidates(config,[type]));
 if(draw.length>=spread.length)return [];
 const prior=expand(draw);prior.length=spread[draw.length];
 return candidates(config,prior);
}
function expand(draw){
 const full=[];
 draw.forEach((v,j)=>full[spread[j]]=v);
 if(draw.length)full[0]=family(species.indexOf(draw[0]));
 return full;
}
export function finish(config,draw,memory){
 const full=expand(draw);
 if(!memory||draw.length!==spread.length)return complete(config,full,new Set([0,...spread.slice(0,draw.length)]));
 const result=[];
 for(let i=0;i<decks.length;i++){
  result.push(full[i]??memory.auto(i,candidates(config,result)));
 }
 memory.save();
 return result;
}
export function redraw(config,draw,locks,target=-1,memory){
 const fixed=j=>locks.has(j)||(target>=0&&j<target);
 // Check the locked nature/attack before preferring unseen lineages.
 const all=choices(config,[]);
 const compatible=all.filter(name=>draw.every((value,j)=>
  j===0||!fixed(j)||choices(config,[name,...draw.slice(1,j)]).includes(value)));
 const prefer=(j,pool)=>{
  const candidates=pool.filter(x=>x!==draw[j]);
  if(!candidates.length)return target===j?[]:pool;
  if(!memory)return shuffled(candidates);
  const preferred=memory.order(spread[j],pool,draw[j]);
  return preferred.filter(x=>x!==draw[j]);
 };
 const options=fixed(0)?[draw[0]]:prefer(0,compatible);
 for(const name of options){
  const next=[name];
  for(let j=1;j<draw.length;j++){
   const pool=choices(config,next);
   const keep=fixed(j)||(target>=0&&j!==target&&pool.includes(draw[j]));
   const value=keep?draw[j]:prefer(j,pool)[0];
   if(!pool.includes(value))break;
   next.push(value);
  }
  if(next.length===draw.length)return next;
 }
}
export function shuffled(list){
 const out=[...list];
 for(let i=out.length-1;i>0;i--){const j=Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*(i+1));[out[i],out[j]]=[out[j],out[i]]}
 return out;
}
export function complete(config,old=[],locks=new Set(),target=-1){
 // Avoid exploring unrelated permutations when a later lock is incompatible.
 let left=1500;
 function search(a){
  const n=a.length;if(n===decks.length)return a;
  if(--left<0)return;
  const pool=candidates(config,a),fixed=locks.has(n)||target>=0&&n<target;
  let opts=fixed?pool.filter(x=>x===old[n]):shuffled(pool).filter(x=>target!==n||x!==old[n]);
  if(target>=0&&n>target&&opts.includes(old[n]))opts.unshift(...opts.splice(opts.indexOf(old[n]),1));
  // Reject a branch as soon as the prerequisites of a locked draw are known.
  const requires=[-1,0,1,1,-1,4,-1,1,1,6,1,7,4,-1,3];
  for(const j of locks)if(j>n&&requires[j]===n)opts=opts.filter(x=>{
   const prior=[...a,x];prior.length=j;return candidates(config,prior).includes(old[j]);
  });
  for(const x of opts){const v=search([...a,x]);if(v)return v}
 }
 return search([]);
}
export function creature(campaign,config,a){
 const i=species.indexOf(a[1]),p=createOracleCharacter(campaign,[],config),mod=x=>Math.floor((x-10)/2);
 const elite=config.difficulty==='challenge';
 // Challenge uses the same XP budget, even when the next CR is out of reach.
 // Set a floor above the strongest ordinary roll at the same CR.
 if(elite){
  const base=p.cr<1?22:35+(p.cr-1)*19;
  p.hp=Math.max(p.hp,Math.ceil(base*1.6));
  p.ac=Math.max(p.ac,15+Math.floor(p.cr/3));
  p.hitBonus=Math.max(p.hitBonus,5+Math.floor(p.cr/2));
  p.damageDice=p.cr<1?'1d6':Math.ceil((6+p.cr*3.2)/4.5)+'d8';
  p.damageBonus=4+Math.floor(p.cr/3);
 }
 const big=['Grande','Enorme'].includes(a[2]),fast=a[6]==='Ágil',tank=a[6]==='Robusto',wise=a[6]==='Perceptivo';
 const hp=Math.max(1,Math.round(p.hp*(tank?1.18:fast?.9:1)*(big?1.08:1))),dex=fast?17:big?10:14;
 const stats={hp,maxhp:hp,ac:p.ac+Number(['Coraza natural','Cota de malla','Escudo','Placas reforzadas'].includes(a[7])),speed:a[6]==='Veloz'?50:fast?40:30,initiative:mod(dex),proficiency:2+Math.floor(Math.max(0,p.cr-1)/4),str:(elite?17:big?16:12)+(a[6]==='Feroz'?3:0),dex,con:elite?18:tank?17:13,int:(family(i)==='Bestia'?3:12)+Number(a[6]==='Astuto')*3,wis:wise?17:12,cha:8,cr:String(p.cr),xp:p.xp};
 const sign=x=>x>=0?'+'+x:String(x);
 const signature=signatures[a[1]];
 const damage=a[10]===signature[0]?signature[1]:/glacial|hielo/.test(a[10])?'frío':/espectral|ultratumba/.test(a[10])?'necrótico':/fuego|brasas|vapor/.test(a[10])?'fuego':/veneno|Aguijón/.test(a[10])?'veneno':/Puño|Impacto|Presa|Latigazo|Pinzamiento|Embestida|trituradora|Aletazo|Lengua|Salto|Barrido|Golpe|Chorro|Raíz|Ala de piedra|Maza|Pisotón/.test(a[10])?'contundente':/Espada|Garra|Zarpazo|Hacha|Daga|Látigo/.test(a[10])?'cortante':'perforante';
 const abilities=[...new Set([traits[habitats.indexOf(config.habitat)],a[7],a[8]])].join('. ')+'. '+(config.habitat==='Océano'||[8,9,10,22,23,27].includes(i)?'Nado':[3,18,20,25,30].includes(i)?'Vuelo':'Movimiento')+' '+stats.speed+' pies.';
 const loot=a[14]==='Sin botín'?[]:[{action:'add',id:crypto.randomUUID(),patch:{name:a[14]==='Bolsa de monedas'?'gp':a[14],quantity:a[14]==='Bolsa de monedas'?Math.max(1,Math.ceil(p.xp/25)):1,notes:''}}];
 return {name:a[1]+' '+a[3].toLowerCase(),type:a[0]+' · '+a[1],tags:[config.habitat,a[2],a[3],a[6]].join(', '),description:a[4]+'. '+a[5]+'. Hábitat: '+config.habitat+'.',disposition:elite||attitudes.slice(0,4).includes(a[4])?'enemy':a[4]==='Aliado'?'ally':a[4]==='Hostil'?'enemy':'neutral',...Object.fromEntries(Object.entries(stats).map(([k,v])=>['stats.'+k,v])),modifiers:['str','dex','con','int','wis','cha'].map((k,j)=>['FUE','DES','CON','INT','SAB','CAR'][j]+' '+sign(mod(stats[k]))).join(' · '),abilities,combatStyle:a[9],nonAggression:a[12],actions:a[10]+': '+sign(p.hitBonus)+' al ataque. Daño '+p.damageDice+sign(p.damageBonus+Number(a[6]==='Feroz'))+' ('+damage+').',reactions:a[11],notes:'Debilidad: '+a[13]+'. '+a[5]+'.',loot};
}
