# Fase 1 · Protección y auditoría de datos

Base revisada: `b17e7f9ba2324b8064fef9b9cd5ced02bdc6349d` (2.15.7). Rama de trabajo: `nuevoestilo_04122026`.

## Alcance y reglas

Esta fase añade herramientas de auditoría de solo lectura y pruebas de regresión; no modifica el almacenamiento, los importadores, los datos activos ni la interfaz. No introduce IA ni dependencias de servidor. Ningún backup real, informe de auditoría, imagen privada ni credencial debe incluirse en GitHub. Las pruebas del repositorio usan exclusivamente datos ficticios.

## Almacenamiento actual

| Ubicación | Contenido | Código |
|---|---|---|
| IndexedDB `forja-narrador-storage` / `profiles` / clave `main`, versión 1 | Registro `{key, profile, savedAt}` con todo el perfil | `app.js`, líneas 1334–1367 |
| localStorage `forja-narrador-profile-v3` | Copia del perfil; puede omitir cadenas de imágenes grandes | `app.js`, 1377–1417 |
| localStorage `goblin-notebook-v2`, `goblin-notebook-v1` | Lectura de perfiles antiguos | `app.js`, 5 y 1405–1417 |
| IndexedDB `forja-narrador-media-v1` / `images`, versión 1 | Registros `id`, `blob`, `name`, `type`, `createdAt` | `atlas.js`, 776–819; `world.js`, 104–120 |
| IndexedDB `forja-object-image-library` / `assets` | Biblioteca de imágenes de objetos del editor de mazmorras | `dungeon.js`, 210–305 |
| IndexedDB `forja-folder-sync-v1` / `config` | Permiso/handle de carpeta de copias automáticas | `atlas.js`, 3957 y siguientes |
| localStorage y memoria | Autorización local, confianza del dispositivo, preferencias de paneles y snapshots de proyección | `app.js`, `atlas.js`, `workspace.js` |
| Cache Storage | Recursos de la PWA, no copia de seguridad de las campañas | `sw.js` |

## Esquema lógico del perfil

El perfil actual tiene versión 5 y contiene `theme`, `activeCampaignId` y `campaigns`. Cada campaña actual tiene versión 8. Los identificadores se deben conservar como cadenas opacas; el ámbito habitual es la campaña y, para miembros/niveles e hitos, también su entidad propietaria. El inventario generado por el auditor enumera **todos los caminos observados**, con tipos y frecuencias, incluidos campos desconocidos, datos anidados y preferencias. No es un esquema cerrado: una colección vacía no permite inferir sus campos y un campo ausente en el ZIP puede existir en otras instalaciones.

| Ruta de campaña | Contenido que debe conservarse |
|---|---|
| raíz | `id`, `version`, `campaignName`, `setupPlaceholder`, `createdAt`, `updatedAt`, `view`, `selectedId`, `search`, `notebookChapterFilter` |
| `entries[]` | Tipos y subtipos, jerarquía (`parentId`, `order`), capítulo, estado, textos originales/HTML/Markdown, diarios, conexiones, consumibles, objetos obtenibles, inventario comercial, detalles, estadísticas, comunicación y personalidad |
| `history` | Capítulos, sucesos, estados, coordenadas, requisitos, referencias a entradas, escenas y marcadores, selección |
| `diary` | Misiones, hitos, textos públicos y privados, aparición temprana, requisitos, modos all/any, estados, recompensas, referencias cruzadas y filtros |
| `world` | Criaturas, categorías, personajes, organizaciones, fotos, fichas, niveles jerárquicos, miembros, dependencias, objetos y selecciones |
| `atlas` | Escenas, jerarquías, dimensiones, `imageId`, proyectos de mapas, marcadores, fichas internas, referencias, objetos dibujados, trazos y zonas de niebla, categorías, navegación, combate, presentación, escenas plegadas, encuadres y preferencias |
| `players[]` | Perfiles, imágenes, estadísticas y encuadres |
| `gameCalendar`, `calendarEvents[]` | Día actual, configuración mensual, fechas y acontecimientos |
| `mindmapLayouts`, `mindmapLayoutVersion`, `mindmapLocationFilter` | Organización y posiciones del mapa mental |
| `dice` | Configuración, historial de tiradas y resultado anterior |
| `session`, `trash[]` | Notas, selección de partida y payload completo de objetos eliminados |
| `auth` | Hash y sal de contraseña; datos privados, no publicar |

El ZIP nativo (`atlas.js`) almacena `profile.json`, `media-index.json` (lista de `{id,name,type,path}`) y binarios `media/<id>`. El exportador usa ZIP sin compresión. El JSON por sí solo no contiene los binarios externos. Los proyectos pueden contener imágenes/ texturas inline y deben conservarse sin conversiones. Las referencias de Historia a marcadores usan `sceneId::markerId`; los requisitos del Diario usan `m:<missionId>`, `e:<eventId>` y `h:<missionId>:<milestoneId>`. No se deben normalizar, renumerar ni reparar referencias silenciosamente durante la auditoría.

## Hallazgos de persistencia (revisión estática)

| Prioridad | Hallazgo | Evidencia y propuesta de resolución |
|---|---|---|
| P0 | Guardado falso positivo | `app.js:1481–1508`: la cadena captura el error de IndexedDB y el `finally` muestra «Guardado». Mostrar éxito únicamente tras confirmar almacenamiento duradero; distinguir error y copia parcial. |
| P0 | Copia local reducida | `app.js:1377–1402`: elimina cadenas data URI grandes; `hydrateProfileFromIndexedDb` elige por `updatedAt`. Evitar seleccionar una copia incompleta sobre la completa; marcar integridad y revisión del snapshot. |
| P0 | Importación no atómica | `atlas.js:4197–4229`: restaura cada imagen antes de reemplazar perfil; omite archivos ausentes, y el lector no verifica CRC ni directorio central. Validar primero, importar en almacenamiento temporal y activar solo al confirmar todo; preservar rollback. |
| P0 | Normalización destructiva | `app.js:776–926`, `1160–1330`: varios objetos se reconstruyen con listas cerradas, límites, valores por defecto y eliminación de referencias. Por ejemplo la normalización de Atlas no conserva explícitamente `fogOpacity`, `rotationQuarterTurns`, `collapsedSceneIds` ni `worldCreatureOverrides`. Auditar round-trip real y conservar campos originales/extra; no confundir restauración con normalización. |
| P0 | Alcance del ZIP incompleto | `atlas.js:3934–3954`: enumera campos `imageId` concretos; no recorre papelera ni incluye biblioteca de objetos, permisos de carpeta ni todas las preferencias de dispositivo. Una copia íntegra del ZIP no certifica que toda la instalación esté respaldada. Exportar explícitamente medios necesarios para restaurar papelera y datos auxiliares pertinentes, sin exponer secretos. |
| P1 | Exportación susceptible a cambios concurrentes | `atlas.js:3934–3954`: selecciona IDs antes de esperar la lectura de medios y serializa perfil después; `exportZip` llama al guardado sin esperarlo. Capturar snapshot consistente, validar contra medios y emitir un manifiesto de integridad. |
| P1 | Escritura y cierre | `app.js:1481–1530,4564`: persistencia asíncrona con debounce y `pagehide`; no garantiza finalizar al cerrar, y la selección por fecha no equivale a control de concurrencia. Implementar revisiones, confirmación de transacción y estado pendiente. |
| P1 | Deshacer limitado | `workspace.js`: pila en memoria de snapshots (máx. 30, agrupación temporal), papelera limitada; el listener de cambio de campaña sí limpia la pila. Reforzar identidad de campaña en snapshot y persistir recuperación; no afirmar que hoy se reproducen pérdidas cruzadas. |
| P1 | Seguridad local | El rol y las credenciales se gestionan en el cliente; el perfil contiene hash/sal. La proyección debe recibir solo datos autorizados y no usar el perfil completo como mecanismo de permisos. |

No se corrigen estos riesgos alterando los datos vivos en fase 1. Se convierten en criterios de aceptación de las siguientes fases. Las referencias exactas de líneas corresponden a la revisión indicada al principio.

## Auditoría reproducible (Python 3, biblioteca estándar, sin internet)

Desde la raíz del repositorio:

```sh
python tools/audit_backup.py /ruta/privada/copia.zip > /ruta/privada/auditoria.json
python tools/audit_backup.py /ruta/privada/original.zip --compare /ruta/privada/candidata.zip
python -m unittest discover -s tests -v
```

En Windows puede utilizarse `py -3` en lugar de `python`. Mantén las rutas de copias e informes fuera del repositorio. Salida JSON y códigos de salida: 0 sin errores detectados (puede haber advertencias), 1 referencias inválidas/diferencias, 2 archivo/formato inválido o error de lectura. Un JSON sin multimedia es un control parcial, nunca certifica los binarios externos. El ZIP comprimido puede superar controles de integridad pero no lo admite el importador actual.

El auditor lee CRC y SHA-256 de cada miembro en streaming sin extraer archivos, detecta rutas peligrosas, duplicados, JSON ambiguo y medios ausentes, valida colecciones principales y referencias con su ámbito, detecta ciclos de jerarquías de entradas y escenas, e inventaría todas las rutas de datos. El comparador verifica recursivamente cada campo, incluido lo desconocido, valores nulos/booleanos, orden de listas y precisión decimal; verifica los metadatos multimedia por ID y el SHA-256 de binarios. No imprime textos de campaña, pero rutas, IDs y hashes siguen siendo información privada. No modifica ni repara ningún dato. No equivale a un comprobador exhaustivo de todas las reglas del motor o a un descodificador de imágenes. Las pruebas son sintéticas y no necesitan copias reales.

## Recuperación y puerta de entrada a fase 2

1. Conservar el ZIP original inalterado en al menos dos ubicaciones privadas; registrar SHA-256 y guardar el informe fuera del repositorio. Si quedan datos auxiliares exclusivos de la instalación, preservar también el perfil de navegador/dispositivo según su plataforma; no borrar IndexedDB/localStorage.
2. Exportar una copia actualizada antes de cada ensayo; auditarla. No importar en la instalación activa para probar.
3. Crear una base de datos candidata con nombre nuevo, en un origen/perfil de navegador aislado, sin sobrescribir las claves actuales. Guardar payload original completo y preservar IDs y archivos; registrar cualquier transformación en un manifiesto versionado.
4. Exportar desde la candidata en un formato comparable. El control de conservación debe producir cero diferencias, o una lista explícita de transformaciones revisadas y reversibles. La comparación estricta detectará también campos añadidos: no ocultar diferencias mediante exclusiones generales.
5. Ejecutar pruebas de importación/exportación de navegador en entorno aislado (incluyendo errores de cuota, fallos parciales, recarga, cierre y concurrencia); comprobar todas las fichas, coordenadas, niebla, imágenes, papelera y proyectos. El ensayo de reempaquetado del ZIP no sustituye esta prueba.
6. Solo tras superar estos controles, activar ForjaDB candidata mediante un selector explícito. Mantener la antigua en solo lectura y el ZIP original. Para recuperar, volver a la versión/almacenamiento original aislado y verificar los cambios nuevos antes de revertir; nunca borrar el único ejemplar de un dato.

Estado de fase 1: herramientas de auditoría y pruebas de conservación; validación del ZIP fuera del navegador. La restauración integral real y las garantías transaccionales quedan pendientes de la fase 2. La comparación futura deberá cubrir también las bases auxiliares que el exportador actual no incluye.
