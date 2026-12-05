# Fase 16A · Consolidación y puerta de lanzamiento

En la rama nuevoestilo_04122026, index.html pasa a ser el inicio común de la versión candidata. forja.html conserva los enlaces existentes como alias. La página anterior se conserva byte por byte como legacy.html, con sus scripts y almacenamiento original. Las antiguas URL ?player=1 y ?projection=1 se redirigen allí. No abrir una campaña candidata con el editor antiguo ni alternar ediciones de una misma campaña entre las bases. No se fusiona main, no se activa la migración automáticamente.

## Paridad pendiente (bloquea retirada de la versión antigua)
| Área | Estado candidato | Falta antes de retirar legado |
|---|---|---|
| Cuaderno y Mundo | búsqueda, edición básica, entidades y relaciones | CRUD general, edición rica, inventario, personalidad, estadísticas, medios, jerarquías y objetos |
| Diario e Historia | reglas, hitos y vínculos consultables | editores completos, sincronización Cuaderno/Diario, requisitos y mapa mental existente |
| Atlas | navegación, colocación, luces y combate | creación/duplicación de escenas y marcadores, dibujo de mapas y mazmorras, edición de niebla, objetos y hojas internas |
| Datos | importación ZIP, integridad, exportación comprobada | pruebas reales de copia privada y almacenamiento auxiliar no contenido en el ZIP, creación de campañas, papelera/restauración |
| Jugador | proyección local candidata | validar redacción visual, paridad de presentación antigua; conexión remota requiere autorización real |
| Sesión | reloj, combate, dados, mesa | rendimiento, accesibilidad y pruebas prolongadas |
| Generador | 21 plantillas y primera cadena | ampliar tablas y editar conjuntos |
No se elimina ningún módulo legado. No hay sincronización bidireccional de datos entre bases. La conservación de campos en el ZIP no equivale a disponer de todos los editores.

## Pruebas y recuperación
- node --test tests/*.test.mjs; node tests/roundtrip_phase2.mjs; python -m unittest discover -s tests -p 'test_*.py'
- python -m pip install playwright; python -m playwright install chromium; python tests/browser_phase2.py; python tests/browser_release.py
- El test de lanzamiento usa exclusivamente campaña e imagen sintéticas. Comprueba persistencia de generación, deshacer, Atlas, reloj, combate, redacción de píxeles y exportación tras cambios. Smoke test de las páginas.
- El ZIP original privado debe probarse localmente, nunca subirlo a GitHub Actions. Conservarlo fuera del navegador; comparar exportación antes de editar con tools/audit_backup.py. Después de editar usar Verificar integridad actual y Exportar y verificar copia actual. La verificación actual comprueba estructura reconstruible, referencias de imágenes y hashes; no es una auditoría exhaustiva de todas las referencias narrativas.
- Cache offline: assets de ambas interfaces, sin cachear solicitudes privadas arbitrarias ni borrar caches de otras apps. No afirmar soporte offline hasta probar instalación/actualización y fallback.
- Bloqueo de lanzamiento: ejecutar pruebas nativas y navegador, verificar migración privada y paridad, resolver fallos, ensayar recuperación y aprobar retirada individual de módulos. No desplegar sobre main hasta cumplirlos.

## 16B · Primera ejecución real
En el commit 99d5196, GitHub Actions confirmó 170/170 pruebas nativas Node, 14 comprobaciones ZIP y 23/23 pruebas Python. Chromium no se instaló: ubuntu-latest pasó a 26.04, no compatible con Playwright 1.51.0. Se fija ubuntu-24.04; la segunda ejecución deberá confirmar IndexedDB y navegador. No se declaran superadas las pruebas omitidas. El despliegue de Pages de esa revisión terminó correctamente, pero no equivale a una validación funcional.

La revisión 16B añade una prueba de interacción del botón de iluminación, persistencia tras recargar, conexión entre ventanas, retirada de permiso y ocultación al cambiar campaña. La proyección invalida el fotograma y las solicitudes al cambiar opciones o iniciar guardado; evita aceptar solicitudes anteriores y publicar un fotograma compuesto con permisos anteriores. Pendiente resultado de Chromium.

Resultado verificado del commit fd1ed8e: ejecución 47531060431, éxito completo. 170 pruebas Node, 14 comprobaciones ZIP, 23 Python, 18 comprobaciones IndexedDB, 10 de integración Canvas/servicios y carga de 11 rutas. Datos sintéticos únicamente. Se añade a continuación la prueba de interacción de controles y revocación, que requiere nueva ejecución. No equivale a paridad, prueba de copia privada ni validación de seguridad remota.

La ejecución 47531244595 repitió correctamente las pruebas de motores e IndexedDB, pero agotó el tiempo esperando la escena visible en la nueva prueba de interfaz. Se refuerza la carga con img.decode(), se propagan errores de imagen al estado del Atlas, se serializa la navegación y se añade diagnóstico explícito de estado de página, selección y errores de consola. No se considera resuelta la regresión hasta confirmar la nueva ejecución.

## 16C · Primera migración de herramientas antiguas: niebla
El Atlas candidato incorpora Niebla, con pincel puntual para revelar/cubrir, creación rectangular mediante dos clics, apertura/cierre y retirada de zonas existentes, cubrir/revelar todo con confirmación y máscara atenuada de edición. Reutiliza fogBase, fogStrokes y fogZones originales, conserva el resto de datos, se guarda por revisión y permite Deshacer último cambio del Atlas. No descarta trazos al llegar al límite de 8000. La proyección conserva máscara opaca. Cuatro pruebas lógicas de preservación y validación; sintaxis y controles comprobados. Falta prueba real de interacción, pincel continuo, textura y ajuste de opacidad en interfaz; no se elimina atlas.js. La regresión de carga de escena continúa bloqueando la retirada del legado hasta verificar Chromium.

Resultado diagnóstico 47534207787: el Atlas seleccionó campaña a y escena s, pero Chromium informó EncodingError: The source image cannot be decoded. Se añade una recuperación de carga con Blob reconstruido desde los bytes de la imagen almacenada; no cambia el archivo ni su hash. La prueba comprueba igualdad de hash entre PNG sintético original y almacenado y añade interacción con niebla. Pendiente verificar que la recuperación resuelva la decodificación.

## 16B · Regresión crítica de importación de imágenes
La ejecución 47534500160 falló al comparar los bytes del PNG guardado con la imagen sintética independiente. La causa sospechada es Blob.slice(0,undefined,tipo), que se sustituye por límite explícito member.size y verificación de longitud y SHA-256 contra el miembro ZIP sin modificar. La comprobación de integridad compara además los medios originales con el ZIP archivado, y la exportación verificada se bloquea si difieren. Datos y copias ofrece recuperación explícita de imágenes vacías desde el ZIP original, exclusivamente si coinciden ID/metadatos y se verifica el digest; transacción CAS sin modificar fichas. Se rechazan diferencias en medios no vacíos. Prueba de regresión reproduce importación defectuosa y comprueba recuperación, conservación de ediciones e idempotencia. No se afirma que la causa quede confirmada ni corregida hasta nueva ejecución. No usar la candidata para reemplazar datos reales; conservar el ZIP externo original.

## 16C · Pincel continuo de niebla
Resultado verificado 47539004088: éxito completo, 174 Node, 16 ZIP, 23 Python, 18 IndexedDB, 17 comprobaciones de integración, 11 rutas e interacción de iluminación/proyección. Se confirma la conservación de bytes originales y recuperación de medios vacíos en datos sintéticos. Se añade pincel por arrastre con interpolación en píxeles, límite de 8000 trazos sin descartar datos, vista previa privada y guardado transaccional único por gesto. Escape, cancelación de puntero y pérdida de captura descartan borrador. Opacidad de niebla configurable únicamente para DM; proyección sigue siendo opaca. Pruebas lógicas de interpolación, límites y preservación; nueva prueba de navegador para arrastre, cancelación y persistencia. Queda por validar nueva ejecución y migración privada. No se elimina legado.

## 16C · Creación de escenas y marcadores
La ejecución 47539612248 pasó todas las pruebas, incluidas las del pincel continuo. Se añade Editar Atlas: crear escena raíz o hija, cargar imagen nueva PNG/JPEG/WebP/AVIF (hasta 50 MB y 100 megapíxeles), crear marcadores posicionados con categoría/visibilidad y vínculo opcional a escena o Cuaderno, renombrar escenas y marcadores sin cambiar IDs. Escenas nuevas cubiertas y no descubiertas. Operación aditiva con CAS, comprobación de registros existentes y nuevo medio atómico; deshacer última operación retira solo registro/medio añadido. Se añaden relaciones derivadas al documento de entidades ya persistido. No se modifica la imagen original. No hay reemplazo de imágenes, edición de vínculos existentes, duplicación, eliminación, edición de mazmorra ni objetos todavía. Se añaden pruebas lógicas y Chromium con datos sintéticos, pendientes de ejecución. Actualizado listado de caché offline; su funcionamiento sigue pendiente de prueba. main intacta.
