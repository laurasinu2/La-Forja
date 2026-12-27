import {createOracleCharacter} from './oracle-character.mjs';
export const habitats=['Bosque','Bosque sombrío','Nieve','Montañas','Desierto','Pantano','Cueva/ruinas','Praderas','Selva','Costa','Océano','Ciudades','Subterráneo','Volcánico','Planos mágicos','Cualquier entorno'];
export const species=['Lobo','Oso','Lince','Búho','Araña','Víbora','Escorpión','Cocodrilo','Tiburón','Pulpo','Serpiente marina','Cangrejo','Explorador','Gólem','Dragón','Caballero espectral'];
const ranges=['012345','012345','0123','012346','356','3457b','03456','02356','123457','389ab','89ab','345','456','356','0123456789ab','0123456789ab'];
export const decks=['Tipo','Linaje','Tamaño','Naturaleza','Actitud','Conducta','Atributos','Defensa','Habilidades','Estilo de combate','Acciones','Reacciones','No agresión','Debilidad','Botín'];
const traits=['Se oculta entre la maleza','Ve entre sombras densas','Rastrea sobre la nieve','Avanza por cornisas','Resiste el calor seco','Ignora el barro profundo','Se orienta por los ecos','Detecta pasos en la hierba','Se camufla entre lianas','Reconoce el cambio de marea','Percibe vibraciones en el agua','Distingue pasos entre el bullicio','Se orienta sin luz','Resiste las cenizas','Detecta portales cercanos','Reconoce huellas recientes'];
const parts=['Colmillos','Garras','Garras','Garras','Quelíceros','Colmillos','Aguijón','Mandíbulas','Mandíbulas','Tentáculos','Colmillos','Pinzas','Acero','Núcleo','Escamas','Ectoplasma'];
const families=['Bestia','Humanoide','Constructo','Dragón','No muerto'];
const family=i=>i<12?families[0]:families[i-11];
export function candidates({habitat,style},a){
 const h=habitats.indexOf(habitat),sea=h===10;
 const pool=[...ranges[h]].map(v=>parseInt(v,16));
 if(!sea)pool.push(12);
 if(style!=='Natural')pool.push(...(sea?[14,15]:[13,14,15]));
 const i=species.indexOf(a[1]),hands=[12,15].includes(i),armor=[6,7,11,13,14].includes(i),magic=style!=='Natural',social=['Aliado','Curioso'].includes(a[4]);
 switch(a.length){
 case 0:return [...new Set(pool.map(family))];
 case 1:return pool.filter(k=>family(k)===a[0]).map(k=>species[k]);
 case 2:return hands?['Mediano','Grande']:[1,7,8,10,13,14].includes(i)?['Grande','Enorme']:['Pequeño','Mediano','Grande'];
 case 3:return style==='Quimérico'?['Espinas de cristal','Dos cabezas','Mirada de basilisco','Sangre de tormenta']:!magic||i===12?['De la frontera','Errante','Ancestral']:['Del eclipse','De la niebla','De las runas','Del umbral'];
 case 4:return ['Territorial','Hostil','Curioso','Aliado','Receloso'];
 case 5:return social?['Guía a los perdidos','Vigila a los viajeros','Busca compañía']:['Defiende su refugio','Acecha en silencio','Patrulla en grupo','Persigue intrusos'];
 case 6:return ['Ágil','Robusto','Perceptivo','Feroz'];
 case 7:return [...(hands?['Cota de malla','Escudo']:armor?['Coraza natural','Placas reforzadas']:['Reflejos','Instinto defensivo']),...(magic?['Velo arcano']:[])];
 case 8:return [traits[h],...(hands?['Rastrea huellas','Conoce rutas secretas']:['Distingue presas inmóviles','Presiente una emboscada']),...(magic?['Visión etérea']:[])];
 case 9:return [social?'Protege a sus aliados':'Ataca por sorpresa',a[5]==='Patrulla en grupo'?'Rodea en grupo':'Golpea y retrocede',...(a[6]==='Robusto'?['Bloquea el paso']:[])];
 case 10:return hands?['Arco largo','Espada corta','Lanza']:i===13?['Puño de piedra','Impacto sísmico']:i===9?['Presa tentacular','Latigazo']:i===11?['Pinzamiento','Presa de tenaza']:i===6?['Aguijón','Pinzamiento']:i===3?['Picotazo','Garra en picado']:['Mordisco','Dentellada rápida',...([0,1,2,7,14].includes(i)?['Zarpazo']:[]),...([4,5].includes(i)?['Mordisco venenoso']:[]),...(i===14?[sea?'Aliento de vapor':'Aliento de fuego']:[])];
 case 11:return ['Se aparta al recibir daño','Retrocede al fallar el rival',...(a[7]==='Escudo'?['Interpone el escudo']:[]),...(a[5]==='Patrulla en grupo'?['Alerta al grupo']:[])];
 case 12:return [social?'Acepta compañía tranquila':'Respeta una retirada lenta','Dejar libre su paso',...(hands?['Negociar una tregua']:i<12?['Ofrecer alimento']:['Mostrar el sello de su guardián'])];
 case 13:return ['Se distrae con destellos','Confunde ecos con amenazas',...(magic?['Pierde el rastro ante símbolos sagrados']:[])];
 case 14:return hands?['Bolsa de monedas','Mapa de rutas','Insignia del clan']:['Rastro hacia un escondite',parts[i],...(magic?['Esencia de '+a[3].toLowerCase()]:[]),'Sin botín'];
 default:return [];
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
 const big=['Grande','Enorme'].includes(a[2]),fast=a[6]==='Ágil',tank=a[6]==='Robusto',wise=a[6]==='Perceptivo';
 const hp=Math.max(1,Math.round(p.hp*(tank?1.18:fast?.9:1)*(big?1.08:1))),dex=fast?17:big?10:14;
 const stats={hp,maxhp:hp,ac:p.ac+Number(['Coraza natural','Cota de malla','Escudo','Placas reforzadas'].includes(a[7])),speed:fast?40:30,initiative:mod(dex),proficiency:2+Math.floor(Math.max(0,p.cr-1)/4),str:(big?16:12)+(a[6]==='Feroz'?3:0),dex,con:tank?17:13,int:i<12?3:12,wis:wise?17:12,cha:8,cr:String(p.cr),xp:p.xp};
 const sign=x=>x>=0?'+'+x:String(x);
 const damage=/fuego/.test(a[10])?'fuego':/veneno|Aguijón/.test(a[10])?'veneno':/Puño|Impacto|Presa|Latigazo|Pinzamiento/.test(a[10])?'contundente':/Espada|Garra|Zarpazo/.test(a[10])?'cortante':'perforante';
 const abilities=[...new Set([traits[habitats.indexOf(config.habitat)],a[7],a[8]])].join('. ')+'. '+(config.habitat==='Océano'?'Nado':i===3?'Vuelo':'Movimiento')+' '+stats.speed+' pies.';
 const loot=a[14]==='Sin botín'?[]:[{action:'add',id:crypto.randomUUID(),patch:{name:a[14]==='Bolsa de monedas'?'gp':a[14],quantity:a[14]==='Bolsa de monedas'?Math.max(1,Math.ceil(p.xp/25)):1,notes:''}}];
 return {name:a[1]+' '+a[3].toLowerCase(),type:a[0]+' · '+a[1],tags:[config.habitat,a[2],a[3],a[6]].join(', '),description:a[4]+'. '+a[5]+'. Hábitat: '+config.habitat+'.',disposition:a[4]==='Aliado'?'ally':a[4]==='Hostil'?'enemy':'neutral',...Object.fromEntries(Object.entries(stats).map(([k,v])=>['stats.'+k,v])),modifiers:['str','dex','con','int','wis','cha'].map((k,j)=>['FUE','DES','CON','INT','SAB','CAR'][j]+' '+sign(mod(stats[k]))).join(' · '),abilities,combatStyle:a[9],nonAggression:a[12],actions:a[10]+': '+sign(p.hitBonus)+' al ataque. Daño '+p.damageDice+sign(p.damageBonus+Number(a[6]==='Feroz'))+' ('+damage+').',reactions:a[11],notes:'Debilidad: '+a[13]+'. '+a[5]+'.',loot};
}
