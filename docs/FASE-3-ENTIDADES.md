# Fase 3: registro de entidades (base experimental)

Dependencia: módulo candidato ForjaDB de fase 2. Se incorpora al árbol junto con esta fase, pero no se activa en la aplicación. La base anterior permanece intacta.

El registro deriva de los registros separados del perfil. Identidad compuesta: campaña, tipo, propietario (cuando corresponde), ID original. Nunca se renumeran IDs ni se duplica una ficha por cada aparición. Las relaciones tienen tipo, dirección, descripción y visibilidad; las apariciones tienen escena, posición normalizada o pendiente, modo y visibilidad. Los detalles admiten motivaciones, secretos, conocimiento, familia e inventario con referencias opcionales. Se validan referencias y ámbitos antes de aceptar un documento de extensiones. La tarjeta pública se construye únicamente a partir de texto autorizado; no es una frontera de seguridad del navegador.

Pruebas: node --test tests/entities.test.mjs (Node 20+). No contienen datos reales.

Pendiente: persistencia transaccional del documento de extensiones, CRUD estructural, integración con fichas actuales, biblioteca multimedia, editor de relaciones, migración de conexiones existentes, pruebas de navegador y restauración real de fase 2. Los modos de aparición son datos, no ejecutan reglas todavía. No se ha modificado la aplicación ni activado el almacenamiento candidato. No usar con la única copia de una campaña.
