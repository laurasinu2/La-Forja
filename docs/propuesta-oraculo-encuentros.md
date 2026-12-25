# Oráculo narrativo y Encuentros — propuesta de diseño

Fecha: 25/12/2026. Estado: propuesta para acordar antes de implementar. No modifica la aplicación.

## Requisitos del usuario

- Mesa de cartas animada, no tabla de resultados, con diferentes mazos y categorías narrativas para improvisar PNJ, historias, trasfondos, clases, inclinaciones, giros, ganchos, encuentros y construcción del mundo.
- Robar cartas por contexto y rehacer una carta, una tirada o todas las cartas. Aleatoriedad fresca incluso después de reiniciar tirada, sesión o navegador, sin un orden fijo. 
- Construir progresivamente una ficha compatible con Cuaderno; todos los campos son editables. Generador aleatorio de nombres por estilo (normal, místico, infernal y otros).
- Ficha final con nombre primero, historia final editable por el DM inmediatamente debajo y después resultados de cartas agrupados por contexto; conservar interpretaciones propias.
- Nueva sección Mundo > Encuentros con tarjetas visuales, reutilizables dentro de Cuaderno y seleccionables como fuente de marcador del Atlas con la misma facilidad que Bestiario. Al pulsar un marcador, abrir solo su ficha; nunca duplicar la interfaz de la app.

## Referentes investigados

Referencias de mecánicas generales y no de contenido para copiar. Barajas, textos, ilustraciones e identidad visual originales de La Forja.

- [Fatum Fantasy](https://www.fatumcards.com/es/product-page/fatum-fantasy-lite): clases, orígenes, vínculos y sucesos cruzados para construir personajes.
- [GM Oracle](https://www.fatumcards.com/product-page/gm-oracle): improvisación de personajes, eventos, fe, objetos y aventuras.
- [Decuma](https://goldenlassogames.com/pages/decuma): relaciones, lugares y conflictos de ambientación.
- [The Story Engine: Deck of Worlds](https://storyenginedeck.com/collections/deck-of-worlds-worldbuilding-prompts): combinación de ámbitos geográficos, cultura, historia y acontecimientos.
- [Mythic GME](https://www.wordmillgames.com/page/mythic-gme.html): preguntas de oráculo, sorpresas y claves interpretativas.
- [GameMaster’s Apprentice](https://www.larcenousdesigns.com/gma): inspiración modular de rasgos, encuentros y aventuras.
- Referencias aportadas por el usuario: Fatum Masquerade Tarot, Dark Myths, Eastern Winds y Solo Tabletop Oracle; la idea de combinar resultado, intención, tema, actitud y otros matices en cartas sin tablas visibles.

## Propuesta de UX

Acceso desde Mundo > Encuentros > Nueva tirada, y botón discreto Oráculo desde el modo partida/Atlas. Mostrar solo el modo elegido y ofrecer mesa libre.

- Tirada rápida (3 cartas), guiada (estructura por tipo) y libre (cualquier mazo, cualquier cantidad).
- Tipos de tirada: PNJ, encuentro, gancho de misión, giro narrativo, historia/trasfondo, lugar/facción, reliquia, misterio, consulta de oráculo.
- Mesa de tapete oscuro con bordes dorados y mazos distinguibles por color y símbolo; cartas propias ilustradas con animación breve de barajar/deslizar/voltear; disposición adaptable con lectura ampliada, sin listas interminables. Respeta reducción de movimiento.
- Acciones: robar, fijar/desfijar carta, repetir una carta (evitar la inmediata), repetir cartas no fijadas, eliminar/añadir cartas, reiniciar mesa con confirmación si se perdería trabajo, deshacer última acción, editar interpretación sin perder resultado original.
- Cada carta: título, ilustración o motivo, significado breve general y sugerencia contextual; posibilidad de ampliar el significado y editar interpretación. No fuerces una interpretación final.
- Nombre manual o generado por estilo (común, místico, infernal, élfico, enano, antiguo, exótico, títulos/lugares); repetir solo nombre.
- Guardado local de borrador y sincronización conforme al mecanismo real de la app; la opción de guardar ficha final no crea duplicados por reintento.

## Familias originales de cartas propuestas

Identidad (linaje/especie, profesión/clase, origen, personalidad, inclinación moral, fe), relaciones (aliado, rival, deuda, vínculos, reputación), destino (pasado, situación, deseo, miedo, secreto, obstáculo, giro, futuro), escenario (bioma, lugar, ambiente, clima, tradición, facción, conflicto, fenómeno), recompensa/amenaza (objeto, reliquia, pista, precio, peligro, consecuencia), oráculo (respuesta con matiz, acción, intención, tema, disposición, distancia, experiencia y foco).
Temas ampliables: fantasía clásica, misterio/terror, oriental, mitología, intriga, naturaleza; mazos seleccionables y mezclables, personalizables posteriormente.

## Aleatoriedad

Usar Web Crypto para obtener índices uniformes (muestreo por rechazo) y Fisher–Yates cuando se baraje un mazo. No usar fechas, identificadores de campaña ni semillas fijas. Robar sin reemplazo dentro de un mazo durante una tirada; volver a barajar al agotar o reiniciar. Evitar repetir inmediatamente una carta al volverla a robar si existen alternativas; guardar huella de la última secuencia para evitar repetir una tirada completa consecutiva incluso después de recargar donde haya persistencia. No prometer que jamás se repetirá ninguna combinación histórica: un espacio finito de combinaciones y aleatoriedad sin sesgo no lo permiten; repeticiones lejanas pueden existir. Ningún reset debe devolver un orden predeterminado.

## Modelo e integración a verificar antes de programar

- Entidad de encuentro con identificador estable, campaña, nombre, tipo, historia final, notas privadas, imagen opcional, etiquetas, estado (borrador/preparado/usado/archivado) y resultados de cartas. Resultado: id de carta/mazo, contexto, texto propio de la carta o snapshot versionado, interpretación editable, orden, fijada.
- Un solo registro canónico; Mundo, Cuaderno y Atlas acceden a la misma ficha, no a copias independientes. Mantener compatibilidad con el registro central y referencias; verificar esquema y rutas actuales antes de migrar.
- Biblioteca de encuentros como cards con filtros, búsqueda, categorías y opción de copiar/preparar/archivar. Crear marcador desde el árbol de fuentes del Atlas con nombre e imagen de la ficha por defecto; al hacer clic abrir ficha lateral reutilizada, sin iframe de toda la app. Aplicar visibilidad existente (DM/visible/con luz) y reglas de proyección; privado por defecto.
- En modo partida: abrir oráculo sin salir de escena ni pausar el reloj; guardar y colocar marcador desde la escena actual; no generar combate ni estadísticas automáticamente a menos que el DM lo solicite.
- Posibilidad futura de vincular a historia, tramas, misiones, lore y entidades existentes; no obligar a crear una ficha de bestiario nueva.
- Validar guardado, restauración, borrado/archivado, enlaces y seguridad de proyección; pruebas de aleatoriedad, límites de mazos, reinicios, bloqueo de cartas y navegación.

## Decisiones de producto pendientes

- Recomendación: catálogo inicial de cartas originales e ilustradas en español, fantasía medieval con misterio y terror; independiente de servicios de IA, preparado para expansión. El DM escribe la historia final (puede ofrecerse síntesis opcional más adelante, nunca sobrescribir).
- Recomendación: encuentros persistentes que pueden reutilizarse en distintos puntos y escenas; marcar como usado no borra ficha ni sus vínculos.
- Confirmar si se desea implementar ya y cuál será la primera familia temática prioritaria; se puede empezar con valores recomendados sin exigir más datos.
