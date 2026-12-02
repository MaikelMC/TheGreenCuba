# Bot de Telegram de La Verde: plan de implementación

Dec 1, 2026 · @Maikel

Este plan convierte la auditoría del bot en 48 tareas repartidas en 5 fases, de lo que rompe datos a lo que vende el pack. Junta los hallazgos del informe del 30 de noviembre (con su ID, por ejemplo P0-1) y los que salieron de la revisión (marcados como R-n).

## Cómo usar este plan

Cada tarea es una casilla que se marca al terminarla. Debajo lleva cuatro datos:

- **Dónde:** archivo y líneas, según el mapa de código del informe.
- **Problema:** qué falla hoy y a quién le afecta.
- **Cambio:** qué hay que hacer.
- **Aceptación:** la prueba concreta que debe pasar antes de marcarla.

Las fases van en orden y cada una se puede desplegar sola. Dentro de una fase, las tareas no dependen unas de otras salvo que lo diga el texto.

| Fase | Objetivo | Tareas | Esfuerzo estimado |
| --- | --- | --- | --- |
| 1. Seguridad y datos | Que nadie vea ni cambie lo que no debe | 7 | 1–2 días |
| 2. Daños invisibles | Que ningún flujo haga algo distinto de lo que dice | 10 | 2–3 días |
| 3. Cliente y dueño separados | Que cada público vea solo lo suyo | 7 | 2–3 días |
| 4. Sistema de mensajes | Que todas las pantallas hablen igual y tengan salida | 13 | 3–5 días |
| 5. Ayuda real | Que el bot ahorre tiempo en pedidos y en el día a día | 11 | 1–2 semanas |

Los esfuerzos son estimaciones a partir del informe; ajústalos con tu ritmo real.

**Regla para las funciones nuevas de la fase 5:** no se anuncian en Instagram ni en el panel hasta que estén en producción y en la sección 2 de `ESTADO-LA-VERDE.md`.

## Fase 1. Seguridad y datos

Objetivo: que ningún chat pueda ver ni tocar datos de otro negocio, y que todo lo que se cambia quede registrado. Va primero porque un fallo aquí no se arregla con un mensaje.

- [ ] **1.1 Acotar `z` y `n` al negocio del chat** (P0-7)

  **Dónde:** `asistente-server.ts:3343-3371` y `3484-3498`.

  **Problema:** cancelar y descartar borran la fila de `asistente_log` por id sin comprobar el negocio. Es la única grieta del aislamiento entre negocios.

  **Cambio:** añadir `eq(asistenteLog.negocioId, negocio.negocioId)` al `select` y al `delete` de ambas rutas.

  **Aceptación:** un callback `z:<logId>` o `n:<logId>` con el id de una fila de otro negocio no borra nada y contesta «Ese botón ya no vale».
- [ ] **1.2 Recordatorios de pedidos solo a quien tiene permiso** (P0-8)

  **Dónde:** `recordatorios-pedidos/route.ts:102-118`.

  **Problema:** el cron avisa a todos los chats vinculados, aunque el trabajador no tenga permiso de pedidos, y le muestra pedidos y datos de clientes.

  **Cambio:** `LEFT JOIN business_owners` y enviar solo al dueño y a quien tenga `pedidos` en sus permisos.

  **Aceptación:** con un trabajador sin permiso de pedidos vinculado, el recordatorio solo llega al dueño.
- [ ] **1.3 Límite de intentos al vincular** (R-6)

  **Dónde:** rama `START` de `manejarTexto` en `asistente-server.ts` y `src/app/api/business/asistente/route.ts`.

  **Problema:** el límite de 20 por minuto solo cubre el texto libre. `/start CODIGO` se puede probar sin freno, y quien acierte un código vigente controla el asistente de otro negocio.

  **Cambio:** comprobar que el código tiene al menos 8 caracteres del alfabeto actual. Contar los fallos por `chat_id` y, tras 5 en 15 minutos, contestar «Demasiados códigos incorrectos. Espera 15 minutos y genera uno nuevo en el panel» sin consultar la base. Registrar cada bloqueo.

  **Aceptación:** el sexto código erróneo en 15 minutos no llega a la base. Un código válido después del bloqueo se rechaza hasta que pase el tiempo.
- [ ] **1.4 Hora de Cuba en todo el bot** (R-7, P2-4)

  **Dónde:** `cuotaIaDisponible`, `manejarCocina`, `manejarProgramados`, `manejarTasa`, el cron de recordatorios y cualquier `new Date()` que se formatee para el usuario.

  **Problema:** solo se planteaba arreglar la cuota, pero la hora de reapertura de la cocina, los recordatorios, el filtro de «hoy» y la fecha de la tasa también dependen de la zona horaria. Cuba cambia de hora en verano.

  **Cambio:** una sola función `ahoraCuba()` y un formateador con `timeZone: "America/Havana"` y locale `es-CU`. Prohibir en revisión de código formatear fechas sin pasar por ellos.

  **Aceptación:** con el servidor en UTC, `/cocina 1h` a las 14:30 de Cuba dice «hasta las 15:30». La cuota de IA se renueva a medianoche de Cuba, también en horario de verano.
- [ ] **1.5 Decidir si la tasa es de pago** (P1-19)

  **Dónde:** `plans.ts:210`, `tasa-server.ts:1-11`, `asistente-server.ts:1290-1298`.

  **Problema:** la tasa se vende dentro de Menú Pro, pero ni el panel ni el bot lo comprueban. Además, en `ESTADO-LA-VERDE.md` la «Tasa del día» sigue como pendiente de confirmar en producción.

  **Cambio:** decidir una de dos: quitarla del catálogo de planes o comprobar `puede(negocioId, "tasa_del_dia")` en la ruta y en `/tasa`. Actualizar `ESTADO-LA-VERDE.md` con la decisión.

  **Aceptación:** el panel, el bot y `ESTADO-LA-VERDE.md` dicen lo mismo sobre quién puede usar la tasa.
- [ ] **1.6 Registrar quién da cada sello** (R-11)

  **Dónde:** `/sello` en `asistente-server.ts:1341-1364`.

  **Problema:** el sello no deja rastro ni autor. Un trabajador puede regalar premios y un error no se puede corregir.

  **Cambio:** registrar cada sello en `asistente_log` con `accion = "sello"`, el chat que lo dio y el `antes`/`despues` de la tarjeta. Es la base de la tarea 5.9.

  **Aceptación:** cada sello dado por el bot aparece en el log con el autor y se puede consultar desde el panel.
- [ ] **1.7 Comprobar que quitar un producto se puede deshacer** (R, propuesta del informe)

  **Dónde:** `ejecutarEliminar` (o la función equivalente) y el deshacer de `eliminar_producto`.

  **Problema:** la propuesta del informe promete «Se puede deshacer después» al quitar un producto. Solo es cierto si el producto se archiva y conserva su foto y su historial de pedidos.

  **Cambio:** si hoy se borra de la base, pasar a borrado suave (`archivado_en`). Si no se puede, no usar esa frase en la tarea 4.6.

  **Aceptación:** quitar un producto con foto y pedidos, pulsar Deshacer y verlo igual que antes, con foto y pedidos.

## Fase 2. Daños invisibles

Objetivo: que ningún flujo haga algo distinto de lo que dice. Son fallos que el dueño no ve venir y que le hacen perder pedidos o confianza.

- [ ] **2.1 `/cocina` con argumento desconocido no cierra nada** (P0-1)

  **Dónde:** `asistente-server.ts:2223-2244`.

  **Problema:** `hasta` empieza en `null` y la condición `arg && hasta !== undefined` siempre se cumple. `/cocina 3h`, `/cocina 30m` o un error de escritura cierran la cocina sin fecha y el negocio deja de recibir pedidos.

  **Cambio:** aplicar solo `abrir`, `1h`, `2h` y `cerrar`. Con cualquier otro argumento, mostrar el estado y los botones con «No entendí cuánto tiempo. Elige una opción:».

  **Aceptación:** `/cocina 3h`, `/cocina 30m` y `/cocina cerra` no cambian el estado y muestran las opciones.
- [ ] **2.2 Las esperas no se tragan órdenes** (R-1)

  **Dónde:** rama de pendientes `campo_producto` y `alta_producto` en `manejarTexto`.

  **Problema:** mientras el bot espera un nombre o un precio, cualquier texto se guarda como valor. «se acabó el pan» a mitad de un alta crea un producto con ese nombre.

  **Cambio:** antes de consumir el texto como valor, comprobar en este orden: (1) si es un comando, cancelar la espera y ejecutar el comando; (2) si `intencionDeTexto` reconoce una orden, preguntar «¿Es el nombre del producto o quieres que lo haga?» con los botones «Es el nombre» y «Hazlo»; (3) si no, usarlo como valor. Esta tarea es obligatoria antes de añadir el teclado fijo (4.13).

  **Aceptación:** en el paso 1 del alta, «/carta» muestra la carta y cancela el alta; «se acabó el pan» pregunta; «Torta de chocolate» se usa como nombre.
- [ ] **2.3 Mensajes que llegan tarde** (R-2)

  **Dónde:** `procesarUpdate`, antes de entrar en `manejarTexto`.

  **Problema:** con apagones o sin datos, Telegram guarda los mensajes y los entrega de golpe al volver la red. Un «se acabó el pan» de las 10:00 se aplica a las 13:00, y la ráfaga puede disparar el límite de ritmo.

  **Cambio:** si `message.date` tiene más de 15 minutos y el texto lleva una acción de escritura, no aplicarla: preguntar «Esto lo mandaste a las 10:00. ¿Lo aplico ahora?» con «Sí, aplicarlo» y «No, ya no hace falta». Los mensajes atrasados no cuentan para el límite de 20 por minuto.

  **Aceptación:** un update simulado con `date` de hace 1 hora pide confirmación. Diez mensajes atrasados seguidos no muestran «Ve más despacio».
- [ ] **2.4 Las confirmaciones caducan** (P0-6)

  **Dónde:** `asistente-server.ts:2875-2952` y `2821-2868`.

  **Problema:** las confirmaciones de precio, de borrado y de «¿a cuál?» no caducan. Un «Sí» de ayer puede cambiar un precio o quitar un producto hoy.

  **Cambio:** comprobar al aplicar que la fila tiene menos de 15 minutos. Si caducó, borrarla y contestar «Ese cambio ya no está esperando. Si aún lo quieres, dímelo otra vez».

  **Aceptación:** pulsar «Sí» 20 minutos después no cambia nada y muestra ese mensaje.
- [ ] **2.5 Avisar cuando una pregunta caducó** (R-3)

  **Dónde:** rama de pendientes en `manejarTexto`.

  **Problema:** la espera de un campo caduca a los 10 minutos. Si el dueño contesta «150» a los 12, el texto cae en el regex o en la IA y recibe «No te entendí».

  **Cambio:** buscar la última espera caducada en la última hora. Si existe y el texto parece su respuesta, decir «Esa pregunta ya caducó. ¿Retomamos?» con el botón «Cambiar precio de Café americano».

  **Aceptación:** contestar «150» a los 12 minutos de la pregunta ofrece retomarla y no gasta una llamada a la IA.
- [ ] **2.6 `/programados` dice lo que muestra** (P0-9)

  **Dónde:** `asistente-server.ts:2267-2313`.

  **Problema:** el texto habla de «hoy» y la lista trae todos los pedidos futuros. `finDia` se calcula y no se usa.

  **Cambio:** mostrar todos los pendientes agrupados por día: «Hoy», «Mañana», y luego la fecha. El mensaje vacío dice «No tienes pedidos para más tarde».

  **Aceptación:** con un pedido hoy y otro mañana, salen los dos bajo su día. Sin pedidos, el texto no menciona «hoy».
- [ ] **2.7 `/carta` recortada manda al sitio correcto** (R-8)

  **Dónde:** `textoCarta` y el texto A13.

  **Problema:** «…y 17 más. Mándame /agotado para ver el resto» manda a un comando que sirve para marcar productos, no para ver la carta.

  **Cambio:** cortar por categorías completas y terminar con los botones «Ver el resto» (página siguiente) y «Abrir mi carta» (botón URL a la carta pública).

  **Aceptación:** con 42 productos, `/carta` no menciona `/agotado` y se puede ver toda la carta sin escribir.
- [ ] **2.8 El precio se interpreta y se confirma** (R-4)

  **Dónde:** paso 2 del alta, campo Precio de la ficha y la plantilla de varios productos.

  **Problema:** el precio se guarda como texto libre y el alta no pide moneda, pero los precios mixtos necesitan número y moneda. «200 pesos» o «2 dólares» pueden convertirse mal o no convertirse.

  **Cambio:** interpretar el texto (`200`, `200 cup`, `200 pesos`, `2 usd`, `2 dólares`, `2,50`) a número y moneda. Si la moneda no está clara, usar la moneda por defecto del negocio y devolverla: «Lo pongo como 200 CUP» con «Sí» y «Es en USD». Si no hay número, pedirlo otra vez con un ejemplo.

  **Aceptación:** «2 dólares» se guarda como 2 USD y se ve convertido en la carta. «barato» pide el precio otra vez.
- [ ] **2.9 Deshacer también en tasa y cocina** (P1-20)

  **Dónde:** `manejarTasa` (`2149-2194`) y `manejarCocina` (`2204-2265`).

  **Problema:** la ayuda promete «Todo lo que cambie lo puedes deshacer», pero tasa y cocina no registran nada ni ofrecen Deshacer.

  **Cambio:** llamar a `registrarLog` con `antes`/`despues` y añadir el botón Deshacer. El sello se deshace en la tarea 5.9.

  **Aceptación:** `/tasa 360` y luego Deshacer devuelve la tasa anterior. Cerrar la cocina 1 hora y deshacer la deja como estaba.
- [ ] **2.10 `/stats` no mezcla periodos** (P1-9)

  **Dónde:** `asistente-server.ts:828-834`.

  **Problema:** el titular dice «hoy» y las cifras son históricas.

  **Cambio:** cambiar el titular a «Así va tu negocio:» y etiquetar cada cifra como total. La versión con comparación semanal es la tarea 5.10.

  **Aceptación:** ningún texto de `/stats` dice «hoy» junto a una cifra histórica.

## Fase 3. Cliente y dueño separados

Objetivo: que un cliente que sigue a un negocio nunca vea un mensaje, un comando o un botón pensado para dueños, y que un trabajador solo vea lo que puede hacer. Las tareas 3.4 y 3.5 van en ese orden.

- [ ] **3.1 Contestar al seguidor como cliente** (P0-2)

  **Dónde:** `asistente-server.ts:992-995`.

  **Problema:** sin vínculo, cualquier texto recibe `SIN_VINCULO`: «Abre el panel de tu negocio». Un cliente que escribe «hola» recibe instrucciones para dueños.

  **Cambio:** antes de `SIN_VINCULO`, buscar el chat en `seguidores`. Si está, contestar: «Por aquí te avisamos de las novedades de Café Vista. No hace falta que escribas nada.» con los botones «Ver Café Vista» (URL) y «No recibir más avisos». Si sigue a varios negocios, nombrarlos.

  **Aceptación:** un seguidor que escribe «hola», «/carta» o un sticker nunca ve la palabra «panel».
- [ ] **3.2 Todas las formas de darse de baja funcionan** (P0-3)

  **Dónde:** `asistente-server.ts:987` y `esBaja` en `seguidores.ts:92-113`.

  **Problema:** `/stop`, `/parar` y «baja» sin barra están definidos y probados, pero el webhook solo atiende `/baja`.

  **Cambio:** llamar a `esBaja(texto)` antes de `parseComando` cuando el chat no está vinculado o está en `seguidores`.

  **Aceptación:** `/baja`, `/stop`, `/parar`, «baja» y «Baja» dan de baja y confirman.
- [ ] **3.3 Baja por negocio, no de todo** (R-5)

  **Dónde:** función de baja en `seguidores-server.ts`.

  **Problema:** la baja borra todas las suscripciones del chat. Quien sigue a tres negocios y quiere salir de uno pierde los tres.

  **Cambio:** si el chat sigue a un solo negocio, darlo de baja directamente. Si sigue a varios, preguntar «¿De cuál quieres dejar de recibir avisos?» con un botón por negocio y uno «De todos». El botón «No recibir más» de un aviso (3.5) da de baja solo de ese negocio.

  **Aceptación:** con dos suscripciones, `/baja` pregunta. Tocar un negocio deja la otra suscripción activa.
- [ ] **3.4 Botones que funcionan en chats de seguidores** (P1-16)

  **Dónde:** `manejarCallback`, `asistente-server.ts:3111-3121`.

  **Problema:** `manejarCallback` busca primero el vínculo de dueño y aborta si no lo hay, así que cualquier botón en un aviso fallaría.

  **Cambio:** reservar un prefijo para seguidores (por ejemplo `s:baja:<negocioId>` y `s:bajatodo`) y resolverlo por `seguidores.destino` antes de buscar el vínculo de dueño.

  **Aceptación:** un chat que solo es seguidor pulsa «No recibir más avisos» y recibe la confirmación, sin la alerta «Este chat ya no está unido a ningún negocio».
- [ ] **3.5 Avisos con botones** (P1-15)

  **Dónde:** `mensajeAviso` en `seguidores.ts:193-214` y el envío por lotes.

  **Problema:** el enlace al negocio es una línea larga que hay que pulsar con precisión, y la única salida es escribir `/baja`.

  **Cambio:** poner el nombre del negocio en el titular («📣 Café Vista · Oferta del día»), quitar la URL del texto y añadir dos botones: «Ver Café Vista» (URL) y «No recibir más avisos» (callback de 3.4). Mantener `/baja` en el pie para quien lo reciba en un cliente que no muestre botones.

  **Aceptación:** un aviso de prueba muestra los dos botones y el de baja funciona en un chat sin vínculo de dueño.
- [ ] **3.6 Menú de comandos según quién escribe** (P1-6)

  **Dónde:** `registrarComandos` (`asistente-server.ts:180-186`) y `vincular`.

  **Problema:** la lista del botón azul es la misma para todos. Un cliente ve «Edita tus productos con botones».

  **Cambio:** con `setMyCommands` y `scope: default`, solo `/start`, `/ayuda` y `/baja`. Al vincular un chat, registrar con `scope: chat` la lista del dueño o del trabajador (ver 3.7). Al desvincular o quitar el acceso, borrar esa lista con `deleteMyCommands`.

  **Aceptación:** un chat seguidor ve tres comandos. Un chat vinculado ve los suyos. Un trabajador al que se le quita el acceso vuelve a ver tres.
- [ ] **3.7 Menú y ayuda según los permisos** (R)

  **Dónde:** función del menú principal, `/ayuda` y la lista de comandos por chat de 3.6.

  **Problema:** un trabajador con solo permiso de catálogo ve «Abrir hoy» y «Cerrar hoy», y al pulsarlos recibe «no tienes permiso».

  **Cambio:** generar los botones del menú, la ayuda y los comandos por chat a partir de `permisos-negocio.ts` y del plan. Lo que no puede hacer no aparece.

  **Aceptación:** un trabajador con solo catálogo no ve botones ni comandos de negocio, pedidos ni tasa. El dueño lo ve todo.

## Fase 4. Sistema de mensajes

Objetivo: que todas las pantallas hablen igual, digan qué hace cada botón y tengan siempre una salida. Corrige las contradicciones de la propuesta del informe antes de aplicarla. La tarea 4.1 es rápida y puede adelantarse a la fase 1.

**Reglas fijas para todas las tareas de esta fase:**

- Máximo 5 líneas de texto antes del primer botón, sin excepciones (incluida la ayuda).
- Sin flechas ni símbolos en botones de navegación: «Menú principal», «Volver a Bebidas», «Volver al producto».
- Botones con verbo y objeto: nunca «Sí», «No» ni «Ver opciones» a secas.
- Orden de filas tras aplicar un cambio: (1) Deshacer, (2) siguiente paso, (3) Menú principal.
- Una acción que quita algo va sola en su fila.
- Texto plano: sin `*`, `_`, `` ` `` ni `[]()`. Un emoji solo con la palabra al lado.

* [ ] **4.1 Quitar los asteriscos de tarjeta y sello** (P0-4)

  **Dónde:** `asistente-server.ts:1361`, `1398` y `1411`.

  **Problema:** los mensajes salen sin `parse_mode` y se ven `*Tarjeta de …*` y `*Sello sumado.*` con los asteriscos.

  **Cambio:** quitar los `*`. Añadir un test que falle si algún texto del bot contiene `*`, `_` o `` ` ``.

  **Aceptación:** `/tarjeta` y `/sello` no muestran ningún asterisco y el test pasa.
* [ ] **4.2 Glosario único y comandos coherentes** (P1-3, R)

  **Dónde:** todos los textos de `asistente-server.ts`, `comandosTelegram` en `asistente.ts`, `mensajeAviso`.

  **Problema:** «carta», «catálogo» y «menú» nombran lo mismo; «ficha», «perfil» y «negocio», también. La propuesta del informe elige «negocio» pero su aviso sigue diciendo «Ver la ficha», y deja `/catalogo` mientras el botón dice «Editar carta».

  **Cambio:** usar solo carta, negocio, agotado, pedido para más tarde y tarjeta de sellos. Crear `/editar` como comando visible y dejar `/catalogo` como alias oculto. Cambiar «ciclo» por «vuelta» y explicar la tasa la primera vez: «la tasa es a cuánto cambias el dólar».

  **Aceptación:** una búsqueda de «ficha», «catálogo» y «ciclo» en los textos que ve el usuario no da resultados.
* [ ] **4.3 Tú en todo el chat** (P1-4)

  **Dónde:** `SISTEMA_CON_HERRAMIENTAS` en `asistente.ts:1212-1216`.

  **Problema:** los textos usan tú y el prompt pide al modelo que hable de usted.

  **Cambio:** pedir tú en el prompt, con dos frases de ejemplo del tono de la marca.

  **Aceptación:** diez frases libres de prueba devuelven respuestas en tú.
* [ ] **4.4 Navegación sin flechas** (R, contradicción del informe)

  **Dónde:** todas las funciones que crean botones de vuelta.

  **Problema:** el informe reconoce que «←» se lee «leftwards arrow» y aun así pone «← Menú» en todas las plantillas.

  **Cambio:** «Menú principal», «Volver a {{categoría}}», «Volver al producto», «Anterior» y «Siguiente» (en vez de «Después →»).

  **Aceptación:** ningún botón empieza o termina con una flecha. Con TalkBack, cada botón de vuelta dice adónde lleva.
* [ ] **4.5 Salida en todas las pantallas** (P0-5, P1-11)

  **Dónde:** `botonesSiNo` (`2780-2787`), `preguntarCual` (`2867`), pregunta de campo, ritmo (`950-953`) y fallo interno (`2331-2335`).

  **Problema:** confirmaciones, «¿a cuál?», la pregunta de un campo, el aviso de ritmo y el fallo interno no tienen botón de salida.

  **Cambio:** añadir «Menú principal» en todas; «Cancelar» en «¿a cuál?»; «Volver al producto» en la pregunta de campo. Cambiar el fallo interno por «No pude hacerlo y no cambié nada. Prueba otra vez o usa un botón.»

  **Aceptación:** el test de la tarea 4.13 recorre todas las pantallas y ninguna termina sin botón.
* [ ] **4.6 Confirmar solo lo raro, y con el objeto en el botón** (P1-2, R)

  **Dónde:** flujo de precio por texto y borrado (`2875-2952`).

  **Problema:** el cambio de precio por texto siempre pide confirmación, incluso cuando la frase es clara, y los botones dicen solo «Sí» y «No».

  **Cambio:** aplicar directo con Deshacer cuando la frase es clara. Confirmar solo si el precio sube o baja más de un 50 %, si cambia la moneda o si el producto se eligió entre varios. Botones: «Sí, cambiar a 150 CUP» / «No, dejarlo en 50 CUP». El borrado siempre confirma: «Sí, quitar «Pan de casa»» / «No, dejarlo». Solo decir «se puede deshacer» si la tarea 1.7 lo confirmó.

  **Aceptación:** «pon el café a 55» (antes 50) se aplica con Deshacer. «pon el café a 1500» pide confirmación con el precio viejo y el nuevo.
* [ ] **4.7 Estado en palabras y recorte que lo respeta** (P1-1, P1-12, R-9)

  **Dónde:** `1581`, la lista de `/agotado` (`1443-1448`) y `recortarEtiqueta`.

  **Problema:** el estado solo se ve con ✅ o ⛔, la lista de `/agotado` no lo muestra, y si se añade la palabra, un nombre largo la corta.

  **Cambio:** etiquetas «Café americano · disponible» y «Pan de casa · agotado». Recortar el nombre y nunca el sufijo. En `/agotado`, tocar uno que ya está agotado responde «Ya estaba agotado» sin aplicar nada.

  **Aceptación:** con un nombre de 60 caracteres, el botón termina en «· agotado». Con TalkBack se oye el estado en palabras.
* [ ] **4.8 Respuestas que dicen qué cambió** (P1, propuesta 10.5)

  **Dónde:** resultado de edición de campo y texto de Deshacer (A30).

  **Problema:** Deshacer dice «Listo, quedó como estaba» sin decir qué volvió, y el resultado de un campo repite la ficha entera.

  **Cambio:** «Listo: «Café americano» ahora cuesta 55 CUP.» y «Listo: «Pan de casa» volvió a estar disponible.» Botones en el orden fijo: Deshacer, Volver al producto, Menú principal.

  **Aceptación:** cada resultado y cada deshacer nombran el producto y el valor nuevo.
* [ ] **4.9 Bienvenida corta y ayuda en tres partes** (P1-17, P1-5, R)

  **Dónde:** `vincular` (`1187-1191`) y `/ayuda` (`844-877`).

  **Problema:** la bienvenida tiene 14 líneas antes del primer botón, la ayuda no menciona cinco comandos, y la ayuda que propone el informe tiene unas 17 líneas.

  **Cambio:** bienvenida de 3 líneas con el menú. «Qué puedo hacer» muestra tres botones: «Carta», «Negocio» y «Pedidos»; cada uno abre su lista de comandos (máximo 5 líneas). Generar las listas desde `COMANDOS`, filtradas por permisos (3.7). Cambiar «Todo lo que cambie lo puedes deshacer» por «Casi todo lo que cambies lo puedes deshacer» hasta que 2.9 y 5.9 estén hechas.

  **Aceptación:** ningún mensaje de ayuda pasa de 5 líneas y todos los comandos que el usuario puede usar aparecen en alguna parte.
* [ ] **4.10 «No te entendí» con opciones y ejemplos propios** (P1-18, R)

  **Dónde:** `NO_ENTENDI` (`891-892`), saludo y bienvenida.

  **Problema:** solo hay texto, y los ejemplos son genéricos («se acabó el jabón» en una cafetería).

  **Cambio:** tres botones con lo más usado («Ver carta», «Marcar agotado», «Cambiar un precio») y ejemplos con dos productos reales del negocio: «se acabó el Café americano», «pon el Pan de casa a 30».

  **Aceptación:** en un negocio de prueba, los ejemplos nombran productos de su carta.
* [ ] **4.11 Los límites de plan llevan a WhatsApp** (R-10)

  **Dónde:** textos A6 y A46.

  **Problema:** nombran planes viejos («Esencial y Pro», «plan Pro») que no encajan con el pack a medida, y no ofrecen ningún camino.

  **Cambio:** «Esto no está en tu pack. Si lo quieres, te lo añadimos.» con el botón «Pedirlo por WhatsApp» (URL `wa.me` con un mensaje ya escrito que diga el negocio y la función).

  **Aceptación:** ningún texto del bot nombra un plan, y el botón abre WhatsApp con el mensaje listo.
* [ ] **4.12 Señal de vida y respuesta a fotos y voz** (P1-7, P1-8)

  **Dónde:** antes de `chatJSON` y en `leerTelegramUpdate` (`asistente.ts:165-172`).

  **Problema:** si la IA tarda no se ve nada, y las fotos, notas de voz y stickers se ignoran en silencio.

  **Cambio:** `sendChatAction: typing` antes de la IA. A una nota de voz o un sticker, contestar una vez cada 24 h: «Por ahora solo leo texto. Escríbeme, por ejemplo, «se acabó el pan».» Las fotos se tratan en la tarea 5.7.

  **Aceptación:** una frase libre muestra «escribiendo…». Una nota de voz recibe la respuesta una sola vez al día.
* [ ] **4.13 Mensaje que se edita al navegar y test de pantallas** (P1-13, R)

  **Dónde:** `case "cmd"` y `case "m"` de `manejarCallback`.

  **Problema:** cada toque del menú manda un mensaje nuevo y el chat se llena de menús.

  **Cambio:** editar el mensaje desde el que se pulsó. Añadir un test que pinte cada tipo de pantalla y compruebe las reglas fijas de esta fase. Teclado fijo opcional con «Ver carta», «Marcar agotado», «Añadir producto», «Cocina» y «Menú principal», activable con `/menu`, solo después de la tarea 2.2; sus botones de abrir y cerrar dicen la acción («Cerrar hoy» o «Abrir hoy»), no un estado doble.

  **Aceptación:** navegar diez pantallas deja un solo mensaje de menú. El test falla si una pantalla rompe una regla.

## Fase 5. Ayuda real

Objetivo: que el bot le ahorre tiempo al dueño en lo que vive cada día, sobre todo los pedidos, y que se convierta en un argumento para vender el pack. Cada tarea es una función nueva: diseñar, probar con un negocio real y solo entonces anunciar.

- [ ] **5.1 Aviso de pedido nuevo**

  **Dónde:** donde se registra el pedido en el panel (función Registro de pedidos) y un nuevo envío al bot.

  **Problema:** hoy el bot solo avisa de los pedidos programados. Los pedidos normales llegan al WhatsApp y al panel, pero no al asistente.

  **Cambio:** al entrar un pedido, mandar a quien tenga permiso de pedidos: «🛵 Pedido nuevo #A1B2 · Domicilio a Vista Alegre», las líneas, el total y los botones «Ver pedido», «Aceptar» y «Escribir al cliente» (URL `wa.me`). Agrupar si entran varios en un minuto.

  **Aceptación:** un pedido de prueba llega al chat en menos de 10 segundos y «Aceptar» cambia su estado en el panel.
- [ ] **5.2 Recordatorio de pedido con negocio y acciones** (P1-15, P2-8)

  **Dónde:** cron `recordatorios-pedidos/route.ts:156-160`.

  **Problema:** el recordatorio no dice de qué negocio es ni deja hacer nada.

  **Cambio:** «🕐 Café Vista · Pedido #A1B2 para las 14:30», las líneas y los botones «Ver pedido», «Marcar listo» y «Menú principal».

  **Aceptación:** «Marcar listo» cambia el estado en el panel y el botón comprueba el permiso de pedidos.
- [ ] **5.3 Cocina con motivo y pedidos en espera**

  **Dónde:** `manejarCocina` y la cola de pedidos pendientes.

  **Problema:** la app permite indicar el motivo del cierre, pero el bot no lo pregunta. Al reabrir, el dueño no sabe que tiene pedidos en cola.

  **Cambio:** al cerrar, preguntar el motivo con botones: «Apagón», «Sin gas», «Mucha demanda», «Otro», «Sin motivo». Al abrir: «Abriste la cocina. Tienes 3 pedidos esperando.» con «Ver pedidos».

  **Aceptación:** el motivo elegido se ve en la ficha pública. Abrir con pedidos en cola muestra cuántos son.
- [ ] **5.4 Pedido fuera de las zonas de domicilio**

  **Dónde:** envío del aviso de 5.1.

  **Problema:** si el barrio del cliente no está en las zonas, el cliente acuerda el precio con el negocio, pero el dueño no recibe ninguna señal.

  **Cambio:** en el aviso, una línea «Este cliente está fuera de tus zonas: acuerda el domicilio» y el botón «Escribir al cliente».

  **Aceptación:** un pedido con una dirección fuera de zona muestra la línea y el botón.
- [ ] **5.5 Ronda de la mañana**

  **Dónde:** nuevo cron y una pantalla de selección múltiple.

  **Problema:** marcar 40 productos uno a uno, de 5 en 5, es lento y por eso se deja de hacer.

  **Cambio:** opcional y desactivada por defecto. A la hora que elija el dueño: «Buenos días. ¿Qué hay hoy?» con una pantalla por categoría donde cada producto alterna entre «· hay» y «· no hay», y un botón «Guardar». Un solo Deshacer para todo el cambio. Se desactiva con un botón «No mandar más».

  **Aceptación:** marcar 10 productos y guardar los cambia de una vez con un solo mensaje de resultado.
- [ ] **5.6 Especial del día y ofertas desde el chat**

  **Dónde:** nueva intención en `intencionDeTexto` y en el prompt, y el ejecutor de especial y ofertas.

  **Problema:** el especial del día y las ofertas, que ya están en producción, solo se publican desde el panel.

  **Cambio:** «hoy el especial es arroz con pollo a 400» muestra una vista previa de cómo lo verá el cliente y avisa de que llegará a los seguidores. Botones «Publicar y avisar», «Publicar sin avisar» y «Cancelar». Esta acción siempre confirma porque llega a clientes.

  **Aceptación:** el especial aparece en la ficha y los seguidores reciben un solo aviso agrupado.
- [ ] **5.7 Fotos de productos por el chat**

  **Dónde:** `leerTelegramUpdate` (aceptar `photo` en chats vinculados) y la subida de imágenes del panel.

  **Problema:** hacer fotos con el móvil es lo más natural para el dueño, y hoy se le manda al panel para subirlas.

  **Cambio:** al recibir una foto: «¿De qué producto es?» con los 5 productos sin foto primero y la opción de escribir el nombre. Usar la versión mediana de Telegram para no gastar datos.

  **Aceptación:** mandar una foto y elegir un producto la muestra en la carta pública, con Deshacer.
- [ ] **5.8 Buscar escribiendo y teléfonos flexibles**

  **Dónde:** `/agotado`, `/disponible`, `/editar` y la validación de teléfono (A41).

  **Problema:** con muchos productos hay que pasar páginas, y un teléfono con +53, espacios o guiones se rechaza.

  **Cambio:** `/agotado pan` muestra solo los productos que contienen «pan». Normalizar teléfonos quitando +53, espacios, guiones y paréntesis antes de validar los 8 dígitos.

  **Aceptación:** `/agotado pan` lista solo coincidencias. «+53 5 123-4567» se acepta como 51234567.
- [ ] **5.9 Tarjeta de sellos guiada, con canje y Deshacer** (R-11)

  **Dónde:** `/tarjeta` y `/sello` (`1341-1411`), sobre el registro de 1.6.

  **Problema:** hay que escribir el teléfono cada vez, un sello por error no se corrige y, cuando la tarjeta dice que el cliente puede canjear, no hay forma de marcarlo.

  **Cambio:** `/sello` sin número pregunta el teléfono. El resultado ofrece «Deshacer», «Dar otro sello» y, si alcanzó una meta, «Canjear Café gratis», con confirmación. Avisar al dueño si un mismo chat da más de 10 sellos en una hora.

  **Aceptación:** dar, deshacer y canjear un premio deja la tarjeta y el log correctos.
- [ ] **5.10 `/stats` con comparación**

  **Dónde:** `/stats`.

  **Problema:** las cifras totales no dicen si el negocio va mejor o peor.

  **Cambio:** «Esta semana te vieron 32 personas, 8 más que la anterior», más los pedidos recibidos en la semana y el puesto en el ranking mensual. Los totales, debajo y en una línea.

  **Aceptación:** con datos de prueba, el mensaje muestra la semana, la diferencia con la anterior y el puesto, en 5 líneas o menos.
- [ ] **5.11 Notas de voz como petición** (propuesta)

  **Dónde:** `leerTelegramUpdate` y `manejarConModelo` (`src/lib/asistente-server.ts`).

  **Problema:** hoy una nota de voz solo recibe «Por ahora solo leo texto» una vez al día: quien habla en vez de escribir no puede pedir nada. Telegram las limita a un minuto y 20 MB, y transcribirlas se cobra por minuto de audio.

  **Cambio:** bajar el audio con `getFile`, transcribirlo con el proveedor de voz y pasar el texto por el mismo camino que un mensaje escrito. Si la transcripción sale vacía o no se entiende, contestar con «No te entendí» sin gastar cuota de frases libres.

  **Aceptación:** una nota de voz que diga «se acabó el pan» marca el pan agotado en un negocio de prueba, y el aviso de «solo leo texto» deja de salir.

## Métricas y checklist final

Las métricas dicen si el bot ayuda o estorba; conviene medirlas antes de la fase 4 para tener con qué comparar. Hace falta añadir a `asistente_log` los campos `resultado` (`ok`/`error`) y `motivo`, y los eventos `vista:<pantalla>` y `boton:<callback>`.

| Métrica | Cómo se calcula | Qué dice |
| --- | --- | --- |
| Uso semanal | Negocios vinculados con acciones en 3 o más días de la semana / negocios vinculados | Si el bot se ha vuelto costumbre |
| Tiempo a la primera acción | Minutos entre vincular el chat y la primera acción con `resultado = ok` | Si la bienvenida y el menú se entienden |
| Tasa de deshacer | Acciones con `deshecho_en` / acciones aplicadas | Si el bot acierta o se equivoca |
| No entendí | Mensajes con `NO_ENTENDI` / mensajes de texto libre | Calidad del regex y del prompt |
| Pantallas abandonadas | `vista` sin `boton` posterior en 10 minutos, por pantalla | Dónde se atasca el dueño |
| Pedidos atendidos desde el bot | Pedidos aceptados o marcados listos con botón / pedidos totales | Si la fase 5 ahorra trabajo |
| Bajas de seguidores | Bajas por semana / seguidores activos | Si los avisos se sienten como spam |

**Checklist antes de dar el plan por terminado:**

- [ ] Ningún chat puede leer, cambiar ni borrar datos de otro negocio.
- [ ] Ningún trabajador ve botones, comandos ni avisos que su permiso no cubre.
- [ ] Un seguidor nunca ve la palabra «panel» ni un comando de dueño.
- [ ] Ninguna pantalla termina sin un botón de salida.
- [ ] Ninguna pantalla tiene más de 5 líneas antes del primer botón.
- [ ] Ningún botón dice «Sí» o «No» a secas ni lleva flechas.
- [ ] Todo estado de producto se entiende sin emoji.
- [ ] Toda hora que ve el usuario está en hora de Cuba.
- [ ] Ninguna confirmación se aplica pasados 15 minutos.
- [ ] Ningún mensaje atrasado más de 15 minutos se aplica sin preguntar.
- [ ] Lo que la ayuda promete deshacer se deshace de verdad.
- [ ] Ningún texto del bot nombra planes viejos ni usa «ficha», «catálogo» o «ciclo».
- [ ] `ESTADO-LA-VERDE.md` recoge cada función nueva de la fase 5 antes de anunciarla.
