# Prompt para Claude Code — Plantillas v2 de /estados (La Verde)

> **Cómo usarlo:** descomprime el zip dentro de la carpeta `docs/` del proyecto de La Verde, de modo que quede `docs/estados-v2/referencia/…` (no dentro de `public/`, para que no se publique). Después abre Claude Code en la raíz del proyecto y pega todo lo que hay debajo de la línea.

---

## Contexto

La sección **`/estados`** de La Verde ya está en producción. Genera en el móvil del cliente, con canvas, un estado de WhatsApp en PNG de 1080 × 1920 a partir de una frase. Hay 6 plantillas de frase: **Remesas activas, Turnos disponibles, Hoy hay, Llegó mercancía, Domicilio gratis hoy y Cerrado hoy**. Además hay una frase libre y 7 estilos de color: Verde, Papel, Noche, Rosa, Limón, Cielo y Aviso.

Vamos a sustituir la **composición y la decoración de esas 6 plantillas** por una versión nueva (v2), más cuidada y con elementos decorativos que representan lo que anuncia cada una. El diseño exacto está en 6 archivos HTML de referencia, en `docs/estados-v2/referencia/`:

| Archivo | Plantilla | Estilo por defecto |
| --- | --- | --- |
| `1-remesas-activas.html` | Remesas activas | **Bosque** (estilo nuevo, ver más abajo) |
| `2-turnos-disponibles.html` | Turnos disponibles | Rosa |
| `3-hoy-hay.html` | Hoy hay | Papel |
| `4-llego-mercancia.html` | Llegó mercancía | Noche |
| `5-domicilio-gratis-hoy.html` | Domicilio gratis hoy | Cielo |
| `6-cerrado-hoy.html` | Cerrado hoy | Aviso |

**Cada archivo es la fuente de verdad.** Está maquetado a **360 × 640 px CSS**. Todas sus medidas (posiciones, tamaños, radios, grosores de línea, tamaños de letra, espaciado entre letras, sombras) se multiplican **× 3** para el PNG de 1080 × 1920. El resultado tiene que verse **idéntico** a la referencia ampliada × 3.

## Reglas que no se pueden romper

1. **Solo cambian las 6 plantillas.** No toques la frase libre, el flujo de las 3 pantallas, el contador del plan, la conexión con Reservas, catálogo y Tiempo de cocina, «Dame ideas», el manifest de `/estados`, el service worker, las métricas ni nada fuera de `/estados`.
2. **Mismo motor y misma interfaz pública.** La función de render del motor (`render(ctx, { template, style, brand, content, options })` o como se llame en el proyecto) mantiene su firma. Las plantillas nuevas se añaden como **versión 2** junto a las actuales, sin borrar la versión 1.
3. **Detrás de un interruptor.** Añade el flag `estados_plantillas_v2`, por negocio y apagado por defecto. Con el flag apagado, todo sale exactamente como hoy. Cuando yo lo active para todos y confirme que va bien, en otra tarea, borraremos la v1.
4. **Cabecera y pie se quedan como están en producción**: logo o iniciales, nombre del negocio, «Búscanos en / La Verde», QR real de la ficha y la marca de agua del plan gratis. Solo comprueba que coinciden en posición y tamaño con la referencia; si no coinciden, dímelo antes de cambiarlos.
5. **Ningún dato inventado en el PNG.** Los textos de ejemplo de la referencia («Pan de gloria», «Ropa», «9:00 am»…) son valores de ejemplo. En la app salen de los campos del dueño o de sus datos, con los valores por defecto que indico abajo.
6. **Rama nueva** `feature/estados-plantillas-v2`, commits pequeños, sin tocar `main`. Las migraciones, si hacen falta, solo añaden (columnas nuevas con valor por defecto).
7. Si algo de este prompt choca con cómo está hecho el código, **para y pregúntame**.

## Paso 0 — Antes de escribir código

1. Abre los 6 archivos de referencia en un navegador a 360 × 640 con `deviceScaleFactor: 3` (por ejemplo con Playwright) y guarda una captura PNG de 1080 × 1920 de cada uno en `docs/estados-v2/capturas/`. **Esas capturas son el resultado esperado.** Espera a que cargue la fuente Inter (los archivos la piden a Google Fonts) y desactiva las animaciones antes de capturar (añade `*{animation:none!important}`), para fotografiar las poses de reposo descritas más abajo.
2. Lee el motor de render actual y las 6 plantillas v1. Dime cómo dibuja hoy: canvas puro, SVG rasterizado o una mezcla.
3. Dime qué campos editables tiene hoy cada plantilla y cuáles faltan para la v2 (lista de abajo).
4. Propón el plan y espera mi aprobación.

## Cómo dibujar los elementos (para que no falle)

- **Adornos vectoriales** (globo, rutas, calendario, reloj, bolsas, etiqueta, estrella, moto, mapa, toldo, cartel, sol): la forma más fiel es copiar los `<path>`, `<circle>`, `<rect>` y `<ellipse>` de la referencia con sus mismas coordenadas y `viewBox`, y dibujarlos en el canvas con `Path2D` (que acepta la misma sintaxis `d` de SVG), aplicando `ctx.translate`/`ctx.scale`/`ctx.rotate` equivalentes a la posición, al tamaño y al `transform` de cada `<svg>` o grupo. Escala todo × 3.
  - Si prefieres rasterizar SVG (`new Image()` con `data:image/svg+xml`), **no pongas texto dentro de ese SVG**: un SVG cargado como imagen no puede usar la fuente Inter de la página y saldría con otra letra. Todo el texto se dibuja con `ctx.fillText` y `ctx.font` con Inter.
  - El SVG rasterizado tiene que ser autónomo: nada de `href` externos, colores ya sustituidos, `width`/`height` reales × 3.
- **Textos que en la referencia están dentro de un SVG** y que tienes que dibujar con canvas:
  - «CUBA» (Remesas).
  - «NUEVO» (Mercancía).
  - El texto circular del sello de Hoy hay: **«DISPONIBLE HOY · DISPONIBLE HOY ·»**. Canvas no tiene `textPath`, así que dibújalo letra a letra sobre una circunferencia de radio 38 (en el `viewBox` 0–100 del sello), empezando en el punto más a la izquierda y avanzando en sentido horario, con `font-size` 9, peso 800 y `letter-spacing` 1.2 en esas unidades, escalado al tamaño real del sello. Rota cada letra tangente al círculo.
- **Sombras** (`box-shadow`): usa `ctx.shadowColor`, `ctx.shadowBlur` (= desenfoque × 3) y `ctx.shadowOffsetY` (= desplazamiento × 3), y quítalas después de cada forma.
  - Los anillos interiores de las monedas (`inset 0 0 0 3px …, inset 0 0 0 5px …`) son dos aros dibujados por dentro del borde: uno de 3 px y otro de 2 px más, en CSS × 3.
- **Opacidades y colores con alfa** (`rgba(255,255,255,.16)` y similares): respeta exactamente el alfa.
- **`letter-spacing`**: usa `ctx.letterSpacing` donde exista. Donde no exista, dibuja letra a letra. Los valores negativos de los títulos (por ejemplo −2 px) son importantes para que el ancho coincida.
- **Textos que se ajustan solos**: conserva el ajuste automático de la v1 (reducir hasta un mínimo y luego pasar a dos líneas) usando como tamaño máximo el de la referencia × 3.
- **Pose de reposo en el PNG.** El PNG es estático; cada elemento animado se dibuja así:
  - Etiqueta de la palabra clave: escala 1, con su giro final (Remesas −3°, Turnos −2°, Mercancía −2°, Domicilio −3°).
  - Rutas discontinuas: desplazamiento del trazo 0.
  - Globo de Remesas: meridianos como están dibujados, sin girar.
  - Destellos: escala 1 y opacidad 1.
  - Reloj de Turnos: sin giro.
  - Sello de Hoy hay: sin giro, con el texto empezando a la izquierda.
  - Etiqueta colgante de Mercancía: 0°. Estrella «NUEVO»: escala 1 y giro final de 12°.
  - Moto de Domicilio: desplazamiento 0, líneas de velocidad con opacidad 1.
  - Cartel de Cerrado: −2°, con el eje de giro en el clavo.
  - Sol de Cerrado: desplazamiento 0.
- **Vista previa en la pantalla «Elige un estilo».** Opcional: puedes animarla con las mismas animaciones CSS de la referencia (duraciones y curvas iguales). Si lo haces, respeta `prefers-reduced-motion`. El PNG siempre sale en reposo.

## Colores: cómo se adaptan al cambiar de estilo

La referencia está pintada con el estilo por defecto de cada plantilla. **En ese estilo por defecto, cada color tiene que ser exactamente el hexadecimal (y el alfa) que aparece en el archivo de referencia: manda la referencia, aunque la tabla de abajo dé otro valor.** Guarda esos colores como una paleta propia de la plantilla para su estilo por defecto.

Cuando el dueño elige **otro** estilo, cada color se sustituye por el papel que cumple:

| Papel | Qué es | Token del estilo |
| --- | --- | --- |
| Fondo | fondo del estado | `bg` |
| Texto | títulos y textos | `fg` |
| Resalte | etiqueta de la palabra clave, adorno principal (monedas doradas, cartel, estrella, sello…) | `hl` |
| Texto sobre resalte | texto encima del resalte | `hlFg` |
| Etiquetas | chips | `chip` / `chipFg` |
| Líneas finas | rejillas, meridianos, calles, contornos suaves | `fg` con el mismo alfa de la referencia |
| Acento 2 | colores secundarios de adorno (ver tabla de cada plantilla) | **nuevo token `accent2`** por estilo |

Añade el token `accent2` a los 7 estilos existentes y al nuevo, con estos valores:

| Estilo | `accent2` |
| --- | --- |
| Verde | `#BBF7D0` |
| Papel | `#FDBA74` |
| Noche | `#F472B6` |
| Rosa | `#F472B6` |
| Limón | `#A3E635` |
| Cielo | `#FDE68A` |
| Aviso | `#F59E0B` |

**Estilo nuevo «Bosque»** (por defecto de Remesas): `bg #14532D`, `fg #FFFFFF`, `hl #FACC15`, `hlFg #14532D`, `chip` borde blanco al 35 % / `#FFFFFF`, `accent2 #86EFAC`. Añádelo como octavo estilo en el selector, después de Verde.

Comprueba que con cada estilo el texto sobre su fondo tiene un contraste de al menos 4,5:1. Si algún color de adorno queda invisible (por ejemplo, un adorno blanco sobre el fondo blanco de Papel), usa `fg` con alfa 0,25 en su lugar y dímelo.

## Las 6 plantillas v2

Para cada una: lo que dibuja la referencia, de dónde sale cada texto y cómo se mapean sus colores. Las coordenadas exactas están en el archivo de referencia; aquí solo explico el significado.

### 1. Remesas activas (`1-remesas-activas.html`)

- **Adorno superior** (SVG de 360 × 260 en `top:56px`):
  - Globo terráqueo a la derecha (círculo r 88 con relleno blanco al 4 % y contorno blanco al 28 %) con 2 meridianos elípticos, un eje vertical y 3 paralelos recortados al círculo (blanco al 16 %).
  - Tres rutas discontinuas (trazo 6/6) que salen de 3 puntos del globo y llegan a un marcador de mapa a la izquierda, con la etiqueta **«CUBA»** (11 px, 800, espaciado 1.5).
- **Texto, alineado abajo a la izquierda:**
  - «REMESAS» (54 px, 900, −2) y la palabra clave «ACTIVAS» en la etiqueta de resalte (46 px, girada −3°).
  - Línea «Desde» + etiquetas de países con borde + «y más».
  - Rótulo «RECIBE EN» (12 px, 700, espaciado 1.5) y una fila de monedas de 46 px con su código debajo (10 px, 800).
- **Campos editables nuevos:**
  - `paises`: lista de 0 a 3. Por defecto «EE. UU.», «España», «México». El texto «y más» solo aparece si hay al menos un país.
  - `monedas`: de 1 a 4, a elegir entre USD ($), EUR (€), USDT (₮), CUP y MLC. Por defecto USD, EUR, USDT y CUP.
  - Si `paises` está vacío, desaparece esa línea entera. Si `monedas` está vacío, desaparecen el rótulo y la fila.
- **Colores en otros estilos** (en Bosque, los de la referencia):
  - Ruta 1, punto 1, marcador y monedas de USD, EUR y MLC → `hl`; aro interior `hl` aclarado un 35 % y aro exterior `hl` oscurecido un 25 %; símbolo en `hlFg`.
  - Ruta 2 y punto 2 → `hl` aclarado un 35 %.
  - Ruta 3 y punto 3 → `accent2`.
  - «RECIBE EN» → `accent2` aclarado un 30 %.
  - **Monedas USDT y CUP con colores fijos en todos los estilos**, como en la referencia: USDT con relleno `#2DD4BF`, aros `#99F6E4` / `#0F766E` y símbolo `#134E4A`; CUP con relleno `#FFFFFF`, aros `#DCFCE7` / `#15803D` y texto `#14532D`.
  - El código de cada moneda va debajo, en `fg`.

### 2. Turnos disponibles (`2-turnos-disponibles.html`)

**Adorno neutro**, válido para cualquier negocio que dé citas. No uses tijeras, peines ni nada de un sector concreto.

- **Adorno arriba a la derecha** (SVG de 170 × 170 en `right:6px; top:58px`):
  - Calendario girado −8° con cabecera rellena, dos anillas, una cuadrícula de días y un día marcado con un visto.
  - Un reloj circular que se superpone abajo a la derecha.
  - 3 destellos.
- **Texto, alineado abajo:**
  - Palabra clave «TURNOS» en la etiqueta de resalte (50 px, girada −2°) y «disponibles» (30 px, 800).
  - Tarjeta blanca de agenda: cabecera con el día (16 px, 900, espaciado 3) y un icono de calendario; una fila por hora con un icono de reloj, la hora (22 px, 900) y la etiqueta «Libre» (`#DCFCE7` / `#166534` fijos); separadores punteados entre filas.
  - Etiqueta opcional «Cupos limitados».
  - Línea final «Reserva el tuyo por WhatsApp» (15 px, 700).
- **Datos:**
  - Día y horas salen de Reservas, como en la v1, con un máximo de 4 horas. Con 3 o 4 horas, las filas se reducen hasta caber sin tapar la cabecera.
  - `cupos_limitados`: booleano, activado por defecto.
  - `linea_final`: editable, con ese texto por defecto.
- **Colores:**
  - Cuadrícula de días → `chip`.
  - Cabecera del calendario, día marcado, contorno del reloj, iconos de reloj de la agenda y destellos → `hl`.
  - Anillas, agujas del reloj y cabecera de la tarjeta de agenda → `fg` (sobre fondos claros) o `hlFg` (sobre fondos oscuros); usa el que tenga más contraste con `bg`.
  - Etiqueta «Cupos limitados» → `chip` / `chipFg`.

### 3. Hoy hay (`3-hoy-hay.html`)

**Adornos fijos neutros.** Nada de café, pan ni nada de un sector concreto en la decoración fija.

- **Fondo:**
  - Círculo grande de 280 px a la derecha: en Papel `#FFEDD5`; en otros estilos, `chip` al 50 % (o `hl` al 15 % si `chip` es transparente).
  - Trama de puntos abajo a la izquierda, en `accent2` al 60 %.
- **Título:** «HOY» (96 px, 900, −4, color `hl`) y «HAY» (96 px, 900, −4, color `fg`), interlineado 0,92.
- **Sello circular** de 98 px arriba a la derecha del título:
  - Círculo relleno en `fg` (en Papel, `#7C2D12`).
  - Texto circular «DISPONIBLE HOY · DISPONIBLE HOY ·» en `chip` (en Papel, `#FED7AA`).
  - En el centro, un **sol**: círculo de r 11 en `accent2` y 8 rayos cortos en `chip`.
- **Tarjeta blanca** con de 1 a 4 productos. Cada fila lleva icono de 30 px, nombre (19 px, 800) y separador punteado.
- **Línea final** con icono de reloj y «Hasta que se acabe» (15 px, 700), editable.
- **Iconos de los productos** (la única parte temática, y sale de los datos):
  - Según la **categoría de cada producto del catálogo**. Crea un mapa `categoría → icono` con al menos: panadería y dulces (pan), comida (plato), bebidas (vaso), café (taza), ropa (percha), calzado (zapato), aseo (frasco), ferretería (llave), electrónica (enchufe) y genérico.
  - Un producto sin categoría, o con una que no esté en el mapa, usa el icono genérico: **un visto dentro de un círculo**.
  - Los 3 iconos de la referencia (pan, croquetas y vaso) son ejemplos de ese mapa.
  - Todos los iconos se dibujan en trazo de 2 px, en `hl`, dentro de un cuadro de 32.

### 4. Llegó mercancía (`4-llego-mercancia.html`)

- **Fondo:** halo difuminado de 300 px (`filter: blur(60px)`) en `hl` al 35 %. En canvas, usa un degradado radial equivalente.
- **Ilustración central** (SVG de 230 × 180):
  - Bolsa trasera girada −10° con contorno en `fg` al 40 %.
  - Bolsa principal con contorno `hl` de 2,6 y relleno de `bg` aclarado un 8 %.
  - Etiqueta de precio blanca colgada de un hilo, con agujero y una banda en `hl`.
  - Estrella de 16 puntas en `accent2` con **«NUEVO»** (11 px, 900, en `bg`), girada 12°.
  - 3 destellos en `hl`, `accent2` y `hl`.
- **Texto, centrado:**
  - «LLEGÓ» en la etiqueta de resalte (54 px, girada −2°) y «mercancía nueva» (30 px, 800).
  - De 0 a 3 etiquetas de categoría con borde.
  - Línea final «Ven antes de que se acabe» (15 px, 700, `fg` al 80 %).
- **Campos:**
  - `categorias`: de 0 a 3. Por defecto vacío. Si el negocio tiene catálogo, se proponen sus 3 categorías con productos más recientes.
  - `linea_final`: editable.
- **Ojo:** la estrella de la referencia usa `#FACC15` en el estilo Noche. Para que salga igual, `accent2` de Noche se queda en `#F472B6` para los destellos, pero **la estrella usa `#FACC15` fijo** cuando el estilo es Noche y `accent2` con el resto.

### 5. Domicilio gratis hoy (`5-domicilio-gratis-hoy.html`)

- **Tarjeta de mapa** (304 × 168 en `top:78px`, radio 22, relleno blanco al 10 %, borde blanco al 22 %):
  - Calles de 10 px de grosor en `fg` al 16 %.
  - Ruta discontinua (8/8) en `accent2` desde una casa hasta un marcador en `accent2` con el centro en `bg`.
- **Sello circular «ENVÍO 0 CUP»** de 64 px girado −10°, en `accent2` con el texto en `bg`.
  - El «0» es fijo porque la frase es «gratis».
  - La moneda sale de la configuración del negocio (CUP o USD).
- **Moto de reparto** (132 × 86) abajo a la derecha del mapa:
  - Ruedas y cuadro en trazo `fg` de 3.
  - Caja de reparto en `accent2` con borde `fg`.
  - Líneas de velocidad en `fg` al 70 %.
- **Texto abajo a la izquierda:**
  - «DOMICILIO» (46 px, 900, −2).
  - Palabra clave «GRATIS» en la etiqueta de resalte (60 px, girada −3°).
  - «solo hoy» (32 px, 900, `accent2`).
  - Línea final (15 px, 700, `fg` al 92 %).
- **Campos:** `cuando` (por defecto «solo hoy») y `linea_final` (por defecto «Pide por WhatsApp y te lo llevamos»), los dos editables.

### 6. Cerrado hoy (`6-cerrado-hoy.html`)

- **Toldo** de tienda arriba (360 × 82):
  - Barra superior de 14 px en `fg` al 85 %.
  - 9 franjas de 40 px con el borde inferior redondeado, alternando `hl` y blanco.
  - Línea de sombra de 2 px en negro al 15 %.
  - Por eso el contenido empieza a `92px` desde arriba.
- **Cartel colgado:**
  - Clavo de 14 px en `fg` al 55 % y dos cuerdas.
  - Cartel con radio 18, relleno `hl`, borde blanco de 4 y sombra.
  - Dentro, «LO SENTIMOS» (11 px, 800, espaciado 3, al 90 %) y la palabra clave «CERRADO» (46 px, 900), ambas en `hlFg`.
- **«hoy»** (42 px, 900, −1.5).
- **Tarjeta blanca de vuelta:**
  - Sol saliendo: círculo en `accent2`, rayos en `accent2` y horizonte en `fg`.
  - «Volvemos mañana» (13 px, 700, `fg` al 75 %) y la hora (26 px, 900).
- **Línea final** «Gracias por entender» (15 px, 600, `fg` al 75 %).
- **Campos:**
  - `cuando_volvemos`: por defecto «Volvemos mañana».
  - `hora_vuelta`: por defecto la hora de apertura del negocio si está en su ficha; si no, «9:00 am».
  - `linea_final`: editable.
  - Si Tiempo de cocina está cerrado con un motivo, el motivo sustituye a «Gracias por entender».

## Regla general para adornos (aplícala también a la frase libre si toca)

1. **Los adornos fijos de cada plantilla siempre son neutros** (formas, sol, puntos, calendario, reloj, mapa) o propios del mensaje (globo para remesas, bolsa para mercancía, moto para domicilio, toldo para cerrado), **nunca de un sector concreto** que confunda a otro negocio.
2. **Lo que es propio de un sector solo sale de los datos** (iconos según la categoría de cada producto).

## Verificación (obligatoria antes de darlo por terminado)

1. Crea un script de desarrollo (`scripts/estados-v2-compare.*`, **no una página pública**) que:
   - renderice con el motor v2 las 6 plantillas con los textos de ejemplo de la referencia y su estilo por defecto;
   - guarde los PNG en `docs/estados-v2/salida/`;
   - genere para cada plantilla una imagen lado a lado con la captura de referencia del paso 0, y un porcentaje de diferencia de píxeles.
2. **Objetivo: menos de un 2 % de píxeles distintos** en cada plantilla, con una tolerancia de 10/255 por canal para el suavizado de bordes y sin contar la zona del QR (que en producción es real). Si alguna supera el 2 %, corrígela y repite. Enséñame las 6 imágenes lado a lado.
3. Renderiza también cada plantilla con los **8 estilos** y comprueba a ojo que no hay elementos invisibles ni texto ilegible.
4. **Casos límite:** frase personalizada en el máximo de caracteres; Turnos con 1 y con 4 horas; Hoy hay con 1 y con 4 productos y con productos sin categoría; Remesas sin países y con una sola moneda; Mercancía sin categorías. Nada puede salirse del lienzo ni pisar la cabecera o el pie.
5. **Con el flag apagado**, comprueba que los PNG son idénticos byte a byte a los que genera hoy producción con los mismos datos.
6. Comprueba que el PNG sale igual con y sin conexión: Inter y los adornos tienen que estar en caché del service worker. La v2 no puede pedir nada a internet al renderizar.
7. Ejecuta las pruebas y la compilación del proyecto y dime si algo existente ha dejado de funcionar.

## Orden de trabajo

1. Paso 0 y esperar mi aprobación.
2. Token `accent2` y estilo Bosque (sin efecto con el flag apagado).
3. Utilidades de dibujo: `Path2D` desde SVG, texto circular, sombras y escala × 3.
4. Las 6 plantillas, en este orden: Cerrado → Turnos → Hoy hay → Domicilio → Mercancía → Remesas. Comparación con la referencia después de cada una.
5. Campos editables nuevos en la pantalla 1, con los mismos componentes visuales que ya existen.
6. Verificación completa.
7. Resumen final: archivos creados y modificados, cómo activar el flag por negocio y qué hará falta para retirar la v1.
