// Stable tile mapping independent of the order in which the deck is shuffled.
const nature=['De la frontera','Errante','Ancestral','Del crepúsculo','De la aurora','De la senda roja','Del valle oculto','De la primera lluvia','De las tierras altas','Del eclipse','De la niebla','De las runas','Del umbral','Del solsticio','Del velo estelar','De la luna rota','Del pacto antiguo','Del ocaso eterno','De los siete sellos','Espinas de cristal','Dos cabezas','Mirada de basilisco','Sangre de tormenta','Ojos de ópalo','Piel de espejo'];
const mood=['Aura de relámpagos','Sombra gemela','Cresta de obsidiana','Voz de cien ecos','Territorial','Hostil','Curioso','Aliado','Receloso','Cauteloso','Protector','Desafiante','Vengativo','Dominante','Implacable','Beligerante','Tolerante','Juguetón','Mordisco|Mandíbula trituradora|Doble dentellada','Dentellada rápida|Mordisco al tobillo|Mordisco ascendente|Tajo de colmillo','Mordisco de presa|Presa rompehuesos|Presa de grieta|Mordisco al flanco','Zarpazo|Desgarro de tendón|Garra de emboscada|Garras de granito','Garra en picado|Garra nocturna|Garras en picado|Desgarro en vuelo','Abrazo triturador','Picotazo|Picotazo certero|Pico solar'];
const attack=['Mordisco venenoso|Inyección paralizante|Colmillo ponzoñoso','Aguijón|Estocada de cola','Pinzamiento|Presa de tenaza|Tenaza de arrecife','Giro mortal|Anillo de presión|Aliento de vapor','Presa tentacular|Abrazo abisal','Latigazo','Arco largo','Espada corta','Lanza','Daga curva','Maza de hierro','Tiro de ballesta','Puño de piedra|Ala de piedra','Impacto sísmico|Caída de cantería','Pisotón','Martillo monolítico','Aliento de fuego','Coletazo imperial','Filo del réquiem','Carga de colmillos','Embestida de barro','Dentellada polar|Presa de ventisca','Aletazo|Mordisco en vuelo','Chillido sónico|Eco del duelo','Lengua prensil','Salto aplastante|Patada de salto','Barrido de cabeza|Choque de proa','Látigo de zarzas|Espinas de rosal|Agujas de acacia','Ala de fuego','Lluvia de brasas','Cornada|Testarazo de asedio','Hacha de laberinto','Golpe de marea|Chorro a presión|Cuchilla de espuma|Dentellada de fondo|Mordisco de arrecife','Puño de roble|Raíz constrictora|Mazazo de rama','Aguja de hielo|Ráfaga glacial|Cisma polar','Lamento espectral|Susurro de ultratumba'];
const images=new Map();
for(const [file,tiles] of Object.entries({nature,mood,attack})){
 const url=new URL('../assets/creature-'+file+'.webp',import.meta.url).href;
 const size=Math.sqrt(tiles.length);
 tiles.forEach((names,index)=>{
  const tile={url,size,index};
  names.split('|').forEach(name=>images.set(name,tile));
 });
}
import {illustrations} from './creature-ecology.mjs';
images.set('Arpón de buceo',images.get('Lanza'));
export const cardArt=name=>images.get(name)??illustrations.get(name);
