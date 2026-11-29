# Plan de mercado: qué tomar de El Yerro y qué no

> **Fecha:** 27 de noviembre de 2026
> **Base:** `ANALISIS-ELYERRO.md` (superficie pública, §1–§4.3) + auditoría del código de La Verde.
> **Aviso:** el archivo del informe termina en §4.3. Las secciones §5–§12 que anuncia su índice (comparativa, huecos, plan priorizado, riesgos) **no están en el archivo**. Este plan completa esa mitad con lo observado en el informe y con lo que el repositorio ya tiene.

---

## 0. Resumen ejecutivo

El Yerro y La Verde no son el mismo producto:

- **El Yerro es una máquina de generar demanda.** Su activo es la superficie indexable: 17 sitemaps, `llms.txt`, landings por tipo × categoría × provincia, comparadores `/top/<producto>`, versión `.md` de casi todo y un `finalScore` precalculado. Su carta es la excusa.
- **La Verde es una máquina de operar la demanda.** Tiene pedidos persistidos, estados, zonas de entrega, horarios de cocina, pedidos programados, fidelidad, analítica, roles y planes. Le falta la puerta de entrada producto-céntrica.

**La apuesta no es copiar el marketplace. Es conectar la capa de descubrimiento de El Yerro al núcleo transaccional que La Verde ya tiene.** Quien llega por “pizza en Vedado” debe poder ver el producto, comparar, pedir y seguir su pedido sin salir de La Verde. El Yerro, en ese mismo recorrido, termina en un chat de WhatsApp sin constancia.

### Las tres apuestas

1. **Producto como puerta de entrada.** URLs públicas por producto, búsqueda cross-negocio y hubs por categoría/provincia. Es la brecha más grande y la más rentable.
2. **Pedido con estado.** Enlace público de seguimiento por pedido. Es barato y ataca la debilidad estructural del competidor.
3. **Catálogo confiable.** Verificación visible, control de indexación y calidad de ficha. Es lo que El Yerro no puede arreglar sin limpiar su base.

### Lo que no se debe copiar

POS, almacenes múltiples, límites de 600/1.500 productos como palanca de upgrade, verificación solo como privilegio de plan, pedidos que mueren en WhatsApp, páginas generadas en masa sin sustancia y legal opaco. El detalle está en §9.

---

## 1. Qué hace El Yerro, según el informe

| Área | Lo observado | Lectura |
|---|---|---|
| Modelo | Marketplace de catálogos: micrositio por negocio + Bazar que indexa productos de todos | No compite por ficha, compite por producto |
| Catálogo | Producto con `slug`, oferta, `soldOut`, `stock`, extras, empaquetado, tendencia, novedad, orden manual | Modelo más rico que el de La Verde en merchandising |
| Escala | Básico 600 productos, PRO/Empresa 1.500; una semana gratis; planes 1.300 / 2.167 / 3.900 (moneda sin rotular) | El límite de productos es la palanca comercial |
| Descubrimiento | 17 sitemaps, `llms.txt`, `index.md`, `llms-full.txt`, `.md` por página, landings por tipo × categoría × provincia/municipio, `/top/<producto>` | Su verdadero foso |
| Datos de búsqueda | `searchItems` con `finalScore` y `priceValue`; comparación cross-negocio | Ranking y comparador sin consultar en vivo |
| SEO técnico | `WebSite`, `WebPage`, `FAQPage` en landings; **no** se observaron `Product`/`Offer`, `Menu`/`MenuItem` ni `LocalBusiness` completo | Hueco explotable por La Verde |
| Pedido | CTA por elegibilidad (`add_to_cart` / `contact_whatsapp` / `contact_custom`), carrito en cliente, checkout a WhatsApp | Cero fricción, cero constancia |
| Confianza | Identidad, ubicación, reseñas, sello Pro, horario, entrega; sin pago protegido, comprobante, disputas ni garantía | La confianza depende solo del vendedor |
| Legal | 25 secciones, arbitraje, renuncia a acciones colectivas, “tal cual”; aviso de privacidad sin enlace público | Extenso pero opaco en lo que importa |
| Operación | POS, múltiples almacenes, inventario, cupones, roles, vendedores/agentes, referidos, dos vendedores gratis | Upsell de operación, no de descubrimiento |

**Conclusión del informe que se comparte:** “copiar la capa de descubrimiento, no la estética”. Este plan la traduce a trabajo concreto.

---

## 2. Qué tiene ya La Verde (auditoría del código)

| Capacidad | Dónde vive | Estado |
|---|---|---|
| Carta por producto en tabla, con id estable, precio texto + cifra, moneda, agotado, stock, oculto, destacado, tag, categoría, foto | `src/lib/db/schema/productos.ts` | Listo |
| Ofertas con vigencia calculada, sin cron | `src/lib/db/schema/ofertas.ts` | Listo |
| “Hoy hay”, tasa del día en CUP, precios en varias monedas | `productos`, `src/lib/precios.ts` | Listo |
| Importación CSV con `importacionId` y deshacer | `productos.externalId`, `importacionId` | Listo |
| Carta pública `/m/[slug]`, QR, sin marca con plan | `src/app/m/[slug]/page.tsx` | Listo |
| Carrito y pedido persistido: líneas, entrega, zona, costo, tasa, programación, motivos de revisión, código, estado | `src/lib/db/schema/pedidos.ts`, `src/app/api/pedidos/route.ts` | Listo |
| Aviso de pedido por Telegram | `pedidos.avisadoEn` | Listo |
| Fidelidad por sellos | `src/lib/fidelidad-server.ts` | Listo |
| Búsqueda de lugares y búsqueda de productos **dentro de los negocios candidatos** | `src/lib/productos-server.ts` (`buscarProductos`) | Parcial |
| Búsqueda con IA sobre fichas y líneas de carta | `src/lib/…` + `productos-server.ts` (`lineasIAPorNegocio`) | Listo, pero no es un catálogo global |
| Hubs de categoría, ciudad y categoría × ciudad | `src/app/lugares/**` | Listo |
| Sitemap de fichas, cartas y hubs | `src/app/sitemap.ts` | Parcial: un solo archivo, sin productos |
| `LocalBusiness`/`Restaurant`, `hasMenu`, `BreadcrumbList` | `src/lib/structured-data.ts` | Listo |
| `robots.txt` con rutas privadas cerradas | `src/app/robots.ts` | Listo |
| OG dinámico por negocio | `src/app/api/og/route.ts`, `src/lib/og-card.tsx` | Listo |
| Planes, módulos, trial de 30 días, límite de 15 productos en Gratis | `src/lib/plans.ts` | Listo |
| Roles y permisos de equipo | `src/lib/db/schema/business_owners.ts` | Listo |
| Afiliados, comisiones y liquidaciones | `src/lib/db/schema/afiliados.ts` | Listo |
| Verificación de negocio | `places.verificado` + función `verificado` | Parcial: no hay criterios públicos ni fecha |
| Pedidos sin cuenta | `pedidos` no guarda comprador | Listo, pero sin seguimiento para el cliente |

**Lo que falta, en una frase:** La Verde sabe cobrar y operar el pedido, pero el comprador no puede **descubrir un producto**, **compararlo entre negocios** ni **volver a consultar su pedido** sin hablar por WhatsApp.

---

## 3. La brecha real, por área de mercado

| Área | El Yerro | La Verde hoy | Veredicto |
|---|---|---|---|
| **Descubrimiento** | Producto indexado, comparador, 17 sitemaps, AEO | Ficha de negocio y hubs; producto solo dentro de una carta | **Copiar y mejorar.** Es la prioridad 0 |
| **Comparación** | `/top/<producto>` con rango de precios y ubicaciones | No existe | **Copiar con condiciones.** Solo con taxonomía canónica y masa crítica |
| **Conversión** | CTA por elegibilidad, carrito, WhatsApp | Carrito sí/no por negocio; pedido persistido | **La Verde ya gana.** Falta CTA por producto y opciones |
| **Postventa** | Nada: el chat es el pedido | Pedido con estado, código y panel | **La Verde ya gana.** Falta que el cliente lo vea |
| **Confianza** | Sello Pro, reseñas, identidad; sin garantía | Verificación binaria, reseñas, términos | **Mejorar y comunicar.** Criterios públicos y control de indexación |
| **Operación** | POS, almacenes, inventario, cupones, roles | Catálogo, stock simple, roles, ofertas, fidelidad | **No copiar POS/almacenes.** Sí cupones y alertas de stock |
| **Adquisición** | SEO/AEO industrial, referidos, agentes | SEO de fichas y hubs, afiliados | **Copiar la parte técnica, no el volumen.** Sitemap index, `.md`, `llms.txt`, OG por producto |
| **Monetización** | Límite de productos y POS | Packs de $3,5 / $6 / $10 y módulos | **Reempaquetar.** No igualar 600 gratis; vender catálogo grande con valor |

---

## 4. Principios del plan

1. **Indexar solo lo que se puede sostener.** Una página de producto sin precio, foto ni descripción es contenido delgado; se marca `noindex` hasta que complete un mínimo.
2. **El producto pertenece al negocio.** La Verde no reescribe precios ni catálogos ajenos; agrega, enlaza y verifica.
3. **No se promete lo que no se controla.** La Verde no procesa pagos: no puede ofrecer pago protegido ni arbitraje. Sí puede ofrecer constancia, estado y canal de reclamación.
4. **La velocidad del comprador no se negocia.** Las páginas de producto y búsqueda se resuelven en servidor, sin mandar el catálogo entero al navegador.
5. **El ranking no se vende.** La prioridad de plan puede dar realce visual, pero no debe alterar el orden de resultados de una búsqueda por relevancia.
6. **Cada fase deja una medición.** Sin evento de vista de producto, añadido y pedido, no se puede saber si la capa nueva funciona.

---

## 5. Plan por fases

### Fase 0 — Cimientos (2–3 días)

| # | Entrega | Implementación | Viabilidad |
|---|---|---|---|
| 0.1 | `slug` estable por producto | Migración en `productos`: `slug` único por `place_id`; se genera del nombre al crear y no cambia al renombrar. Ruta canónica `/p/[placeSlug]/[productSlug]` | **Viable.** Migración pequeña; los productos existentes se rellenan con `slugify(nombre)` + sufijo por colisión |
| 0.2 | Índice de búsqueda | Índice de expresión sobre `translate(lower(nombre))` y, si el volumen lo pide, `pg_trgm`. La consulta actual de `buscarProductos` ya usa la misma normalización | **Viable ahora.** `LIKE` sirve hasta decenas de miles; trigram después |
| 0.3 | Embudo mínimo | Eventos: vista de producto, clic en “añadir”, pedido creado, pedido completado. Reutilizar `eventos`/analítica existente | **Viable.** Sin dependencias nuevas |
| 0.4 | Regla de indexación | `indexable` por producto y por negocio; `noindex` si está oculto, sin precio o el negocio está cerrado. `sitemap` solo con páginas indexables | **Viable.** Columna booleana + filtro en consultas |

**Por qué primero:** sin `slug` no hay URL; sin URL no hay sitemap, JSON-LD ni medición. Es la dependencia de todo lo demás.

---

### Fase 1 — El producto como puerta de entrada (8–10 días)

La fase que ataca directamente el foso de El Yerro.

#### 1.1 Página pública de producto

- **Ruta:** `/p/[placeSlug]/[productSlug]`.
- **Contenido:** nombre, foto, descripción, precio y moneda, oferta vigente, disponibilidad, categoría, negocio con enlace a `/m/[slug]`, horario, entrega/recogida, botón de pedido o consulta, productos relacionados del mismo negocio.
- **SEO:** `generateMetadata` con título “Producto — Negocio, ciudad”, canonical propio, OG dinámico reutilizando `src/lib/og-card.tsx`.
- **Datos:** `productoPorSlug(placeSlug, slug)` en `src/lib/productos-server.ts`; reutiliza `itemDeFila` y `ofertasVigentes`.
- **Pedido:** si el negocio puede pedir, el botón añade al carrito existente; si no, WhatsApp; si es `consultar`, “Preguntar”.
- **Viabilidad:** **alta**. No requiere servicio externo ni cambiar el carrito; solo lectura y una ruta nueva.
- **Riesgo:** canibalización con `/m`. Se resuelve con canonical y con la carta como `Menu` que enlaza a cada producto.

#### 1.2 Búsqueda global de productos

- **Ruta:** `/buscar?q=…` con resultados de producto y de negocio en dos bloques.
- **Consulta:** nombre normalizado, sin tildes, con términos y puntuación; filtros por categoría, provincia, moneda, disponibilidad, entrega y rango de precio.
- **Orden:** coincidencia exacta > prefijo > palabras > popularidad (pedidos completados y vistas), nunca por plan.
- **Paginación:** 24 por página, `rel=next/prev` o enlaces normales; sin scroll infinito para que el rastreo llegue.
- **Viabilidad:** **alta** con Postgres. Si se superan ~50.000 productos o se necesita tolerancia a errores tipográficos, evaluar Meilisearch/Typesense **después**, no ahora.
- **Riesgo:** resultados irrelevantes por nombres duplicados (“Pizza”, “Pizza muzzarella”, “Pizza 4 estaciones”). Mitigación: puntuar y agrupar por negocio, no por nombre exacto.

#### 1.3 Hubs de producto

- **Rutas:** `/productos/[categoria]` y `/productos/[categoria]/[provincia]`.
- **Regla:** solo se publican si hay al menos 5 productos indexables y 3 negocios; si no, `noindex` y sin enlace en el footer.
- **Fuente:** categoría de producto normalizada, no texto libre. La clasificación libre del dueño se mapea a una taxonomía corta y editable.
- **Viabilidad:** **media**. Requiere una taxonomía mínima y una revisión de datos; es la parte que más se subestima.
- **No hacer todavía:** `/top/<producto>` comparando por nombre. Sin unidad, moneda y presentación comparables, el comparador miente. Se pospone a §6.3.

#### 1.4 JSON-LD de carta y producto

- **Producto:** `Product` + `Offer` con `price`, `priceCurrency`, `availability`, `url`, `image`, `seller`.
- **Carta:** `Menu` + `MenuSection` + `MenuItem`, cada ítem con `url` a su página de producto.
- **Negocio:** ya existe `Restaurant`/`LocalBusiness` + `hasMenu`; se conserva.
- **Regla:** solo se emite lo que se ve. Precio de texto libre sin cifra no genera `Offer`; se omite antes que inventar.
- **Viabilidad:** **alta**, un día de trabajo, sin migración.

#### 1.5 Sitemap index y AEO

- **Sitemap index** con mapas separados: páginas fijas, fichas, cartas, productos, hubs. Cada mapa por debajo de 50.000 URLs.
- **Productos:** solo indexables, con `lastModified` real.
- **AEO:** `llms.txt` con la estructura del sitio y enlaces a los hubs; `.md` para fichas y productos. No es magia, pero es barato y casi nadie lo tiene en Cuba.
- **Viabilidad:** **alta**. `src/app/sitemap.ts` se convierte en índice y se añaden rutas; no hay dependencia nueva.

#### 1.6 OG por producto

- Extender `src/app/api/og/route.ts` con un modo `producto`: nombre, precio, negocio y ciudad.
- **Viabilidad:** **alta**; reutiliza `ImageResponse`.

**Criterio de aceptación de la fase:** un producto real de un negocio real se puede encontrar en Google con su precio, abrir su página, añadirlo al carrito y completar el pedido; el sitemap lo incluye y el validador de datos estructurados no da errores.

---

### Fase 2 — Pedido con estado (4–6 días)

#### 2.1 Seguimiento público del pedido

- **Ruta:** `/pedido/[token]`, token aleatorio de un solo uso por pedido (no el código de 5 caracteres, que es corto y adivinable).
- **Qué muestra:** estado (`nuevo`, `completado`, `cancelado`), líneas, total, modo de entrega, hora programada, negocio y botón de WhatsApp. **No** muestra dirección ni teléfono completos.
- **Cómo llega:** el enlace se añade al mensaje de WhatsApp y al panel del negocio; opcionalmente, un botón “Ver mi pedido” en la confirmación.
- **Datos:** `pedidos.public_token` único; se genera en el servidor al crear el pedido. No se reutiliza el `id` interno.
- **Viabilidad:** **alta**. Es una ruta de lectura y una columna; no toca el flujo de creación salvo para devolver el token.
- **Riesgo:** privacidad. Token largo, `noindex`, `no-store`, sin listado, y rate limit por IP.

#### 2.2 CTA por producto

- **Campo:** `productos.modo_pedido` (`pedido` | `consultar` | `info`), con `null` = heredar del negocio.
- **Uso:** la tarjeta y la página de producto deciden el botón; el carrito ignora lo que no es `pedido`.
- **Ya existe la mitad:** `puedePedir` en `/m/[slug]` y `tipoPrecio: consultar`; esto lo lleva al producto.
- **Viabilidad:** **alta**, migración pequeña y cambios localizados en `menu-item-editor` y la carta.

#### 2.3 Opciones y extras

- **Modelo:** `producto_opciones` (grupo, mín/máx, obligatorio) y `producto_opcion_valores` (nombre, delta de precio). La línea del pedido guarda una **copia** de las opciones elegidas, igual que hoy guarda el precio.
- **Por qué:** sin tamaños, extras o “sin cebolla”, el catálogo no sirve para restaurantes reales; El Yerro lo tiene y La Verde no.
- **Viabilidad:** **media**. Toca carrito, cálculo de total, mensaje de WhatsApp y panel. Estimar 4–5 días y hacerlo después de la página de producto, no antes.
- **Riesgo:** multiplicar combinaciones y romper el total. Se resuelve con deltas numéricos y una sola función de precio compartida.

---

### Fase 3 — Confianza y control (3–4 días)

#### 3.1 Verificación visible

- **Qué:** página `/verificacion` con criterios (identidad, dirección, teléfono, actividad), fecha de última verificación y qué **no** implica (no es garantía de pago).
- **Datos:** `places.verificado_en`, `places.verificado_por`; el booleano actual se conserva.
- **UI:** sello en ficha y producto con enlace a los criterios.
- **Viabilidad:** **alta**. La columna existe; faltan fecha y texto público.

#### 3.2 Control de indexación del negocio

- **Campo:** `places.indexable` (por defecto `true`).
- **Uso:** si el dueño lo apaga, la ficha, la carta y sus productos salen del sitemap y llevan `noindex`; los enlaces directos siguen funcionando.
- **Por qué:** El Yerro lo tiene (`indexable`); es una expectativa razonable de un negocio y evita conflictos por aparecer en buscadores.
- **Viabilidad:** **alta**.

#### 3.3 Transparencia de la operación

- **Texto fijo en carta y pedido:** “La Verde no procesa pagos; el pedido se coordina con el negocio”. Hoy ya se dice en el footer de la carta; falta en la página de producto y en el seguimiento.
- **Canal de reclamación:** enlace a soporte con el token del pedido; el negocio y La Verde ven el mismo hilo.
- **Viabilidad:** **alta**, sin código de negocio.

#### 3.4 Reseñas con pedido verificado (opcional)

- **Qué:** marcar una reseña como “compra verificada” si el teléfono coincide con un pedido completado del negocio.
- **Viabilidad:** **media**. Requiere consentimiento y cuidado con datos personales; no es bloqueante.

---

### Fase 4 — Operación y calidad del catálogo (5–7 días)

#### 4.1 Puntaje de calidad de ficha

- **Qué:** un indicador interno por producto y negocio: foto, descripción, precio con cifra, categoría, stock, horario. Se muestra en el panel como “completa tu ficha” y en admin como filtro.
- **Uso:** los productos incompletos no entran al sitemap ni a los hubs; el negocio ve qué le falta para aparecer.
- **Viabilidad:** **alta**. Es una consulta y una UI, no una migración grande.
- **Por qué importa:** El Yerro tiene datos sucios; La Verde puede convertir “catálogo limpio” en argumento comercial y en ventaja SEO.

#### 4.2 Poner el catálogo en marcha en menos de 10 minutos

- **Qué:** medir y mostrar el tiempo desde el alta hasta el primer producto publicado; checklist de 4 pasos; importación CSV con vista previa y errores por fila (hoy ya hay importación y deshacer).
- **Viabilidad:** **alta**. Es sobre todo producto y UI.
- **Métrica:** mediana de tiempo hasta primer catálogo; hoy no se mide.

#### 4.3 Alertas de stock

- **Qué:** aviso al dueño cuando un producto con stock llega a 0 o a un umbral; se apaga solo al reponer.
- **Viabilidad:** **alta**. Reutiliza `hoy hay`, `stock` y notificaciones existentes.
- **No hacer:** inventario por almacén. No es el negocio de La Verde y multiplica la operación.

#### 4.4 Cupones (opcional)

- **Qué:** código de descuento por negocio, con límite de usos y vigencia; se canjea en el carrito.
- **Viabilidad:** **media**. El Yerro los tiene; La Verde ya tiene ofertas, que cubren el 80% del caso. Hacerlo solo si los negocios lo piden.

---

### Fase 5 — Comercial, en paralelo (sin código o casi)

| # | Decisión | Recomendación | Viabilidad |
|---|---|---|---|
| 5.1 | Límite de productos en Gratis | Subir de 15 a 40–50, o dar 7 días de catálogo ilimitado al alta. No igualar 600: el coste de soporte y la calidad del índice no lo justifican | **Alta.** Cambio en `plans.ts` + textos |
| 5.2 | Trial | La Verde ya da 30 días de Pro; El Yerro da 7. Comunicarlo mejor que él, no acortarlo | **Alta.** Copy y onboarding |
| 5.3 | Precio | Los packs de La Verde ($3,5 / $6 / $10) incluyen pedidos, fidelidad y equipo; los de El Yerro (1.300 / 2.167 / 3.900) no tienen moneda rotulada. No competir por precio: competir por “lo que pasa después del pedido” | **Alta.** Narrativa comercial |
| 5.4 | Alta asistida | El Yerro cierra por WhatsApp con un agente. La Verde tiene afiliados y soporte; falta un guion de alta en 3 pasos y una meta de tiempo | **Alta.** Proceso |
| 5.5 | Catálogo grande | Ofrecer importación asistida como servicio de pago para negocios de 300+ productos | **Media.** Requiere operación |

---

## 6. Backlog priorizado

**Impacto:** 5 = mueve el embudo; 1 = cosmético. **Esfuerzo:** días-dev de una persona.

| ID | Entrega | Impacto | Esfuerzo | Viabilidad | Depende de |
|---|---|---:|---:|---|---|
| 1.1 | Página de producto `/p/...` | 5 | 5 | Alta | 0.1 |
| 1.4 | JSON-LD `Product`/`Offer` + `Menu` | 5 | 1 | Alta | 1.1 |
| 1.2 | Búsqueda global `/buscar` | 5 | 4 | Alta | 0.2 |
| 1.5 | Sitemap index + `llms.txt` + `.md` | 4 | 2 | Alta | 1.1 |
| 2.1 | Seguimiento público `/pedido/[token]` | 5 | 3 | Alta | — |
| 2.2 | CTA por producto | 4 | 2 | Alta | 0.1 |
| 3.1 | Verificación con criterios públicos | 4 | 2 | Alta | — |
| 3.2 | `indexable` por negocio | 3 | 1 | Alta | — |
| 1.3 | Hubs `/productos/[categoria]/[provincia]` | 4 | 4 | Media | Taxonomía |
| 2.3 | Opciones y extras | 4 | 5 | Media | 2.2 |
| 4.1 | Puntaje de calidad de ficha | 3 | 3 | Alta | — |
| 4.2 | Alta en menos de 10 minutos | 4 | 3 | Alta | — |
| 4.3 | Alertas de stock | 3 | 2 | Alta | — |
| 6.1 | `/top/<producto>` comparador | 4 | 6 | **Condicional** | Taxonomía + masa crítica |
| 4.4 | Cupones | 2 | 4 | Media | — |
| 5.1 | Subir límite Gratis | 3 | 1 | Alta | Decisión |

### Orden recomendado en 90 días

- **Semanas 1–2:** 0.1, 0.2, 0.3, 1.1, 1.4. Primer resultado: producto indexable y pedible.
- **Semanas 3–4:** 1.2, 1.5, 2.1. Primer resultado: búsqueda global y pedido con estado.
- **Semanas 5–6:** 2.2, 3.1, 3.2, 1.3 si la taxonomía está lista. Primer resultado: confianza y hubs.
- **Semanas 7–8:** 2.3, 4.1, 4.2. Primer resultado: catálogo vendible de verdad.
- **Semanas 9–12:** 6.1 solo si hay al menos 3 negocios por producto; 4.3, 4.4 y ajustes comerciales.

---

## 7. Cambios de datos concretos

| Tabla | Columna | Tipo | Nota |
|---|---|---|---|
| `productos` | `slug` | `text` | Único por `place_id`; no se recalcula al renombrar |
| `productos` | `modo_pedido` | `text` nullable | `pedido` / `consultar` / `info`; `null` hereda |
| `productos` | `indexable` | `boolean` default `true` | Se apaga si está oculto o incompleto |
| `productos` | `calidad` | `smallint` nullable | Calculado, no editable; o se calcula al vuelo |
| `places` | `indexable` | `boolean` default `true` | Control del dueño |
| `places` | `verificado_en` | `timestamp` | Fecha de la última verificación |
| `places` | `verificado_por` | `text` | Admin que verificó |
| `pedidos` | `public_token` | `text` único | Token largo para `/pedido/[token]` |
| `producto_opciones` | nueva tabla | — | Solo cuando se haga 2.3 |
| `producto_opcion_valores` | nueva tabla | — | Ídem |

**Migración de `slug`:** generar `slugify(nombre)`; si colisiona dentro del negocio, añadir `-2`, `-3`. No usar el `id` como slug: es estable pero ilegible y no aporta SEO.

**Índices:**
- `productos (place_id, slug)` único.
- `productos (slug)` para la ruta si se busca solo por slug (mejor mantener `placeSlug` + `productSlug`).
- Expresión de búsqueda sobre `translate(lower(nombre))`; `pg_trgm` si el `LIKE` deja de ser suficiente.
- `pedidos (public_token)` único.

---

## 8. Reglas de SEO y AEO

### 8.1 Canonicales

- Ficha: `/place/[id]` (la actual) canónica.
- Carta: `/m/[slug]` canónica; contiene `Menu` y enlaza a productos.
- Producto: `/p/[placeSlug]/[productSlug]` canónica; no compite con la carta porque la carta no tiene una página por producto.
- Hub: `/productos/[categoria]/[provincia]` canónica; si está vacío, `noindex`.

### 8.2 Qué se indexa y qué no

| Caso | Indexar | Motivo |
|---|---|---|
| Producto visible, con precio numérico y negocio activo | Sí | Intención de compra real |
| Producto agotado | Sí, con `availability: OutOfStock` | Sigue siendo la respuesta a una búsqueda; cambia el estado |
| Producto oculto o sin precio | No | Contenido delgado |
| Negocio cerrado o `indexable = false` | No | Decisión del dueño o estado real |
| Hub con menos de 5 productos | No | Evitar páginas vacías |
| `/buscar?q=` | No | Resultados variables; se indexan los hubs, no las consultas |

### 8.3 Datos estructurados

- `Product` con `offers` solo si hay cifra; `priceCurrency` obligatorio.
- `Menu` con `hasMenuSection` y `MenuItem` con `url` al producto.
- No emitir `aggregateRating` sin mínimo de reseñas; la regla actual de `structured-data.ts` se mantiene.
- No emitir `FAQPage` si las preguntas no están visibles en la página.

### 8.4 AEO

- `llms.txt` con: qué es La Verde, cómo se busca, hubs principales, cómo se pide, qué no hace (pagos).
- `.md` por ficha y producto con el mismo contenido visible, sin JS.
- `sitemap.md` opcional, solo si se mantiene; un archivo desactualizado es peor que no tenerlo.

---

## 9. Lo que NO se debe copiar

| Práctica de El Yerro | Por qué no |
|---|---|
| POS y múltiples almacenes | La Verde no es un ERP; multiplica soporte, migraciones y superficie de error. Si un negocio lo necesita, que use su POS y La Verde reciba stock por CSV/API |
| Límite de 600/1.500 productos como upgrade | Empuja a catálogos sucios y a pagar por volumen, no por valor. La Verde debe cobrar por pedidos, fidelidad y visibilidad |
| Verificación solo como privilegio de plan | Convierte el sello en publicidad. La Verde debe verificar por criterios y, si se cobra, cobrar el trabajo de verificación, no el derecho a ser creíble |
| Pedido que termina en WhatsApp sin registro | Es la debilidad que La Verde debe explotar, no imitar |
| 17 sitemaps de páginas generadas en masa | Sin datos propios, es index bloat. La Verde debe generar solo donde hay producto y negocio reales |
| `finalScore` opaco | Un ranking que no se explica no se puede defender ante un negocio. La Verde debe poder decir por qué un producto sale antes |
| Legal de 25 secciones con arbitraje y renuncia a acciones colectivas | No es necesario para operar y deteriora la confianza; La Verde debe simplificar y hacer visible lo importante |
| Scraping o reutilización de catálogos ajenos | Prohibido por sus términos y no hace falta: La Verde tiene sus propios negocios |

---

## 10. Métricas

| Métrica | Cómo se mide | Objetivo a 90 días |
|---|---|---|
| Productos indexables | Sitemap + consulta | > 70% del catálogo visible |
| Sesiones que entran por producto | Analítica, `landing = /p/` | > 20% del tráfico orgánico |
| Producto → pedido | Eventos `vista_producto` y `pedido_creado` | Medir línea base; +30% |
| Pedidos por negocio activo / semana | `pedidos` | +20% en negocios con catálogo completo |
| Pedidos con seguimiento abierto | Vistas de `/pedido/[token]` | > 40% de los pedidos |
| Tiempo hasta primer producto | Alta → primer `productos` | < 10 minutos (mediana) |
| Fichas completas | Puntaje de calidad | > 60% |
| Reclamaciones resueltas | Tickets con token | < 48 h |

---

## 11. Riesgos y mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Páginas de producto duplicadas o vacías | Alta | SEO negativo | `noindex` por calidad; canonical; mínimo de datos |
| Búsqueda lenta al crecer | Media | UX | Índice trigram; caché de resultados; motor externo solo si se mide |
| Comparador `/top` con precios no comparables | Alta | Confianza | No lanzarlo hasta tener unidad, moneda y presentación normalizadas |
| El dueño no completa fotos/descripciones | Alta | Conversión | Puntaje visible, tareas concretas, importación asistida |
| Token de pedido filtrado | Baja | Privacidad | Token largo, `noindex`, sin datos sensibles, rate limit |
| Canibalización carta/producto | Media | SEO | Canonical y enlazado interno claro |
| Aumento de soporte por catálogos grandes | Media | Coste | Límite Gratis moderado; importación asistida de pago |
| Prometer pagos o garantías que no se controlan | Media | Legal/reputación | Lenguaje explícito: La Verde no procesa pagos |

---

## 12. Definición de “hecho”

Una fase se considera cerrada cuando:

1. `npm run typecheck` pasa.
2. `npm test` pasa (sin commitear los tests sueltos que no correspondan).
3. La migración se aplica en local y se puede revertir.
4. La ruta nueva responde 200 con un caso real y 404 con uno inexistente.
5. El HTML contiene el JSON-LD esperado y el validador de Google no da errores.
6. El sitemap incluye la URL solo si es indexable; `noindex` cuando no.
7. Hay al menos un evento de embudo registrado por cada acción nueva.
8. La página funciona sin JavaScript para lectura y para el enlace de WhatsApp.

---

## 13. Decisión que necesita el dueño del producto

Antes de la fase 1.3 y 6.1 hay dos decisiones que no son técnicas:

1. **¿La Verde quiere competir por búsquedas de producto genéricas (“pizza”, “helado”, “cerveza”) o solo por negocio + producto?** La primera exige taxonomía y curaduría; la segunda es más barata y menos diferenciadora.
2. **¿El catálogo grande es un derecho del plan o un servicio asistido?** Copiar el límite de 600 de El Yerro es fácil; sostener la calidad de 600 fichas por negocio, no.

La recomendación de este plan es: **sí a la búsqueda de producto, con taxonomía corta y curada; no al catálogo infinito sin asistencia.**
