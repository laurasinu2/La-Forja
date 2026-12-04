# Fase 2 · ForjaDB candidata y migración reversible

## Estado y alcance

Implementación experimental paralela a la aplicación. No se modifica la base antigua, no se activa ForjaDB y no se cambia la interfaz principal. Se utiliza IndexedDB con nombre propio, forja-db-candidate-v1, en contexto seguro. Ningún backup privado se incluye en el repositorio.

- Almacenes: meta, originals, profiles, campaigns, records, media y revisions. Claves compuestas de registros: campaña, tipo, propietario e ID. Índices por campaña, tipo y propietario.
- Las colecciones de entidades, marcadores, hitos, miembros y objetos organizativos se separan preservando orden, identificadores y campos desconocidos. Las preferencias de interfaz y los datos de sesión/tiempo/dados se guardan en secciones separadas de cada registro de campaña. Los campos que todavía no se han modelado se conservan en su payload original.
- La migración es explícita, de una sola ejecución por candidata, con transacción conjunta. Conserva el ZIP original íntegro como Blob, además de los datos de perfil y medios. Valida CRC, cabeceras, límites, duplicados y correspondencia del índice de medios. Calcula SHA-256 por imagen. La verificación posterior lee la copia original archivada y la candidata. El formato admitido es ZIP nativo sin compresión, sin ZIP64 ni comentarios; no admite JSON antiguo, ZIP comprimido o extensiones de otros formatos.
- La exportación recompone profile.json, media-index.json y todos los binarios, incluyendo metadatos desconocidos. La recuperación devuelve el ZIP original, no una copia regenerada.
- La API de edición de registros comprueba revisión esperada, identidad, medios referenciados y presencia de campos anteriores. Deshacer solo la última edición y únicamente en su campaña, mediante una nueva revisión. La cola de guardado serializa solicitudes, expone estado pendiente y se detiene ante errores; no reintenta conflictos silenciosamente. La papelera existente se conserva.
- El laboratorio es local y no necesita IA ni un servicio de datos. No conecta el guardado de la aplicación antigua a ForjaDB. CRUD estructural, validación de referencias durante edición, UI de fichas, historial avanzado y ejecución de reglas son trabajo posterior. No debe utilizarse como única copia de una campaña.

## Uso en entorno aislado

Desde una copia de la rama, ejecutar:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Abrir http://127.0.0.1:8000/forja-db-lab.html en un perfil de navegador separado de la instalación habitual. Seleccionar una copia del ZIP original, crear la candidata, verificar, recargar, verificar de nuevo, exportar la candidata y recuperar el ZIP original. No borrar la base ni el archivo original. La copia se almacena localmente y requiere espacio para datos y ZIP archivado, además del espacio temporal necesario. No se han verificado cuotas de almacenamiento reales de otros dispositivos.

## Pruebas

Node 22+ y Python 3:

```sh
node tests/roundtrip_phase2.mjs
node tests/roundtrip_phase2.mjs /ruta/privada/original.zip /ruta/privada/candidata.zip
python tools/audit_backup.py /ruta/privada/original.zip --compare /ruta/privada/candidata.zip
python -m unittest discover -s tests -v
```

El ensayo Node reconstruye el ZIP en memoria/archivos, NO escribe IndexedDB. El comparador Python comprueba números con precisión decimal, referencias inventariadas, contenido de campos y SHA-256 de archivos. Es obligatorio ejecutarlo antes de aceptar una candidata real; el lector JavaScript usa JSON.parse y no sustituye el control de precisión ni detección de claves JSON duplicadas del auditor.

Prueba de integración real con Playwright (requiere Python Playwright y Chromium instalado; CHROMIUM_PATH opcional):

```sh
python tests/browser_phase2.py
python tests/browser_phase2.py /ruta/privada/original.zip /ruta/privada/candidata-navegador.zip
```

La prueba usa un servidor local y un navegador desechable. Contempla fallos de transacción, conflicto de revisiones, restauración, recarga, aislamiento, exportación y comprobación del ZIP original. El original y los resultados privados deben permanecer fuera del repositorio. No se publican datos, identificadores ni hashes de campañas reales.

## Puerta de activación

El código candidato está preparado para ensayos; la prueba en navegador no se considera aprobada mientras no se ejecute. No activar ni sustituir el almacenamiento existente hasta verificar el roundtrip real en IndexedDB, las cuotas, fallos de cierre y el importador/exportador de la aplicación principal. El ZIP anterior no contiene necesariamente datos de las bases auxiliares (biblioteca de objetos, permisos de carpeta, preferencias de dispositivo o imágenes que el exportador omitió); esos datos requieren una copia aparte desde el dispositivo original. Conservar todas las bases antiguas. No se ha implementado una sustitución automática de la instalación. La migración validada en Node no certifica por sí sola el comportamiento en navegador.

## Cierre de desarrollo candidato
Se continúa con fase 3 sobre esta infraestructura, sin activar la migración en la app original. La reconstrucción del ZIP real en Node y comparación de fase 1 se completaron sin diferencias en el contenido exportado. La prueba de navegador continúa bloqueada por la política del entorno; no se declara superada ni se elimina la puerta de activación. Los datos auxiliares exclusivos de la instalación no se pueden recuperar desde un ZIP que no los incluye.
