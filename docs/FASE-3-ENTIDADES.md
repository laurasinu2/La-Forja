# Fase 3 · Entidades y fichas

Implementación candidata, no activada en la aplicación principal. Abrir forja-db-lab.html, importar una copia, y abrir forja-entities.html en el mismo origen seguro. No usar la única copia de campaña.

- Registro de entidades por campaña, tipo, propietario e ID original. Biblioteca con búsqueda y consulta de ficha original.
- Derivación no destructiva de relaciones existentes: jerarquías Cuaderno y Atlas, conexiones, objetos obtenibles, destinos de marcadores, fichas vinculadas, referencias de Mundo, misiones y miembros de organizaciones. Se conservan las relaciones originales. La derivación solo cubre los campos enumerados, no todas las referencias posibles.
- Apariciones de entidades en varias escenas, incluidas las derivadas de marcadores con referencia Mundo. Coordenadas normalizadas o pendientes; el modo y la visibilidad son configuración, no ejecución.
- Detalles privados ampliados (motivaciones, secretos, conocimiento, familia, inventario), vinculados opcionalmente a otras fichas.
- Editor independiente: añadir/quitar relaciones, apariciones y detalles, guardar por campaña, consultar biblioteca multimedia, deshacer última edición de extensiones. Los datos originales se consultan en modo lectura.
- Persistencia: campo forjaEntities del perfil candidato, transacción con revisión esperada, historial y recuperación. El exportador candidato conserva las extensiones. Después de editar, el verificador de igualdad estricta con el original detectará diferencias intencionales; conservar ZIP original y comparar las diferencias antes de aprobar. Los importadores antiguos podrían descartar campos nuevos; no importar en la app antigua para validar.
- La vista de jugador debe usar exclusivamente datos explícitamente autorizados; no se ha construido aún la proyección segura. Los atributos de visibilidad no constituyen permisos reales.
- Pendiente: integrar los editores con las fichas y Atlas principales, CRUD completo de entidades y multimedia, edición individual de relaciones ya creadas, migración de todas las referencias, ejecución narrativa, colocación visual de marcadores y prueba de navegador. La biblioteca de medios es consulta de los archivos ya importados, no un editor o deduplicador.

Pruebas: node --test tests/entities.test.mjs tests/entity-service.test.mjs (Node 22+). La fase 2 se cierra como infraestructura candidata, con validación de activación pendiente, no como migración aprobada. El navegador del entorno rechazó localhost con ERR_BLOCKED_BY_ADMINISTRATOR; no se ha verificado la persistencia real en IndexedDB. Mantener el almacenamiento antiguo intacto hasta completar la puerta de activación descrita en FASE-2-FORJADB.md.
