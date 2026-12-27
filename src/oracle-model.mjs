/* Original storytelling prompts for La Forja. No fixed seed or external service. */
import {MORE_CARDS,NEW_DECKS,EXPANSION_SHEETS} from "./oracle-expansion.mjs?v=1";
const deck=(label,icon,color,rows)=>({label,icon,color,cards:rows.split('\n').map((line,i)=>{const [title,meaning]=line.split('|');return {id:String(i),title,meaning};})});
export const DECKS={
 lineage:deck('Linaje','✧','#9fb3d5',`Humano|Una vida breve que exige decisiones rápidas.
Élfico|Memorias antiguas y una relación extraña con el tiempo.
Enano|Una tradición familiar que pesa más que el oro.
Silvano|Instinto de pertenencia a los lugares salvajes.
Dracónico|Una herencia poderosa que despierta expectativas.
Infernal|Una marca ancestral que otros juzgan sin comprender.
Feérico|Una naturaleza impredecible, ligada a pactos y estaciones.
Errante planar|Un origen entre mundos que nadie sabe explicar.
Cambiante|La identidad es algo que el personaje reconstruye.
Forjado|Un propósito original que ahora puede cuestionar.`),
 vocation:deck('Clase u oficio','⚒','#d7ae75',`Alquimista|Busca transformar lo que otros consideran inmutable.
Guardián|Remedia conflictos protegiendo aquello que le importa.
Explorador|Aprende observando caminos olvidados.
Oráculo|Interpreta señales, aunque nunca está del todo seguro.
Artífice|Resuelve problemas creando mecanismos y herramientas.
Sanador|Carga con las consecuencias de no poder salvar a todos.
Bardo|Utiliza relatos, rumores y canciones para influir.
Hechicero|Una fuerza interior se manifiesta en momentos inesperados.
Mercader|Reconoce oportunidades donde otros ven inconvenientes.
Vigía|Conoce secretos que solo se descubren al esperar.`),
 origin:deck('Trasfondo','☾','#b3a5d7',`Monasterio remoto|Aprendió una disciplina que ya no practica.
Mercado ambulante|Creció cambiando de hogar y de amistades.
Casa caída|Su apellido perdió el prestigio que antes tenía.
Bosque prohibido|Su infancia transcurrió fuera del alcance de la ley.
Biblioteca sumergida|Encontró saberes que no deberían sobrevivir.
Taller familiar|Aprendió un oficio antes de elegir su propio destino.
Isla desterrada|Nunca pudo regresar al lugar donde nació.
Corte en ruinas|Fue testigo de una transformación política profunda.
Frontera nevada|Aprendió a depender de sus vecinos para sobrevivir.
Camino de peregrinos|Las historias de otros formaron su carácter.`),
 personality:deck('Personalidad','✴','#ab91cf',`Reservado|Escoge cuidadosamente qué revelar y a quién.
Curioso|Un misterio le importa más que la prudencia.
Compasivo|No soporta ver sufrir a quien podría ayudar.
Orgulloso|Le cuesta pedir ayuda incluso cuando la necesita.
Pragmático|Valora los resultados más que las apariencias.
Inquieto|Siempre busca algo distinto tras cada logro.
Metódico|Necesita comprender las reglas antes de actuar.
Bromista|Utiliza el humor para aliviar tensiones y ocultar dudas.
Melancólico|Recuerda pérdidas incluso en momentos felices.
Entusiasta|Encuentra esperanza donde los demás han desistido.`),
 inclination:deck('Inclinación','⚖','#b6cba3',`Lealtad|Cumplir una promesa importa más que el beneficio.
Libertad|Rechaza las decisiones impuestas por otros.
Compasión|Prefiere proteger antes que castigar.
Ambición|Acepta riesgos si puede alcanzar una meta mayor.
Justicia|Busca reparar una injusticia aunque resulte incómodo.
Supervivencia|Prioriza salvarse y proteger a los suyos.
Honor|Se aferra a un código personal incluso ante la tentación.
Equilibrio|Desconfía de toda autoridad o poder absoluto.
Venganza|El pasado condiciona sus juicios actuales.
Curiosidad|La verdad merece un precio, pero ¿cuál?`),
 bond:deck('Vínculo','∞','#86b7a3',`Deuda impagada|Alguien espera un favor difícil de conceder.
Mentor ausente|Una enseñanza sigue guiando sus decisiones.
Amistad improbable|Dos personas incompatibles comparten un secreto.
Rival antiguo|Un desacuerdo sin resolver vuelve a cobrar importancia.
Familia elegida|Un grupo se protege pese a no compartir sangre.
Promesa silenciosa|Una palabra dada a quien ya no está.
Aliado incómodo|Una colaboración útil exige ceder en algo.
Heredero desconocido|Existe alguien con una conexión no revelada.
Testigo fiel|Una persona conoce la verdad de un momento crucial.
Protegido|El bienestar de otro condiciona sus decisiones.`),
 past:deck('Acontecimiento pasado','⌛','#c6a37d',`Juramento roto|Una promesa incumplida dejó una herida.
Hallazgo prohibido|Descubrió algo cuyo significado aún desconoce.
Exilio|Una decisión le obligó a abandonar su hogar.
Ascenso inesperado|Recibió poder antes de estar preparado.
Rescate fallido|Intentó ayudar y todavía se culpa por el resultado.
Victoria amarga|Consiguió lo que deseaba, perdiendo algo valioso.
Noche sin estrellas|Un suceso inexplicable cambió sus creencias.
Fiesta olvidada|Un encuentro aparentemente pequeño tuvo consecuencias.
Carta sin destinatario|Una advertencia llegó demasiado tarde.
Pacto de infancia|Una decisión inocente tiene implicaciones presentes.`),
 goal:deck('Objetivo','✦','#d6bf7c',`Redención|Quiere reparar una decisión que considera equivocada.
Santuario|Busca un lugar seguro para sí o sus compañeros.
Reconocimiento|Desea que alguien valore su esfuerzo.
Verdad|Necesita confirmar una sospecha incómoda.
Reunión|Busca recuperar un vínculo perdido.
Legado|Aspira a dejar algo duradero.
Independencia|Quiere romper una dependencia antigua.
Protección|Un lugar o persona no puede quedar desamparado.
Descubrimiento|Persigue un conocimiento que nadie ha documentado.
Reconciliación|Quiere cerrar una disputa sin más pérdidas.`),
 secret:deck('Secreto','◈','#b497ce',`Nombre prestado|Su identidad pública no es la original.
Reliquia oculta|Custodia algo cuyo origen prefiere callar.
Acuerdo dudoso|Se benefició de un pacto del que se arrepiente.
Falsa profecía|Sabe que una creencia extendida es errónea.
Pariente perdido|Oculta la relación con una persona relevante.
Memoria alterada|No puede distinguir ciertos recuerdos de invenciones.
Mapa incompleto|Posee una pista decisiva pero le falta una parte.
Miedo vergonzoso|Una debilidad contradice su reputación.
Favor pendiente|Alguien puede reclamar su ayuda sin aviso.
Lealtad dividida|Servir a un grupo puede perjudicar a otro.`),
 environment:deck('Entorno','⛰','#84b8a4',`Bosque de niebla|La orientación depende de señales que se confunden.
Valle helado|El frío conserva rastros y objetos fuera de su tiempo.
Humedal luminoso|La luz nocturna señala fenómenos difíciles de explicar.
Cordillera quebrada|Los pasos seguros se convierten en recursos.
Costa de sal negra|Las mareas devuelven indicios de lugares distantes.
Desierto de ecos|Los sonidos se propagan de formas extrañas.
Llanura ventosa|Las rutas cambian con el clima y la temporada.
Subsuelo de cristal|Las piedras reflejan colores sin fuente visible.
Islas suspendidas|El acceso condiciona la vida de sus habitantes.
Ruinas cubiertas|La naturaleza ha reclamado una presencia antigua.`),
 site:deck('Lugar','⌖','#9bb9ce',`Taberna de paso|Se cruzan viajeros que desconocen sus vínculos.
Puente derruido|El tránsito depende de una decisión arriesgada.
Santuario vacío|Alguien mantiene un culto sin sacerdotes.
Torre inclinada|Su historia se lee en las reparaciones.
Mercado nocturno|Lo verdaderamente valioso no tiene precio visible.
Biblioteca cerrada|El acceso exige más que una llave.
Fuente sin agua|Los habitantes aún acuden a ella por costumbre.
Campamento abandonado|Quedan rastros de una salida precipitada.
Jardín amurallado|Protege algo vivo que pocos han visto.
Muelle olvidado|Un transporte aparece cuando nadie lo espera.`),
 faction:deck('Facción','⚑','#d4a47f',`Custodios del umbral|Regulan el acceso a un recurso o conocimiento.
Tejedores de pactos|Mantienen la paz mediante obligaciones privadas.
Hijos de la bruma|Protegen su identidad mediante símbolos ambiguos.
Consejo de aprendices|La experiencia se transmite fuera de las instituciones.
Liga del camino|Coopera para que las rutas sigan abiertas.
Archivo errante|Traslada saberes amenazados de un lugar a otro.
Hermandad de la lámpara|Asiste a viajeros a cambio de información.
Mercaderes del alba|Controla un intercambio esencial para la región.
Voces del subsuelo|Defiende asuntos que la autoridad ignora.
Círculo de sal|Preserva una frontera que otros desean cruzar.`),
 culture:deck('Cultura o tradición','❋','#a3c7ac',`Festival de máscaras|La identidad se suspende durante una noche.
Memoria oral|Las pruebas del pasado se transmiten cantando.
Hospitalidad ritual|Rechazar a un huésped tiene consecuencias sociales.
Duelos de palabras|Las disputas se resuelven mediante ingenio.
Regalos obligatorios|Cada visita crea una deuda simbólica.
Nombres de estación|Al cambiar de etapa vital se adopta otro nombre.
Luto de luz|Cada pérdida se recuerda encendiendo una llama.
Mercado de favores|Las obligaciones valen más que las monedas.
Silencio del alba|La primera hora del día está reservada a contemplar.
Umbrales pintados|Los símbolos de las casas reflejan historias familiares.`),
 situation:deck('Situación actual','◉','#b7c9d8',`Petición urgente|Alguien necesita ayuda antes de que cambien las circunstancias.
Intercambio interrumpido|Una negociación no llegó a completarse.
Llegada inesperada|Un visitante altera los planes de los presentes.
Rumor contradictorio|Dos relatos incompatibles parecen igualmente creíbles.
Desaparición reciente|Un rastro apunta a un lugar poco habitual.
Ceremonia inminente|Una decisión debe tomarse antes del rito.
Objeto fuera de lugar|Un detalle pequeño revela que algo no encaja.
Disputa abierta|Dos partes reclaman el mismo derecho.
Encuentro fortuito|Dos trayectorias coinciden por motivos desconocidos.
Calma inquietante|La normalidad oculta un cambio que está por comenzar.`),
 obstacle:deck('Obstáculo','⚔','#d4968a',`Vía bloqueada|La solución evidente no está disponible.
Tiempo escaso|Cada demora cambia las posibilidades.
Testimonio falso|Una pista fiable resulta incompleta.
Custodia estricta|Otra persona controla el acceso necesario.
Recurso agotado|Es necesario improvisar con lo disponible.
Confianza frágil|Un aliado puede retirarse si se rompe una condición.
Ley desconocida|Una costumbre local complica el plan.
Fenómeno extraño|El entorno ignora lo que se daba por sentado.
Dilema moral|Dos objetivos incompatibles merecen atención.
Información fragmentada|Cada parte de la verdad está en manos distintas.`),
 twist:deck('Giro narrativo','↯','#d89e91',`El rival tenía razón|Una prueba obliga a revisar los prejuicios.
El tesoro no es objeto|Lo valioso resulta ser un vínculo o conocimiento.
El testigo regresa|Una persona ausente trae otra versión de los hechos.
El pacto cambia|Una condición inesperada altera el acuerdo inicial.
La pista se invierte|Lo que parecía consecuencia era la causa.
El aliado pide algo|La ayuda tiene una obligación no prevista.
El nombre reaparece|Una conexión antigua gana nuevo significado.
La amenaza se desvanece|Otra fuerza ya ha intervenido.
El lugar recuerda|Un rastro conserva algo del pasado.
El éxito abre otra puerta|Resolver el problema revela una nueva pregunta.`),
 reward:deck('Recompensa','✷','#d9bf74',`Favor de un desconocido|Una persona ofrece apoyo futuro.
Mapa de un atajo|Un camino poco conocido reduce un problema.
Llave antigua|Permite acceder a algo cuyo valor aún es incierto.
Amuleto protector|Su utilidad depende de cómo se conserve.
Recuerdo recuperado|Un relato olvidado adquiere una nueva lectura.
Refugio seguro|Un lugar ofrece tiempo para recomponerse.
Acuerdo comercial|Un trato abre posibilidades a largo plazo.
Carta de presentación|Facilita acceso a una persona influyente.
Herramienta peculiar|Soluciona problemas de una forma inesperada.
Permiso de paso|El grupo obtiene un derecho que otros no tienen.`),
 object:deck('Objeto o reliquia','◆','#d6c07c',`Brújula de ecos|Se orienta hacia el recuerdo de un lugar.
Cáliz de ceniza|Conserva el calor de un fuego extinguido.
Espejo de tinta|Refleja símbolos en vez de rostros.
Llave de marfil|Su cerradura aún no ha sido encontrada.
Velo de invierno|El tejido cambia de textura con la cercanía de la nieve.
Moneda sin cara|Los comerciantes discuten su verdadero valor.
Campana muda|Su sonido solo se percibe mediante vibraciones.
Carta cambiante|Su mensaje varía bajo diferentes luces.
Lámpara de raíces|Se enciende al acercarse a una planta viva.
Anillo de promesas|Reacciona a acuerdos de quienes lo llevan.`),
 power:deck('Poder o propiedad','☀','#dfa765',`Revelación parcial|Muestra una pista pero oculta el contexto.
Memoria de uso|Guarda rastros de las manos que lo sostuvieron.
Eco temporal|Repite brevemente una señal del pasado.
Afinidad natural|Reacciona con un material o elemento concreto.
Transformación lenta|Cambia a medida que se utiliza.
Comunicación distante|Transmite una señal limitada a otra persona.
Presencia velada|Oculta un detalle a miradas distraídas.
Protección efímera|Su ventaja dura poco y exige elegir el momento.
Vínculo compartido|Su efecto depende de dos personas.
Orientación intuitiva|Sugiere una dirección sin aclarar el motivo.`),
 cost:deck('Precio o consecuencia','☽','#c59fb0',`Deuda futura|La ventaja implica aceptar una obligación.
Atención indeseada|El uso despierta la curiosidad de alguien.
Restricción ritual|Solo funciona en circunstancias determinadas.
Renuncia|Obtener un beneficio exige ceder otro.
Tiempo de espera|No puede utilizarse de forma continua.
Memoria confusa|Un detalle del pasado cambia de significado.
Desgaste|Cada uso consume parte de su utilidad.
Reputación|El modo de usarlo afecta la opinión de otros.
Promesa|Su poder depende del cumplimiento de una palabra.
Interdependencia|El resultado requiere cooperación.`),
 action:deck('Acción e intención','➶','#b9acdb',`Proteger|Alguien intenta conservar algo que considera frágil.
Investigar|Busca comprobar una sospecha.
Intercambiar|Quiere obtener algo mediante un acuerdo.
Reconciliar|Intenta cerrar una rivalidad.
Ocultar|Prefiere que un hecho no salga a la luz.
Transformar|Aspira a cambiar una situación establecida.
Explorar|Quiere conocer un territorio o posibilidad.
Rescatar|Pretende recuperar a alguien o algo perdido.
Evitar|Intenta alejarse de una consecuencia.
Convencer|Busca ganar apoyo para una idea.`),
 disposition:deck('Actitud','♟','#8fbaa5',`Cordial|Recibe al grupo con moderada simpatía.
Cautelosa|Observa antes de confiar.
Indiferente|Solo reaccionará si algo le afecta.
Sospechosa|Interpreta los gestos como señales de riesgo.
Entusiasta|Quiere involucrarse de inmediato.
Inflexible|Defiende una condición sin ceder fácilmente.
Preocupada|Sus prioridades están condicionadas por otro asunto.
Agradecida|Recuerda un gesto que considera importante.
Burlona|Pone a prueba a los demás con comentarios.
Ambivalente|Alterna entre confiar y retirarse.`),
 theme:deck('Tema','✺','#cab5d8',`Pertenencia|¿Qué convierte un lugar en hogar?
Legado|¿Qué queda cuando alguien desaparece?
Confianza|¿Qué hace que una promesa sea creíble?
Cambio|¿Cuándo conviene dejar atrás una costumbre?
Memoria|¿Qué versión del pasado elegimos conservar?
Libertad|¿Qué precio tiene elegir por uno mismo?
Equilibrio|¿Qué sucede cuando una fuerza domina a otra?
Identidad|¿Quién decide lo que una persona representa?
Esperanza|¿Qué impulsa a continuar cuando falta certeza?
Responsabilidad|¿Quién debe responder por una decisión colectiva?`),
 answer:deck('Respuesta','☯','#b8c2df',`Sí|La suposición se confirma.
No|La suposición no se confirma.
Sí, con un coste|Se cumple, pero obliga a ceder algo.
No, salvo si…|Existe una condición capaz de cambiar el resultado.
Sí, y además…|El resultado abre una oportunidad inesperada.
No, pero…|Una alternativa emerge pese al resultado negativo.
Aún no|El desenlace depende de lo que ocurra después.
Indeterminado|Hace falta una pista adicional antes de decidir.`)
};
// Keep original card IDs. Existing saved cards keep titles, meaning and art.
const originalCounts=Object.fromEntries(Object.entries(DECKS).map(([id,d])=>[id,d.cards.length]));
for(const [id,rows] of Object.entries(MORE_CARDS)){
 const d=DECKS[id],offset=d.cards.length;
 d.cards.push(...rows.split('\n').map((line,i)=>{const [title,meaning]=line.split('|');return {id:String(offset+i),title,meaning};}));
}
for(const [id,d] of Object.entries(NEW_DECKS))DECKS[id]=deck(d.label,d.icon,d.color,d.rows);
const expandedArt=new Map();
for(const [sheet,cells] of EXPANSION_SHEETS.entries())for(const [index,[id,cardId]] of cells.entries()){
 expandedArt.set(id+':'+cardId,{file:'oracle-cards-expansion-'+String(sheet+1).padStart(2,'0')+'.webp',index,x:(index%4)*100/3,y:Math.floor(index/4)*100/5});
}
// Row-major positions in the original 4 × 6 illustration sheet. Stable deck keys, not draw order.
export const DECK_ART=Object.freeze({
 lineage:Object.freeze({index:0,color:'#8fb7ff',back:'#234a8a'}),
 vocation:Object.freeze({index:1,color:'#ffc276',back:'#8b4e14'}),
 origin:Object.freeze({index:2,color:'#b9a2ff',back:'#49317b'}),
 personality:Object.freeze({index:3,color:'#e2a2eb',back:'#672b70'}),
 inclination:Object.freeze({index:4,color:'#b7cf7e',back:'#48632a'}),
 bond:Object.freeze({index:5,color:'#66d9c6',back:'#09635c'}),
 past:Object.freeze({index:6,color:'#d9a475',back:'#75401e'}),
 goal:Object.freeze({index:7,color:'#f3d16b',back:'#80601a'}),
 secret:Object.freeze({index:8,color:'#cc8be0',back:'#54245f'}),
 environment:Object.freeze({index:9,color:'#76dc94',back:'#236a3a'}),
 site:Object.freeze({index:10,color:'#8fd4f6',back:'#245d79'}),
 faction:Object.freeze({index:11,color:'#f2aa6d',back:'#80411f'}),
 culture:Object.freeze({index:12,color:'#7be4bb',back:'#256f58'}),
 situation:Object.freeze({index:13,color:'#b6c8d8',back:'#435a72'}),
 obstacle:Object.freeze({index:14,color:'#ff9c9b',back:'#852e35'}),
 twist:Object.freeze({index:15,color:'#fa819d',back:'#95233f'}),
 reward:Object.freeze({index:16,color:'#ffe293',back:'#947017'}),
 object:Object.freeze({index:17,color:'#bce3de',back:'#496d60'}),
 power:Object.freeze({index:18,color:'#ff9c5e',back:'#a34413'}),
 cost:Object.freeze({index:19,color:'#e2a6bc',back:'#793d56'}),
 action:Object.freeze({index:20,color:'#a5afff',back:'#3c458e'}),
 disposition:Object.freeze({index:21,color:'#7bc9d9',back:'#166078'}),
 theme:Object.freeze({index:22,color:'#c6a9f3',back:'#665394'}),
 answer:Object.freeze({index:23,color:'#c0c6ff',back:'#2a3269'}),
 ...Object.fromEntries(Object.entries(NEW_DECKS).map(([id,d],i)=>[id,Object.freeze({index:24+i,color:d.color,back:d.back})]))
});
export function deckArt(deck){
 const art=DECK_ART[deck];if(!art)return null;
 const special=NEW_DECKS[deck]&&expandedArt.get(deck+":0");
 return special?{...art,file:special.file,x:special.x,y:special.y}:{...art,x:(art.index%4)*100/3,y:Math.floor(art.index/4)*100/5};
}
// Individual artwork is keyed by the original card id, independent of edited titles and shuffle order.
const CARD_ART_SHEETS = Object.freeze([
 ['lineage','vocation'],
 ['theme','answer'],
 ['origin','personality'],
 ['obstacle','twist'],
 ['past','goal'],
 ['inclination','bond'],
 ['environment','site'],
 ['site','faction'],
 ['reward','object'],
]);
export function cardArt(deck,cardId){
 if(!DECKS[deck]?.cards.some(c=>c.id===cardId))return null;
 const expanded=expandedArt.get(deck+':'+cardId);if(expanded)return {...expanded};
 if(Number(cardId)>=originalCounts[deck])return null;
 const sheet=CARD_ART_SHEETS.find(pair=>pair.includes(deck));
 if(!sheet || !DECKS[deck]?.cards.some(card=>card.id===cardId))return null;
 const index=sheet.indexOf(deck)*10+Number(cardId);
 return {file:'oracle-cards-'+sheet.join('-')+'.webp',index,x:(index%4)*100/3,y:Math.floor(index/4)*100/5};
}
export const TYPES={
 npc:{label:'PNJ',icon:'♟',slots:['lineage','vocation','origin','personality','inclination','bond','past','goal','secret']},
 encounter:{label:'Encuentro',icon:'⚔',slots:['site','situation','actor','disposition','action','stakes','obstacle','twist','reward','consequence']},
 mission:{label:'Misión',icon:'⚑',slots:['situation','goal','faction','stakes','obstacle','twist','reward','consequence']},
 story:{label:'Historia',icon:'☾',slots:['origin','past','bond','situation','goal','stakes','twist','consequence','theme']},
 location:{label:'Lugar',icon:'⌖',slots:['environment','site','culture','past','secret','situation']},
 organisation:{label:'Facción',icon:'⚜',slots:['faction','culture','goal','bond','obstacle','secret']},
 relic:{label:'Reliquia',icon:'◆',slots:['object','past','power','cost','secret']},
 oracle:{label:'Oráculo',icon:'✦',slots:['answer','action','theme','twist']},
 free:{label:'Libre',icon:'✧',slots:[]}
};
export const NAME_STYLES={common:'Normal',mystic:'Místico',infernal:'Infernal',elf:'Élfico',dwarf:'Enano',ancient:'Antiguo',place:'Lugar',title:'Título'};
const names={
 common:[['Ald','Mar','Edr','Bren','Lor','Tav','El','Ir','Ner','Rav'],['en','a','ik','ia','on','el','an','is']],
 mystic:[['Vael','Aeth','Ith','Syr','Nym','Oph','Ery','Zael'],['ira','ion','eth','ara','iel','yn','or']],
 infernal:[['Zar','Mal','Vex','Draz','Khar','Neth','Vor','Ash'],['khûn','arek','hara','rath','zor','ith','ax']],
 elf:[['Ael','Lia','Thael','Syl','Elen','Faer','Myr','Leth'],['wyn','ian','riel','is','ael','ora','thir']],
 dwarf:[['Brun','Dorn','Krag','Bald','Grom','Thar','Rund','Harn'],['dur','grim','rik','mund','gar','dain','or']],
 ancient:[['At','Sere','Om','Ish','Nara','Uru','Esh','Amon'],['esh','ara','oth','un','at','em','ir']],
 place:[['Valle','Bosque','Puerta','Santuario','Torre','Isla','Calzada','Colina'],['de la Bruma','del Alba','de Ceniza','del Silencio','de los Ecos','del Juramento','de Cristal']],
 title:[['El Guardián','La Voz','El Peregrino','La Sombra','El Portador','La Tejedora','El Heraldo','La Custodia'],['del Umbral','de las Lunas','de la Sal','del Alba','del Ocaso','del Velo','del Eco']]
};
export function randomIndex(n,cryptoSource=globalThis.crypto){
 if(!Number.isInteger(n)||n<1||n>0x100000000)throw Error('Mazo sin cartas disponibles');
 const max=0x100000000,limit=max-max%n,a=new Uint32Array(1);do{cryptoSource.getRandomValues(a);}while(a[0]>=limit);return a[0]%n;
}
export function generateName(style='common',previous='',rng=randomIndex){
 const parts=names[style]||names.common,all=parts[0].flatMap(a=>parts[1].map(b=>a+(['place','title'].includes(style)?' ':'')+b)).filter(x=>x!==previous);
 return all[rng(all.length)];
}
export function emptyDraft(type='npc'){return {id:null,type:TYPES[type]?type:'npc',name:'',story:'',question:'',state:'prepared',cards:[],last:[],style:'common',character:null,portrait:null};}
export function drawCard(draft,deckId,context=DECKS[deckId]?.label,rng=randomIndex,exclude=null){
 const d=DECKS[deckId];if(!d)throw Error('Mazo desconocido');
 const used=new Set(draft.cards.filter(c=>c.deck===deckId).map(c=>c.cardId)),pool=d.cards.filter(c=>!used.has(c.id));if(!pool.length)throw Error('No quedan cartas en este mazo');
 const candidates=pool.filter(c=>c.id!==exclude),c=(candidates.length?candidates:pool)[rng(candidates.length||pool.length)];
 return {id:globalThis.crypto.randomUUID(),deck:deckId,cardId:c.id,context:context||d.label,title:c.title,meaning:c.meaning,originalTitle:c.title,originalMeaning:c.meaning,interpretation:'',locked:false};
}

/* Guided slots are derived from saved cards, so reloads never restart the sequence. */
export function nextGuidedDeck(draft){
 return (TYPES[draft.type]?.slots||[]).find(deck=>!draft.cards.some(card=>card.deck===deck))||null;
}
export function fanCandidates(draft,deck){
 const d=DECKS[deck];if(!d)return [];
 const used=new Set(draft.cards.filter(c=>c.deck===deck).map(c=>c.cardId)),pool=d.cards.filter(c=>!used.has(c.id));
 const previous=!used.size?draft.last?.find(c=>c.deck===deck)?.cardId:null,filtered=pool.filter(c=>c.id!==previous);
 return (filtered.length?filtered:pool).map(c=>c.id);
}
export function shuffledFan(draft,deck,rng=randomIndex){
 const cards=fanCandidates(draft,deck);
 for(let i=cards.length-1;i>0;i--){const j=rng(i+1);[cards[i],cards[j]]=[cards[j],cards[i]];}
 return cards;
}
// Limit the visual fan, not the pool of possible cards. A fresh shuffle gives
// every available card an equal chance to appear on the table.
export function tableFan(draft,deck,rng=randomIndex,limit=12){return shuffledFan(draft,deck,rng).slice(0,limit);}
export function pickFanCard(draft,deck,cardId){
 if(draft.cards.length>=60)throw Error('Máximo de 60 cartas por tirada');
 if(draft.type!=='free'&&nextGuidedDeck(draft)!==deck)throw Error('Esta baraja ya no corresponde al paso actual');
 if(!fanCandidates(draft,deck).includes(cardId))throw Error('Carta no disponible');
 const c=DECKS[deck].cards.find(c=>c.id===cardId);
 const card={id:globalThis.crypto.randomUUID(),deck,cardId:c.id,context:DECKS[deck].label,title:c.title,meaning:c.meaning,originalTitle:c.title,originalMeaning:c.meaning,interpretation:'',locked:false};
 return {...draft,cards:[...draft.cards,card]};
}
export function addCard(draft,deck,rng=randomIndex){
 if(draft.cards.length>=60)throw Error('Máximo de 60 cartas por tirada');
 return {...draft,cards:[...draft.cards,drawCard(draft,deck,DECKS[deck]?.label,rng,draft.cards.some(c=>c.deck===deck)?null:draft.last?.find(c=>c.deck===deck)?.cardId)]};
}
export function rerollCard(draft,id,rng=randomIndex){
 const old=draft.cards.find(c=>c.id===id);if(!old||old.locked)return draft;
 const copy={...draft,cards:draft.cards.filter(c=>c.id!==id)};
 const next=drawCard(copy,old.deck,old.context,rng,old.cardId);
 if(next.cardId===old.cardId)return draft;
 return {...draft,cards:draft.cards.map(c=>c.id===id?next:c)};
}
export function fillSpread(draft,rng=randomIndex){
 let next={...draft,cards:[...draft.cards]};const slots=TYPES[next.type].slots;
 for(const [i,deck] of slots.entries()){
  if(next.cards.some(c=>c.deck===deck))continue;if(next.cards.length>=60)break;
  const previous=next.last?.find(c=>c.deck===deck);
  next.cards.push(drawCard(next,deck,DECKS[deck].label,rng,previous?.cardId));
 }return next;
}
export function rerollSpread(draft,rng=randomIndex){if(!draft.cards.length)return fillSpread(draft,rng);let next=draft;for(const c of draft.cards)if(!c.locked)next=rerollCard(next,c.id,rng);return next;}
export function resetSpread(draft){const next=emptyDraft(draft.type);next.last=draft.cards.length?draft.cards.map(({deck,cardId})=>({deck,cardId})):draft.last||[];return next;}
export function encounterMeta(draft){return {version:1,type:draft.type,question:draft.question||'',state:draft.state||'prepared',cards:structuredClone(draft.cards),...(draft.character?{character:structuredClone(draft.character)}:{}),...(draft.portrait?.catalogId?{portrait:{catalogId:draft.portrait.catalogId,lineageId:draft.portrait.lineageId,vocationId:draft.portrait.vocationId}}:{})};}
export function fromEntry(entry){let m=entry.oracleEncounter;return {...emptyDraft(m.type),id:entry.id,name:entry.name||'',story:entry.descriptionMarkdown||'',question:m.question||'',state:m.state||'prepared',cards:structuredClone(m.cards||[]),character:m.character?structuredClone(m.character):null,portrait:entry.imageId?{kind:'existing',imageId:entry.imageId,...(m.portrait||{})}:null};}
export const isEncounter=e=>e?.oracleEncounter?.version===1&&Object.hasOwn(TYPES,e.oracleEncounter.type);
