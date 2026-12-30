import {habitats,environment} from './habitats.mjs';
// Habitat, local nature, equipment, terrain tactic, ordinary fauna, mythical species,
// natural champions, mythical bosses. Numbers refer to stable anatomical templates.
const regions=`Del robledal|capa de hojas y botas de cuero|Se pierde tras los troncos|0 Lobo del bosque,1 Oso pardo,2 Lince moteado,3 Búho de robledal,4 Araña tejedora,5 Culebra de hojarasca,16 Jabalí de monte,12 Guardabosques,20 Murciélago de haya,21 Rana de hoja|24 Dríade del fresno,28 Ent de musgo,13 Gólem de raíces,14 Dracón de zarzas,31 Ánima del claro|1 Gran oso de la espesura,16 Jabalí rompeárboles,0 Alfa del bosque|28 Coloso del roble,14 Dragón de las mil ramas,13 Titán de ámbar,4 Matriarca de seda ancestral
De la luna negra|capucha negra y cuero sin brillo|Acecha desde la penumbra|0 Lobo sombrío,1 Oso negro,2 Lince nocturno,3 Búho ceniciento,4 Araña de luto,5 Víbora negra,16 Jabalí umbrío,12 Vigía del duelo,20 Murciélago de sombra,41 Rata de osario|31 Banshee del espino,15 Caballero del velo,28 Ent marchito,24 Dríade de la ruina,14 Guiverno umbrío|1 Oso de la noche eterna,0 Gran lobo negro,16 Verraco de la umbría|14 Dragón del eclipse,28 Devorador de claros,31 Reina del lamento,4 Tejedora de pesadillas
De la ventisca|parka de piel blanca y raquetas|Oculta su rastro en la ventisca|0 Lobo de las nieves,1 Oso polar,2 Lince boreal,3 Búho nival,17 Zorro ártico,18 Águila de las nieves,32 Íbice blanco,12 Rastreador polar,36 Bisonte de tundra|29 Elemental de hielo,13 Gólem de glaciar,31 Dama de escarcha,14 Dracón de hielo,15 Centinela congelado|1 Gran oso del hielo,36 Bisonte rompehielos,0 Alfa de la tundra|14 Dragón glacial,29 Gigante de la helada,13 Titán del permafrost,0 Fenrir de escarcha
De las cumbres|arnés de escalada y lana gruesa|Usa los riscos como cobertura|32 Cabra montés,18 Águila real,0 Lobo serrano,1 Oso de risco,2 Lince de montaña,3 Búho de peña,12 Guía de cordada,5 Víbora de roca,20 Murciélago alpino,16 Jabalí de sierra|13 Gólem de granito,30 Gárgola de pizarra,26 Minotauro de basalto,14 Draco pétreo,29 Espíritu de la cima|1 Oso de la cumbre,32 Gran íbice de los riscos,16 Jabalí de canchal|13 Titán de granito,14 Dragón de cuarzo,30 Gárgola de la cordillera,26 Señor de las avalanchas
Del espejismo|turbante y túnica de lino|Se refugia en la sombra de las dunas|6 Escorpión de cobre,5 Víbora de arena,34 Fénec,19 Hiena moteada,33 Varano del desierto,4 Araña de duna,12 Nómada del oasis,18 Águila del desierto,3 Búho de arena,5 Cobra del oasis|13 Gólem de arenisca,25 Fénix solar,14 Draco de dunas,15 Guardián de la necrópolis,27 Ondina del oasis|33 Gran varano del erg,19 Matriarca de hienas,5 Pitón del oasis|6 Escorpión colosal,14 Dragón del simún,13 Titán de las arenas,25 Ave del sol eterno
De la ciénaga|manto de juncos y botas altas|Espera entre los juncos|33 Lagarto de pantano,7 Caimán de cieno,21 Rana de musgo,5 Serpiente de agua,4 Araña pescadora,16 Jabalí de turba,12 Barquero del fango,20 Murciélago de manglar,41 Rata de agua,7 Cocodrilo de estero|28 Ent de mangle,24 Dríade del sauce,31 Espectro de la turbera,27 Ondina del limo,13 Gólem de lodo|7 Gran cocodrilo del delta,5 Anaconda del fango,16 Verraco del cenagal|7 Devorador de marismas,14 Dragón de la turbera,28 Coloso de mangle,5 Madre de las serpientes
De las bóvedas|casco con farol y guantes de cuero|Busca refugio entre las grietas|20 Murciélago cavernario,1 Oso de las cavernas,4 Araña de grieta,6 Escorpión ciego,41 Rata de ruinas,5 Víbora de cripta,12 Espeleólogo,39 Salamandra ciega,3 Búho de ruina,38 Topo de caliza|13 Gólem de amatista,30 Gárgola del arco,26 Minotauro de ruinas,15 Caballero de cripta,31 Banshee de las bóvedas|1 Oso gigante de la gruta,16 Jabalí de las ruinas,5 Pitón de las galerías|20 Murciélago del abismo,13 Titán de estalactitas,14 Dragón geoda,4 Madre de la telaraña
Del viento largo|poncho de lana y polainas|Aprovecha la hierba alta|0 Lobo de pradera,36 Bisonte,18 Águila esteparia,3 Búho campestre,5 Culebra de pastizal,16 Jabalí de llanura,12 Jinete de la estepa,19 Hiena de sabana,38 Topo de campo,2 Lince de pastizal|26 Minotauro de la estepa,25 Fénix del alba,24 Dríade del trigal,14 Draco del viento,13 Gólem de arcilla|36 Gran bisonte,0 Alfa de pastizal,16 Jabalí del llano|36 Bisonte de la tormenta,14 Dragón de los vientos,26 Rompedor de murallas,25 Sol alado
Del dosel|capa de fibras y penacho verde|Se oculta entre las lianas|35 Jaguar,21 Rana de dardo,5 Boa esmeralda,4 Tarántula,7 Caimán negro,33 Varano de selva,12 Guía de la espesura,20 Murciélago frutero,18 Águila harpía,16 Pecarí|24 Dríade de orquídea,28 Ent de ceiba,14 Draco de jade,13 Gólem de lianas,27 Ondina de cascada|35 Jaguar del río,7 Gran caimán,5 Pitón gigante|5 Serpiente del mundo verde,14 Dragón de jade,28 Padre de las ceibas,35 Jaguar del sol perdido
De la rompiente|capote encerado y botas de cubierta|Aprovecha la espuma de las olas|11 Cangrejo de roca,9 Pulpo de marea,23 Morena de arrecife,8 Tiburón de arrecife,22 Tiburón martillo,18 Águila pescadora,12 Vigía del faro,40 Medusa de ensenada,10 Serpiente de coral marino,37 Ballena gris|27 Ondina de sal,15 Corsario espectral,13 Gólem de coral,14 Draco de mareas,31 Sirena de naufragio|8 Gran tiburón blanco,37 Ballena de la bahía,9 Pulpo gigante|11 Coloso de las mareas,9 Kraken del estrecho,14 Dragón de sal,10 Leviatán costero
De la fosa|escafandra de bronce con reserva de aire|Se guía por corrientes profundas|8 Tiburón azul,22 Tiburón de altura,9 Pulpo abisal,37 Cachalote,40 Medusa luminosa,10 Serpiente de mar,11 Cangrejo de profundidad,23 Morena abisal,12 Buzo de las fosas,37 Ballena azul|27 Espíritu de la corriente,14 Draco pelágico,13 Gólem de nácar,31 Voz del abismo,29 Elemental de iceberg|37 Cachalote de las fosas,8 Gran tiburón oceánico,9 Pulpo del talud|9 Kraken abisal,10 Leviatán de la fosa,14 Dragón del océano,40 Medusa devoraflotas
De los tejados|jubón oscuro y botas de suela blanda|Ataca desde un callejón|41 Rata de alcantarilla,3 Búho de campanario,20 Murciélago de torre,4 Araña de sótano,12 Vigía urbano,12 Cazador de recompensas,18 Águila de muralla,5 Culebra de patio,16 Jabalí de arrabal|30 Gárgola de catedral,13 Autómata de bronce,31 Alma del callejón,15 Guardia espectral,26 Minotauro del foso|1 Oso de la arena,16 Verraco del mercado,35 Jaguar del circo|30 Gárgola de las mil agujas,13 Coloso de la ciudadela,14 Dragón de los tejados,31 Reina de las catacumbas
De la veta negra|capucha de hongos luminosos|Localiza vibraciones en la roca|38 Topo de galería,20 Murciélago de mina,41 Rata albina,6 Escorpión de grieta,4 Araña de sima,39 Salamandra de gruta,12 Minero de fondo,5 Víbora subterránea,1 Oso de sima|13 Gólem de ónice,26 Minotauro de la falla,31 Lamento de la mina,30 Gárgola de geoda,15 Custodio sepultado|1 Gran oso de la falla,5 Pitón de sima,33 Varano de las profundidades|13 Titán de amatista,14 Dragón de obsidiana,4 Tejedora de la sima,6 Escorpión de la falla
De la caldera|máscara de ceniza y gafas de cristal|Se cubre con nubes de ceniza|33 Varano de lava,5 Víbora de basalto,6 Escorpión negro,20 Murciélago de fumarola,32 Íbice de caldera,12 Guía de cenizas,18 Águila de cráter,4 Araña de escoria,39 Salamandra de aguas termales|25 Fénix de lava,13 Gólem de magma,14 Draco ígneo,30 Gárgola de obsidiana,26 Minotauro de ceniza|33 Varano del cráter,32 Gran íbice negro,16 Jabalí del volcán|14 Dragón de magma,13 Titán de lava,25 Fénix de la erupción,26 Destructor de calderas
Del firmamento|manto bordado de constelaciones|Anticipa los cambios de luz|3 Búho de medianoche,0 Lobo del alba,2 Lince de plata,12 Viajero de los planos,4 Araña de seda,18 Águila blanca,20 Murciélago de cristal,5 Serpiente irisada,1 Oso lunar|29 Elemental del vacío,25 Fénix astral,31 Banshee estelar,14 Draco del tiempo,27 Ondina del espejo,28 Ent de estrellas,24 Dríade del sueño,13 Gólem prismático|1 Gran oso lunar,0 Alfa del ocaso,36 Bisonte del horizonte|14 Dragón de las constelaciones,13 Titán del infinito,25 Fénix de las eras,31 Devoradora de sueños`.split('\n');
export const lineages=new Map();
export const illustrations=new Map();
const tile=(sheet,index)=>({url:new URL('../assets/creature-'+sheet+'.webp',import.meta.url).href,index,size:4});
const newPortraits=['Lobo del bosque','Lobo sombrío','Lobo de las nieves','Lobo de pradera','Oso de las cavernas','Murciélago cavernario','Salamandra ciega','Escorpión de cobre','Caimán de cieno','Rana de musgo','Búho de robledal','Pulpo de marea'];
const wolves={0:0,1:1,2:2,7:3};
const bosses=[28,14,14,13,6,7,20,36,5,11,9,30,13,14,14];
function portrait(h,i,boss){
 if(i===12)return tile('people',h);
 if(i===9&&!boss)return tile('locals',11);
 if(boss&&i===bosses[h])return tile('giants',h);
 if(boss&&i===1)return tile('giants',15);
 if(boss&&i===9)return tile('giants',10);
 if(i===0&&h in wolves)return tile('locals',wolves[h]);
 if(i===1&&[6,12].includes(h))return tile('locals',5);
 if(i>=32)return tile('locals',[4,6,7,8,9,10,12,13,14,15][i-32]);
 return tile(i<16?'beasts':'wilds',i%16);
}
const power=['zarzas','sombras','escarcha','piedra','arena','lodo','cristal','viento','espinas','sal','presión','hierro','cuarzo','magma','estrellas'];
const damage=['perforante','necrótico','frío','contundente','cortante','contundente','cortante','trueno','perforante','cortante','contundente','cortante','cortante','fuego','radiante'];
const baseMoves=['Mordisco','Zarpazo','Garra de emboscada','Garra nocturna','Mordisco venenoso','Colmillo ponzoñoso','Aguijón','Giro mortal','Mordisco ascendente','Presa tentacular','Anillo de presión','Pinzamiento','Daga curva','Puño de piedra','Coletazo imperial','Filo del réquiem','Carga de colmillos','Dentellada polar','Garras en picado','Mandíbula trituradora','Mordisco en vuelo','Lengua prensil','Barrido de cabeza','Doble dentellada','Látigo de zarzas','Ala de fuego','Cornada','Golpe de marea','Puño de roble','Aguja de hielo','Garras de granito','Lamento espectral','Cornada','Mordisco','Mordisco al tobillo','Zarpazo','Cornada','Barrido de cabeza','Zarpazo','Mordisco','Latigazo','Mordisco'];
const suffix=['del sotobosque','de medianoche','de ventisca','de cornisa','de duna','de ciénaga','de gruta','de carrera','de espesura','de rompiente','de profundidad','de callejón','de túnel','de ceniza','del umbral'];
const pools=new Map();
regions.forEach((row,h)=>{
 const [nature,outfit,terrain,...groups]=row.split('|');
 const habitat=habitats[h];
 groups.forEach((group,j)=>group.split(',').forEach(item=>{
  const i=Number(item.split(' ')[0]),name=item.slice(item.indexOf(' ')+1),elite=j>=2,magic=j%2===1;
  const slot=newPortraits.indexOf(name);
  const art=slot<0?portrait(h,i,elite):tile('lights-wilds',slot+4);
  const local=(elite?'Gran ':'')+baseMoves[i].toLowerCase()+' '+suffix[h];
  const move=magic?({14:'Aliento',13:'Puño',31:'Lamento',28:'Raíz',15:'Filo',9:'Tentáculo',6:'Aguijón',4:'Red',25:'Ala',5:'Espiral',30:'Garra',27:'Ola',29:'Ráfaga',24:'Látigo',26:'Cornada',40:'Pulso',20:'Eco',0:'Aullido',35:'Zarpazo',36:'Carga',7:'Mandíbula',11:'Tenaza',10:'Anillo'}[i]+' de '+power[h]):local[0].toUpperCase()+local.slice(1);
  illustrations.set(nature,tile('giants',h));illustrations.set(move,art);
  if(lineages.has(name))throw Error('Linaje repetido '+name);
  lineages.set(name,{h,i,habitat,name,nature,outfit,terrain,elite,magic,art,move,damage:magic?damage[h]:null});
 }));
});
export function roster(config){
 const h=environment(config.habitat)??habitats.at(-1),elite=config.difficulty==='challenge',natural=config.style==='Natural';
 const key=[h,elite,natural].join('/');
 if(!pools.has(key))pools.set(key,[...lineages.values()].filter(r=>(h===habitats.at(-1)||r.habitat===h)&&r.elite===elite&&(!natural||!r.magic)));
 return pools.get(key);
}
// Extra anatomical templates. The two attacks, sense, response and salvage stay together.
export const anatomy=`Cornada|Testarazo de asedio|Mantiene el equilibrio en piedra suelta|Salta a terreno elevado|Cuerno anillado
Mordisco|Latigazo|Rastrea con la lengua bífida|Barre el flanco con la cola|Escama de varano
Mordisco al tobillo|Dentellada rápida|Localiza presas bajo la arena|Esquiva con un salto lateral|Pelaje de fénec
Zarpazo|Garra de emboscada|Distingue siluetas entre sombras|Salta sobre quien se acerca|Colmillo de jaguar
Cornada|Embestida de barro|Detecta vibraciones en el suelo|Baja la cabeza para recibir la carga|Cuerno de bisonte
Barrido de cabeza|Choque de proa|Reconoce cantos a kilómetros|Se sumerge tras una sacudida|Fragmento de ámbar gris
Zarpazo|Mordisco|Detecta vibraciones bajo tierra|Excava una salida|Garra excavadora
Mordisco|Latigazo|Percibe cambios de humedad|Se escurre por una fisura|Mucosa protectora
Latigazo|Presa tentacular|Detecta las corrientes|Extiende filamentos urticantes|Vesícula urticante
Mordisco|Dentellada rápida|Memoriza rutas de escape|Se cuela por una abertura|Bigote sensorial`.split('\n').map(s=>s.split('|'));
