# La Forja del Narrador · versión candidata (rama nuevoestilo_04122026)

**Estado: candidata integrada; pendiente validación con una copia real y publicación definitiva.**

La nueva entrada es `index.html`. La interfaz anterior se conserva en `legacy.html` y mantiene su almacenamiento independiente. Sus seis scripts exclusivos se archivan bajo `compat/` sin alterar su contenido. `dungeon.js` y `styles.css` siguen siendo dependencias compartidas por el editor de mazmorras. No importar copias candidatas en el legado. Para probar en local, ejecutar `python -m http.server 8000`, abrir `http://localhost:8000/` e importar una copia ZIP en Datos y copias. No usar una copia privada en GitHub Actions.

Consulta [la puerta de lanzamiento y paridad pendiente](docs/FASE-16-CONSOLIDACION.md). El alcance local de recuperación, el generador y la interfaz han superado la integración sintética. La conexión remota no está migrada y la copia privada aún requiere validación local. No se retira la vía de recuperación hasta que se cumplan esas condiciones.

---

# La Forja del Narrador · v2.15.5

Versión de consolidación basada en v2.13.0.

## Diario

- Historia se conserva como mapa mental por capítulos y pasa a vivir dentro de **Diario**.
- Nuevo apartado **Misiones** con Principal, Secundaria y Tarea/Recado.
- Requisitos separados para aparecer, continuar y completar; admite **Falta información** para contenido descubierto antes de tiempo.
- Hitos con requisitos propios y referencias a escenas, marcadores y sucesos de Historia.
- Las misiones crean una ficha sincronizada en **Cuaderno > Misiones**, compartiendo los mismos capítulos.
- Plantillas de misión, duplicación y rutas de dependencia.

## Atlas

- Los marcadores pueden asociar varias misiones/hitos y abrir sus fichas en el panel lateral del propio Atlas.
- El editor de marcador está dividido en secciones plegables; sólo Información básica se abre inicialmente.
- Relaciones Diario ↔ Atlas sincronizadas en ambos sentidos.
- Duplicación de escenas y marcadores.

## Mesa de DM

- Nueva vista de sesión con escena actual, misiones abiertas, nodos de Historia disponibles, día de campaña y actividad reciente.
- Accesos directos a edición completa de Atlas, Diario, Cuaderno, Mundo y Calendario; no bloquea ninguna herramienta.

## Herramientas generales

- Buscador global con Ctrl/⌘+K.
- Deshacer con Ctrl/⌘+Z y botón dedicado.
- Papelera reciente con restauración.
- Duplicación ampliada en Historia, Mundo y Atlas.
- Ajustes responsive para Diario, Mesa de DM y los nuevos editores.

## Compatibilidad

- Conserva campañas y datos de las versiones v2.13.0 y anteriores.
- No elimina la lógica existente de Historia, Mundo, Atlas, Personalidad, Batalla ni proyección LAN.


## v2.14.1 — optimización de interfaz
- Diario e Historia compactados; ayuda trasladada a tooltip.
- Cuaderno recupera la ficha lateral en escritorio.
- Mundo y Atlas usan cabeceras y controles más densos.
- Referencias de Misiones reorganizadas como árboles plegados.
- Laterales de Atlas redimensionables.
- Editor de marcadores conserva asociación/creación de fichas del Cuaderno de forma visible.


## v2.14.3 — jerarquías por niveles y objetos de organización

- Organizaciones con filas/niveles reales y varios personajes en la misma fila.
- Dependencia de toda la fila superior o de personas concretas de niveles superiores.
- Nombres opcionales, orden y gestión de niveles.
- Nueva pestaña Objetos con fichas de Elementos del Cuaderno reutilizables.
- Migración automática de jerarquías antiguas sin perder personajes ni cargos.


## v2.14.3
- Corrige el desplazamiento vertical de Mundo → Organizaciones.
- Objetos de organización con imagen, descripción, utilidad, forma de encontrarlo, miembros asociados y notas.
- Las misiones pueden vincular objetos de organizaciones desde Referencias de campaña; la relación se muestra automáticamente en el objeto.


## v2.15.0 — Batalla y presentación de jugadores
- Perfiles de jugadores por campaña con foto y estadísticas privadas del DM.
- Batalla proyectada como banda horizontal sobre el mapa: jugadores a la izquierda y marcadores seleccionados a la derecha.
- Las imágenes de batalla se muestran completas, sin recorte.
- Los marcadores seleccionados para batalla se hacen visibles temporalmente durante el combate.
- Nueva función «Mostrar imagen» para proyectar una imagen de una ficha en grande y retirarla cuando quiera el DM.
- Visor local de imágenes en grande para el DM al pulsar fotografías en Atlas/Mundo.


## v2.15.1
- Corrige el editor responsive de jugadores y la banda de Batalla en la proyección.
- Mostrar imagen prioriza la escena actual y organiza el resto en Archivo plegable.
- Una instalación sin datos comienza vacía y abre el creador de campaña, sin campaña demo.


## v2.15.5 — encuadre de jugadores

- Vista previa de jugador en formato retrato.
- Modos de imagen Completa y Rellenar marco.
- En Rellenar marco, la imagen se puede arrastrar para elegir el encuadre.
- El encuadre se guarda por jugador y se reutiliza en la banda de Batalla.
