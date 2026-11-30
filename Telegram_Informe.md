# La Verde · Bot de Telegram

## Informe de interacción, estructura de mensajes, botones, flujos y accesibilidad

**Fecha:** 30 de noviembre de 2026
**Alcance:** webhook de Telegram, asistente del dueño y del equipo, canal de seguidores, recordatorios de pedidos y tarjeta de vinculación del panel.
**Fuentes primarias:**

| Pieza | Archivo |
|---|---|
| Reglas puras, comandos, regex, prompt | `src/lib/asistente.ts` |
| Orquestador, textos y botones | `src/lib/asistente-server.ts` |
| Webhook (cáscara) | `src/app/api/telegram/webhook/route.ts` |
| Seguidores y avisos | `src/lib/seguidores.ts`, `src/lib/seguidores-server.ts` |
| Recordatorios de pedidos | `src/app/api/cron/recordatorios-pedidos/route.ts` |
| Código de vinculación (panel) | `src/app/api/business/asistente/route.ts`, `src/components/business/asistente-card.tsx` |
| Permisos y planes | `src/lib/permisos-negocio.ts`, `src/lib/plans.ts` |

> **Cómo leer las representaciones.** Los bloques «pantalla» reproducen lo que se ve en el chat de Telegram. `[ texto ]` es un botón inline; dos botones en la misma línea van en la misma fila. `( texto )` es el aviso efímero que sale al pulsar (`answerCallbackQuery`). `{{ … }}` es un dato dinámico. `…` es texto recortado por longitud. Los textos fijos y los formatos están copiados del código actual; los nombres, precios y cifras de ejemplo son de un negocio ficticio («Café Vista»). Las secciones marcadas como **propuesta** no están implementadas.

---

## Índice

0. [Resumen en una página](#0-resumen-en-una-página)
1. [El bot hoy: dos audiencias, tres puertas](#1-el-bot-hoy-dos-audiencias-tres-puertas)
2. [Arquitectura de la interacción](#2-arquitectura-de-la-interacción)
3. [Comandos](#3-comandos)
4. [Botones y `callback_data`](#4-botones-y-callback_data)
5. [Representaciones reales](#5-representaciones-reales)
6. [Estructura de las salidas](#6-estructura-de-las-salidas)
7. [Mapa de flujos de acción](#7-mapa-de-flujos-de-acción)
8. [Accesibilidad](#8-accesibilidad)
9. [Hallazgos priorizados](#9-hallazgos-priorizados)
10. [Propuesta de sistema conversacional](#10-propuesta-de-sistema-conversacional)
11. [Plan de implementación](#11-plan-de-implementación)
12. [Métricas e instrumentación](#12-métricas-e-instrumentación)
13. [Anexos](#13-anexos)

---

## 0. Resumen en una página

El bot está bien armado en lo que no se ve: un solo webhook, idempotencia real, el negocio se resuelve siempre por el vínculo del chat (nunca por el texto), permisos comprobados en cada mensaje, tres capas de decisión (comando → regex → modelo) y un registro que sirve a la vez de memoria, contador de cuota y prueba de lo cambiado. La promesa de producto —«todo lo que cambie lo puedes deshacer»— se cumple en la carta y en la ficha; no en `/tasa`, `/cocina` ni `/sello`, que se cambian sin dejar rastro (ver §9, P1-20).

Lo que falla está en la superficie: **la voz y la estructura de los mensajes no son un sistema**, algunas pantallas no tienen salida, hay dos públicos mezclados en el mismo chat y existen bugs concretos de flujo que rompen la confianza.

| # | Lo que funciona | Lo que duele |
|---|---|---|
| 1 | Comandos y botones cuestan cero y se resuelven sin modelo | La ayuda (`/ayuda`) no menciona `/tasa`, `/cocina`, `/programados`, `/tarjeta` ni `/sello`; el menú principal tampoco |
| 2 | Ambigüedad resuelta preguntando, no adivinando | «Sí» / «No» sin el objeto («Sí, cambiar precio») y sin fila de Menú: un lector de pantalla oye dos botones sueltos |
| 3 | Deshacer por acción, con id exacto y sin revertir cambios posteriores | Las confirmaciones no caducan: un «Sí» de ayer puede aplicarse hoy |
| 4 | Código de vinculación de un solo uso, 10 minutos, alfabeto sin `I/O/0/1` | Un seguidor que escribe «hola» recibe el mensaje para dueños («abre el panel de tu negocio») |
| 5 | Mensajes salen sin `parse_mode`: nada rompe el texto | Quedan `*asteriscos*` literales en `/tarjeta` y `/sello` |
| 6 | El listado de productos pagina y muestra estado | El estado se codifica solo con ✅/⛔, sin palabra |
| 7 | Avisos a seguidores con `/baja` dentro del mensaje | `/stop` y `/parar` están programados y probados, pero el webhook no los atiende; «baja» sin barra tampoco |
| 8 | Pedidos programados avisan por Telegram antes de la hora | El aviso no trae acciones («Marcar listo», «Ver pedido») y el cron avisa a trabajadores sin permiso de pedidos |
| 9 | Mensajes cortos, en segunda persona, con ejemplos | Se mezclan «carta», «catálogo», «menú» y «ficha» para las mismas dos cosas; se mezclan tú y usted |
| 10 | Todo el catálogo es navegable con botones | Un argumento no reconocido en `/cocina` **cierra la cocina indefinidamente** |

**Las tres intervenciones con más retorno**, en orden:

1. **Un sistema de mensajes y botones** (plantillas de 8 tipos de pantalla, vocabulario único, taxonomía de botones). Es barato, no toca la lógica y mejora todas las pantallas a la vez.
2. **Cerrar los caminos rotos**: `/cocina` con argumento inválido, respuesta a seguidores, `/stop`/`/parar`, asteriscos, confirmaciones sin salida y sin caducidad.
3. **Separar al cliente del dueño**: menú de comandos por alcance, mensaje de bienvenida distinto y botones en los avisos. Hoy comparten bot, lista de comandos y textos.

---

## 1. El bot hoy: dos audiencias, tres puertas

El mismo bot atiende a **dos públicos que no se conocen entre sí**:

- **Dueño y trabajadores** de un negocio (asistente operativo).
- **Clientes seguidores** de un negocio (canal de novedades, solo recepción).

Y tiene **tres puertas de entrada**, más el texto libre (que solo funciona si el chat ya está vinculado):

```
t.me/{{bot}}?start={{CODIGO}}  →  /start {{CODIGO}}  →  vincular chat ↔ negocio
t.me/{{bot}}?start=seg_{{id}}  →  /start seg_{{id}}  →  alta de seguidor
/baja                          →  /baja              →  baja de avisos
cualquier otro texto           →  ¿vinculado?        →  asistente del dueño
```

| Dimensión | Asistente (dueño/equipo) | Seguidor |
|---|---|---|
| Entrada | Código del panel o enlace `?start=CODIGO` | Enlace público de la ficha `?start=seg_<negocioId>` |
| Autenticación | Código de un solo uso, 10 min, generado con `canManagePlace` | Ninguna: pulsar «Iniciar» es el consentimiento |
| Estado en base | `telegram_vinculos` (un chat, un negocio) | `seguidores` (negocio + canal + destino) |
| Plan | `telegram_menu` (botones) o `asistente_ia` (frases libres) | `seguidores` (avisos) |
| Lo que recibe | Respuestas a lo que pide, confirmaciones, resultados | Avisos de ofertas, productos nuevos y reapertura |
| Lo que puede escribir | Comandos, botones, frases libres | Solo `/baja` (y `/start` para alta) |
| Tono actual | Operativo, segunda persona («toca», «dime») | Informativo, «Contesta /baja» |

**Problema estructural:** la lista de comandos del botón azul es **global** (`setMyCommands` sin `scope`, `asistente-server.ts:180-186`). Un cliente seguidor abre el menú y ve «Edita tus productos con botones», «Marca un producto como agotado» o «Abre o cierra el negocio» —acciones que no puede hacer y que, al pulsarlas, le contestan con un mensaje pensado para dueños—.

---

## 2. Arquitectura de la interacción

### 2.1 Ciclo de vida de un update

```
Telegram
   │  POST /api/telegram/webhook  (X-Telegram-Bot-Api-Secret-Token)
   ▼
route.ts
   ├─ sin secreto configurado ......... 503
   ├─ secreto no coincide ............. 401
   ├─ cuerpo ilegible ................. 200 (no reintentar)
   ├─ after(procesarUpdate(update)) ... trabajo diferido
   └─ 200 inmediato  ◀── Telegram deja de reintentar
                              │
                              ▼
procesarUpdate
   ├─ leerTelegramUpdate()  → solo privados, solo texto/callback, ≤4096
   ├─ insert telegram_updates (on conflict do nothing) → si ya estaba, fin
   ├─ registrarComandos()   → setMyCommands una vez por proceso
   ├─ callback_query?  → manejarCallback()
   └─ texto?           → manejarTexto()
                              │
                              ▼
                     cargarNegocio(chat_id) ── sin vínculo ─▶ SIN_VINCULO
                              │
                     permisos + plan + cuota + rate limit
                              │
                     comando → regex → modelo
                              │
                     Bot API (sendMessage / editMessageText / answerCallbackQuery)
```

**Decisiones que conviene conservar:**

- **El 200 sale antes del trabajo.** Telegram reintenta hasta recibir 200; contestar tarde multiplica el trabajo.
- **La idempotencia es una fila, no memoria.** `telegram_updates` con `update_id` y `on conflict do nothing`; purga oportunista a las 48 h (`asistente-server.ts:916-970`).
- **Cada escritura pasa por un único ejecutor.** Los botones, el regex, el modelo y el «Sí» de una confirmación acaban en las mismas funciones (`ejecutarDisponibilidad`, `ejecutarPrecio`, …); no hay dos caminos que puedan divergir.
- **El `antes` se calcula al escribir, no al deshacer.** Es lo que permite que Deshacer restaure sin reinterpretar nada.

### 2.2 Las tres capas de decisión

| Capa | Coste | Latencia | Qué entiende | Ejemplos reales | Dónde muere |
|---|---|---|---|---|---|
| 1. Comando o botón | 0 | Baja | Acciones nombradas | `/carta`, `/agotado`, `[Marcar agotado]` | Resuelve y contesta |
| 2. Regex puro | 0 | Baja | Frases cortas y recurrentes | «se acabó el pan», «pon el café a 150», «el dólar está a 350», «ya hay torta» | Si hay producto claro, escribe; si es ambiguo, pregunta; si no, cae a la capa 3 |
| 3. Modelo (`chatJSON`) | 1 llamada | Media | Frases libres, con sinónimos o con contexto | «deja de vender pan hasta mañana», «el café de la mañana ya no lo hay» | Si no hay acción válida, `NO_ENTENDI` |

Filtros que corren **antes** de la capa 3, todos gratis:

1. **Saludo** (`esSaludo`): «hola», «qué bola», «asere». No gasta modelo.
2. **Plantilla de productos** (`parsearProductos`): líneas con `|`. Crea varios productos de una vez.
3. **Intención** (`intencionDeTexto`): disponibilidad, precio, alta, borrado, tasa.
4. **Topes**: 50 mensajes de IA/día por negocio (`IA_MENSAJES_POR_DIA`), 20 mensajes/min por chat en texto libre (`RATE_CHAT_MAX`).

> **Detalle poco visible:** la capa 2 no comprueba plan. Un negocio sin `asistente_ia` igualmente entiende «se acabó el pan». El plan se comprueba al entrar en el modelo (`asistente-server.ts:2540-2549`) y en los comandos que dependen de una función concreta (`horario_cocina`, `pedidos_programados`, `cliente_frecuente`). La copy del panel no lo cuenta, y es una ventaja que se está regalando sin comunicar.

### 2.3 Contexto que se resuelve en cada mensaje

| Comprobación | De dónde sale | Si falla |
|---|---|---|
| ¿Chat privado? | `chat.type` | Se ignora en silencio (grupos y canales no se atienden) |
| ¿Texto o callback? | update | Se ignora (foto, audio, sticker) |
| ¿Chat vinculado? | `telegram_vinculos` | `SIN_VINCULO` |
| ¿Sigue en el equipo? | `business_owners` (left join) | `null` → se le trata como sin vínculo |
| ¿Tiene permiso `telegram`? | `business_owners.permissions` | «El dueño te quitó el acceso al asistente…» |
| ¿Tiene el permiso de la acción? | `permisos-negocio.ts` | «El dueño no te dio permiso para cambiar el catálogo / la ficha.» |
| ¿Plan incluye la función? | `puede(negocioId, …)` | Mensaje de plan concreto |
| ¿Cuota de IA? | `asistente_log` del día, `via = 'llm'` | «Por hoy ya gastaste las respuestas libres…» |
| ¿Ritmo? | 20/min por chat (memoria del proceso) | «Ve más despacio, que me aturullo…» |

### 2.4 El estado conversacional

No hay sesión en memoria. Todo lo que hay que recordar entre dos mensajes vive en `asistente_log` como fila **pendiente**:

| Estado | `accion` | Qué guarda en `despues` | Caducidad |
|---|---|---|---|
| Esperando valor de un campo | `campo_producto` | `{ productoId, campo }` | 10 min |
| Alta guiada a medias | `alta_producto` | `{ paso, nombre, precio }` | 10 min |
| Confirmación de precio | `set_precio` | `{ producto, precio }` | **ninguna** |
| Confirmación de borrado | `eliminar_producto` | `{ producto }` | **ninguna** |
| Ambigüedad «¿a cuál?» | la acción original | `{ producto, precio/estado }` | **ninguna** |

La fila cambia de `pendiente: true` a `pendiente: false` cuando se aplica, y se reescribe con el `antes`/`despues` definitivo para que Deshacer la entienda. Es un diseño sólido; el hueco es la falta de caducidad en las tres últimas.

---

## 3. Comandos

| Comando | Qué hace | Permiso | Plan | Salida |
|---|---|---|---|---|
| `/start` | Vincula el chat o da de alta a un seguidor | — | `telegram_menu` o `asistente_ia` | Mensaje + menú |
| `/start seg_<id>` | Alta de seguidor | — | `seguidores` | Mensaje de bienvenida |
| `/baja` | Baja de todos los avisos de ese chat | — | — | Confirmación |
| `/ayuda`, `/help` | Ayuda | `telegram` | — | Mensaje + menú |
| `/carta` | Carta con precios, descripción y agotados | `telegram` | — | Mensaje + menú |
| `/catalogo` | Navegación por categorías → productos → ficha | `telegram` | — | Botones |
| `/nuevo` | Elegir alta guiada o pegar lista | `catalogo` | — | Botones |
| `/agotado` | Lista paginada para marcar agotado | `catalogo` | — | Botones |
| `/disponible` | Lista paginada para volver a disponible | `catalogo` | — | Botones |
| `/abrir`, `/cerrar` | Estado del negocio para hoy | `ficha` | — | Resultado + Deshacer |
| `/stats` | Visitas, guardados, reseñas, fotos | `telegram` | — | Mensaje + menú |
| `/tasa [n]` | Consulta o fija la tasa USD→CUP | solo dueño | **no se comprueba** (ver §9, P1-19) | Mensaje |
| `/cocina [abrir\|1h\|2h\|cerrar]` | Estado y pausa de cocina | `pedidos` | `horario_cocina` | Botones o resultado |
| `/programados` | Pedidos programados futuros | `pedidos` | `pedidos_programados` | Mensaje |
| `/tarjeta <tel>` | Tarjeta de cliente frecuente | `pedidos` | `cliente_frecuente` | Mensaje + menú |
| `/sello <tel>` | Da un sello a mano | `pedidos` | `cliente_frecuente` | Mensaje + menú |
| `/stop`, `/parar` | Baja (sinónimos documentados) | — | — | **No se atienden hoy** (ver §9) |

**Qué muestra el botón azul de Telegram** (sin `help`):

```
/start       Vincula este chat al negocio de tu código de panel.
/carta       Te manda la carta con precios y qué está agotado.
/catalogo    Edita tus productos con botones: datos y estado, uno por uno.
/nuevo       Añade productos a tu carta desde el chat.
/agotado     Marca un producto como agotado, uno por uno, con botones.
/disponible  Marca un producto como disponible, uno por uno, con botones.
/abrir       Marca el negocio como abierto hoy.
/cerrar      Marca el negocio como cerrado hoy.
/stats       Te cuenta las visitas de tu ficha.
/tasa        Consulta o cambia la tasa del día. Ej: /tasa 350
/cocina      Consulta o cambia el estado de la cocina (abierta/cerrada).
/programados Lista los pedidos programados de hoy.
/tarjeta     Consulta la tarjeta de un cliente. Ej: /tarjeta 51234567
/sello       Da un sello a mano. Ej: /sello 51234567
```

**Huecos de la ayuda visible:**

- `/ayuda` no menciona `/tasa`, `/cocina`, `/programados`, `/tarjeta` ni `/sello`.
- El menú principal (los botones) no incluye cocina, tasa, tarjeta ni programados: solo se llega por comando.
- La lista del botón azul es la misma para dueños, trabajadores y clientes.
- `/baja` no está en la lista (correcto para dueños, pero el seguidor no descubre cómo irse salvo por el pie del aviso).

---

## 4. Botones y `callback_data`

Telegram limita `callback_data` a **64 bytes**. El bot lo respeta usando ids cortos (nanoid de 12) o el índice de página, nunca el nombre del producto.

| Prefijo | Formato | Ejemplo | Bytes aprox. | Lo emite | Qué hace | ¿Edita el mensaje? |
|---|---|---|---|---|---|---|
| `cmd:` | `cmd:<comando>` | `cmd:carta` | 9 | Menú, ayudas | Ejecuta el comando como si se hubiera escrito | No: manda uno nuevo |
| `m` | `m` | `m` | 1 | Todo mensaje de cierre | Vuelve al menú | No |
| `l` | `l[:<desde>]` | `l:5`, `l` | 3 | Catálogo | Lista de categorías, página `desde` | Sí |
| `g` | `g:<cat>[:<desde>]` | `g:2`, `g:2:5` | 3–5 | Catálogo | Productos de la categoría | Sí |
| `i` | `i:<productoId>` | `i:V1StGXR8_Z5j` | 14 | Catálogo, resultado de edición | Ficha del producto | Sí |
| `f` | `f:<productoId>:<campo>` | `f:V1StGXR8_Z5j:p` | 16 | Ficha | Pide el valor nuevo de un campo | No: manda pregunta |
| `t` | `t:<productoId>` | `t:V1StGXR8_Z5j` | 14 | Ficha | Alterna agotado ↔ disponible | Sí (refresca ficha) |
| `x` | `x:<productoId>` | `x:V1StGXR8_Z5j` | 14 | Ficha | Pide confirmación de borrado | No |
| `z` | `z:<logId>` | `z:kR3mN9pQ2sT4` | 14 | Campo, alta | Cancela la espera | Sí |
| `a` | `a`, `a:p`, `a:omitir:<logId>`, `a:cat:<logId>:<índice>` | `a:cat:kR3mN9pQ2sT4:1` | 1 / 3 / 21 / 20 | Alta | Arranca, plantilla, salta precio, elige categoría | Varía |
| `d` | `d:<estado>:<productoId>` | `d:agotado:V1StGXR8_Z5j` | 22 | Lista /agotado | Aplica el estado | Sí |
| `p` | `p:<estado>:<desde>` | `p:disponible:5` | 14 | Lista paginada | Cambia de página | Sí |
| `c` | `c:<logId>:<productoId>` | `c:kR3mN9pQ2sT4:V1StGXR8_Z5j` | 27 | «¿A cuál?» | Elige candidato | Sí |
| `y` | `y:<logId>` | `y:kR3mN9pQ2sT4` | 14 | Confirmación | Aplica el cambio pendiente | Sí |
| `n` | `n:<logId>` | `n:kR3mN9pQ2sT4` | 14 | Confirmación | Descarta y borra la fila | Sí |
| `u` | `u:<logId>` | `u:kR3mN9pQ2sT4` | 14 | Resultado, ficha | Deshace esa acción | Sí |
| `cocina` | `cocina:<abrir\|1h\|2h\|cerrar>` | `cocina:2h` | 9 | `/cocina` | Pausa o abre la cocina | No: manda estado nuevo |

> Los bytes están calculados con el id real de hoy: `generateId()` es un nanoid de 12. Si algún producto antiguo llegara a tener un UUID de 36, el caso peor sigue entrando: `c:<logId>:<uuid>` son 51 bytes, y el tope es 64.

**Reglas de diseño que ya se cumplen:**

- Ningún botón lleva texto libre del dueño: solo ids, índices y códigos de campo.
- Los callbacks vuelven a resolver el producto contra la carta actual; si cambió, contestan «Ese producto ya no está en tu carta» en vez de actuar sobre el equivocado.
- Las acciones destructivas (`x`, y el borrado por texto/modelo) siempre pasan por confirmación.
- El «toast» de cada toque se usa para acusar recibo o explicar el fallo, no para repetir el mensaje.

**Dónde el sistema se rompe:**

- **`z` y `n` borran por id sin comprobar el negocio** (`asistente-server.ts:3343-3371`, `3484-3498`). El resto de rutas comprueban `negocioId`; estas dos no. En la práctica el callback solo lo puede enviar quien recibió el mensaje, pero es la única grieta del aislamiento.
- **`c` no cabe si el producto usara un UUID completo** (51 bytes entra, pero deja poco margen si mañana se añade un campo). El id corto de 12 caracteres es la decisión correcta; conviene fijarla por escrito.
- **Comentarios desactualizados:** el comentario de `enviarPaginaProductos` dice que el callback lleva el índice y siete bytes; el código ya lleva el id (`d:agotado:<id>`). Documentación y código no cuentan lo mismo.

---

## 5. Representaciones reales

### 5.1 Vinculación: del panel al chat

**En el panel** (`AsistenteCard`) el dueño ve el código, «Copiar», «Abrir en Telegram» y «Generar otro». El código se muestra con `tracking-[0.3em]`, en mayúsculas, y vale 10 minutos y una sola vez.

**Chat, código correcto:**

```
Listo, ya soy el asistente de Café Vista.

Puedo hacer esto por ti:

/carta — te mando tu carta con precios y qué está agotado
/catalogo — editar tus productos con botones: datos y estado
/nuevo — añadir productos a tu carta desde el chat
/agotado — marcar productos como agotados, con botones
/disponible — volver a ponerlos
/abrir y /cerrar — si hoy atiendes o no
/stats — cómo va tu ficha

Y si me escribes normal también te entiendo, vendas lo que vendas: «muéstrame
la carta», «se acabó el jabón», «pon el servicio a 500». Todo lo que cambie lo
puedes deshacer.

[ Ver mi carta ]   [ Mis estadísticas ]
[ Editar mi catálogo ]
[ Añadir productos ]
[ Marcar agotado ] [ Marcar disponible ]
[ Abrir hoy ]      [ Cerrar hoy ]
```

**Chat, código inválido o caducado:**

```
Ese código no me vale: o ya se usó, o se le pasaron los diez minutos. Genera
otro en el panel de tu negocio.
```

**Chat, sin vínculo (`SIN_VINCULO`):**

```
Este chat todavía no está unido a ningún negocio. Abre el panel de tu negocio
en La Verde, pulsa «Asistente de Telegram» y mándame el código así: /start CODIGO
```

**Chat, `/start` sin código y ya vinculado:**

```
Ya estás unido a Café Vista.

Puedo hacer esto por ti:
…
```

**Problemas visibles aquí:**

- El mensaje de éxito y la ayuda son el mismo bloque: 14 líneas antes del primer botón. En un móvil pequeño, el menú cae por debajo del pliegue.
- La ayuda promete «te entiendo» sin decir que en Esencial esa comprensión es limitada (regex, no IA).
- `SIN_VINCULO` es el mensaje que también recibe un **cliente seguidor** que escribe cualquier cosa. Es el error de público más caro del bot (§9, P0-2).

---

### 5.2 Saludo y ayuda

**«Hola» (sin gastar modelo):**

```
¡Hola! Soy el asistente de Café Vista. Dime qué necesitas o toca un botón:

[ Ver mi carta ]   [ Mis estadísticas ]
[ Editar mi catálogo ]
[ Añadir productos ]
[ Marcar agotado ] [ Marcar disponible ]
[ Abrir hoy ]      [ Cerrar hoy ]
```

**`/ayuda` o `/help`:**

```
Puedo hacer esto por ti:

/carta — …
…
Todo lo que cambie lo puedes deshacer.

[ … el mismo menú … ]
```

Observación: el saludo incluye el nombre del negocio (bueno: confirma con quién habla el bot). La ayuda no está personalizada ni segmentada por rol: un trabajador con solo permiso de catálogo ve «Abrir hoy» y «Cerrar hoy», que le van a contestar que no tiene permiso.

---

### 5.3 Carta y estadísticas

**`/carta`:**

```
Esta es tu carta, con 3 productos:

1. Torta de chocolate — 200 CUP · Popular
   Chocolate con crema
2. Café americano — 50 CUP
   Café negro recién hecho
3. Pan de casa — 25 CUP · agotado
```

Con más productos de los que caben:

```
Esta es tu carta, con 42 productos:

1. …
…
…y 17 más. Mándame /agotado para ver el resto con botones.
```

**`/stats`:**

```
Así va tu ficha hoy:
• 1240 visitas en total
• 18 veces guardada
• 7 reseñas
• 12 fotos

[ ← Menú ]
```

**Dos defectos de copy:**

1. «Así va tu ficha **hoy**» y debajo «visitas **en total**». La primera línea promete el día y el dato es histórico.
2. «ficha» es jerga interna. El dueño dice «mi negocio» o «mi perfil».

---

### 5.4 Catálogo navegable (4 pantallas)

**`/catalogo` — categorías:**

```
Tu catálogo por categorías (1–3 de 3). Elige una:

[ Bebidas (4) ]
[ Postres (3) ]
[ Sin categoría (2) ]
[ ← Menú ]
```

**Categoría:**

```
«Bebidas» (1–4 de 4). Toca un producto para ver sus datos y editarlo:

[ ✅ Café americano ]
[ ✅ Café con leche ]
[ ✅ Batido de mamey ]
[ ⛔ Jugo de naranja ]
[ ← Categorías ]
```

**Ficha:**

```
Café americano

Estado: disponible
Descripción: Café negro recién hecho
Precio: 50 CUP
Categoría: Bebidas
Etiqueta: —

[ Nombre ]       [ Descripción ]
[ Precio ]       [ Moneda ]
[ Categoría ]    [ Etiqueta ]
[ Marcar agotado ]
[ Quitar producto ]
[ ← Volver ]
```

**Tras marcar agotado (el mismo mensaje se edita):**

```
Café americano

Estado: agotado
…

[ Nombre ]       [ Descripción ]
[ Precio ]       [ Moneda ]
[ Categoría ]    [ Etiqueta ]
[ Marcar disponible ]
[ Quitar producto ]
[ ← Volver ]
[ Deshacer ]
```

**Lo que un lector de pantalla anuncia en la lista de productos:**

> «white heavy check mark Café americano, botón»
> «no entry Jugo de naranja, botón»

El estado existe, pero **solo como emoji**. Quien no ve el icono —o quien usa un lector que lo omite— no sabe si el producto está agotado. La misma lista bajo `/agotado` no muestra estado en absoluto.

**Fortalezas:** paginación de 5, contador de rango, «← Categorías» y «← Volver» contextual, ficha con todos los campos en el mismo orden que los botones, campos vacíos visibles como «—», edición en el mismo mensaje (no llena el chat).

---

### 5.5 Editar un campo

**Pulsar `[Precio]`:**

```
Escribe el nuevo valor de «precio» para «Café americano».
Ahora mismo: 50 CUP

Envía un guion «-» para dejarlo vacío.

[ Cancelar ]
```

**Respuesta válida:**

```
Listo: actualicé «Café americano» en tu carta.

Café americano

Estado: disponible
Descripción: Café negro recién hecho
Precio: 55 CUP
Categoría: Bebidas
Etiqueta: —

[ Ver opciones ]
[ Deshacer ]
```

**Nombre vacío:**

```
El nombre no puede quedar vacío. Escribe otro, o toca «Cancelar» en el mensaje
anterior.

[ ← Menú ]
```

**Problemas:**

- La pregunta de un campo **solo** ofrece «Cancelar»: no hay «← Volver al producto» ni «← Menú». Si el dueño se arrepiente, depende de un botón que puede haber quedado arriba.
- El resultado no siempre ofrece volver a la ficha del producto; en la edición normal sí (`Ver opciones`), pero en la edición desde la ficha el mensaje se sustituye y el contexto se pierde.
- El guion como «vaciar» es un convenio que hay que recordar; funciona, pero no se explica en la ficha, solo dentro de la pregunta.

---

### 5.6 Alta guiada

**`/nuevo`:**

```
¿Cómo quieres añadir productos?

[ Uno a paso, con botones ]
[ Varios de una vez, pegando una lista ]
[ ← Menú ]
```

**Paso 1:**

```
Escribe el nombre del producto nuevo:

[ Cancelar ]
[ ← Menú ]
```

**Paso 2:**

```
¿Cuánto cuesta «Torta de chocolate»? Escríbelo como quieres que salga —«200
CUP»— o toca «Sin precio».

[ Sin precio ]
[ Cancelar ]
[ ← Menú ]
```

**Paso 3:**

```
¿En qué categoría va «Torta de chocolate»? Toca una, o escribe el nombre de una
nueva.

[ Postres ]
[ Bebidas ]
[ Sin categoría ]
[ Cancelar ]
[ ← Menú ]
```

**Resultado:**

```
Listo: añadí 1 producto a tu carta:
• Torta de chocolate — 200 CUP

Por ahora, para cargar la imagen de un producto tienes que hacerlo desde el
panel de tu negocio.

[ Añadir otro ]
[ Ver mi catálogo ]
[ Deshacer ]
[ ← Menú ]
```

**Fortalezas:** un dato por mensaje, el precio se escribe como se quiere que salga (no se fuerza número), la categoría se toca y también se puede escribir, se puede cancelar en cualquier paso, el resultado ofrece el siguiente paso natural.

**Huecos:**

- No hay «← Atrás» entre pasos: si el precio quedó mal, hay que cancelar y empezar.
- No se muestra un resumen antes de crear («Torta · 200 CUP · Postres · ¿Crear?»): el producto se crea y luego se ofrece deshacer. Para un alta no destructiva es aceptable, pero el usuario no ve lo que va a nacer hasta que nace.
- Al elegir categoría, el botón no dice cuál está ya seleccionada (no aplica: es alta nueva).
- «Uno a paso» es una expresión coloquial; se entiende, pero «Paso a paso» es más estándar.

---

### 5.7 Agotado / disponible con botones

**`/agotado`:**

```
¿Qué se acabó? Toca el producto (1–5 de 12):

[ Pan de casa ]
[ Torta de chocolate ]
[ Café americano ]
[ Jugo de naranja ]
[ Batido de mamey ]
[ Después → ]
[ ← Menú ]
```

**Al tocar (toast + mensaje editado):**

```
( Listo: «Pan de casa» queda agotado para tus clientes. )
```

```
Listo: «Pan de casa» queda agotado para tus clientes.

[ Deshacer ]
[ ← Menú ]
```

**Problema:** la lista no dice el estado actual. «Jugo de naranja» puede estar ya agotado y el botón `d:agotado:…` lo vuelve a marcar agotado (idempotente, pero el dueño no sabe qué está tocando). En la otra lista, `[🔴]`/`[✅]` sí aparece, pero solo como emoji.

---

### 5.8 Ambigüedad, confirmación y deshacer

**«se acabó el café» cuando hay tres cafés:**

```
No sé a cuál te refieres con «café». Toca el que sea:

[ Café americano ]
[ Café con leche ]
[ Café de especialidad ]
```

**Elegir uno:**

```
( Listo: «Café americano» queda agotado para tus clientes. )

Listo: «Café americano» queda agotado para tus clientes.

[ Deshacer ]
[ ← Menú ]
```

**Cambio de precio (siempre pregunta):**

```
Cambio «Café americano» a 150 CUP.
¿Lo aplico?

[ Sí ] [ No ]
```

**Borrado (siempre pregunta):**

```
Voy a quitar «Pan de casa» de tu carta.
¿Lo hago?

[ Sí ] [ No ]
```

**Deshacer:**

```
( Listo, quedó como estaba. )

Listo, quedó como estaba.

[ ← Menú ]
```

**Problemas:**

- «¿A cuál?» no tiene «Cancelar» ni «← Menú»: si el dueño no quería esa acción, tiene que ignorar el mensaje o escribir otra cosa.
- «Sí» / «No» a secas: sin el objeto, sin menú y sin caducidad. Un lector de pantalla, al enfocar los botones, oye «Sí, botón» y «No, botón», sin saber de qué.
- El cambio de precio por texto siempre exige confirmación, incluso cuando la frase ya era explícita. Es fricción en la acción más frecuente después de «agotado».
- Deshacer responde «Listo, quedó como estaba» sin decir **qué** volvió.

---

### 5.9 Tasa, cocina, programados, tarjeta y sello

**`/tasa` (sin número):**

```
Tu tasa está en 350 CUP por USD. Actualizada el 30 de noviembre, 09:12.
```

**`/tasa 360`:**

```
Listo, tu tasa ahora es 360 CUP por USD. Tu carta ya está actualizada.
```

**`/cocina`:**

```
Estado cocina: Cerrada hasta las 14:30

[ Abrir cocina ]   [ Cerrar 1h ]
[ Cerrar 2h ]      [ Cerrar (indefinido) ]
[ ← Menú ]
```

**`/cocina 1h`:**

```
Listo: cocina cerrada hasta las 15:30.

[ Abrir ahora ]
[ ← Menú ]
```

**`/programados`:**

```
Pedidos programados pendientes:

🕐 14:30 — #A1B2 — Pan ×2, Café ×1
🕐 18:00 — #C3D4 — Torta ×1 [preparando]
```

**`/tarjeta 51234567`:**

```
*Tarjeta de +53 5••• ••67*
3 de 8 sellos · ciclo 1

3 → Café gratis · faltan 2
8 → Torta entera · faltan 5

Le faltan 2 para Café gratis.

[ ← Menú ]
```

Si alguna meta ya se alcanzó, la última línea cambia a «Ya puede canjear: *{{premio}}*.»

**`/sello 51234567`:**

```
*Sello sumado.*
*Tarjeta de +53 5••• ••67*
4 de 8 sellos · ciclo 1
…
```

**Aquí hay cuatro cosas que corregir:**

1. **Los asteriscos se ven.** El bot manda todo sin `parse_mode` (decisión correcta, ver §6.5), así que `*Tarjeta de …*` y `*Sello sumado.*` salen con asteriscos literales. Es el único sitio donde quedó formato de Markdown.
2. «ciclo 1» es jerga del modelo de fidelidad; el cliente/dueño no necesariamente sabe qué es un ciclo.
3. `/tasa` formatea con `Intl.NumberFormat("en-US")`: 1.000 se lee «1,000» en un producto en español.
4. `/programados` vacío dice «para hoy», pero la consulta trae **todos** los futuros. `finDia` se calcula y no se usa (`asistente-server.ts:2267-2272`).

---

### 5.10 Seguidores: alta, aviso y baja

**Alta (`/start seg_<id>`):**

```
Listo. Te avisaremos cuando Café Vista publique una oferta o algo nuevo.
Contesta /baja cuando no quieras recibir más.
```

**Aviso:**

```
📣 Oferta del día

Café + pan a 150 CUP hasta las 5 de la tarde.

Café Vista en La Verde:
https://laverde.cu/place/cafe-vista

Contesta /baja si no quieres recibir más avisos.
```

**Baja:**

```
Hecho: no volverás a recibir avisos. Si cambias de idea, entra otra vez por el
enlace del negocio.
```

**Si no estaba suscrito:**

```
No estabas suscrito a ningún negocio, así que no hay nada que dar de baja.
```

**Lo bueno:** el aviso es un mensaje cerrado (titular, texto, enlace, salida), sin `parse_mode`, sin vista previa que tape el texto, con la baja dentro del propio mensaje. Es el mejor patrón del bot y debería contagiar al resto.

**Lo que falta:**

- No hay botones (`[Ver la ficha]` como botón URL), así que el enlace es una línea larga que hay que leer y pulsar con precisión.
- No hay «No recibir más» como botón: la única salida es teclear `/baja`.
- El seguidor no tiene menú, ni ayuda, ni forma de saber qué más puede hacer.
- Cualquier mensaje suyo que no sea `/baja` cae en `SIN_VINCULO` (mensaje para dueños).
- `/stop` y `/parar` no se atienden en el webhook.
- Un futuro botón inline en un aviso **no funcionaría hoy**: `manejarCallback` resuelve el negocio primero y aborta si el chat no está en `telegram_vinculos` (`asistente-server.ts:3111-3121`).

---

### 5.11 Recordatorio de pedido programado

```
🕐 Pedido programado para las 14:30
Código: #A1B2
Recogida en local

• Pan ×2
• Café ×1
```

**Lo que falta:** no dice de qué negocio es, no tiene acciones (`[Marcar listo]`, `[Ver pedido]`), no tiene salida (`← Menú`) y no respeta la matriz de permisos: el cron manda a **todos** los chats vinculados, tengan o no permiso de `pedidos` (`recordatorios-pedidos/route.ts:102-118`, con un `ponytail:` que lo reconoce).

---

### 5.12 Errores y límites

| Situación | Texto exacto |
|---|---|
| No entendí | «No te entendí. Prueba a decírmelo más corto —«se acabó el jabón», «pon el servicio a 500»— o toca un botón:» + menú |
| Producto no encontrado | «No encontré ese producto en tu carta. Mírala y mándame el nombre tal como aparece ahí:» + menú |
| Permiso de catálogo | «El dueño no te dio permiso para cambiar el catálogo.» |
| Permiso de ficha | «El dueño no te dio permiso para cambiar la ficha del negocio.» |
| Acceso revocado | «El dueño te quitó el acceso al asistente. Pídele que te lo devuelva desde el panel.» |
| Plan sin IA | «Para entenderte con frases libres hace falta el asistente con IA, que es del plan Pro. Con tu plan puedo actualizar tu carta con comandos y botones:» + menú |
| Cuota de IA | «Por hoy ya gastaste las respuestas libres de tu asistente, y se renuevan mañana. Los botones y los comandos siguen funcionando:» + menú |
| Ritmo | «Ve más despacio, que me aturullo. Prueba en {{N}} segundos.» |
| Fallo interno | «Se me cruzaron los cables con eso. Prueba otra vez en un momento.» |
| Comando ajeno | «Ese comando no es mío. Escribe /ayuda.» |
| Botón caducado | «( Ese botón ya no vale. )» con alerta |
| Ya no hay vínculo | «( Este chat ya no está unido a ningún negocio. )» con alerta |

**Patrón:** los errores de permiso y de plan terminan con menú (bien); los de ritmo y el fallo interno **no** (mal: dejan al usuario en un callejón sin botones). «Se me cruzaron los cables» es simpático una vez; como único mensaje de error, no dice qué hacer.

---

## 6. Estructura de las salidas

### 6.1 Anatomía actual (implícita)

La mayoría de mensajes siguen, sin que esté escrito en ningún sitio, esta forma:

```
[confirmación] + [objeto] + [consecuencia]
```

Ejemplos:

- `Listo: «{{producto}}» queda agotado para tus clientes.`
- `Listo: añadí {{N}} productos a tu carta:` + lista.
- `Listo: tu horario dice ahora «{{texto}}».`
- `Listo, tu tasa ahora es {{n}} CUP por USD.`
- `Ese producto ya no está en tu carta.`

Funciona porque es corto, concreto y siempre nombra el objeto. El problema es que **no todas las pantallas lo siguen**: las de catálogo usan un registro más técnico («Toca un producto para ver sus datos y editarlo»), las de seguidores uno más comercial, y las de error uno más coloquial.

### 6.2 Los ocho tipos de pantalla que existen

| Tipo | Para qué | Patrón actual | Ejemplo real | ¿Tiene salida? |
|---|---|---|---|---|
| Acuse | Confirmar una escritura | `Listo: …` + Deshacer + Menú | «Listo: «Pan» queda agotado…» | Sí |
| Pregunta | Pedir un dato | Frase + ejemplo + Cancelar | «Escribe el nuevo valor de «precio»…» | Parcial |
| Lista | Elegir entre opciones | Introducción + rango + botones | «¿Qué se acabó? Toca el producto (1–5 de 12):» | Sí (Menú) |
| Detalle | Ver/editar un objeto | Datos + botones de campo | Ficha de producto | Sí (Volver) |
| Confirmación | Acción destructiva o de precio | «Voy a … ¿Lo hago?» + Sí/No | «Voy a quitar «Pan»…» | **No** |
| Selección ambigua | Desambiguar | «No sé a cuál…» + candidatos | «No sé a cuál te refieres con «café»…» | **No** |
| Resultado | Cerrar un flujo | `Listo: …` + siguiente paso | Alta de producto | Sí |
| Límite/error | Explicar por qué no | Motivo + (a veces) menú | Cuota, plan, permiso | Parcial |

**La regla que el propio código declara** (`asistente-server.ts:879-881`): «**Todo** mensaje que termina lo lleva [el botón Menú]: una pantalla sin botones obliga a subir a buscar el mensaje anterior». Se cumple en la mayoría, pero **no** en confirmaciones, «¿a cuál?», la pregunta de campo, el ritmo y el fallo interno.

### 6.3 Reglas de copy que se aplican hoy (observadas)

| Regla | ¿Se cumple? | Evidencia |
|---|---|---|
| Segunda persona singular | Sí, pero con excepciones | «toca», «dime», «prueba»; el prompt del modelo pide «de usted» |
| Frases cortas, una idea | Sí | Casi todos los mensajes caben en 2–4 líneas |
| Comillas angulares «» para nombres | Sí | «Pan de casa», «Bebidas» |
| Raya — para separar dato y precio | Sí | `Torta — 200 CUP` |
| Punto medio · para metadatos | Sí | `200 CUP · Popular`, `3 de 8 sellos · ciclo 1` |
| Negritas | **Incoherente** | `*Tarjeta…*` y `*Sello sumado.*` quedan literales; el resto no usa formato |
| Emoji | **Incoherente** | 📣 avisos, 🕐 pedidos, ✅/⛔ estado, • listas, ← navegación; el resto sin emoji |
| Un concepto, una palabra | **No** | carta / catálogo / menú / ficha (ver §6.4) |
| Nada de jerga | **No** | «ficha», «ciclo», «tarjeta», «programados», «tasa» |
| Errores con siguiente paso | **Parcial** | Los de permiso sí; «Se me cruzaron los cables» no |
| Salida en toda pantalla | **Parcial** | Confirmaciones y ambigüedad no |

### 6.4 Vocabulario: el mismo objeto con cuatro nombres

| Concepto | Palabras usadas hoy | Dónde |
|---|---|---|
| Lista de productos | **carta**, **catálogo**, **menú** | `/carta`, `/catalogo`, «Editar mi catálogo», «Actualiza tu menú» (plan), «Tu catálogo por categorías» |
| Página pública del negocio | **ficha**, **perfil**, **negocio** | `/stats` («tu ficha»), «Editar la ficha», «Tu negocio en La Verde» |
| Producto sin existencias | **agotado**, **se acabó**, **no hay** | Botones, regex, mensajes |
| Pedido para más tarde | **programado**, **reservado** | `/programados`, «Pedido programado» |
| Cliente con tarjeta | **tarjeta**, **sellos**, **ciclo** | `/tarjeta`, `/sello` |

**Recomendación:** elegir **carta** (producto visible), **negocio** (la página pública; «ficha» solo en el panel, nunca en el chat), **agotado** (estado), **pedido programado** y **tarjeta de sellos**. Un glosario en el anexo C.

### 6.5 Límites técnicos que moldean el diseño

| Límite | Valor | Consecuencia de diseño |
|---|---|---|
| Texto de un mensaje | 4096 caracteres | `textoCarta` corta a 3500 y sacrifica descripciones antes que precios; si aun así no cabe, corta la lista y lo dice |
| `callback_data` | 64 **bytes** | Ids cortos (nanoid 12) o índices; nunca nombres |
| Botones inline | Hasta 100 por mensaje | Aquí máximo ~8 filas (5 productos + nav + menú) |
| Etiqueta de botón | Sin tope duro, pero se recorta | `recortarEtiqueta`: 52 con emoji, 60 por defecto, 40 en candidatos |
| Ritmo de envío | ~30 msg/s por bot | Avisos en lotes de 20 con pausa de 1 s |
| Reintentos | Hasta 200 | Idempotencia por `update_id`; purga a 48 h |
| `answerCallbackQuery` | Texto corto (~200) | Solo acuses y errores; el detalle va al mensaje |
| Sin `parse_mode` | — | Nada de HTML/Markdown; un `<` o `*` no rompe el mensaje. Es la decisión correcta para texto escrito por el dueño |

### 6.6 La deuda de formato

El bot tomó una decisión deliberada y correcta: **no usar `parse_mode`** para que un nombre de producto con `<`, `&` o `*` no rompa el mensaje. El costo es que no hay negritas ni enlaces con texto. Quedaron dos restos de Markdown (`/tarjeta`, `/sello`) que hoy se ven como asteriscos. Hay tres salidas:

1. **Quitar los asteriscos** (mínimo, recomendado ya).
2. **Escapar y usar `parse_mode: "HTML"`** solo en mensajes generados por el bot (nunca con texto del dueño sin escapar).
3. **Usar entidades** (`<b>`, `<code>`) en plantillas fijas y dejar el texto dinámico fuera de ellas.

Para la mayoría de pantallas, la opción 1 es suficiente: el diseño ya se apoya en saltos de línea, «•», «—» y «·», que se leen bien sin formato.

---

## 7. Mapa de flujos de acción

### 7.1 Router general

```
                         ┌─────────────────┐
                         │   update        │
                         └────────┬────────┘
                                  │
              ┌───────────────────┴───────────────────┐
              │                                       │
        callback_query                             message
              │                                       │
       cargarNegocio                         parseComando
              │                                       │
    ┌─────────┴─────────┐              ┌──────────────┴──────────────┐
    │                   │              │                             │
  sin vínculo      con vínculo     start / baja              otro texto
    │                   │              │                             │
  alerta            permiso          START: código o seg_     cargarNegocio
  "ya no está          │              BAJA: dar de baja             │
   unido"         ┌────┴────┐                              ┌────────┴────────┐
                  │         │                              │                 │
              sin permiso  ok                          sin vínculo      con vínculo
                  │         │                              │                 │
               alerta    switch(tipo)                  SIN_VINCULO      permiso telegram
                            │                                                  │
        ┌───────┬───────┬───┴───┬───────┬───────┬───────┐                ┌────┴────┐
       cmd      l/g     i/f/t/x   a      d/p     y/n/u/z/c           sí      no
        │       │       │       │      │       │                    │        │
   manejarComando  catálogo  ficha  alta  disponibilidad  confirmar/    comando  pendiente
                                                          deshacer     válido   (campo/alta)
```

### 7.2 Catálogo: máquina de estados

```
                 ┌──────────────┐
      /catalogo  │  CATEGORÍAS  │◀──────────────┐
     ───────────▶│  l:<desde>   │               │
                 └──────┬───────┘               │
                        │ g:<cat>:<desde>       │ l
                        ▼                       │
                 ┌──────────────┐               │
                 │  PRODUCTOS   │───────────────┘
                 │  de categoría│
                 └──────┬───────┘
                        │ i:<id>
                        ▼
                 ┌──────────────┐
                 │    FICHA     │◀──────────────┐
                 │  i:<id>      │               │
                 └──┬───┬───┬───┘               │
                    │   │   │                   │
          f:<id>:<c>│   │t  │x                  │i
                    ▼   │   ▼                   │
              ┌────────┐│ ┌────────────┐        │
              │ PREGUNTA││ │CONFIRMAR   │        │
              │ VALOR   ││ │ BORRADO    │        │
              └───┬────┘│ └─────┬──────┘        │
        texto     │     │       │ y             │
                  ▼     │       ▼               │
              ┌────────┐│ ┌────────────┐        │
              │ APLICA ││ │  APLICA    │────────┘
              │ +Deshac││ │  +Deshacer │
              └────────┘│ └────────────┘
                        │ t (toggle)
                        ▼
                 ┌──────────────┐
                 │ FICHA editada│
                 └──────────────┘
```

### 7.3 Transiciones del catálogo

| Desde | Acción | `callback_data` | Va a | Edita mensaje |
|---|---|---|---|---|
| — | `/catalogo` | — | Categorías (0) | Nuevo |
| Categorías | Tocar categoría | `g:<i>` (la primera página va sin `:0`) | Productos de categoría | Sí |
| Categorías | Paginar | `l:<desde>` | Categorías | Sí |
| Productos | Tocar producto | `i:<id>` | Ficha | Sí |
| Productos | Volver | `l` | Categorías (0) | Sí |
| Ficha | Campo | `f:<id>:<c>` | Pregunta de valor | No (nuevo) |
| Ficha | Alternar estado | `t:<id>` | Ficha actualizada | Sí |
| Ficha | Quitar | `x:<id>` | Confirmación | No |
| Ficha | Volver | `g:<cat>:<página>` | Productos | Sí |
| Pregunta | Texto válido | — | Resultado + ficha | No |
| Pregunta | Cancelar | `z:<logId>` | Cancelado | Sí |
| Confirmación | Sí | `y:<logId>` | Aplicado + Deshacer | Sí |
| Confirmación | No | `n:<logId>` | «No toco nada» | Sí |
| Cualquiera | Deshacer | `u:<logId>` | Estado anterior | Sí |

**Riesgo de la máquina:** las páginas y las categorías se identifican por **índice** (`g:2:5`), no por nombre. Si la carta cambia entre que se pinta y se toca, el índice puede apuntar a otra categoría. El código lo mitiga releyendo y validando (`if (!categoria) → volver a empezar`), pero un producto movido de categoría puede llevar a la categoría equivocada. Los productos sí usan id estable. Congelar la categoría por id sería más robusto.

### 7.4 Alta de producto

```
/nuevo
  ├─ [Uno a paso]  a
  │    └─ nombre ──▶ precio ──▶ categoría ──▶ crear ──▶ [Añadir otro | Ver catálogo | Deshacer | Menú]
  │                    │           │
  │                    │           └─ [Sin categoría] a:cat:<log>:-1
  │                    └─ [Sin precio] a:omitir:<log>
  │
  └─ [Varios de una vez] a:p ──▶ plantilla
                                   └─ texto con «|» ──▶ parsearProductos ──▶ crear varios
                                                         │
                                                         └─ si una línea no lleva «|» ──▶ repetir plantilla
```

**Detalle importante:** la plantilla exige `|` en **todas** las líneas. Es intencional: si se copia entera, las líneas de ejemplo no se convierten en productos. El mensaje de error, sin embargo, no dice cuál línea falló: «No pude leer esa lista…» y repite la plantilla.

### 7.5 Ambigüedad → confirmación → deshacer

```
texto libre
   │
   ├─ regex entiende producto + estado/precio
   │     │
   │     ├─ buscarProducto = claro ──▶ ¿precio? ──sí──▶ CONFIRMAR (Sí/No) ──▶ aplicar ──▶ Deshacer
   │     │                                └─no──▶ aplicar disponibilidad ──▶ Deshacer
   │     │
   │     ├─ buscarProducto = ambiguo ──▶ ¿A CUÁL? (hasta 6) ──▶ elegir ──▶ (precio: confirmar | resto: aplicar)
   │     │
   │     └─ ninguno ──▶ modelo
   │
   └─ modelo propone acción
         ├─ acción inválida ──▶ NO_ENTENDI + menú
         ├─ consultar_stats / ver_carta ──▶ mensaje
         ├─ producto ambiguo ──▶ ¿A CUÁL?
         ├─ borrado ──▶ CONFIRMAR
         ├─ precio ──▶ CONFIRMAR
         └─ resto ──▶ aplicar ──▶ Deshacer
```

**Lo que está bien:** elegir un candidato **no** aplica el cambio directamente: se reescribe la intención con el nombre real y se vuelve a pasar por el mismo camino. Eso evita un segundo camino de escritura. También está bien que el borrado pregunte dos veces si hubo ambigüedad (primero «¿a cuál?», después «¿lo hago?»).

### 7.6 Seguidor

```
enlace de la ficha ──▶ t.me/bot?start=seg_<id>
                            │
                            ├─ negocio inexistente/inactivo/sin plan ──▶ «Ese negocio ya no tiene los avisos activados.»
                            └─ ok ──▶ registrarSeguidor + bienvenida
                                          │
                                          ├─ aviso (oferta/producto/reapertura) ──▶ mensaje cerrado con /baja
                                          └─ /baja ──▶ dar de baja (todas las suscripciones del chat)
```

**Hueco:** el seguidor no tiene un segundo paso. No puede pedir la carta, ver ofertas, ni saber qué más hay. Y si escribe, recibe el mensaje de dueño.

### 7.7 Flujos proactivos (los que el bot inicia)

| Flujo | Disparador | Destinatario | Contenido | Acciones |
|---|---|---|---|---|
| Aviso de oferta | Guardado de ficha con oferta nueva | Seguidores | Titular + texto + enlace + `/baja` | Ninguna |
| Aviso de producto nuevo | Guardado con productos nuevos | Seguidores | «Acabamos de añadir …» + enlace + `/baja` | Ninguna |
| Reapertura | `closed → active` | Seguidores | «ha vuelto a abrir» + enlace + `/baja` | Ninguna |
| Recordatorio de pedido | Cron, `programadoPara - avisoMin` | Chats vinculados | Hora + código + modo + líneas | Ninguna |
| Respuesta a comando | Usuario | Ese chat | Según comando | Botones |

**Regla de oro que ya se aplica:** los avisos se agrupan (ventana de 30 min) para no mandar veinte mensajes por veinte productos. Es la decisión más importante para no convertir el bot en spam.

---

## 8. Accesibilidad

### 8.1 Qué controla el bot y qué controla Telegram

| Aspecto | Lo controla |
|---|---|
| Contraste, tamaño de letra, tema claro/oscuro | El cliente de Telegram y el sistema del usuario |
| Lectura por voz de textos y botones | El cliente (VoiceOver, TalkBack, NVDA) |
| Orden de foco | El orden de las filas de botones |
| Longitud, símbolos, idioma, estructura | **El bot** |
| Si un estado se entiende sin color | **El bot** |
| Si hay salida en cada pantalla | **El bot** |
| Si una acción destructiva se confirma | **El bot** |
| Si el texto se puede leer en una pantalla pequeña | **El bot** |

Por eso la auditoría se centra en lo que el bot escribe y en cómo ordena los botones, no en el CSS (que aquí no existe).

### 8.2 Auditoría por criterio

| Criterio | Estado | Evidencia | Qué hacer |
|---|---|---|---|
| **Perceptible: estado sin depender de emoji** | ❌ | `[✅ Café]`, `[⛔ Pan]`; el estado no está en palabras | `[Café · disponible]`, `[Pan · agotado]` |
| **Perceptible: no depender de formato** | ⚠️ | `*Tarjeta…*` literal | Quitar asteriscos |
| **Perceptible: mensajes ≤ 5 líneas antes de botones** | ⚠️ | La bienvenida tiene 14 líneas | Bienvenida corta + «Ver todo lo que puedo hacer» |
| **Operable: toda pantalla tiene salida** | ❌ | Confirmaciones, «¿a cuál?», pregunta de campo, ritmo, fallo interno | Añadir Menú/Cancelar en todas |
| **Operable: acciones destructivas confirman** | ✅ | Borrado y precio | Mantener; añadir TTL |
| **Operable: se puede deshacer** | ⚠️ | `u:<logId>` en cada resultado de carta/ficha; `/tasa`, `/cocina` y `/sello` no lo ofrecen | Mantener; registrar también esas tres o acotar la promesa |
| **Operable: botones grandes y claros** | ✅ | Etiquetas cortas, una acción por fila en listas | Mantener |
| **Operable: no hay callejones sin botones** | ❌ | Errores de ritmo/fallo interno; confirmaciones | Añadir fila de salida |
| **Comprensible: un concepto, una palabra** | ❌ | carta/catálogo/menú; ficha/perfil/negocio | Glosario único |
| **Comprensible: errores dicen qué hacer** | ⚠️ | «Se me cruzaron los cables…» | «No pude guardarlo. Prueba otra vez o toca Menú.» |
| **Comprensible: no hay jerga** | ⚠️ | «ciclo», «ficha», «programados», «tasa» | Explicar o renombrar |
| **Comprensible: segunda persona consistente** | ❌ | Mezcla tú/usted (el prompt pide usted) | Elegir tú (más cercano, ya es mayoría) |
| **Robusto: texto largo no se rechaza** | ✅ | Tope 3500/4096, se corta con aviso | Mantener |
| **Robusto: emoji no se parte** | ✅ | `Array.from` en `recortarEtiqueta` | Mantener |
| **Robusto: botón viejo no actúa sobre otro producto** | ✅ | Relee la carta y valida id | Mantener |
| **Robusto: doble toque no duplica** | ✅ | Idempotencia + upsert | Mantener |
| **Cognitivo: máximo 5 opciones por lista** | ✅ | `TAMANO_PAGINA = 5` | Mantener |
| **Cognitivo: se sabe en qué página estás** | ✅ | «(1–5 de 12)» | Mantener; añadir «Página 1 de 3» |
| **Cognitivo: se sabe qué se está confirmando** | ❌ | «Sí»/«No» sin objeto | «Sí, cambiar a 150 CUP» / «No, dejarlo» |
| **Motor: acciones frecuentes a un toque** | ✅ | `t:<id>` alterna agotado | Mantener |
| **Baja alfabetización: ejemplos incluidos** | ✅ | «se acabó el jabón», «pon el servicio a 500» | Mantener |
| **Baja conectividad: best-effort, sin excepciones al usuario** | ✅ | `apiTelegram` con timeout y catch | Mantener |
| **Privacidad: teléfono enmascarado** | ✅ | `+53 5••• ••67` | Mantener |
| **Privacidad: no se filtra el nombre del negocio ajeno** | ✅ | Todo se resuelve por vínculo | Mantener |
| **Multi-dispositivo: el mismo código sirve en otro móvil** | ✅ | «Generar otro» reescribe el vínculo | Mantener |

### 8.3 Pantallas sin salida (lista exacta)

| Pantalla | Botones actuales | Falta |
|---|---|---|
| Confirmación de precio | `[Sí] [No]` | `[← Menú]` y objeto en la etiqueta |
| Confirmación de borrado | `[Sí] [No]` | `[← Menú]` y objeto en la etiqueta |
| «¿A cuál te refieres?» | candidatos | `[Cancelar]`, `[← Menú]` |
| Pregunta de campo | `[Cancelar]` | `[← Volver al producto]`, `[← Menú]` |
| Nombre vacío en campo | `[← Menú]` | `[Cancelar]` coherente con el paso |
| Ritmo excedido | ninguno | `[← Menú]` |
| Fallo interno | ninguno | `[← Menú]` |
| Recordatorio de pedido | ninguno | `[Ver pedido] [Marcar listo] [← Menú]` |
| Aviso a seguidor | ninguno | `[Ver la ficha]` (URL) y `[No recibir más]` (callback, requiere arreglo previo) |

### 8.4 Lo que oye un lector de pantalla (transcripción real)

Para la ficha de producto:

> «Café americano. Estado: disponible. Descripción: Café negro recién hecho.
> Precio: 50 CUP. Categoría: Bebidas. Etiqueta: guion.
> Nombre, botón. Descripción, botón. Precio, botón. Moneda, botón.
> Categoría, botón. Etiqueta, botón. Marcar agotado, botón.
> Quitar producto, botón. Volver, botón.»

Es aceptable, pero mejorable:

- «Etiqueta: —» se lee «guion» o «raya»; mejor «Etiqueta: sin etiqueta».
- «← Volver» se lee «leftwards arrow Volver» en algunos clientes; mejor «Volver a Bebidas» o «Volver al producto».
- «Sí, botón» sin contexto es el peor caso; el objeto debe ir en la etiqueta.

Para la lista de categorías:

> «Bebidas, 4, botón»

El paréntesis se pierde o se lee como pausa. Mejor «Bebidas (4 productos)» o «Bebidas, 4 productos».

### 8.5 Lenguaje claro y baja alfabetización digital

El público objetivo incluye dueños de negocios cubanos que usan el móvil como única herramienta. Lo que ya funciona:

- Frases de 8–15 palabras.
- Ejemplos entre comillas con la frase exacta que se puede copiar.
- Un dato por mensaje en el alta.
- Confirmaciones explícitas antes de borrar.
- Números de página y rangos («1–5 de 12»).
- Código sin caracteres ambiguos (`I`, `O`, `0`, `1`).

Lo que se puede mejorar:

- Explicar «tasa» y «ciclo» la primera vez que aparecen.
- No usar «ficha» en el chat; decir «tu negocio».
- Evitar «programados» a secas: «pedidos para más tarde».
- En la plantilla de productos, marcar los campos obligatorios con una palabra, no solo con un asterisco (el asterisco no existe hoy, pero el texto dice «obligatorio» solo en una línea).
- Añadir un «no entendí» con **tres sugerencias tocables** basadas en lo que el bot sí sabe hacer, en vez de solo texto.

### 8.6 Baja conectividad y confianza

- **Timeout de 8 s** en todas las llamadas a Telegram; si falla, se registra y se sigue. correcto.
- **Idempotencia** por `update_id`: un reintento de Telegram no duplica el cambio. correcto.
- **Edición de mensajes** en los flujos de navegación: menos tráfico y menos scroll. correcto en catálogo; incorrecto en menú (cada `cmd:` manda un mensaje nuevo).
- **Sin acuse de «procesando»**: si el modelo tarda, el usuario no ve nada hasta la respuesta. Añadir `sendChatAction: typing` al entrar en la capa 3 (y quizá en la 2) mejora la percepción de vida.
- **Un fallo de Telegram no tumba la acción**: el cambio ya está escrito en base. correcto.
- **Sin promesas que no se cumplen**: el plan anuncia «Memoria de la conversación (próximamente)» y el bot, a propósito, no arrastra historial. Está bien etiquetado; conviene que la ayuda del chat también lo diga («entiendo cada mensaje por separado»).

### 8.7 Privacidad en el chat

- El teléfono se enmascara (`+53 5••• ••67`): el equipo reconoce al cliente sin exponer el número completo en una pantalla que puede ver otra persona.
- El nombre del negocio y la carta se resuelven por el vínculo, nunca por el texto: un mensaje no puede «pedir» datos de otro negocio.
- El código de vinculación caduca y es de un solo uso; se canjea con un `UPDATE … WHERE usado_en IS NULL` atómico.
- Lo que falta: el aviso de pedido no dice a qué negocio pertenece; en un chat que alguna vez estuvo vinculado a dos, puede confundir. Añadir el nombre del negocio en la primera línea.

### 8.8 Accesibilidad del panel que alimenta el bot

- El código se muestra con `tracking-[0.3em]`; un lector de pantalla puede leerlo letra a letra. Conviene un `aria-label` con el código agrupado: «Código de vinculación: ABC 123».
- El botón «Copiar» ya tiene `aria-label="Copiar el código"` y acuse visual («Copiado»). Bien.
- El estado «Vinculado / Sin vincular» se comunica con texto, no solo con color. Bien.
- «Vale 10 minutos y una sola vez» está junto al código, no escondido. Bien.
- «Generar otro» **no reemplaza** el chat anterior: cada código que se canjea crea o reescribe el vínculo de *ese* chat (un chat, un negocio; un negocio, varios chats). La copy «Ya hay un chat vinculado. Genera otro código para vincular un móvil distinto» es correcta, pero no dice cuántos chats hay ni cuáles, y no hay forma de revocar uno solo desde el panel. Conviene listar los chats vinculados (sin exponer datos personales) y ofrecer «Quitar este chat».

---

## 9. Hallazgos priorizados

Severidad: **P0** rompe un flujo o engaña; **P1** degrada la experiencia de forma sistemática; **P2** deuda o pulido.

### P0 — corregir antes de tocar copy

| ID | Hallazgo | Evidencia | Impacto | Arreglo |
|---|---|---|---|---|
| P0-1 | `/cocina <argumento no reconocido>` **cierra la cocina indefinidamente** | `asistente-server.ts:2223-2244`: `hasta` se inicializa en `null` y la condición `arg && hasta !== undefined` siempre es verdadera para cualquier `arg` no vacío | Un `/cocina 3h`, `/cocina 30m` o un typo deja el negocio sin pedidos hasta que alguien lo abra | Solo aplicar si `arg` es `1h`, `2h`, `cerrar` o `abrir`; en cualquier otro caso, mostrar estado + opciones y decir «No entendí cuánto tiempo» |
| P0-2 | Un **seguidor** que escribe cualquier cosa recibe el mensaje para dueños | `asistente-server.ts:992-995`: sin vínculo → `SIN_VINCULO`; no se comprueba `seguidores` | El cliente lee «Abre el panel de tu negocio», algo que no tiene | Si el chat está en `seguidores`, contestar como cliente: «Te avisaremos de las novedades de {{negocio}}. /baja para no recibir más» + botón a la ficha |
| P0-3 | `/stop` y `/parar` no funcionan; «baja» sin barra tampoco | `seguidores.ts:92-113` los define y prueba; el webhook solo mira `comando === "baja"` (`asistente-server.ts:987`) | Quien pide irse con el sinónimo que conoce no se va; riesgo de denuncia por spam | Usar `esBaja(texto)` antes de `parseComando`, o añadir los sinónimos al router |
| P0-4 | Asteriscos literales en `/tarjeta` y `/sello` | `asistente-server.ts:1361`, `1398`, `1411`: `*…*` sin `parse_mode` | Se ve «*Tarjeta de +53…*»; parece un error | Quitar los `*` o pasar a HTML escapado |
| P0-5 | Confirmaciones y «¿a cuál?» **sin salida** | `botonesSiNo` solo Sí/No (`2780-2787`); `preguntarCual` solo candidatos (`2867`) | Usuario atrapado; tiene que escribir o buscar mensajes viejos | Añadir `[← Menú]` (y `[Cancelar]` en la ambigüedad); etiquetas con objeto |
| P0-6 | Confirmaciones **sin caducidad** | filas `pendiente` de `set_precio`, `eliminar_producto` y ambigüedad no tienen TTL (`2875-2952`, `2821-2868`) | Un «Sí» de ayer puede aplicar un precio o borrar un producto hoy | TTL de 10–15 min, comprobado al aplicar; si caducó, borrar fila y decir «Ese cambio ya no está esperando» |
| P0-7 | `z` y `n` borran por id **sin comprobar el negocio** | `asistente-server.ts:3343-3371` y `3484-3498` | Grieta de aislamiento entre negocios | Añadir `eq(asistenteLog.negocioId, negocio.negocioId)` al `select`/`delete` |
| P0-8 | El cron de recordatorios avisa a **trabajadores sin permiso de pedidos** | `recordatorios-pedidos/route.ts:102-118` (comentario `ponytail` lo asume) | Un trabajador sin permiso ve pedidos y datos de clientes | `LEFT JOIN business_owners` y filtrar por `permisos` (o solo dueño + permiso `pedidos`) |
| P0-9 | `/programados` dice «para hoy» pero lista **todos** los futuros; `finDia` no se usa | `asistente-server.ts:2267-2313` | El dueño cree que solo hay pedidos de hoy; se pierden los de mañana o se mezclan | Decidir: «de hoy» con filtro `[inicioDia, finDia)` o «pendientes» con la lista completa y la fecha en cada línea |

### P1 — sistema de interacción

| ID | Hallazgo | Evidencia | Arreglo |
|---|---|---|---|
| P1-1 | Estado solo con ✅/⛔ | `1581` | Añadir palabra: `Café · disponible` / `Pan · agotado` |
| P1-2 | «Sí»/«No» sin objeto | `2783-2785` | «Sí, cambiar a 150 CUP» / «No, dejarlo»; «Sí, quitar Pan» / «No» |
| P1-3 | Cuatro nombres para dos cosas | §6.4 | Glosario único: carta, negocio, agotado |
| P1-4 | Mezcla tú/usted | `asistente.ts:1212-1216` pide usted; los textos usan tú | Elegir tú en todo el chat; el prompt se alinea |
| P1-5 | La ayuda no cubre todos los comandos ni el menú | `asistente-server.ts:844-877` | Ayuda generada desde `COMANDOS` + menú con «Más opciones» (tasa, cocina, tarjeta, programados) |
| P1-6 | Menú global de comandos para todos los públicos | `asistente-server.ts:180-186` | `setMyCommands` por `scope`: mínimo para todos; por chat para vinculados (ver §10.9) |
| P1-7 | Silencio ante fotos, voz y stickers | `asistente.ts:165-172` filtra sin avisar | Responder una vez: «Por aquí solo leo texto. Para fotos, usa el panel.» |
| P1-8 | Sin indicador de escritura en la capa 3 | no existe `sendChatAction` | `typing` antes de `chatJSON` (y al entrar en regex si hay DB) |
| P1-9 | `/stats` mezcla hoy y total | `asistente-server.ts:828-834` | «Así va tu negocio:» o «Hoy: X visitas · En total: Y» |
| P1-10 | `/tasa` usa formato `en-US` | `2171`, `2192` | `Intl.NumberFormat("es-CU")` |
| P1-11 | Errores de ritmo y fallo interno sin botones | `950-953`, `2331-2335` | Añadir `[← Menú]` y una frase accionable |
| P1-12 | La lista de `/agotado` no muestra el estado actual | `1443-1448` | Mostrar `· agotado` y deshabilitar (o cambiar a toggle) |
| P1-13 | Los flujos de menú mandan mensajes nuevos en vez de editar | `case "cmd"`, `case "m"` | Anclar un mensaje de navegación y editarlo; deja el chat limpio |
| P1-14 | El alta no tiene «Atrás» | `1856-1903` | Añadir `[← Atrás]` al paso 2 y 3 (guardando el paso anterior) |
| P1-15 | Avisos y recordatorios sin acciones | `seguidores.ts:193-214`, cron `156-160` | Botones URL en avisos; acciones en recordatorios |
| P1-16 | Un botón inline en un aviso de seguidor **fallaría** | `asistente-server.ts:3111-3121` aborta sin vínculo | Resolver callbacks de seguidor por `seguidores.destino`, no por `telegram_vinculos` |
| P1-17 | La bienvenida son 14 líneas antes del menú | `1187-1191` | Bienvenida de 3 líneas + «Ver todo lo que puedo hacer» |
| P1-18 | `NO_ENTENDI` no ofrece opciones tocables | `891-892` | Añadir 3 sugerencias (carta, agotado, precio) + menú |
| P1-19 | `tasa_del_dia` se vende como parte de Menú Pro, pero **ni el panel ni el bot la limitan**: `/tasa` solo comprueba que sea el dueño | `plans.ts:210` vs `tasa-server.ts:1-11` y `asistente-server.ts:1290-1298` | Decidir: quitarla del catálogo de planes o aplicarla con `puede(negocioId, "tasa_del_dia")` en la ruta y en el bot |
| P1-20 | La ayuda promete «Todo lo que cambie lo puedes deshacer», pero `/tasa`, `/cocina` y `/sello` **no registran log ni ofrecen Deshacer** | `manejarTasa` (`2149-2194`), `manejarCocina` (`2204-2265`) y `/sello` (`1341-1364`) no llaman a `registrarLog` | O registrar esas acciones y ofrecer Deshacer, o acotar la promesa: «Los cambios de carta y negocio se pueden deshacer» |

### P2 — pulido y escala

| ID | Hallazgo | Arreglo |
|---|---|---|
| P2-1 | «message is not modified» al editar con el mismo texto (Telegram 400) | Ignorar ese error concreto en `apiTelegram` |
| P2-2 | El tope de 20/min solo aplica a texto libre | Aplicarlo también a comandos y callbacks (o justificar por coste) |
| P2-3 | `purgarAntiguos` con `Math.random() < 0.02` en cada update | Moverlo a un cron o a una ventana temporal, para que no dependa de la suerte |
| P2-4 | `cuotaIaDisponible` usa medianoche del servidor | Fijar `America/Havana` |
| P2-5 | El comentario de `enviarPaginaProductos` habla de índices y el código usa ids | Actualizar la documentación |
| P2-6 | El mensaje de lista inválida no dice qué línea falló | Señalar la primera línea a la que le falta el separador |
| P2-7 | «ciclo» sin explicar | «Vuelta 1 de la tarjeta» o ayuda contextual |
| P2-8 | El recordatorio de pedido no dice el negocio | Añadir «{{negocio}} · Pedido…» |
| P2-9 | No hay «/menu» ni botón persistente | Añadir `/menu` y un `ReplyKeyboard` opcional con las 6 acciones top |
| P2-10 | Un chat, un negocio: no se puede cambiar sin otro código | Añadir `/negocio` si el usuario es dueño de varios |

---

## 10. Propuesta de sistema conversacional

### 10.1 Cinco principios

1. **Una pantalla, una decisión.** El mensaje dice qué se puede hacer y los botones lo hacen. Nada de mensajes que solo informan y obligan a teclear.
2. **Siempre hay salida.** Toda pantalla termina con `← Menú` o `← Volver`. Ninguna excepción.
3. **El objeto va en el botón.** «Sí» no significa nada; «Sí, quitar «Pan»» sí.
4. **Una palabra por cosa.** Carta, negocio, agotado, pedido programado, tarjeta de sellos. «Ficha» se queda en el panel.
5. **Lo barato primero y decirlo.** Comandos y botones son instantáneos y gratis; la IA es un extra. El usuario debe saber cuál está usando (sin tecnicismos: «Puedo hacerlo con botones» / «Te entiendo si me lo escribes»).

### 10.2 Esquema de mensaje

```
{{icono}} {{titular}}                     ← 1 línea, ≤ 40 caracteres
                                          ← 1 línea en blanco
{{contexto}}                              ← qué/quién, ≤ 2 líneas
{{detalle}}                               ← opcional, máx. 3 líneas o 3 viñetas
                                          ← 1 línea en blanco
{{siguiente paso}}                        ← opcional, 1 línea
─────
[ acción primaria ]                       ← 1 por pantalla
[ acción secundaria ] [ navegación ]
[ ← Menú ]
```

Reglas duras:

- Máximo **5 líneas** antes del primer botón.
- Máximo **5 botones de opción** por pantalla (ya es el tamaño de página).
- Una acción destructiva nunca comparte fila con una constructiva.
- `← Menú` siempre en la última fila; `← Volver` en la penúltima si aplica.
- Sin `*`, `_`, `` ` `` ni `[]()`: texto plano.
- Emoji solo si aporta significado y **siempre con palabra al lado** (`📣 Aviso`, `🕐 14:30`).

### 10.3 Taxonomía de botones

| Tipo | Forma | Ejemplos | Regla |
|---|---|---|---|
| Acción primaria | Verbo + objeto | `Ver carta`, `Marcar agotado`, `Añadir producto` | Una por pantalla, primera fila |
| Acción secundaria | Verbo + objeto | `Cambiar precio`, `Dar sello` | Filas siguientes |
| Navegación | Sustantivo, sin flecha o con `‹` | `Volver al producto`, `Menú`, `Anterior`, `Siguiente` | Última fila |
| Selección | Sustantivo + estado | `Café · disponible`, `Pan · agotado` | Una por fila en listas |
| Destructiva | Verbo + objeto, aislada | `Quitar producto` | Fila propia, siempre confirma |
| Reversible | `Deshacer` | `Deshacer` | Primera fila tras aplicar |
| Confirmación | `Sí, {{acción}}` / `No, dejarlo` | `Sí, cambiar a 150 CUP` | Nunca «Sí» a secas |
| Salida | `← Menú` | `← Menú` | En todas las pantallas |

**Longitud:** 1–4 palabras; 24 caracteres como objetivo, 30 como máximo. Se recorta a 52 en listas de productos (por el emoji y el estado) y a 40 en candidatos.

### 10.4 Patrones de pantalla (plantillas reutilizables)

**A. Inicio**

```
{{nombre}}, ¿qué hacemos hoy?

[ Ver carta ]        [ Cómo va el negocio ]
[ Editar carta ]
[ Añadir productos ]
[ Marcar agotado ]   [ Marcar disponible ]
[ Abrir hoy ]        [ Cerrar hoy ]
[ Más opciones ]
```

**B. Lista paginada**

```
{{título}} ({{desde}}–{{hasta}} de {{total}})

[ {{elemento}} · {{estado}} ]
…
[ Anterior ] [ Siguiente ]
[ ← Menú ]
```

**C. Detalle**

```
{{nombre}}

{{campo}}: {{valor}}
{{campo}}: {{valor}}

[ {{acción principal}} ]
[ {{acción secundaria}} ] [ {{acción secundaria}} ]
[ ← Volver ]
```

**D. Formulario de un dato**

```
{{pregunta}}

Ahora: {{valor actual}}
Ejemplo: {{ejemplo}}

[ Cancelar ]   [ ← Atrás ]
[ ← Menú ]
```

**E. Confirmación**

```
{{qué va a pasar}}.
¿Lo hago?

[ Sí, {{acción}} ]
[ No, dejarlo ]
[ ← Menú ]
```

**F. Resultado**

```
{{icono}} {{qué se hizo}}
{{detalle opcional}}

[ {{siguiente paso}} ]
[ Deshacer ]
[ ← Menú ]
```

**G. Límite o error**

```
{{qué pasó}}.
{{qué puede hacer mientras tanto}}.

[ {{alternativa 1}} ] [ {{alternativa 2}} ]
[ ← Menú ]
```

**H. Notificación proactiva**

```
{{icono}} {{negocio}} · {{tipo}}
{{detalle}}

[ {{acción principal}} ]
[ No recibir más ]      ← solo seguidores, con confirmación
```

### 10.5 Antes / después en las pantallas clave

#### 1) Bienvenida

**Antes:** 14 líneas de ayuda antes del primer botón.

**Después:**

```
Listo, ya soy el asistente de Café Vista.

Con los botones de abajo actualizas tu carta en segundos. También me puedes
escribir: «se acabó el pan», «pon el café a 150».

[ Ver carta ]        [ Cómo va el negocio ]
[ Editar carta ]
[ Añadir productos ]
[ Marcar agotado ]   [ Marcar disponible ]
[ Abrir hoy ]        [ Cerrar hoy ]
[ Ver todo lo que puedo hacer ]
```

Y «Ver todo lo que puedo hacer» manda la ayuda completa, agrupada:

```
Lo que puedo hacer

Carta
· /carta — verla con precios y agotados
· /catalogo — editar un producto con botones
· /nuevo — añadir uno o varios
· /agotado y /disponible — cambiar el estado

Negocio
· /abrir y /cerrar — hoy
· /stats — cómo va
· /tasa — consultar o fijar la tasa

Pedidos
· /cocina — pausar la cocina
· /programados — pedidos para más tarde
· /tarjeta y /sello — cliente frecuente

Todo lo que cambie lo puedes deshacer.
[ ← Menú ]
```

#### 2) Confirmación de precio

**Antes:**

```
Cambio «Café americano» a 150 CUP.
¿Lo aplico?

[ Sí ] [ No ]
```

**Después:**

```
Cambiar «Café americano» de 50 CUP a 150 CUP.
¿Lo aplico?

[ Sí, cambiar a 150 CUP ]
[ No, dejarlo en 50 CUP ]
[ ← Menú ]
```

#### 3) Ambigüedad

**Antes:** solo candidatos.

**Después:**

```
No sé a cuál te refieres con «café». Hay 3:
[ Café americano ]
[ Café con leche ]
[ Café de especialidad ]
[ Cancelar ]   [ ← Menú ]
```

#### 4) Lista de agotados

**Antes:**

```
¿Qué se acabó? Toca el producto (1–5 de 12):
[ Pan de casa ]
[ Torta de chocolate ]
…
```

**Después:**

```
¿Qué se acabó? Toca el producto (1–5 de 12):

[ Pan de casa · disponible ]
[ Torta de chocolate · disponible ]
[ Café americano · agotado ]
…
[ Anterior ] [ Siguiente ]
[ ← Menú ]
```

Al tocar uno ya agotado, el toast dice ««Café americano» ya estaba agotado» en vez de volver a aplicarlo.

#### 5) Borrado

**Antes:** «Voy a quitar «Pan»… [Sí] [No]».

**Después:**

```
Vas a quitar «Pan de casa» de tu carta.
Se puede deshacer después.

[ Sí, quitar «Pan de casa» ]
[ No, dejarlo ]
[ ← Menú ]
```

#### 6) Resultado de campo

**Antes:** resultado + ficha + `Ver opciones` + `Deshacer`.

**Después:**

```
Listo: «Café americano» ahora cuesta 55 CUP.

[ Volver al producto ]
[ Seguir editando la carta ]
[ Deshacer ]
[ ← Menú ]
```

#### 7) Deshacer

**Antes:** «Listo, quedó como estaba.»

**Después:**

```
Listo: «Pan de casa» volvió a estar disponible.
```

Y si la fila ya se deshizo: «Ese cambio ya no se puede deshacer. Los cambios posteriores se mantienen.»

#### 8) Error interno

**Antes:** «Se me cruzaron los cables con eso. Prueba otra vez en un momento.» Sin botones.

**Después:**

```
No pude completar eso. No se cambió nada.
Prueba otra vez o hazlo con un botón:

[ Ver carta ] [ Editar carta ]
[ ← Menú ]
```

#### 9) Aviso a seguidor

**Antes:** URL en texto y `/baja` al pie.

**Después:**

```
📣 Oferta del día · Café Vista

Café + pan a 150 CUP hasta las 5 de la tarde.

[ Ver la ficha ]        ← botón URL
[ No recibir más avisos ] ← callback con confirmación
```

Requiere §10.8 (resolver callbacks de seguidores).

#### 10) Recordatorio de pedido

**Antes:** hora + código + modo + líneas, sin acciones.

**Después:**

```
🕐 Café Vista · Pedido #A1B2 para las 14:30
Recogida en local

• Pan ×2
• Café ×1

[ Ver pedido ] [ Marcar listo ]
[ ← Menú ]
```

### 10.6 Onboarding

Hoy el primer mensaje ya es el menú completo. Propuesta de tres pasos, todos opcionales:

1. **Bienvenida corta** con 3 botones (carta, agotados, ayuda).
2. **Un caso real guiado** la primera vez que se abre el catálogo: «Toca un producto para verlo. Desde aquí puedes cambiar el precio o marcarlo agotado.» (un solo mensaje, no un tutorial).
3. **Recordatorio de deshacer** la primera vez que se aplica un cambio: el botón ya está; no hace falta más.

### 10.7 Menú y descubrimiento

- Añadir `/menu` (y `m` ya existe como callback) para volver al inicio desde cualquier punto.
- Añadir un `ReplyKeyboard` **opcional** (persistente, debajo del campo de texto) con las 6 acciones top: `Carta`, `Agotados`, `Añadir`, `Abierto/Cerrado`, `Cocina`, `Menú`. Es más accesible en móviles de gama baja y no depende de recordar comandos. Se puede activar con `/menu` y quitar con `/menu off`.
- El menú de comandos del botón azul debe tener dos alcances (§10.9).

### 10.8 Seguidores: experiencia de cliente

- **[Ver la ficha]** como botón URL en cada aviso (menos texto que leer, más conversión).
- **[No recibir más]** como callback, con confirmación: «¿Dejar de recibir avisos de Café Vista? [Sí, darme de baja] [No]». Requiere que `manejarCallback` resuelva primero `seguidores` y no aborte por falta de `telegram_vinculos`.
- **Bienvenida de cliente** distinta: «Te avisaremos de las novedades de Café Vista. Puedes salir cuando quieras con /baja.»
- **Respuesta a cualquier texto**: no `SIN_VINCULO`, sino «Este chat es para recibir avisos de Café Vista. [Ver la ficha] [No recibir más]».
- **Aviso agrupado**: ya existe; conservar la ventana de 30 min y decir «3 novedades» en el titular.
- **Baja inmediata** con `/baja`, `/stop`, `/parar` y el botón.

### 10.9 Alcances del menú de comandos

Telegram permite `setMyCommands` con `scope`. Propuesta:

```
scope: { type: "default" }
  /start   Abrir el asistente
  /ayuda   Qué puedo hacer
  /baja    No recibir avisos

scope: { type: "chat", chat_id: <cada chat vinculado> }
  /carta /catalogo /nuevo /agotado /disponible
  /abrir /cerrar /stats /tasa /cocina /programados
  /tarjeta /sello /baja
```

Se registra al vincular (`vincular`) y se puede refrescar en el primer mensaje de cada chat. Es la solución correcta al problema de la lista global; no hay que inventar nada.

### 10.10 Lo que no conviene hacer

- **No meter IA donde ya hay botón.** El modelo debe quedar para frases libres, no para decidir qué pantalla pintar.
- **No añadir historial** solo para «parecer humano»: cuesta tokens en cada llamada y el 90 % de los mensajes se entienden solos. Si se añade, que sea un resumen de 2 líneas y solo para el plan IA.
- **No usar `parse_mode` con texto del dueño.** Si se quiere negrita, escapar y usar HTML solo en plantillas fijas.
- **No mandar mensajes nuevos en cada navegación.** Editar el mensaje ancla es lo que mantiene el chat legible.
- **No prometer «memoria de la conversación»** hasta que exista.

---

## 11. Plan de implementación

### Fase 1 — Cerrar lo roto (1–2 días)

| Tarea | Archivo | Aceptación |
|---|---|---|
| Corregir `/cocina` con argumento inválido | `asistente-server.ts:2223-2244` | `/cocina 3h` no cierra; muestra estado y «No entendí cuánto tiempo» |
| Responder a seguidores como clientes | `asistente-server.ts:992-995` | Un seguidor que escribe «hola» recibe bienvenida de cliente con botones |
| Atender `/stop`, `/parar` y «baja» | `asistente-server.ts:987` | Los tres dan de baja y confirman |
| Quitar asteriscos de tarjeta/sello | `asistente-server.ts:1361,1398,1411` | No se ve ningún `*` |
| Añadir salida a confirmaciones/ambigüedad | `2780-2787`, `2867` | Toda pantalla tiene `← Menú` |
| TTL de confirmaciones | `2875-2952` | Un «Sí» de 20 min responde «ya no está esperando» |
| Acotar `z` y `n` al negocio | `3343-3371`, `3484-3498` | No se puede borrar una fila de otro negocio |
| Filtrar el cron por permiso de pedidos | `recordatorios-pedidos/route.ts:102-118` | Solo dueño y trabajadores con `pedidos` reciben |
| Corregir `/programados` (hoy vs futuros) | `2267-2313` | El texto coincide con el filtro |
| Corregir `/stats` (hoy vs total) | `828-834` | No se mezclan periodos |

### Fase 2 — Sistema de mensajes (3–5 días)

| Tarea | Alcance | Aceptación |
|---|---|---|
| Glosario y copy deck | Todos los textos de `asistente-server.ts` | Un concepto, una palabra; tú consistente |
| Plantillas A–H | Funciones de envío | Cada pantalla sigue el esquema |
| Botones con objeto | Confirmaciones, listas, ficha | Ningún «Sí»/«No» suelto |
| Estado en palabras | Listas de productos | `· disponible` / `· agotado` |
| Ayuda completa y agrupada | `/ayuda` y bienvenida | Los 15 comandos aparecen |
| `sendChatAction` | Capa 3 | Se ve «escribiendo…» antes de la respuesta |
| Fallback de medios | `leerTelegramUpdate` | Foto/voz recibe una frase útil, no silencio |
| Errores con salida | Ritmo, fallo interno | `← Menú` en ambos |

### Fase 3 — Experiencia de cliente y proactivos (3–5 días)

| Tarea | Alcance | Aceptación |
|---|---|---|
| Callbacks de seguidor | `manejarCallback` | Un botón en un aviso funciona sin vínculo |
| Botones en avisos | `mensajeAviso` + envío | `[Ver la ficha]` y `[No recibir más]` |
| Acciones en recordatorios | cron | `[Ver pedido]` y `[Marcar listo]` con permisos |
| Menú por alcance | `registrarComandos` + `vincular` | El seguidor no ve comandos de dueño |
| Bienvenida corta | `vincular` | ≤ 5 líneas antes del primer botón |
| Editar mensaje ancla en navegación | `cmd`, `m` | El chat no se llena de menús |

### Checklist de aceptación global

- [ ] Ningún flujo termina sin `← Menú` o `← Volver`.
- [ ] Ninguna acción destructiva se aplica sin confirmación.
- [ ] Toda confirmación dice el objeto y la consecuencia.
- [ ] Todo estado se entiende sin emoji ni color.
- [ ] Todo error dice qué hacer y ofrece una salida.
- [ ] Un seguidor nunca ve un mensaje para dueños.
- [ ] Un trabajador sin permiso nunca ve una acción que no puede hacer.
- [ ] Todo mensaje cabe en 5 líneas antes de los botones.
- [ ] Todo cambio aplicado ofrece Deshacer.
- [ ] Todo cambio ofrecido se puede deshacer de verdad.
- [ ] El mismo texto no usa dos palabras para el mismo concepto.
- [ ] `/ayuda` cubre todos los comandos existentes.

---

## 12. Métricas e instrumentación

`asistente_log` ya guarda lo esencial: `accion`, `via`, `tokens_in/out`, `pendiente`, `deshecho_en`, `ts`, `mensaje`, `antes`, `despues`. Con eso se puede medir casi todo sin tocar el esquema. Faltaría un campo `resultado` (`ok`/`error`) y `motivo` para separar fallos de permisos, plan, cuota y validación.

| Métrica | Cómo se calcula | Para qué |
|---|---|---|
| Mensajes por capa | `count(*) group by via` | Saber si la IA se usa o si el regex se come el tráfico |
| Tasa de comprensión | `via='llm'` con `accion='ninguna'` / total `llm` | Calidad del prompt y del regex |
| Coste por negocio | `sum(tokens_in + tokens_out)` por negocio y día | Cuota y precio del plan IA |
| Cambios por acción | `count(*) group by accion` | Qué se usa de verdad (probablemente `set_disponibilidad`) |
| Deshacer | `count(deshecho_en) / count(*)` | Si el bot acierta o el usuario se arrepiente |
| Confirmaciones abandonadas | filas `pendiente` con más de 15 min | Fricción del «Sí/No» |
| Ambigüedad | acciones con `pendiente` y candidatos | Calidad del `buscarProducto` |
| Salidas por pantalla | requiere eventos nuevos (`pantalla`, `boton`) | Detecta callejones sin salida |
| Avisos | `avisos_seguidores.enviados/fallidos` | Salud del canal |
| Bajas | `seguidores.baja_en` por semana | Si el ritmo de avisos es spam |

**Eventos nuevos recomendados** (una fila en `asistente_log` con `accion = "vista"` o una tabla ligera):

- `vista:<pantalla>` (inicio, carta, categorías, ficha, alta, confirmación).
- `boton:<callback>` para saber qué se toca.
- `salida:<motivo>` (menú, cancelar, abandono).
- `error:<tipo>` (permiso, plan, cuota, validación, interno).

Con eso se puede responder: «¿dónde se atasca el dueño?», que es la pregunta que hoy no tiene datos.

---

## 13. Anexos

### A. Copy deck actual (textos exactos)

| ID | Texto | Dónde |
|---|---|---|
| A1 | `Este chat todavía no está unido a ningún negocio. Abre el panel de tu negocio en La Verde, pulsa «Asistente de Telegram» y mándame el código así: /start CODIGO` | `SIN_VINCULO` |
| A2 | `¡Hola! Soy el asistente de {{negocio}}. Dime qué necesitas o toca un botón:` | Saludo |
| A3 | `No te entendí. Prueba a decírmelo más corto —«se acabó el jabón», «pon el servicio a 500»— o toca un botón:` | `NO_ENTENDI` |
| A4 | `Listo, ya soy el asistente de {{negocio}}.` + ayuda | Vinculación |
| A5 | `Ese código no me vale: o ya se usó, o se le pasaron los diez minutos. Genera otro en el panel de tu negocio.` | Código inválido |
| A6 | `Ese negocio no tiene el asistente de Telegram contratado. Viene incluido en Esencial y Pro; puedes activarlo desde el panel.` | Plan |
| A7 | `Listo. Te avisaremos cuando {{negocio}} publique una oferta o algo nuevo. Contesta /baja cuando no quieras recibir más.` | Alta seguidor |
| A8 | `Hecho: no volverás a recibir avisos. Si cambias de idea, entra otra vez por el enlace del negocio.` | Baja |
| A9 | `No estabas suscrito a ningún negocio, así que no hay nada que dar de baja.` | Baja sin alta |
| A10 | `Ese negocio ya no tiene los avisos activados.` | Alta seguidor inválida |
| A11 | `Así va tu ficha hoy:` + visitas/guardados/reseñas/fotos | `/stats` |
| A12 | `Esta es tu carta, con {{N}} productos:` | `/carta` |
| A13 | `…y {{N}} más. Mándame /agotado para ver el resto con botones.` | Carta recortada |
| A14 | `Tu catálogo por categorías ({{a}}–{{b}} de {{N}}). Elige una:` | Catálogo |
| A15 | `«{{categoría}}» ({{a}}–{{b}} de {{N}}). Toca un producto para ver sus datos y editarlo:` | Categoría |
| A16 | `Escribe el nuevo valor de «{{campo}}» para «{{producto}}».` + `Ahora mismo: {{valor}}` + `Envía un guion «-» para dejarlo vacío.` | Campo |
| A17 | `El nombre no puede quedar vacío. Escribe otro, o toca «Cancelar» en el mensaje anterior.` | Validación |
| A18 | `¿Cómo quieres añadir productos?` | `/nuevo` |
| A19 | `Escribe el nombre del producto nuevo:` | Alta paso 1 |
| A20 | `¿Cuánto cuesta «{{producto}}»? Escríbelo como quieres que salga —«200 CUP»— o toca «Sin precio».` | Alta paso 2 |
| A21 | `¿En qué categoría va «{{producto}}»? Toca una, o escribe el nombre de una nueva.` | Alta paso 3 |
| A22 | `Listo: añadí {{N}} producto(s) a tu carta:` + lista + `Por ahora, para cargar la imagen de un producto tienes que hacerlo desde el panel de tu negocio.` | Alta cerrada |
| A23 | `Esos productos ya están en tu carta: {{lista}}.` | Duplicados |
| A24 | `¿Qué se acabó? Toca el producto ({{a}}–{{b}} de {{N}}):` | `/agotado` |
| A25 | `Listo: «{{producto}}» queda agotado para tus clientes.` | Acuse |
| A26 | `Listo: «{{producto}}» vuelve a estar disponible.` | Acuse |
| A27 | `No sé a cuál te refieres con «{{frase}}». Toca el que sea:` | Ambigüedad |
| A28 | `Cambio «{{producto}}» a {{precio}}.` + `¿Lo aplico?` | Confirmar precio |
| A29 | `Voy a quitar «{{producto}}» de tu carta.` + `¿Lo hago?` | Confirmar borrado |
| A30 | `Listo, quedó como estaba.` | Deshacer |
| A31 | `Ese cambio ya no se puede deshacer.` | Deshacer caducado |
| A32 | `Tu tasa está en {{n}} CUP por USD. Actualizada el {{fecha}}.` | `/tasa` |
| A33 | `Listo, tu tasa ahora es {{n}} CUP por USD. Tu carta ya está actualizada.` | `/tasa` aplicada |
| A34 | `No tienes los precios mixtos activos. Escribe /tasa 350 para activarlos (con el número que quieras).` | `/tasa` sin config |
| A35 | `Estado cocina: {{texto}}` / `No tienes horario de cocina configurado.` | `/cocina` |
| A36 | `Listo: cocina cerrada hasta las {{hora}}.` / `Listo: cocina cerrada hasta que la abras de nuevo.` | `/cocina` |
| A37 | `Pedidos programados pendientes:` + líneas | `/programados` |
| A38 | `No hay pedidos programados pendientes para hoy.` | `/programados` vacío |
| A39 | `*Tarjeta de {{teléfono enmascarado}}*` + sellos + metas | `/tarjeta` |
| A40 | `*Sello sumado.*` + tarjeta | `/sello` |
| A41 | `Ese teléfono no es un número cubano de 8 dígitos.` | Teléfono |
| A42 | `Ese teléfono no tiene tarjeta en este negocio. Puedes dársela con /sello {{teléfono}}.` | Sin tarjeta |
| A43 | `El dueño no te dio permiso para cambiar el catálogo.` | Permiso |
| A44 | `El dueño no te dio permiso para cambiar la ficha del negocio.` | Permiso |
| A45 | `El dueño te quitó el acceso al asistente. Pídele que te lo devuelva desde el panel.` | Acceso |
| A46 | `Para entenderte con frases libres hace falta el asistente con IA, que es del plan Pro. Con tu plan puedo actualizar tu carta con comandos y botones:` | Plan IA |
| A47 | `Por hoy ya gastaste las respuestas libres de tu asistente, y se renuevan mañana. Los botones y los comandos siguen funcionando:` | Cuota |
| A48 | `Ve más despacio, que me aturullo. Prueba en {{N}} segundos.` | Ritmo |
| A49 | `Se me cruzaron los cables con eso. Prueba otra vez en un momento.` | Error |
| A50 | `Ese comando no es mío. Escribe /ayuda.` | Comando ajeno |
| A51 | `📣 {{titular}}` + texto + `{{negocio}} en La Verde:` + url + `Contesta /baja si no quieres recibir más avisos.` | Aviso |
| A52 | `🕐 Pedido programado para las {{hora}}` + `Código: #{{código}}` + modo + líneas | Recordatorio |

### B. Checklist de QA de interacción

**Flujos**

- [ ] `/start` sin código, con código válido, con código usado, con código caducado.
- [ ] `/start` con `seg_` de negocio inexistente, inactivo y sin plan.
- [ ] Vinculación desde un segundo móvil con «Generar otro».
- [ ] Chat sin vínculo escribe «hola», «/carta», un sticker y una foto.
- [ ] Trabajador sin permiso de catálogo toca cada botón de la ficha.
- [ ] Trabajador con permiso de catálogo pero sin ficha intenta `/abrir`.
- [ ] Dueño de dos negocios cambia de vínculo con un código nuevo.
- [ ] `/cocina` con `1h`, `2h`, `cerrar`, `abrir`, sin argumento y con `3h` (no debe cerrar).
- [ ] `/programados` con pedidos de hoy, de mañana y ninguno.
- [ ] `/tarjeta` con teléfono válido, inválido y sin tarjeta.
- [ ] `/tasa` sin configurar, con número, con texto y con decimales (`.` y `,`).

**Botones**

- [ ] Cada botón responde en menos de 1 s con toast o cambio de mensaje.
- [ ] Un botón de un mensaje viejo no aplica sobre otro producto.
- [ ] Paginar en la primera y última página no muestra botones imposibles.
- [ ] «Deshacer» dos veces no revierte dos veces.
- [ ] Confirmar «No» deja todo como estaba.
- [ ] Cerrar el chat y volver 20 min después: la confirmación caducó.

**Copy**

- [ ] No aparece ningún `*`, `_`, `` ` `` ni `<` literal.
- [ ] Ningún mensaje pasa de 5 líneas antes del primer botón.
- [ ] No hay dos palabras para el mismo concepto.
- [ ] Todos los errores tienen `← Menú`.
- [ ] Los botones destructivos están solos en su fila.
- [ ] Los estados se leen sin emoji.

**Accesibilidad**

- [ ] Con VoiceOver/TalkBack: cada botón se entiende sin el mensaje anterior.
- [ ] El estado de un producto se oye en palabras.
- [ ] El código de vinculación se oye agrupado.
- [ ] Ninguna pantalla obliga a escribir si se puede tocar.
- [ ] El texto se lee con el tamaño de fuente grande del sistema.

**Resiliencia**

- [ ] Cortar la red durante un cambio: el cambio se aplica o no, pero no se duplica.
- [ ] Reenviar el mismo update dos veces: una sola aplicación.
- [ ] Telegram devuelve 400 al editar: el usuario no ve un error raro.
- [ ] Sin `TELEGRAM_BOT_TOKEN`: el webhook no rompe el panel.

### C. Glosario

| Término | Significado en el chat |
|---|---|
| **Carta** | La lista de productos que ve el cliente (nombre, precio, descripción, estado). |
| **Catálogo** | La misma carta, vista como algo que se administra. En el chat se prefiere «carta». |
| **Negocio** | La página pública del negocio en La Verde. En el panel se llama «ficha»; en el chat, «negocio». |
| **Producto** | Un ítem de la carta. |
| **Agotado** | Sin existencias ahora. Se puede programar hasta mañana. |
| **Disponible** | Con existencias. |
| **Pedido programado** | Pedido para una hora futura (hoy o más adelante). |
| **Cocina** | Estado operativo que pausa la recepción de pedidos. |
| **Tasa** | Precio del USD en CUP para los precios mixtos. |
| **Tarjeta de sellos** | Programa de cliente frecuente. |
| **Vínculo** | La unión entre un chat de Telegram y un negocio. |
| **Seguidor** | Cliente que recibe avisos de un negocio. |
| **Código** | Credencial de un solo uso, 10 minutos, para vincular el chat. |

### D. Mapa de código

| Si quieres cambiar… | Ve a… |
|---|---|
| Un texto o un botón | `src/lib/asistente-server.ts` (constantes al principio de cada bloque) |
| Un comando nuevo | `src/lib/asistente.ts` (`COMANDOS`) + `manejarComando` |
| Un patrón de frase libre | `src/lib/asistente.ts` (`PATRONES_*`, `intencionDeTexto`) |
| El prompt del modelo | `src/lib/asistente.ts` (`SISTEMA_CON_HERRAMIENTAS`) |
| Un permiso | `src/lib/permisos-negocio.ts` |
| Un límite de plan | `src/lib/plans.ts` (`FUNCIONES`, `MODULOS`) |
| El menú de comandos | `src/lib/asistente.ts` (`comandosTelegram`) |
| El aviso a seguidores | `src/lib/seguidores.ts` (`mensajeAviso`) |
| El recordatorio de pedido | `src/app/api/cron/recordatorios-pedidos/route.ts` |
| La tarjeta de vinculación | `src/components/business/asistente-card.tsx` |
| El código de vinculación | `src/app/api/business/asistente/route.ts` |

---

### Cierre

El bot ya tiene lo difícil: la lógica, la seguridad y el deshacer. Lo que falta es **tratar los mensajes como producto**: un vocabulario, ocho plantillas, botones que digan qué hacen, una salida en cada pantalla y dos experiencias separadas (dueño y cliente). Con eso, la misma arquitectura se siente mucho más simple de lo que es.
