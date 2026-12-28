// Linaje | acción | daño | habilidad | táctica | reacción | botín
export const signatures=Object.fromEntries(`Lobo|Desgarro de tendón|cortante|Reconoce a cada miembro por su aullido|Separa al rezagado del grupo|Salta al flanco de quien le da la espalda|Colmillo de alfa
Oso|Abrazo triturador|contundente|Localiza alimento bajo tierra|Acorrala contra un obstáculo|Se yergue para frenar una carga|Garra de oso cavernario
Lince|Garra de emboscada|cortante|Distingue un susurro a gran distancia|Cae sobre la presa desde una altura|Salta fuera del alcance de una segunda estocada|Mechón de oreja moteada
Búho|Garra nocturna|perforante|Vuela sin hacerse oír|Se acerca por el ángulo ciego|Despliega las alas para deslumbrar al perseguidor|Pluma de vuelo silencioso
Araña|Inyección paralizante|veneno|Lee vibraciones en sus hilos|Conduce a la presa a una red|Se descuelga de un hilo al sentir fuego|Madeja de seda tensora
Víbora|Colmillo ponzoñoso|veneno|Sigue rastros con la lengua|Finge reposo antes de saltar|Se enrosca al sentir pisadas|Ampolla de ponzoña
Escorpión|Estocada de cola|veneno|Percibe vibraciones con las patas|Sujeta con las pinzas antes de picar|Eleva la cola al quedar rodeado|Segmento de aguijón
Cocodrilo|Giro mortal|contundente|Acecha con solo los ojos fuera del agua|Arrastra al objetivo hacia aguas profundas|Sacude la cola si lo flanquean|Placa dorsal de cocodrilo
Tiburón|Dentellada de fondo|perforante|Sigue un rastro de sangre diluida|Ataca desde debajo de la presa|Acelera al detectar una herida|Hilera de dientes blancos
Pulpo|Abrazo abisal|contundente|Imita la textura del fondo|Inmoviliza varios miembros a la vez|Expulsa tinta al escapar|Saco de tinta abisal
Serpiente marina|Anillo de presión|contundente|Aguanta largas inmersiones|Envuelve a la presa bajo el oleaje|Se sumerge cuando le apuntan|Escama nacarada
Cangrejo|Tenaza de arrecife|cortante|Se entierra en arena mojada|Avanza de lado para cerrar la salida|Cubre los ojos con una pinza|Caparazón azul
Explorador|Tiro de ballesta|perforante|Lee marcas de sendero cifradas|Alterna disparos y cambios de cobertura|Corta una cuerda de trampa al ser perseguido|Brújula de latón
Gólem|Martillo monolítico|contundente|Reconoce la firma de su creador|Bloquea el acceso con su cuerpo|Ancla los pies al recibir un empujón|Runa de animación
Dragón|Coletazo imperial|contundente|Reconoce el olor de los metales|Barre el perímetro de su tesoro|Cubre el cuello con un ala|Escama del corazón
Caballero espectral|Filo del réquiem|necrótico|Percibe juramentos rotos|Reta al adversario mejor armado|Se vuelve bruma al oír una campana|Espuela funeraria
Jabalí|Tajo de colmillo|cortante|Detecta madrigueras ocultas|Abre una brecha en la primera fila|Gira y carga contra su perseguidor|Cerda de lomo acerada
Zorro ártico|Presa de ventisca|perforante|Borra sus huellas con la cola|Atrae al rival hacia la nieve blanda|Se pierde en una nube de polvo blanco|Bigote de escarcha
Águila real|Desgarro en vuelo|cortante|Lee corrientes ascendentes|Ataca con el sol a su espalda|Suelta la presa para esquivar un tiro|Pluma de corona dorada
Hiena|Presa rompehuesos|contundente|Identifica carroña a favor del viento|Desgasta al rival por turnos|Finge retirarse al ver refuerzos|Mandíbula de hiena
Murciélago gigante|Chillido sónico|trueno|Distingue el latido de una presa|Alterna pasadas rasantes con ascensos|Emite un pulso al apagarse la luz|Hueso resonante
Rana arborícola|Patada de salto|contundente|Cambia de tono entre el follaje|Encadena saltos entre ramas|Se adhiere al reverso de una hoja al detectar peligro|Glándula de savia
Tiburón martillo|Choque de proa|contundente|Localiza presas enterradas en arena|Fija la presa contra el fondo|Bate la cola para levantar sedimento|Cartílago de espátula
Morena|Presa de grieta|perforante|Reconoce rutas entre corales|Muerde sin abandonar su guarida|Cierra las fauces sobre lo que invade su grieta|Piel de arrecife
Dríade|Agujas de acacia|perforante|Habla a través de hojas cercanas|Enreda los pies del rival antes de acercarse|Hace brotar espinas donde cae su sangre|Brote de árbol cantor
Fénix|Pico solar|fuego|Reconoce el último rescoldo de una hoguera|Traza círculos de fuego para dividir al grupo|Se envuelve en llamas al caer herido|Ceniza de renacimiento
Minotauro|Testarazo de asedio|contundente|Rastrea el aliento en túneles|Carga por el pasillo más largo|Desvía el arma rival con un cuerno|Anillo de bronce laberíntico
Ondina|Cuchilla de espuma|cortante|Lee recuerdos en agua estancada|Empuja hacia una corriente adversa|Alza una cortina de agua ante un disparo|Lágrima de marea
Ent|Mazazo de rama|contundente|Oye voces a través de la madera|Encierra al rival entre raíces|Sacude las ramas para apartar trepadores|Anillo de madera viva
Elemental de hielo|Cisma polar|frío|Ve a través de capas de hielo|Congela las rutas de retirada|Proyecta astillas cuando le golpean|Corazón de hielo perpetuo
Gárgola|Caída de cantería|contundente|Localiza fisuras en la piedra|Espera inmóvil sobre una cornisa|Se aferra al muro cuando pierde altura|Ojo de basalto
Banshee|Eco del duelo|necrótico|Distingue la pena en una voz|Aísla a quien responde a su canto|Devuelve en un grito la última palabra oída|Broche de luto`.split('\n').map(s=>s.split('|')).map(([name,...rest])=>[name,rest]));
export const fieldcraft=['Cruza la hojarasca sin ruido','Reconoce hongos luminosos','Encuentra refugios bajo el hielo','Anticipa desprendimientos','Localiza agua bajo las dunas','Distingue suelo firme entre juncos','Detecta cámaras tras los muros','Se orienta por la dirección del viento','Reconoce frutos tóxicos','Anticipa el oleaje','Navega por corrientes profundas','Recuerda los horarios de patrulla','Distingue túneles por su temperatura','Percibe grietas de lava','Siente distorsiones del tiempo','Memoriza rutas de escape'];
export const natures=[['De la senda roja','Del valle oculto','De la primera lluvia','De las tierras altas'],['De la luna rota','Del pacto antiguo','Del ocaso eterno','De los siete sellos'],['Aura de relámpagos','Sombra gemela','Cresta de obsidiana','Voz de cien ecos']];
export const attitudes=['Vengativo','Dominante','Implacable','Beligerante','Tolerante','Juguetón'];
export const tactics=['Rompe la formación enemiga','Presiona a quien mantiene la concentración','Corta el acceso a la retaguardia','Castiga a quien intenta retirarse','Fuerza un duelo en terreno estrecho','Encadena asaltos sin dar tregua'];
