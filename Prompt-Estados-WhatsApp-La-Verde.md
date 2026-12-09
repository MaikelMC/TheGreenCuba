# Prompt para Claude Code — Estados de WhatsApp en La Verde (fase 1)

> Pega todo lo que hay debajo de la línea en Claude Code, abierto en la carpeta del proyecto de La Verde. El plan del Paso 0 ya está redactado en `Plan-Estados-WhatsApp-La-Verde.md`: léelo, confírmalo y **no vuelvas a explorar lo ya verificado**.

---

## Contexto

Vas a añadir un servicio nuevo a **La Verde** (laverde.kynari.dev): **Estados de WhatsApp con frase**. Permite al dueño de un negocio crear en segundos un estado vertical (PNG de 1080 × 1920) con su logo y sus colores a partir de una frase sobre su negocio («Remesas activas», «Turnos disponibles», «Hoy hay»…), descargarlo y compartirlo en su estado de WhatsApp.

Hoy los negocios publican estados de texto plano sobre un color, sin marca. Este servicio lo sustituye por un estado bonito, con marca y con «Búscanos en La Verde» + QR de su ficha, para que cada estado traiga clientes a La Verde.

Es solo la **fase 1**. La fase 2 («Menú para estados» con productos del catálogo y diseño decidido por IA) NO se construye ahora: solo se deja preparado el hueco en la interfaz y en el código.

## Estado real del repositorio (verificado el 8 de diciembre de 2026)

No hace falta que lo compruebes otra vez; está comprobado archivo por archivo.

- **Framework:** Next.js **16.3.5** (App Router), React 19, TypeScript strict, Tailwind 3 + tokens de `DESIGN.md`, Drizzle ORM, Better Auth (no Clerk), Zustand, PostHog, Motion, Sonner, Radix, Lucide, `react-qr-code`, `ai` SDK v7.
- **Autenticación:** Better Auth sobre Postgres (`src/lib/auth/server.ts`). La sesión de la app se lee con `getAppUser()` (`src/lib/auth/user.ts`). El dueño se comprueba con `accesoNegocio(user, placeId)` y `esDuenoDePlace(req, placeId)` (`src/lib/admin-server.ts`); los negocios propios con `ownerPlaces(user.id)` (`src/lib/db/queries.ts`).
- **Planes:** no hay flags. Hay un catálogo (`src/lib/plans.ts`): `FUNCIONES`, `MODULOS`, `PACKS`, `ClaveLimite` y `limiteDe`, editable desde `/admin/planes`. Por negocio se resuelve con `funcionesDeNegocio`, `tieneFuncion`/`puede` y `limite` (`src/lib/plans-server.ts`). "Próximamente" = `disponible: false`.
- **PWA:** manifiesto raíz generado en `src/app/manifest.ts` (`start_url: /home`, `scope: /`), service worker propio en `public/sw.js` (versión en `public/sw-version.js`, se sube con `prebuild`). `DOCUMENTOS_PRIVADOS = ["/admin", "/business", "/profile", "/notifications"]`; `PRECACHE_URLS` no puede precachear fuentes de `/_next/static/media/` porque llevan hash por build.
- **Manifiestos hijos:** ya existe el patrón en `src/app/api/menu/[slug]/manifest/route.ts` (negocio por slug, `id` propio, iconos desde `/api/menu/[slug]/icono/[size]`). Next **solo** admite el archivo `manifest` en la raíz de `app/`; un `app/estados/manifest.ts` no funciona.
- **Ficha:** URL canónica `/<provincia>/<slug>`; `/place/<id>` es la ruta antigua y el proxy la redirige (`src/proxy.ts`, `fichaPath()` en `src/lib/structured-data.ts`). **No existe `/place/<slug>`.** La carta es `/m/<slug>`. La marca de la ficha (nombre, logo, slug) sale de `getPlaceBrandBySlug` (`src/lib/db/queries.ts`).
- **Datos del negocio:** `places` con `name`, `slug`, `logoUrl`, `color_marca` (un solo hex, `colorMarca`), `menu` (jsonb con `disponibilidad`, `oculto`, `agotadoHasta`), `entrega.pausa` (cocina, con `motivo` opcional), `status`/`cerradoMensaje`, `aforo_diario_personas`.
- **Reservas:** solo guarda **personas comprometidas por fecha** (`reservas_dias.placeId/fecha/personas`, `src/lib/db/schema/reservas.ts`) y expone ocupación y cupo (`src/lib/reservas-server.ts`). **No hay horas ni franjas.**
- **"Hoy hay":** no es un módulo encendido; es disponibilidad por producto dentro de `places.menu`.
- **IA:** cadena de proveedores con OpenRouter, Gemini y Cerebras en `src/lib/ai/providers-store.ts` (`OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, fallbacks y timeouts) y `chatJSON<T>` en `src/lib/ai/index.ts`.
- **Límites y carreras:** el patrón del proyecto es un `unique` por plaza, no una transacción (`src/lib/publicaciones-server.ts`: «el recuento no impone el tope; lo impone el `unique`»). `semanaDe()` es UTC; para semana cubana está `src/lib/hora-cuba.ts`.
- **Métricas:** `eventos_diarios`/`eventos_unicos` son gestos de ficha que ve el dueño; `analytics_events`/`analytics_daily` son producto; además `trackEvent` (`src/lib/analytics/events.ts`). No existe una tabla `events`.
- **Tipografía:** Space Grotesk (300–700) y Plus Jakarta Sans (200–800), locales en `src/fonts/`. **No hay Inter ni pesos 900.**
- **Permisos de equipo:** `PERMISOS_NEGOCIO` en `src/lib/permisos-negocio.ts`, guardados en `business_owners.permissions` (jsonb). Añadir uno no necesita migración.

## Reglas que no se pueden romper

1. **No rompas nada de lo que ya funciona.** Mapa, búsqueda con IA, fichas, catálogo y menú online, pedidos, reservas, ofertas, Facebook, asistente de Telegram, avisos, equipo, ranking, tarjeta de fidelidad, PWA actual y panel de administración deben seguir igual.
2. **Cambios de datos solo aditivos.** Migraciones que solo añaden tablas, columnas o índices nuevos con valores por defecto. Nada de renombrar, borrar ni cambiar tipos de lo existente. Código nuevo y tocar el service worker **sí** está permitido (ver regla 6).
3. **Interruptor de servicio y catálogo de planes, en dos capas.**
   - **Monetización:** `estados_whatsapp` es una función del catálogo de planes (`src/lib/plans.ts`). El módulo nuevo **Estados** (1 USD/mes, `disponible: false` hasta que se active) concede `estados_ilimitados`, que quita el tope y la marca de agua. Publicidad Max y Pro también traen `estados_ilimitados`.
   - **Despliegue:** una columna nueva `places.estados_whatsapp_activo boolean not null default false`, apagada por defecto y activable por negocio desde administración. **El interruptor por sí solo no concede el servicio**: hace falta el interruptor *y* la función (`esDisponible` + `tieneFuncion`). Con el interruptor apagado, la app se comporta exactamente como hoy.
   - El tope semanal **no** es una tabla de contadores ni una transacción: es `ClaveLimite` `estados_semana` en `limiteDe` (3 en Gratis, `null` con `estados_ilimitados`) y se impone con `unique(negocio_id, semana, orden)` + `onConflictDoNothing`, como en `publicaciones-server.ts`.
4. **Sigue las convenciones del proyecto**: mismo framework, estructura de carpetas, ORM, autenticación, componentes base y estilo de código. Reutiliza lo que ya hay: `react-qr-code` para el QR, `src/lib/ai` para «Dame ideas», `src/lib/hora-cuba.ts` para fechas, el patrón de `/api/business/*` para las rutas. No añadas librerías nuevas; si de verdad hace falta una, justifícala y espera aprobación.
5. **Rama nueva** (`feature/estados-whatsapp`) y commits pequeños, uno por paso. No toques `main`.
6. **PWA:** no cambies el manifiesto principal (`src/app/manifest.ts`) ni el scope de la app. Añade al `public/sw.js` existente lo necesario para `/estados` (rutas, documento privado y fuentes del póster). **No registres un segundo service worker.** El manifiesto hijo se sirve con un route handler propio, como el de la carta.
7. **Seguridad:** el `negocio_id` sale siempre de la sesión y se valida con `esDuenoDePlace`/`accesoNegocio`, nunca de la petición sin comprobar. Ningún negocio puede leer, crear ni contar estados de otro.
8. Si algo de este prompt choca con cómo está hecho el proyecto, **para y pregúntame** antes de improvisar.

## Paso 0 — Plan aprobado

El plan está en `Plan-Estados-WhatsApp-La-Verde.md`, con los archivos a crear y tocar. **Léelo, enséñamelo resumido y espera mi aprobación antes de escribir código.** No repitas la exploración: el estado del repositorio ya está verificado en este documento.

Decisiones que el plan fija y que se pueden cambiar en la aprobación:

- **Horas de «Turnos disponibles»: manuales en fase 1.** Reservas no tiene franjas; solo cupo diario. El estado propone fechas con cupo libre (leyendo `ocupacionDesde` + `aforo_diario_personas`) y las horas se escriben a mano en «Detalles» y se guardan en `payload`.
- **QR:** codifica `fichaPath(place)` (`/<provincia>/<slug>`), no `/place/...`. Si la ficha cae a `/place/<id>`, el QR usa esa URL.
- **Tipografía del póster:** Space Grotesk para titulares y Plus Jakarta Sans para cuerpo, con los pesos que existen (máximo 800). Copia estable en `public/fonts/` para poder precachearla y cargarla con `FontFace.load()`.

## Lo que hay que construir

### 1. Ruta y app instalable propia

- Sección nueva en **`/estados`**, fuera de `(main)`, con su propio layout dinámico (`export const dynamic = "force-dynamic"`) y guardia de sesión como `/business`. Accesible para dueños y para trabajadores con el permiso `estados`, que se añade a `PERMISOS_NEGOCIO` (`src/lib/permisos-negocio.ts`). El dueño no consulta la lista.
- **Manifiesto propio** solo para esa sección, servido por un route handler `src/app/estados/manifest.webmanifest/route.ts` (Next no admite `manifest` anidado) y enlazado con `metadata.manifest` en el layout de `/estados`. Debe llevar `id: "/estados"` propio para no pisar la instalación de La Verde:
  `name: "Estados · La Verde"`, `short_name: "Estados"`, `start_url: "/estados"`, `scope: "/estados/"`, `display: "standalone"`, `theme_color: "#15803D"`, `background_color: "#F1F6F2"`, icono propio (verde con un símbolo de estado) en 192, 512 y maskable. Añade también `apple-touch-icon` propio en el layout para iOS, que no lee iconos del manifiesto.
- **`shortcuts`** en ese manifiesto: «Remesas activas», «Turnos disponibles», «Hoy hay», «Cerrado hoy», cada uno abriendo `/estados?frase=<id>`.
- **Entradas** desde el panel actual: una tarjeta «Crea tu estado de hoy» en el inicio del panel, solo con el interruptor y la función activos.
- Invitación a instalar el icono **después de crear 2 estados**, no antes.

### 2. Pantallas (fieles al mockup)

Tres pantallas en flujo. Tamaño de referencia del diseño: móvil de 390 × 844. Todo táctil con objetivos de 44 px como mínimo.

**Pantalla 1 · Nuevo estado**

- Cabecera: botón circular «volver» (44 px, estilo cristal), título «Nuevo estado» (22 px, 800) y a la derecha la etiqueta del límite del plan, por ejemplo «2 de 3 libres» (fondo `#DCFCE7`, texto `#166534`, 12 px, 800). En planes ilimitados no se muestra.
- Selector segmentado de dos opciones: «Con frase» (activa, fondo `#14532D`, texto blanco) y «Menú» (deshabilitada, con la etiqueta «Pronto»; es la fase 2).
- Bloque «Frases para tu negocio» con el botón «Dame ideas» (icono de destellos, texto verde `#15803D`, estilo cristal) y debajo los chips de frases en varias líneas: Remesas activas, Turnos disponibles, Hoy hay, Llegó mercancía, Domicilio gratis hoy, Cerrado hoy. El chip elegido va relleno `#14532D` con texto blanco; los demás en cristal.
- Tarjeta «Tu frase»: input grande (22 px, 800) con la frase editable y debajo «Se resaltará la palabra clave: **TURNOS**» (la palabra clave en verde).
- Tarjeta «Detalles» con el texto de origen a la derecha («Desde tus Reservas» solo cuando la fecha o el cupo se rellenan solos; las horas son manuales):
  - Chip del día (relleno `#14532D`) y sus horas capturadas a mano: chips (`#DCFCE7` / `#166534`) con una «×» para quitar y botón «+» con borde discontinuo que abre un selector de hora de 30 en 30 minutos. Máximo 6 horas, ordenadas y sin repetir; se muestran en formato 12 h («9:00 AM»). Cambiar el día no borra las horas.
  - Debajo, chips opcionales «+ Precio», «+ Dirección», «+ Teléfono».
- Botón principal «Elegir estilo →» (60 px de alto, radio 20, fondo `#15803D`, sombra verde).

**Pantalla 2 · Elige un estilo**

- Vista previa del estado en 9:16 (234 × 416 dentro de una tarjeta de cristal de 440 de alto), generada con el mismo motor que el PNG final (ver apartado 3), para que lo que se ve sea exactamente lo que se descarga.
- Fila de estilos: muestras cuadradas de 48 px, radio 16, con el color de fondo y un cuadradito del color de resalte. La elegida lleva borde de 3 px `#13201A`. Encima: «Estilo: Verde» y «Con tu logo y colores».
- Interruptor «QR de tu ficha en La Verde» (encendido por defecto).
- Botón principal «Crear estado».

**Pantalla 3 · Estado listo**

- Animación de confirmación: un anillo que se dibuja, un círculo verde `#15803D` con el visto que aparece con rebote y una onda que se expande.
- Título «Estado listo» (40 px, 800) y debajo «Vertical 1080 × 1920 · PNG».
- Miniatura del estado en una tarjeta de cristal.
- Botón principal «Subir a mi estado» (usa `navigator.share` con el archivo PNG; si el navegador no lo permite, descarga el PNG y muestra «Ábrelo en WhatsApp › Estados»).
- Dos botones secundarios en cristal: «Descargar PNG» y «Crear otro».
- Aviso del plan gratis: «Plan Gratis · te queda 1 esta semana» con el enlace «Quitar marca», que lleva a la página de planes. (El texto sale del tope y del uso reales, no de un literal.)

### 3. Motor de render del estado

- Se dibuja **en el móvil del cliente con canvas** a 1080 × 1920 y se exporta con `canvas.toBlob('image/png')`. El servidor no genera imágenes.
- Escríbelo como un módulo aislado y reutilizable en `src/lib/poster-engine/` con una interfaz pura: `render(ctx, { template, style, brand, content, options })`. Lo usarán también la fase 2 y, más adelante, Combazo.
- **Fuentes:** las del sistema de diseño, no Inter. Copia estable de los woff2 en `public/fonts/` (subconjunto latin, pesos reales) y cárgalas con `FontFace.load()` antes de dibujar; `document.fonts.ready` solo no carga una fuente que el DOM no usa. Esa ruta estable es la que se precachea en el service worker, porque `/_next/static/media/` lleva hash en cada build.
- **Logo:** se pinta desde un endpoint del propio dominio (patrón `/api/menu/[slug]/icono/[size]`), no desde la URL del bucket: un logo remoto sin CORS contamina el canvas y `toBlob` lanza `SecurityError`. Sirve el logo en PNG cuadrado al tamaño que pida el motor.
- **QR:** real, de `fichaPath(place)`, con `react-qr-code`. Para pintarlo en canvas, rasteriza su SVG como hace `src/components/business/menu-link-card.tsx` al exportar el sticker. Sin QR si el interruptor está apagado.
- **Medidas** (el mockup está a 360 × 640; multiplica por 3):
  - Margen interior 84 px por los lados y arriba, 72 px abajo.
  - Cabecera: logo del negocio en un cuadrado de 108 px con radio 33 (si no hay logo, sus iniciales en 800) y el nombre del negocio en mayúsculas a 45 px, 800, con 2 px de espaciado.
  - Pie: «Búscanos en» (36 px, 700) sobre «La Verde» (51 px, 800) a la izquierda, y el QR de la ficha en un cuadrado blanco de 168 px con radio 30 a la derecha.
- **Texto que se ajusta solo**: cada plantilla tiene un tamaño máximo para la palabra clave y lo reduce hasta un mínimo para que nunca se salga del ancho. Si la frase personalizada es muy larga, pasa a dos líneas antes de reducirse más. Límite de 40 caracteres en la frase.
- **Palabra clave resaltada**: en una etiqueta con radio 48, relleno del color de resalte del estilo, ligeramente girada (−2° a −3°) y con sombra suave.
- **Marca de agua** en el plan gratis: «Hecho con La Verde», pequeña y centrada encima del pie (21 px, 700, blanca o oscura al 85 % según el fondo).

### 4. Estilos (colores)

| Estilo | Fondo | Texto | Resalte | Texto sobre resalte | Etiquetas (fondo / texto) |
| --- | --- | --- | --- | --- | --- |
| Verde | `#16A34A` | `#FFFFFF` | `#FACC15` | `#14532D` | blanco 22 % / `#FFFFFF` |
| Papel | `#FFF7ED` | `#7C2D12` | `#C2410C` | `#FFFFFF` | `#FED7AA` / `#7C2D12` |
| Noche | `#0F172A` | `#FFFFFF` | `#22D3EE` | `#0F172A` | blanco 14 % / `#FFFFFF` |
| Rosa | `#FCE7F3` | `#831843` | `#BE185D` | `#FFFFFF` | `#FBCFE8` / `#831843` |
| Limón | `#ECFCCB` | `#365314` | `#4D7C0F` | `#FFFFFF` | `#D9F99D` / `#365314` |
| Cielo | `#2563EB` | `#FFFFFF` | `#FFFFFF` | `#1E3A8A` | blanco 20 % / `#FFFFFF` |
| Aviso | `#F5F5F4` | `#292524` | `#DC2626` | `#FFFFFF` | `#E7E5E4` / `#292524` |

Si el negocio tiene `places.color_marca`, añade un octavo estilo «Tu marca» generado a partir de ese color, comprobando que el contraste del texto sea de al menos 4,5:1. Si no lo es, oscurece o aclara el color hasta cumplirlo.

### 5. Plantillas por frase (composición)

Cada frase tiene una plantilla de composición y un estilo por defecto. El dueño puede cambiar el estilo; la composición se mantiene.

| Frase | Estilo por defecto | Composición |
| --- | --- | --- |
| Remesas activas | Verde | «REMESAS» a 174 px alineado a la izquierda; debajo «ACTIVAS» en la etiqueta de resalte girada; subtítulo «Recíbelas hoy mismo»; etiquetas opcionales («Entrega a domicilio», «Pago rápido»). Adorno: dos círculos translúcidos y un avión de papel grande al 18 % de opacidad. |
| Turnos disponibles | Rosa | «TURNOS» en la etiqueta de resalte centrada; «disponibles» a 90 px; tarjeta blanca de agenda con cabecera del día («SÁBADO», espaciado amplio) y una fila por hora con la etiqueta «Libre» (`#DCFCE7` / `#166534`); pie de texto «Reserva el tuyo por WhatsApp». Las fechas y el cupo salen de Reservas; **las horas las escribe el dueño** (fase 1). |
| Hoy hay | Papel | «HOY» y «HAY» a 288 px en dos líneas (la primera en color de resalte); tarjeta blanca con la lista de 1 a 4 productos, cada uno con un punto del color de resalte; texto «Hasta que se acabe». Adorno: sol con rayos detrás del título. Los productos se eligen de `places.menu` (los que no están `oculto` ni `agotado`). |
| Llegó mercancía | Noche | Caja abierta ilustrada con destellos encima; «LLEGÓ» en la etiqueta de resalte; «mercancía nueva» a 96 px; de 0 a 3 etiquetas de categoría; texto «Ven antes de que se acabe». Adorno: halo de color difuminado detrás. |
| Domicilio gratis hoy | Cielo | Arriba, ilustración de ruta discontinua desde una casa hasta un marcador de mapa. Texto abajo: «DOMICILIO» a 144 px, «GRATIS» en la etiqueta de resalte grande, «solo hoy» en amarillo `#FDE68A` y «Pide por WhatsApp y te lo llevamos». |
| Cerrado hoy | Aviso | Cartel colgado de un clavo con dos cuerdas, relleno del color de resalte, borde blanco de 12 px y «CERRADO» a 150 px; debajo «hoy» a 132 px, «Volvemos mañana a las 9:00 am» (hora editable) y «Gracias por entender». Si la cocina está en pausa, se propone esta frase con `entrega.pausa.motivo`; si el negocio está `closed`, con `cerradoMensaje`. |
| Frase libre | Verde | Frase centrada a dos líneas como máximo, con la palabra clave (la más larga o la que marque el dueño) en la etiqueta de resalte. |

Los adornos son formas vectoriales dibujadas en el canvas, no imágenes externas. Usa el color de la plantilla con transparencia, para que funcionen con cualquier estilo.

### 6. Conexión con lo que ya existe (solo lectura)

- **Reservas:** en «Turnos disponibles», propone las próximas fechas con cupo libre y muestra cuántas personas caben, leyendo `ocupacionDesde` y `aforo_diario_personas` (`src/lib/reservas-server.ts`). **No hay horas libres que leer**: el dueño las añade a mano y se guardan en el `payload`. Quitar fechas u horas es libre.
- **Catálogo:** en «Hoy hay», el dueño marca de 1 a 4 productos de `places.menu`. Se preseleccionan los disponibles (no `oculto`, no `agotado`), no hay ningún «Hoy hay activo» que leer.
- **Cocina:** si `entrega.pausa` está activa, la pantalla 1 sugiere arriba «Cerrado hoy» con su `motivo`. Si el negocio está `closed`, usa `cerradoMensaje`.
- **Ficha:** nombre, `logoUrl`, `slug` y `color_marca` para el póster y el QR (`getPlaceBrandBySlug`).

Si un negocio no tiene alguno de esos módulos, la frase funciona igual con datos escritos a mano.

### 7. «Dame ideas» (IA opcional)

- Endpoint de servidor que usa el wrapper existente (`chatJSON` de `src/lib/ai/index.ts`, con la cadena de proveedores y sus timeouts; **no** un `fetch` nuevo a OpenRouter) para pedir **5 frases cortas** (40 caracteres como máximo) según la categoría y el nombre del negocio, en español de Cuba, sin emojis, en JSON.
- Valida y limpia la respuesta en el servidor. Si el modelo falla, tarda más de 8 s o se acaba la cuota, devuelve las frases predefinidas de esa categoría. El botón nunca debe dejar al usuario sin respuesta.
- Límite de uso: 10 peticiones por negocio y día, en **base de datos** (tabla aditiva `estados_ideas_uso`, `unique(negocio_id, fecha)`), no `rate-limit.ts`, que es memoria por instancia y por IP. La fecha del cupo es la de Cuba (`inicioDelDiaCuba`).
- Las frases predefinidas viven en un archivo de contenido por categoría (`src/content/estados-frases.ts`), junto al resto del contenido editable, para poder añadir más sin tocar la lógica.

### 8. Planes y límites

- Todo sale del catálogo de planes, no de constantes sueltas:
  - **Gratis:** función `estados_whatsapp` y `limiteDe(funciones, "estados_semana")` = 3 por semana (lunes a domingo, hora de Cuba), con marca de agua y los 7 estilos.
  - **Publicidad Max y Pro:** traen `estados_ilimitados` (sin tope y sin marca de agua).
  - **Complemento «Estados»** (1 USD/mes): módulo nuevo en `MODULOS` con `estados_ilimitados`, `requiere: []`, `alternativaA: []`, `disponible: false` hasta que se active desde `/admin/planes`.
- El contador se descuenta **en el servidor** al confirmar «Crear estado», con el patrón del proyecto: plaza libre + `unique(negocio_id, semana, orden)` + `onConflictDoNothing` → 409. La vista previa no cuenta. La semana se calcula en hora de Cuba.
- Al llegar al límite: la pantalla 1 muestra «Has usado tus 3 estados de esta semana» con un botón a planes, y la vista previa sigue funcionando.

### 9. Datos (migración aditiva)

- Tabla `estados_publicados` (siguiente número de migración; la última es `0077`): `id` (texto), `negocio_id` (FK a `places`, `on delete cascade`), `creado_por` (FK a `users`, `set null`), `plantilla`, `estilo`, `frase`, `palabra_clave`, `payload` (jsonb con días, horas, productos y textos), `marca_agua` (bool), `origen` (`panel` / `icono` / `atajo` / `telegram`), `semana` (texto `YYYY-Www` en hora de Cuba), `orden` (int), `created_at`.
  - `unique(negocio_id, semana, orden)` es lo que impone el tope; no hay tabla de contadores.
  - Índice `(negocio_id, created_at)` para listar.
  - No se guarda el PNG en el servidor.
- Tabla `estados_ideas_uso`: `negocio_id`, `fecha` (`YYYY-MM-DD` en Cuba), `conteo`, `unique(negocio_id, fecha)`.
- Columna nueva `places.estados_whatsapp_activo boolean not null default false` (interruptor de despliegue, no concede acceso por sí solo).
- Ambas tablas exportadas desde `src/lib/db/schema/index.ts`.

### 10. Funcionamiento sin conexión

- Funcionan sin conexión: las pantallas de `/estados`, las frases predefinidas, los estilos, la vista previa y la descarga del PNG.
- Necesitan conexión: «Dame ideas», traer datos frescos de Reservas o del catálogo, y registrar el estado en el servidor.
- Para que lo anterior sea cierto hay que tocar `public/sw.js`: tratar `/estados` como documento privado (hoy `DOCUMENTOS_PRIVADOS` no lo incluye), precachear el manifiesto hijo y las fuentes de `public/fonts/` (las de `/_next/static/media/` no se pueden precachear), y subir `CACHE_VERSION` (lo hace `scripts/sw-version.js` en `prebuild`).
- Si se crea un estado sin conexión, se guarda en la cola local de IndexedDB que ya usa la app (`src/lib/offline/`, base `la-verde-offline`) y se registra al volver la conexión. El límite del plan gratis se comprueba con el último valor conocido y se corrige al sincronizar.

### 11. Estilo visual de la interfaz (no del estado)

- Fondo `#F1F6F2` con dos manchas de color difuminadas (verde `#86EFAC` al 55 % y amarillo `#FDE68A` al 50 %, `filter: blur(64–70px)`).
- Texto `#13201A`; texto secundario `#4B5B52`; acción principal `#15803D`; acción fuerte y elementos elegidos `#14532D`.
- Tarjetas de cristal: `background: rgba(255,255,255,.74)`, `backdrop-filter: blur(18px)`, borde de 1 px `rgba(255,255,255,.95)` y sombra `0 1px 2px rgba(20,40,25,.04), 0 14px 34px rgba(20,40,25,.08)`. Radios de 14 a 30 px.
- Tipografía del sistema de diseño (Space Grotesk + Plus Jakarta Sans): títulos en 800 con espaciado negativo; etiquetas en 700–800.
- Animaciones con curva de rebote `cubic-bezier(.34,1.56,.64,1)` de 0,6 a 0,9 s: las etiquetas aparecen con un pequeño salto, la palabra clave entra girando y el visto final rebota. Respeta `prefers-reduced-motion`.
- Iconos de trazo SVG, nunca emojis.
- Contraste mínimo de 4,5:1 en todo el texto. Botones y enlaces reales (`<button>`, `<a>`), con `aria-label` en los que solo tienen icono.

### 12. Métricas

Registra con el sistema de producto que ya existe: `trackEvent` (`src/lib/analytics/events.ts`) o `analytics_events`, **no** en `TIPOS_EVENTO`/`eventos_diarios`, que son los gestos de ficha que ve el dueño. Eventos: `estado_abierto`, `estado_frase_elegida`, `estado_ideas_pedidas`, `estado_creado` (con plantilla, estilo y origen), `estado_compartido`, `estado_descargado`, `estado_limite_alcanzado` y `estado_icono_instalado`. Las necesito para decidir precios y si hago la fase 2.

### 13. Pruebas antes de darlo por terminado

- [ ] Con el interruptor apagado, nada cambia en la app (compruébalo navegando por las secciones principales).
- [ ] Las 7 plantillas con los 7 estilos generan un PNG de exactamente 1080 × 1920, sin texto cortado, también con la frase más larga permitida.
- [ ] El PNG sale idéntico con y sin conexión (fuentes y logo desde rutas estables).
- [ ] Un negocio no puede ver ni crear estados de otro (prueba cambiando ids en las peticiones).
- [ ] El límite del plan gratis no se puede saltar con varias peticiones a la vez (unique + 409).
- [ ] «Dame ideas» devuelve las frases predefinidas si el modelo falla.
- [ ] Compartir funciona en Android (Chrome) y, si no es posible, la descarga funciona en iPhone (Safari).
- [ ] El icono «Estados» se instala aparte (id propio), abre directamente en `/estados` y mantiene la sesión.
- [ ] La PWA principal sigue instalándose y funcionando como antes.
- [ ] El editor de horas de «Turnos»: máximo 6, sin duplicados, quitar con «×», teclado y etiquetas accesibles, y el PNG pinta exactamente las horas elegidas.
- [ ] `npm run lint && npm run typecheck` pasan y los tests existentes siguen verdes.

## Cómo quiero que trabajes

1. Lee `Plan-Estados-WhatsApp-La-Verde.md`, confírmalo y espera mi aprobación.
2. Construye en este orden y enséñame cada paso al terminarlo: andamiaje (planes, permiso, migración) → motor de render con las 7 plantillas → pantalla 2 con vista previa → pantalla 1 → pantalla 3 y compartir → alta, cuota y límites → conexión con Reservas, catálogo y Cocina → «Dame ideas» → PWA instalable y atajos → sin conexión → métricas.
3. Después de cada paso, ejecuta las pruebas y la compilación del proyecto y dime si algo existente ha dejado de funcionar.
4. Al final, un resumen de los archivos creados y modificados, las migraciones, las variables de entorno nuevas (ninguna obligatoria: se reutilizan las de IA) y lo que queda pendiente para la fase 2.
