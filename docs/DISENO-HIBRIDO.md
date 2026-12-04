# Diseño híbrido · Interfaz común de La Forja

Decisión: adelantar la identidad visual y construir cada motor junto con su interfaz, sin repetir páginas de laboratorio con estilos independientes. Se mantiene la numeración de las fases; las fases 11–13 serán de integración y consolidación.

## Entrada y alcance

- Abrir `forja.html` desde una copia de la rama servida por HTTPS o localhost. La aplicación original `index.html` sigue intacta.
- **DM Desarrollador:** navegación común e integración visual de Datos y copias, Entidades y Tiempo; conservan sus identificadores HTML y scripts existentes.
- **DM Partida:** vista candidata de solo lectura. Lee la campaña candidata y una imagen de escena cada vez, muestra marcadores existentes con posición normalizada, consulta requisitos de Historia (incluidos ancestros del destino), y abre un panel derecho con las fichas vinculadas. El mapa se adapta al espacio restante. El reloj muestra el último estado guardado y enlaza al controlador temporal. El botón Actualizar recarga la revisión. No mueve fichas ni desbloquea acontecimientos.
- **Jugador:** maqueta de espera sin lectura de datos ni conexión al DM. No constituye un sistema de permisos. No compartir la vista DM con jugadores; todas las páginas candidatas son herramientas locales de desarrollo.
- Tokens CSS comunes: grafito, cobre y dorado, superficies, bordes, tipografía de sistema y Georgia para títulos. Tema claro/oscuro separado en localStorage (clave candidata). Layout adaptable a pantallas estrechas y foco visible en controles. No se modifican los estilos de la versión antigua.

## Pruebas y límites

`node --test tests/session-model.test.mjs` prueba selectores puros. Se deben comprobar visualmente las páginas en escritorio y tablet, el ajuste del mapa, el cambio de campaña, las fichas, el tema y la navegación. No se ha certificado aún el funcionamiento de IndexedDB en navegador. No se ha activado la migración, ni integrado esta interfaz en index.html. La vista de partida no incluye niebla, iluminación, proyección, agendas ni combate; no debe emplearse como vista del jugador. Las fichas vinculadas se muestran como datos de solo lectura, no como editor completo. El reloj en DM Partida no corre automáticamente: se consulta el guardado del controlador temporal. La caché offline del PWA antiguo no se ha cambiado.

Próximo paso: fase 5, motor narrativo y editor integrado con el mismo estilo. Mantener el ZIP original y la puerta de activación de la fase 2. Ningún dato privado ni IA.
