# Informe: clasificación de negocios y plantillas de ficha

Prompt: `prompt-plantillas-ficha-y-clasificacion.md`. Rama: `owner/new_desing`.

| Sesión | Estado |
|---|---|
| 1 · Fase 0 (reconocimiento) | **Hecha.** Solo lectura, no se cambió código ni datos. |
| 1 · Fase 1 (modelo y migración en modo de prueba) | Pendiente. Espera a que se confirme el plan (sección 9) y a las PREGUNTAS (sección 10). |

Datos sacados de producción el 2026-12-10 por el túnel (`scripts/tunel.ps1`), con `SELECT` dentro de `BEGIN READ ONLY … ROLLBACK`. No se escribió nada.

---

## 0. Resumen en cinco líneas

1. El modelo que pide el prompt **ya existe a medias**. `places.tipo_negocio` es texto libre con 16 claves en código (`src/lib/ficha/tipos.ts:33`) agrupadas en 4 «familias». La categoría es `places.category_id` → `categories` (14 filas). Hay además `modulos_activos`, que hoy también decide bloques de la ficha.
2. En la base hay **26 negocios**, con **9 tipos en uso** y 1 sin tipo. 7 de los 16 tipos del código no los usa nadie, y **13 de 26 negocios tienen una categoría que no cuadra con su tipo**.
3. **Riesgo n.º 1:** el cliente identifica la categoría por su **nombre visible** («Restaurante»), no por la clave. Filtros, chips, iconos, JSON-LD, búsqueda y sitemap comparan etiquetas, y el admin puede renombrar el nombre **y el slug** de una categoría. Hay que pasar todo a la clave.
4. La ficha actual (`ficha-view.tsx`, 1279 líneas, cliente) ya tiene portada, logo, estado, intro, tres botones, pestañas y la hoja «Más acciones». Le faltan: la pestaña en la URL, la barra flotante fuera del caso de pedidos y las recetas por arquetipo. Hoy decide con `familiaDe(tipo)` y `modulosActivos`.
5. Casi todos los datos «de plantilla» están **sin usar**: 0 especiales del día, 0 duraciones, 0 existencias, 0 pedidos mínimos, 1 sola foto de «trabajos», 1 sola reseña. Las plantillas, bien hechas, saldrán casi vacías en producción hasta que los dueños rellenen datos. Por eso la lista de «Te falta» de la Fase 5 es clave.

---

## 1. Clasificación actual

### 1.1 Dónde vive

| Qué | Dónde | Notas |
|---|---|---|
| Tipo | `places.tipo_negocio` (`src/lib/db/schema/places.ts:280`) | `text` con `enum` **solo de TypeScript**: en la base no hay `CHECK` ni enum (`migrations/0047_chubby_tarantula.sql:1`). Añadir `vida_nocturna` no necesita DDL. |
| Claves de tipo | `src/lib/ficha/tipos.ts:33` (`TIPOS_NEGOCIO`, 16) | Con `FAMILIA_DE` (4 familias), `TIPO_NEGOCIO_LABEL`, `_CORTO` e `_ICONO`. |
| Tipo confirmado | `places.tipo_confirmado` (`places.ts:284`) | Tarjeta de confirmación de una sola vez en el Dashboard. |
| Módulos | `places.modulos_activos` (`places.ts:285`): `domicilio`, `local`, `tienda`, `servicios` | Hoy deciden bloques y vista del catálogo cuando no hay tipo (`catalogo.tsx:127-146`). |
| Categoría | `places.category_id` (FK) → `categories` (`schema/categories.ts`) | `categories`: `id` (aleatorio), `slug`, `name`, `icon`, `emoji`, `sort_order`. **No tiene `visible`.** |
| Lista estática de categorías | `src/lib/places.ts:23` (`BUSINESS_CATEGORIES`, 12) | Respaldo de iconos y emojis **por etiqueta** (`CATEGORY_ICON[label]`). |
| Etiquetas | `places.tags` y `places.ai_tags` (`text[]`) | **Existen y están vacías en los 26 negocios.** Sirven para `etiquetas` sin columna nueva. |
| Atributos del local | `places.atributos` (claves de `src/lib/ficha/atributos.ts`) | 12 negocios los usan. Algunos **duplican capacidades** (`a_domicilio`, `con_cita`, `recoger_en_tienda`, `garantia`, `para_llevar`), ver 9.6. |
| Rubros de /servicios | `src/content/servicios-categorias.ts:78` (16 slugs) y `PACKS_CATEGORIA_BASE` en `src/lib/plans.ts:791` | Tercera clasificación. Sus slugs están en URLs indexadas (`/servicios/[slug]`, sitemap). |
| Rubros del diagnóstico de la landing | `src/content/diagnostico-landing.ts:11` (`CATEGORIAS_DIAGNOSTICO`, 16) | **Cuarta lista**, espejo de la de /servicios. El prompt no la menciona. |

### 1.2 Quién asigna

| Sitio | Tipo | Categoría |
|---|---|---|
| Alta del dueño (`src/components/profile/business-view.tsx:384-470` → `POST /api/business`) | No lo pregunta | Desplegable, viaja como **etiqueta** y se resuelve por nombre (`resolveCategoryId`, `src/lib/db/queries.ts:631`). |
| Aprobación en admin (`requests-list.tsx:216`, `request-detail-sheet.tsx:325`) | Obligatorio para aprobar (`puedeAprobar = Boolean(tipoNegocio)`) | — |
| Asignación en lote (`/api/admin/negocios/lote/route.ts:66`) | Sí | — |
| Formulario de admin (`business-form.tsx:175`, `:339`) | Sí | Sí |
| Panel del dueño (`modulos-editor.tsx:399` dentro de `business-panel.tsx:1778`) | **Sí, el dueño lo cambia libremente** | Vía `PATCH /api/places/[id]` |
| Bot del dueño (`asistente-server.ts:539`) | — | Solo la categoría **de producto** de la carta, no la del negocio |
| Admin de categorías (`/api/categories`, `/api/categories/[slug]`) | — | Crea, borra y **renombra nombre y slug** (`[slug]/route.ts:30-41`). Choca con «las claves no cambian nunca». |

### 1.3 Quién lee la clasificación

| Sitio | Archivo | Lee | Cómo |
|---|---|---|---|
| Mapeo base → cliente | `src/lib/db/mappers.ts:149`, `:272` | las dos | `category = categories.name` (etiqueta), `tipoNegocio` en crudo |
| Ficha (vista) | `components/place/ficha/ficha-view.tsx:334`, `:350`, `:380` | las dos | tipo → `familiaDe` para la reserva o cita y el título del catálogo; categoría → icono de respaldo |
| Ficha (catálogo) | `components/place/ficha/catalogo.tsx:127-146`, `:1163` | tipo + módulos | vista `lista_foto`, `lista_texto`, `cuadricula` o `servicios` |
| Ficha (página, migas, JSON-LD) | `components/place/ficha-pagina.tsx:76`, `lib/structured-data.ts:30`, `:433` | categoría (etiqueta) | `SCHEMA_TYPE[label]` |
| Meta de la ficha | `lib/ficha-meta.ts:32` | categoría | «Nombre · Categoría en …» |
| Portada de marca | `components/place/ficha/portada-marca.tsx` (prop `category`) | categoría | icono de respaldo |
| Carta online `/m/[slug]` | `app/m/[slug]/page.tsx:583` | tipo | `familiaDe` |
| Config de la ficha | `config/ficha.ts:121`, `:166`, `:191` | tipo | títulos y módulos recomendados por familia |
| Atributos sugeridos | `lib/ficha/atributos.ts:97`, `components/business/atributos-chips.tsx:37` | tipo | por familia |
| Home y chips del mapa | `app/(main)/home/page.tsx:806-809`, `components/layout/category-bar.tsx:50` | categoría | **ya ocultan categorías sin negocios**, comparan por etiqueta, `?categoria=<slug>` en la URL (`home/page.tsx:698`) |
| Filtros | `lib/place-filters.ts:124` | categoría (etiqueta) | una sola activa |
| Pines y popup | `components/map/MapContent.tsx:58`, `PlacePopup.tsx:66-71` | categoría | icono y texto |
| Mapa sin WebGL | `components/map/MapaSinWebgl.tsx:26-35` | categoría | desplegable con las etiquetas presentes |
| Tarjetas del home y landing | `home/tarjeta-negocio.tsx`, `home/lugar-cercano-card.tsx`, `landing/*` | categoría | texto e icono |
| Búsqueda local | `lib/busqueda-local.ts:114-148` | categoría | texto |
| Búsqueda con IA | `app/api/ai/search/route.ts:95`, `:136`, `:157`, `:322`; `lib/ai/place-search.ts:64` | categoría | texto en el prompt, `hosped` por regex |
| Embeddings | `lib/ai/embedding.ts:71`, `:236` | categoría | «Es un {categoría} en …» |
| Sugerencias y recomendaciones | `lib/search-suggestions.ts:87`, `lib/personalized-recommendations.ts:55` | categoría | por etiqueta |
| Páginas SEO de categoría | `app/lugares/[categoria]/page.tsx:27`, `app/lugares/[categoria]/[ciudad]`, `app/[provincia]/[segmento]/page.tsx:56` | categoría (slug) | **ya dan 404 sin fichas**; título «X en Cuba · abiertos ahora» |
| Directorio | `app/lugares/page.tsx`, `app/lugares/ciudad/[ciudad]` | categoría | — |
| Sitemap | `app/sitemap.ts:115-214` | categoría (etiqueta → slug) + los 16 rubros de /servicios (`:19`) | solo combinaciones con fichas |
| URL de la ficha | `lib/structured-data.ts:65`, `lib/ficha-url-server.ts` | slugs de categoría | si el slug del negocio choca con una categoría, cae a `/place/<id>` |
| OG | `app/api/og/route.ts:51` | categoría | pie de la tarjeta |
| /servicios | `components/servicios/pagina-servicios.tsx:129-311`, `app/(main)/servicios/[slug]` | rubros propios | sin relación con `tipo_negocio` |
| Recomendador de servicios (propuestas) | `app/api/recomendar-servicios/route.ts:217`, `lib/diagnostico-landing.ts:56` | rubros del diagnóstico | guarda `categoriaSlug` en `solicitudes_landing` |
| Admin: listas y fichas | `lib/admin-negocios.ts:364`, `:642`; `admin-ficha.ts:169`, `:451`; `admin-soporte.ts:193`; `admin-pendientes.ts:224`, `:323`, `:566`; `admin-solicitudes.ts:78`; `admin-contadores.ts:139` | tipo (+ categoría en negocios) | — |
| Admin: tipos sospechosos | `lib/admin-tipos-sospechosos.ts`, `-server.ts:20` | categoría (etiqueta) | **ya existe**: detecta categoría que no encaja con el nombre o la carta. Base para la fase 6.4. |
| Admin: ranking | `lib/admin-ranking.ts:175`, `:195`; `lib/ranking-server.ts:120`, `:231` | categoría | `ranking_mensual.categoria` guarda el **slug** (histórico) |
| Estadísticas | `analytics_events.category_id`, `analytics_daily.category_id`, `place_metrics.category_id` (`api/metrics/place/route.ts:110`) | categoría (**id**) | el id no cambia al renombrar; sí cambia si un negocio se mueve de categoría |
| Estados de WhatsApp (ideas IA) | `app/api/business/estados/ideas/route.ts:60`, `:95` | categoría | «Tipo: {categoría}» en el prompt |
| Novedades | `app/api/novedades/route.ts:71` | categoría | texto |
| Publicaciones de Facebook | `lib/publicaciones.ts:398` | categoría | texto |
| Snapshots offline | `lib/offline/snapshots.ts:39` | categoría | etiqueta guardada en IndexedDB |
| Bot de Telegram del dueño, notificaciones, prospectos, telegram-admin | `lib/asistente*.ts`, `lib/notificaciones*.ts`, `lib/prospectos*.ts`, `lib/telegram-admin*.ts` | **ninguna** | solo categorías de producto de la carta |

---

## 2. Conteos reales (producción, 26 negocios)

### 2.1 Por categoría

| slug | nombre | orden | negocios | visibles (activo y aprobado) |
|---|---|---|---|---|
| restaurante | Restaurante | 1 | 1 | 0 |
| cafeteria | Cafetería | 2 | 10 | 9 |
| discoteca | Vida nocturna | 3 | 2 | 0 |
| mercado | Mercado | 4 | 0 | 0 |
| tienda | Tienda | 5 | 1 | 1 |
| servicio | Servicio | 6 | 3 | 3 |
| bar | Bar | 7 | 1 | 0 |
| hospedaje | Hospedaje | 8 | 0 | 0 |
| cultura | Cultura | 9 | 0 | 0 |
| naturaleza | Naturaleza | 10 | 0 | 0 |
| playa | Playa | 11 | 0 | 0 |
| belleza | Belleza | 12 | 2 | 2 |
| **comida-a-domicilio** | Comida a domicilio | 12 | 3 | 3 |
| otro | Otro | 12 | 3 | 3 |

Tres categorías comparten `sort_order = 12`, así que su orden no está definido. No existe ninguna categoría «Pizzerías».

### 2.2 Por tipo

| tipo | negocios | visibles |
|---|---|---|
| cafeteria | 8 | 6 |
| belleza | 5 | 5 |
| restaurante | 3 | 2 |
| comida_domicilio | 3 | 3 |
| otro | 2 | 2 |
| bar | 1 | 0 |
| servicio_tecnico | 1 | 1 |
| mipyme | 1 | 1 |
| ropa | 1 | 1 |
| *(sin tipo)* | 1 | 0 |

No los usa nadie: `dulceria`, `hospedaje`, `taller`, `ferreteria`, `clases`, `transporte`, `eventos`.

### 2.3 Cruce tipo × categoría (⚠ = contradicción con el modelo nuevo)

| tipo | categoría actual | n | negocios | qué haría la regla automática |
|---|---|---|---|---|
| bar | discoteca ⚠ | 1 | Negocio Mauricio | **PREGUNTA P2** |
| belleza | belleza | 2 | Jeniffer Gámez Beauty Studio, Style barber | — |
| belleza | otro ⚠ | 2 | Abraham's Barbershop, Silvi Lashes | principal → belleza; «otro» no se permite como secundaria → `clasificacion_cambios` |
| belleza | servicio ⚠ | 1 | elitoBarber | principal → belleza; «servicio» → `clasificacion_cambios` |
| cafeteria | bar ⚠ | 1 | Bar sotolongo | **PREGUNTA P4** (el nombre dice bar) |
| cafeteria | cafeteria | 7 | AlbumKafé, Backer coffe, D'Luxe, El Portal D' Ani, Paladar La Rosa, Rápidito Alameda ☕️🛒, ROLLS & ROLLS | — (ver P8) |
| comida_domicilio | cafeteria ⚠ | 2 | PQTT? Pizzería, The Twins | **PREGUNTA P1** |
| comida_domicilio | comida-a-domicilio | 1 | Yoyi Sabor | — |
| mipyme | tienda | 1 | Ventas Garzón | — |
| *(sin tipo)* | discoteca ⚠ | 1 | Algo nuevo | **PREGUNTA P3** |
| otro | comida-a-domicilio | 1 | Cariñitos de Luna | **PREGUNTA P5** |
| otro | servicio | 1 | Kynari Dev | **PREGUNTA P5** |
| restaurante | cafeteria ⚠ | 1 | Café Catedral | **PREGUNTA P6** (el mockup lo usa como cafetería) |
| restaurante | comida-a-domicilio ⚠ | 1 | Restaurante santorini | principal → restaurante, secundaria → comida_domicilio (permitida) |
| restaurante | restaurante | 1 | Negocio | — |
| ropa | otro ⚠ | 1 | Beleza do Cabelo | **PREGUNTA P7** (el nombre dice belleza) |
| servicio_tecnico | servicio | 1 | MEDETEL ELECTRÓNICA | — |

Sin tipo: **Algo nuevo**. Tipo «otro»: **Cariñitos de Luna**, **Kynari Dev**. Categoría «Otro»: **Abraham's Barbershop**, **Silvi Lashes**, **Beleza do Cabelo**.

---

## 3. La ficha actual

**Entrada:** `/[provincia]/[segmento]` o `/place/[id]` → `FichaPagina` (`components/place/ficha-pagina.tsx:126`, servidor: migas y JSON-LD) → `PlaceView` → `FichaView` (`components/place/ficha/ficha-view.tsx:1241`, **cliente**). `FichaView` envuelve en `PedidoProvider` solo si el negocio recibe pedidos.

| Pieza | De dónde sale | Archivo |
|---|---|---|
| Portada 210 px + «1 / N fotos» | `place.slides` (fotos de `place_images`) o color de marca | `portada-marca.tsx`, `ficha-view.tsx:594` |
| Botones sobre la portada | Volver, **ThemeToggle**, Compartir, Más | `ficha-view.tsx:603-633` (el selector de tema no está en el prompt) |
| Logo, nombre, «categoría · barrio» | `logoUrl` o `monograma`, `category`, `barrio` | `cabecera-ficha.tsx` |
| Estado y horario | `horario` (jsonb) o `schedule` (texto) + `status` | `estado-apertura.tsx` (ya tiene pruebas) |
| Estado de cocina (ámbar) | `estadoCocina(entrega, horario)` | `ficha-view.tsx:338`, `:647` |
| Intro con «Ver más» | `shortDescription` o `description` cortada a 96 caracteres | `ficha-view.tsx:466-470` |
| Tres botones | principal (cita, menú/pedir, reserva o cómo llegar) · WhatsApp, llamar o guardar · Más | `ficha-view.tsx:500-562` |
| Pestañas | Todo · {Menú/Productos/Servicios} · Fotos · Reseñas · Información. **En `useState`, no en la URL.** | `ficha-view.tsx:209`, `:456` |
| Todo | ofertas flash → Resumen (dirección, presupuesto, reparto, pagos, energía, chips) → `DelMenu` → mosaico 3×2 → reseñas | `:729-883` |
| Menú o catálogo | `Catalogo` (4 vistas por familia), agotados, existencias, especial del día, selector de moneda | `catalogo.tsx` |
| Fotos | `Galeria` con dos álbumes: `local` y `trabajos` | `galeria.tsx` |
| Reseñas | `ResenasResumen` (API de reseñas), destacada | `resenas-resumen.tsx` |
| Información | ubicación (botón, **sin mapa real**), horario, `TarjetaClave` (domicilio, cómo comprar, cómo atiende, especial), tarjeta de sellos, contacto, redes, pagos y servicios | `:962-1141`, `tarjeta-clave.tsx` |
| Carrito y barra flotante | `PedidoProvider` con `pastilla`, el mismo de `/m/[slug]`. **Solo existe con pedidos.** | `ficha-view.tsx:1263` |
| Reserva o cita | `ReservaWhatsApp` | `components/place/reserva-whatsapp.tsx` |
| Seguidores | `SeguidorBoton` en la hoja «Más» | `seguidor-boton.tsx` |

**Funciones de plan que consulta** (resueltas en el servidor, en `toUserPlace`, `mappers.ts:139`): `whatsapp_pedido` → `pedidosHabilitado`, `reservas_whatsapp` → `reservaHabilitada`, `seguidores` → `enlaceSeguidores` / `avisosHabilitados`, y el sello verificado por `tieneServicioContratado`. La tarjeta de sellos llega por `configPedidoDe` (`ficha-pagina.tsx:133`). **Cumple «permisos en el servidor».**

**Cómo decide hoy por tipo:** `familiaDe(tipo)` → servicios (cita y reserva), título del catálogo (`config/ficha.ts:191`) y vista del catálogo (`catalogo.tsx:134`). Sin tipo, decide por `modulosActivos`.

---

## 4. Datos por negocio que necesitan las plantillas

| Dato | Estado | Dónde | Uso real (de 26) |
|---|---|---|---|
| Zonas y costo de domicilio | existe y se usa | `places.entrega.costo` (`modo: zonas` …) | 6 con `entrega`, 1 con zonas, 3 con `domicilio: true` |
| Tiempo de entrega | existe y se usa | `entrega.tiempo {min,max}` | 6 |
| Pedido mínimo | existe sin usar | `entrega.pedidoMinimo` | **0** |
| Métodos de pago | existe y se usa | `places.payment_methods` (CUP, transfer, USD, EUR, MLC, card) | 23. `currencies` está vacía en todos. |
| Planta (energía) | existe y se usa | `places.energia_respaldo` | 4 |
| Especial del día | existe sin usar | `places.especial_dia` | **0** |
| Servicios con duración | existe sin usar | `productos.duracion_min` | **0** de 171 productos |
| Existencias | existe sin usar | `productos.stock` + `places.existencias_modo` | **0**. El umbral «quedan pocos» **no existe**. |
| Fotos por álbum | existe (2 álbumes) | `place_images.seccion` (`local`, `trabajos`) + `is_cover` | 12 con portada, 9 con fotos del local, **1 foto de trabajos** |
| Reseñas | existe y se usa | `reviews` | **1 reseña en total** |
| Seguidores | existe y se usa | `seguidores` (Telegram) | 3 activos |
| Tarjeta de sellos | existe y se usa | `places.fidelidad` | 3 activas |
| Cómo comprar / cómo atiende | existe y se usa | `como_comprar` / `como_atiende` | 2 / 2 |
| Atributos del local | existe y se usa | `places.atributos` | 12 |
| Reservas | existe y se usa | `acepta_reservas`, `tipo_reserva` | 2 (ambas de mesa) |
| Horario estructurado | existe, poco uso | `places.horario` | 3; el resto usa `schedule` (texto) |
| Color de marca / logo | existe y se usa | `color_marca` / `logo_url` | 7 / 13 |
| Precios orientativos («desde») | existe | `productos.tipo_precio = desde/consultar` | sirve como fuente de `PreciosOrientativos` |
| Etiquetas | existe sin usar | `places.tags` | **0** |
| Entrada, vestimenta, edad mínima | **no existe** | — | — |
| Días que abre | se deriva | de `horario` | — |
| Qué repara (equipos) | **no existe** | — | — |
| Revisión, garantía (detalle) | **no existe** (solo el atributo `garantia`, sin valor) | — | — |
| «Responde en …» | **no existe** | — | — |
| Pares antes y después | **no existe** | (`place_images` no tiene pares) | — |
| Tallas y colores | **no existe** | — | — |
| Subida de fotos por visitantes | **no existe** | todas las rutas de subida piden dueño o admin | → el botón «Añadir una foto» de Pedir presupuesto **no se pinta** (3.4) |

---

## 5. Telemetría

Hay tres sistemas, y ninguno es el que muestra «Diagnóstico» del admin:

| Sistema | Tabla | Qué registra hoy desde la ficha | Reutilizable para la fase 7 |
|---|---|---|---|
| **Eventos por negocio** (`lib/eventos.ts:10`, `eventos-client.ts`) | `eventos_diarios` (negocio, fecha, `tipo`, `dimension`, `conteo`, `unicos`) | `vista_perfil`, `vista_menu`, `click_whatsapp`, `click_llamar`, `click_como_llegar`, `click_reserva`, `click_seguidor`, `producto_visto` | **Sí.** La `dimension` puede llevar el arquetipo; hay que ampliar `TIPOS_EVENTO`. Lo usan las estadísticas del dueño. |
| Analítica interna (`lib/analytics/*`) | `analytics_events` (+ `analytics_daily`) | `business_viewed`, `place_saved`, `business_whatsapp_clicked`, `business_website_clicked`, `business_social_clicked` | Sí, con `metadata`. Es la del panel Analytics del admin. |
| Métricas del lugar (`lib/place-metrics.ts`) | `place_metrics` (views, saves, shares, routes…) | `view`, `save` | Contadores sin dimensión. |
| Diagnóstico del admin (`/admin/diagnostico`) | `diagnosticos` | dispositivos, WebGL, service worker y errores | **No** mide la ficha. |

Conteos reales: `producto_visto` 3530, `vista_menu` 860, `vista_perfil` 718, `click_como_llegar` 19, `click_whatsapp` 18, `click_llamar` 3, `click_seguidor` 2.

**Conclusión:** sí hay telemetría reutilizable (`eventos_diarios` + `analytics_events`), así que la PREGUNTA de la fase 7 no hace falta. El prompt dice «la que usa el Diagnóstico», pero esa no sirve. Propuesta: medir con `eventos_diarios` y `dimension = arquetipo`.

---

## 6. Rutas y SEO

| Ruta | Archivo | Notas |
|---|---|---|
| Ficha `/{provincia}/{slug}` | `app/[provincia]/[segmento]/page.tsx` | El mismo segmento sirve para la categoría por provincia; **la categoría gana** |
| Ficha antigua `/place/[id]` | `app/(main)/place/[id]/page.tsx` + 301 en `src/proxy.ts` | — |
| Carta `/m/[slug]` | `app/m/[slug]/page.tsx` | — |
| Categoría nacional `/lugares/{cat}` | `app/lugares/[categoria]/page.tsx` | `revalidate = 3600`, 404 sin fichas, título «X en Cuba · abiertos ahora» |
| Categoría × ciudad `/lugares/{cat}/{ciudad}` | `app/lugares/[categoria]/[ciudad]/page.tsx` | — |
| Categoría × provincia `/{provincia}/{cat}` | `app/[provincia]/[segmento]/page.tsx` | `revalidate = 900` |
| `generateMetadata` de la ficha | `metadataDeFicha` (`ficha-pagina.tsx:82`) + `describirFicha` (`lib/ficha-meta.ts`) | — |
| JSON-LD de la ficha | `placeJsonLd` (`lib/structured-data.ts:425`): `@type` por **etiqueta** de categoría, `openingHoursSpecification` si hay `horario`, `priceRange` de `priceLabel`, `aggregateRating` con reseñas suficientes, `hasMenu` | `servesCuisine` **no existe** |
| JSON-LD `ItemList` | `itemListJsonLd` (`structured-data.ts:142`) | ya existe |
| Sitemap | `app/sitemap.ts` | fichas, categorías, ciudades, parejas con fichas, más los 16 rubros de /servicios |
| Redirecciones | `next.config.*:157` (`/lugares/provincia/*` → raíz) y `/place/<id>` en el proxy | **No hay** redirección de `mercado` ni de `discoteca` |

---

## 7. Servicios

`/servicios` agrupa por **16 rubros propios** (`content/servicios-categorias.ts:78`: cualquier-negocio, alimentos, cafeteria, restaurante, comida-a-domicilio, dulceria, bar, barberia, hostal, servicios-tecnicos, taller, ropa, ferreteria, gimnasio, transporte, fotografia). Cada uno referencia funciones de `FUNCIONES` y tiene un pack de fábrica en `PACKS_CATEGORIA_BASE` (`plans.ts:791`) con la **misma clave**. **No tiene ninguna relación** con `tipo_negocio` ni con `categories`.

Comprobado en la base: `catalogo_planes.datos` **no guarda** packs por rubro (sus claves son `packs`, `gratis`, `modulos`, `funciones` …) y `suscripciones.plan` solo vale `gratis`, `esencial` o `pro`. Cambiar los rubros **no rompe ninguna suscripción**. Sí rompe URLs indexadas (`/servicios/{rubro}`, `?tipo=`), el sitemap y las pruebas `plans.test.ts` y `servicios-catalogo.test.ts`.

---

## 8. Riesgos al cambiar claves

| Riesgo | Detalle | Mitigación |
|---|---|---|
| Comparación por etiqueta | Más de 20 sitios (sección 1.3) comparan `place.category` con el `name` de la categoría. Renombrar desde el admin hoy **ya** rompe filtros, iconos y JSON-LD. | Fase 2: `UserPlace` lleva `categoria` (clave) y `categoriaSecundaria`; la etiqueta solo se pinta. |
| Slug editable | `PATCH /api/categories/[slug]` permite cambiar el slug | Bloquearlo en fase 1 (el prompt exige claves fijas). |
| `?categoria=discoteca` en enlaces guardados del home | `home/page.tsx:698` | alias en cliente `discoteca` → `vida-nocturna`, `mercado` → `tienda` |
| URLs SEO `/lugares/discoteca`, `/{prov}/discoteca`, `/lugares/mercado` | Discoteca tiene 2 negocios pero 0 visibles, así que hoy no se indexa. Mercado tiene 0. | 301 en `next.config` / proxy (barato). |
| Fichas cuyo slug choca con una categoría | `fichaPath` cae a `/place/<id>` | Al añadir `vida-nocturna`, comprobar que ningún negocio tenga ese slug (hoy ninguno). |
| Estadísticas históricas | `analytics_*` y `place_metrics` guardan `category_id`; `ranking_mensual` guarda el **slug** | Mover el negocio de categoría cambia las series → mapear con `clasificacion_cambios`. Renombrar el slug de `discoteca` rompe el JOIN del ranking (`ranking-server.ts:231`) → mapear el slug viejo. |
| Service worker | `public/sw.js:98` `CACHE_VERSION = "lv-v12"`, que cachea API y páginas | Subir a `lv-v13`. |
| IndexedDB | `lib/offline/db.ts:16` `DB_VERSION = 3`; los snapshots guardan la etiqueta de la categoría | Subir la versión o invalidar snapshots al cargar. |
| Caché de servidor | `listCategories` cacheado («Doce filas…», `queries.ts:645`), catálogo con caché de 5 min, páginas con `revalidate` | `revalidateTag` / `revalidatePath` tras migrar. |
| Embeddings | El texto embebido lleva el nombre de la categoría | Reindexar los negocios que cambien. |
| Bot de Telegram | No lee la clasificación del negocio | Sin riesgo. |
| /servicios | URLs `/servicios/{rubro}` indexadas | 301 de los rubros viejos a la clave de tipo nueva. |

---

## 9. Plan: confirmaciones y correcciones antes de tocar código

1. **Tipos: se reduce el archivo existente, no se crea uno nuevo.** `src/lib/ficha/tipos.ts` ya es «la» configuración, así que lo convierto en la de la tabla 1.1 (10 tipos, arquetipo, categoría principal, secundarias permitidas, schema.org, textos…). Si prefieres la ruta `src/lib/negocio/tipos.ts` del prompt, lo muevo y dejo un re-export. Los 7 tipos sin uso (dulceria, hospedaje, taller, ferreteria, clases, transporte, eventos) desaparecen: **0 filas** los usan. Las «familias» se sustituyen por `arquetipoDe(tipo)`.
2. **Claves de categoría con guion, como ya están.** En la base las claves son slugs con guion (`comida-a-domicilio`) y salen en URLs. Propongo:
   - `comida-a-domicilio` **se queda** (no rompe URLs y no necesita 301);
   - `discoteca` → `vida-nocturna` (con 301);
   - `mercado` se borra (0 negocios) con 301 a `tienda`.
   - El resto coincide con el prompt. Resultado: 13 categorías.
3. **`categories.visible`** es una columna nueva (por defecto `true`) y hay que arreglar el `sort_order` duplicado. «Sin negocios visibles → no sale» se calcula (los chips ya lo hacen); `visible = false` es el interruptor del admin.
4. **Etiquetas en `places.tags`** (existe y está vacía): no hace falta columna nueva. La lista curada va en una tabla pequeña editable desde el admin (fase 6) o, de momento, en configuración. `ai_tags` se queda como está.
5. **Módulos.** `modulos_activos` deja de decidir la plantilla (manda el tipo). Solo sigue vivo `domicilio` como interruptor del «bloque de pedido» en Comer en el local (4.2), y ni eso si `aDomicilio` (de `entrega.domicilio`) basta. La columna no se borra (migración reversible y datos que no se pierden).
6. **Atributos que duplican capacidades** (`a_domicilio`, `con_cita`, `recoger_en_tienda`, `para_llevar`, `garantia`, `apartar_whatsapp`): las capacidades se derivan de `entrega`, `como_atiende`, `como_comprar`, `energia_respaldo` y `payment_methods`, no de atributos. Propongo que esos atributos dejen de ofrecerse y de pintarse donde haya capacidad derivada, **sin borrar** el dato.
7. **Datos que no existen y piden las plantillas** (sección 4): entrada, vestimenta, edad mínima, qué repara, revisión, garantía, «responde en», pares antes y después y umbral de «quedan pocos». Van en un `jsonb` por arquetipo (`places.datos_tipo`) en vez de diez columnas. Sus bloques no se pintan hasta que haya dato (regla del prompt).
8. **Telemetría:** `eventos_diarios` con `dimension = arquetipo` (sección 5). No hace falta la PREGUNTA de la fase 7.
9. **Barra flotante:** hoy solo existe con pedidos (`PedidoProvider` con `pastilla`). Habrá que generalizarla para que los 7 arquetipos tengan su barra, manteniendo el carrito actual intacto para 4.1.
10. **Pestaña en la URL:** hoy vive en `useState`. Paso a `?pestana=` con `useSearchParams` y `router.replace` (sin dependencias).
11. **Subida de foto en «Pedir presupuesto»:** no existe subida para visitantes, así que **no se pinta** el botón (lo dice el propio prompt).
12. **Selector de tema en la portada:** la ficha actual tiene un ThemeToggle que el prompt no lista. Lo dejo fuera de la portada salvo que digas lo contrario.
13. **Cuarta lista de rubros** (`CATEGORIAS_DIAGNOSTICO` del recomendador de la landing): la alineo a los 9 tipos en la fase 2, igual que /servicios.
14. **Subtítulo del mockup y del prompt:** el mockup de Cita pone «Barbería · …» y el de Presupuesto «Reparaciones · …», pero el prompt dice «Categoría principal · barrio» (sería «Belleza», «Servicio»). Sigo el prompt; si quieres el texto del mockup, sale de la etiqueta.

---

## 10. PREGUNTAS (bloquean la migración real, no el modo de prueba)

| # | Negocio(s) | Situación | Recomendación |
|---|---|---|---|
| P1 | **PQTT? Pizzería**, **The Twins** | tipo `comida_domicilio`, categoría Cafetería | principal Comida a domicilio y secundaria vacía (no son cafeterías); etiqueta `pizza` para PQTT? |
| P2 | **Negocio Mauricio** | tipo `bar`, categoría Vida nocturna; inactivo | ¿discoteca de verdad? Si sí → tipo `vida_nocturna`. Si es un bar → `bar` + secundaria Vida nocturna. |
| P3 | **Algo nuevo** | sin tipo, categoría Vida nocturna; inactivo y nombre de prueba | ¿negocio real o prueba? Si es real → `vida_nocturna`. Si es prueba → `otro` y dejarlo inactivo. |
| P4 | **Bar sotolongo** | tipo `cafeteria`, categoría Bar | tipo `bar` (el nombre lo dice); secundaria Cafetería no está permitida para bar → se registra. |
| P5 | **Cariñitos de Luna** (otro / Comida a domicilio), **Kynari Dev** (otro / Servicio) | tipo «otro» | Cariñitos → `comida_domicilio` (si vende dulces o comida por encargo, etiqueta `dulces`). Kynari Dev → se queda `otro` / Servicio (es la agencia). |
| P6 | **Café Catedral** | tipo `restaurante`, categoría Cafetería | tipo `cafeteria` (el mockup lo usa así). |
| P7 | **Beleza do Cabelo** | tipo `ropa`, categoría Otro | tipo `belleza` (el nombre es «belleza del cabello»). |
| P8 | **Paladar La Rosa**, **Rápidito Alameda ☕️🛒** | cafetería, sin contradicción formal | ¿«Paladar» es `restaurante`? ¿Rápidito es cafetería o `mipyme`? Si no respondes, se quedan como están. |
| P9 | Plan general | puntos 1 a 14 de la sección 9 | sobre todo el 2 (claves con guion) y el 7 (`datos_tipo` en jsonb) |
| P10 | Fase 5.3 | ¿bloquear la publicación sin las fotos imprescindibles? | Solo avisar (lo que dice el prompt hasta que respondas). |

No hay especialidades metidas como categoría en la base: no existe «Pizzerías».

**Respuestas (2026-12-11):** P1 y P4–P7, sí a la recomendación. P2 y P3: Negocio Mauricio y Algo nuevo son **de prueba** → tipo `otro`, categoría Otro, siguen inactivos. P8 sin respuesta: Paladar La Rosa y Rápidito Alameda se quedan en cafetería. P10 sin respuesta: solo se avisa. La etiqueta `pizza` de PQTT? se pone al aplicar (va en `places.tags`, fuera de `planearMigracion`). Las decisiones están en `DECISIONES` de `scripts/migrar-clasificacion.ts`.

Correcciones automáticas sin duda (se aplicarán en la migración real, y antes se imprimen en el modo de prueba):
- Abraham's Barbershop, Silvi Lashes: principal → Belleza; «Otro» se registra en `clasificacion_cambios`.
- elitoBarber: principal → Belleza; «Servicio» se registra.
- Restaurante santorini: principal → Restaurante, secundaria → Comida a domicilio.

---

## Fase 1: hecho en la sesión 1

P9 aprobado el 2026-12-10 (claves con guion, `datos_tipo` en jsonb, resto del plan de la sección 9).

| Archivo | Qué |
|---|---|
| `src/lib/ficha/tipos.ts` | **Única fuente**: 13 `CATEGORIAS` (claves = slugs, en orden inicial del admin), `CATEGORIAS_FUSIONADAS` + `categoriaVigente`, 7 `ARQUETIPOS` con su `RECETAS` (pestañas, bloques de «Todo», acción principal y secundaria, nombre del catálogo), 10 `TIPOS` (nombre, línea de ejemplo para «¿Cómo vendes?», icono, arquetipo, principal, secundarias, schema.org) y `arquetipoDe`. `familiaDe` queda como puente hasta la fase 3. Se borran los 7 tipos sin uso y `TIPO_NEGOCIO_CORTO`/`_ICONO` (nadie los leía). |
| `src/lib/ficha/clasificacion.ts` | `validarClasificacion`, `secundariaPermitida`, `normalizarEtiquetas` (5 como mucho) + `ETIQUETAS_BASE`, `schemaDe` (belleza afina por etiqueta), `capacidadesDe`, `categoriasVisibles` y `planearMigracion` (pura e idempotente). |
| `scripts/migrar-clasificacion.ts` | Modo de prueba. Lee con `SELECT`, aplica `planearMigracion` y las decisiones pendientes, e imprime. |
| `src/lib/ficha/clasificacion.test.ts`, `tipos.test.ts` | 19 pruebas: validación de principal y secundaria, capacidades, `arquetipoDe`, categorías visibles, claves fusionadas, migración con los casos reales e idempotencia. |

### Decisiones tomadas por mí

- **El esquema y la migración no se tocan en esta sesión.** `places.ts` y el diario de migraciones tienen cambios sin commitear de Estados fase 2 (su `0080`). Generar ahora mezclaría las dos migraciones. Columnas nuevas (`categories.visible`, `places.categoria_secundaria`, `places.datos_tipo`) y tabla `clasificacion_cambios` → sesión 2, generadas con `db:generate` sobre el `0080` ya commiteado, más un `down` en SQL. `etiquetas` usa `places.tags` (ya existe).
- `discoteca` → `vida-nocturna` se hace **renombrando el slug de la misma fila**: el `id` no cambia, así que las FK, `analytics_*` y `place_metrics` siguen cuadrando. Solo `ranking_mensual.categoria` (guarda el slug) necesita el alias, que ya da `categoriaVigente`.
- `mercado` se borra (0 negocios); el `down` lo recrea con el mismo `id`.
- `tienePlanta` = `planta` o `ambas`. Un inversor no cuenta como planta (`src/lib/energia.ts` ya hace esa distinción).
- schema.org no tiene `BarberShop`: barbería y peluquería → `HairSalon`, uñas → `NailSalon`, el resto de belleza → `BeautySalon`.
- `recogerEnTienda` se añade a las capacidades: lo usa `ComoComprar` (4.3) y sale de `como_comprar.recoger` o `entrega.recogida`.
- Los «campos del panel» y el «pack de servicios» por tipo de la tabla 1.1 se declaran en sus fases (5 y 2). El pack se indexará por la clave del tipo, así que no hace falta otro campo.

### Salida del script en modo de prueba, con las respuestas (2026-12-11)

```
## Negocios: 26 leídos, 12 con cambios, 0 pendientes

| Negocio | Antes (tipo / principal / secundaria) | Después | Motivo |
|---|---|---|---|
| Abraham's Barbershop | belleza / otro / — | belleza / belleza / — | la principal de «belleza» es «belleza»; «otro» no se permite como secundaria: se descarta |
| Algo nuevo | — / discoteca / — | otro / otro / — | «discoteca» se unió a «vida-nocturna»; decidido a mano |
| Bar sotolongo | cafeteria / bar / — | bar / bar / — | decidido a mano |
| Beleza do Cabelo | ropa / otro / — | belleza / belleza / — | decidido a mano |
| Café Catedral | restaurante / cafeteria / — | cafeteria / cafeteria / — | decidido a mano |
| Cariñitos de Luna | otro / comida-a-domicilio / — | comida_domicilio / comida-a-domicilio / — | decidido a mano |
| elitoBarber | belleza / servicio / — | belleza / belleza / — | la principal de «belleza» es «belleza»; «servicio» no se permite como secundaria: se descarta |
| Negocio Mauricio | bar / discoteca / — | otro / otro / — | «discoteca» se unió a «vida-nocturna»; decidido a mano |
| PQTT? Pizzería | comida_domicilio / cafeteria / — | comida_domicilio / comida-a-domicilio / — | decidido a mano |
| Restaurante santorini | restaurante / comida-a-domicilio / — | restaurante / restaurante / comida-a-domicilio | la principal de «restaurante» es «restaurante»; «comida-a-domicilio» pasa a secundaria |
| Silvi Lashes | belleza / otro / — | belleza / belleza / — | la principal de «belleza» es «belleza»; «otro» no se permite como secundaria: se descarta |
| The Twins | comida_domicilio / cafeteria / — | comida_domicilio / comida-a-domicilio / — | decidido a mano |
```

Con esto, la categoría Vida nocturna se queda sin negocios y no saldrá en chips ni en páginas hasta que entre una discoteca real.

### Salida anterior, antes de las respuestas (2026-12-11)

```
## Categorías
- discoteca → se renombra a «vida-nocturna» (mismo id; 2 negocios siguen apuntando a ella)
- mercado → se une a «tienda»: 0 negocios se mueven y la fila se borra (el down la recrea)
- orden nuevo (sort_order, hoy hay repetidos): comida-a-domicilio=1, cafeteria=2, restaurante=3, bar=4, vida-nocturna=5, belleza=6, tienda=7, servicio=8, hospedaje=9, cultura=10, naturaleza=11, playa=12, otro=13
- todas nacen `visible = true`; la ficha y los chips esconden solas las que no tienen negocios

## Negocios: 26 leídos, 6 con cambios, 9 pendientes

| Negocio | Antes (tipo / principal / secundaria) | Después | Motivo |
|---|---|---|---|
| Abraham's Barbershop | belleza / otro / — | belleza / belleza / — | la principal de «belleza» es «belleza»; «otro» no se permite como secundaria: se descarta |
| Algo nuevo | — / discoteca / — | — / vida-nocturna / — | «discoteca» se unió a «vida-nocturna» |
| elitoBarber | belleza / servicio / — | belleza / belleza / — | la principal de «belleza» es «belleza»; «servicio» no se permite como secundaria: se descarta |
| Negocio Mauricio | bar / discoteca / — | bar / vida-nocturna / — | «discoteca» se unió a «vida-nocturna» |
| Restaurante santorini | restaurante / comida-a-domicilio / — | restaurante / restaurante / comida-a-domicilio | la principal de «restaurante» es «restaurante»; «comida-a-domicilio» pasa a secundaria |
| Silvi Lashes | belleza / otro / — | belleza / belleza / — | la principal de «belleza» es «belleza»; «otro» no se permite como secundaria: se descarta |

## Pendientes (no se tocan hasta que haya respuesta)
- Algo nuevo: P3 · sin tipo: ¿real o prueba?
- Bar sotolongo: P4 · ¿tipo bar?
- Beleza do Cabelo: P7 · ¿tipo belleza?
- Café Catedral: P6 · ¿tipo cafetería?
- Cariñitos de Luna: P5 · tipo «otro»: ¿comida a domicilio?
- Kynari Dev: P5 · tipo «otro»: ¿se queda?
- Negocio Mauricio: P2 · ¿bar o vida nocturna?
- PQTT? Pizzería: P1 · ¿qué tipo y categoría? (PQTT? Pizzería)
- The Twins: P1 · ¿qué tipo y categoría? (The Twins)
```

Las «descartadas» (Otro, Servicio) quedan guardadas en `clasificacion_cambios` al aplicar, para poder deshacer.

### Verificación

- `npm run typecheck`: un único error, en `src/lib/estados/marca.test.ts:87`, del frente de Estados fase 2 (sin commitear). Mis archivos compilan.
- `npm test`: 830 pruebas, 823 pasan. Las 7 que fallan están en `productos.test.ts`, `servicios-catalogo.test.ts` y `catalogo-reglas.test.ts`; vienen de `estados_whatsapp` y de los campos nuevos de productos del mismo frente, y ninguna importa la clasificación. Las 19 nuevas pasan.

## Pendiente para la sesión 2

1. Que Estados fase 2 commitee su `0080`. Después: esquema + `db:generate` + `down`, y `--aplicar` en el script (escribe `clasificacion_cambios` en una transacción).
2. ~~Respuestas a P1–P8~~ Hecho: están en `DECISIONES`. Falta poner la etiqueta `pizza` a PQTT? al aplicar.
3. Invalidar cachés: `CACHE_VERSION` del service worker a `lv-v13`, `DB_VERSION` de IndexedDB, `revalidatePath` de categorías y reindexar embeddings de los negocios cambiados.
4. Fases 2 y 3.

## Sesión 2: migración real y fase 2

### Migración aplicada (2026-12-11)

- `0081_clasificacion` ya estaba aplicada en la base (el hash coincidía en `drizzle.__drizzle_migrations`); solo se ejecutó `scripts/migrar-clasificacion.ts --aplicar`.
- Resultado: bar 1, belleza 6, cafetería 8, comida a domicilio 4, mipyme/tienda 1, otro/otro 2, otro/servicio 1, restaurante 2 (uno con secundaria «Comida a domicilio»), servicio técnico 1. `sort_order` de 1 a 13. 12 filas en `clasificacion_cambios`. PQTT? lleva la etiqueta `pizza`.
- `discoteca` se renombró a `vida-nocturna` (mismo id); `mercado` se fundió en `tienda` y se borró. El `down` de `migrations-down/0081` lo deshace todo.

### Fase 2: quién lee la clasificación ahora

| Sitio | Antes | Ahora |
|---|---|---|
| Chips del home y filtros | etiqueta de la categoría | clave, con `enCategoria` (principal, secundaria, y cafeterías/restaurantes que reparten en «Comida a domicilio»); sin chips vacíos ni ocultos (`categoriasVisibles`) |
| Listado del servidor (`listarLugares`) | slug exacto | slug, secundaria o tipo que reparte; luego `enCategoria` |
| Búsqueda local y con IA | nombre, descripción, etiquetas de IA | además tipo, categorías, especialidades y capacidades (`textoDeClasificacion`); el servidor pasa `ofrece` a la IA |
| Páginas SEO `/lugares/[categoria]`, `/lugares/[categoria]/[ciudad]`, `/[provincia]/[segmento]` | cualquier slug | solo visibles (`categoriaPublica`); título en plural («Cafeterías en Holguín»), sin «· abiertos ahora» |
| Redirecciones | — | 301 de `discoteca` y `mercado` en las tres rutas, generadas de `CATEGORIAS_FUSIONADAS` en `next.config.ts` |
| Sitemap | por etiqueta | por clave, solo visibles; un negocio entra en el hub de cada categoría donde sale |
| JSON-LD de la ficha | tabla por etiqueta | `schemaDe(tipo, etiquetas)`; «otro» cae a su categoría; `servesCuisine` con las especialidades en los tipos de comida |
| `/servicios` | 16 rubros propios | 9 grupos por tipo, en el orden del prompt, más «Cualquier negocio»; «¿No ves tu negocio? Cuéntanos» abre el diagnóstico |
| Alta del dueño | categoría por etiqueta | «¿Cómo vendes?» primero; la categoría la fija el tipo (solo «Otro» la elige) |
| `POST /api/places`, `PATCH /api/places/[id]`, lote del admin | tipo y categoría sueltos | `resolverClasificacion` en el servidor; cada cambio queda en `clasificacion_cambios` |
| Ranking mensual | slug guardado | se lee con `categoriaVigente`: los meses con `discoteca` o `mercado` salen en su categoría de hoy |
| Sospechosos de tipo (admin) | reglas con «Mercado» | «Mercado» fundido en «Tienda»; barberías y uñas sugieren «Belleza» |
| Admin de categorías | — | la clave de las 13 del código no se cambia ni se borran (se ocultan con `visible`); el conteo usa `enCategoria` |

### Decisiones tomadas por mí en la fase 2

- **/servicios, slugs nuevos:** `tienda` (antes `alimentos`), `belleza` (`barberia`), `reparaciones` (`servicios-tecnicos` y `taller`), `vida-nocturna` (nuevo, con el pack del bar). Dulcería va a comida a domicilio, ferretería a tienda; hostal, gimnasio, transporte y fotografía a la general. Todo con 301 (`SLUG_ANTERIOR`). Lo que venía de esos rubros queda en «lo que viene» de la general, solo en `/admin/servicios`, sin precio.
- **Packs guardados en `catalogo_planes`:** si el admin había editado el pack de `alimentos`, `barberia`… se lee para su grupo nuevo; las ofertas que aplicaban a esos packs también. Lo que cayó en la general no hereda nada: la general es otro pack.
- **Diagnóstico del landing:** lista los mismos 9 grupos más «Otro tipo de negocio». Las solicitudes viejas guardan su slug de entonces.
- **Alta con un cliente viejo** (PWA sin actualizar): si no manda tipo, entra como antes, por etiqueta y sin tipo; el admin lo asigna antes de aprobar (eso ya era obligatorio).
- **Secundaria al cambiar de tipo:** se conserva si el tipo nuevo la admite y se suelta si no, sin error.
- **Alta: secundaria y especialidades** se aceptan en el servidor, pero el formulario aún no las pide: llegan con el panel (fase 5).
- **El formulario del admin** sigue enseñando su selector de categoría; con tipo, el servidor manda la del tipo. Se rehace en la fase 6.
- **Embeddings:** no se reindexaron. Ya llevaban las `tags` (las especialidades); el tipo y la capacidad llegan a la IA por `ofrece`.
- **Cachés:** `CACHE_VERSION` a `lv-v13`; IndexedDB a la versión 4, que vacía `snapshots`, `negocios` y `sync` (traían claves viejas).
- Se borró `CATEGORIES` de `src/lib/constants.ts`: nadie lo importaba y llevaba `discoteca` y `mercado`.

### Verificación

- `npm run typecheck`: limpio.
- `npm test`: 843 pruebas, 837 pasan. Las 6 que fallan son de Estados (`estados_whatsapp` y `estados_ilimitados` entraron en `4bb8529` sin categoría de servicios ni precio de plan actualizado); ya fallaban antes de esta fase. Nuevas: chips sin vacías, secundaria en dos chips, servicios por tipo, alias de packs guardados, redirecciones.

## Sesión 3 (primera parte): fase 3, la estructura común

Una estructura, una biblioteca de bloques y una receta por arquetipo. La ficha ya no decide por familia qué enseña: lee `RECETAS[arquetipoDe(tipo)]`.

### Qué hay ahora

| Pieza | Dónde | Qué hace |
|---|---|---|
| Pestañas | `pestanasDe`, `pestanaDeUrl` (`src/lib/ficha/estructura.ts`) | las de la receta que tienen contenido; la activa en `?pestana=` |
| Botones | `descBoton` en `ficha-view.tsx` | principal y secundaria de la receta; si una no funciona (sin catálogo, sin canal, sin ubicación) entra la siguiente que sí |
| Barra flotante | `barraDe` (`estructura.ts`) | 64 px, a 12 px de los lados y 14 px del fondo, `role="status"`, en los 7 arquetipos; sin acción que funcione no se pinta |
| «Más acciones» | `ficha-view.tsx` | Cómo llegar, Guardar, Avísame (texto por plantilla), WhatsApp, Llamar, Compartir: solo las que funcionan y no están ya arriba |
| Bloques | `src/lib/ficha/bloques.ts` (datos) y `src/components/place/ficha/bloques.tsx` (vista) | cada función devuelve `null` sin datos y el bloque no sale |
| Hojas | `src/components/place/ficha/hojas.tsx` | Reservar mesa y Pedir presupuesto; `Sheet` de Radix (dialog, foco atrapado, Escape) y además el atrás del sistema |
| Mensajes | `src/lib/ficha/whatsapp.ts` | reserva, apartar, cita, presupuesto y consulta, todos con «Lo vi en La Verde: [enlace]»; sin WhatsApp, teléfono; sin canal, no se pinta |
| Estado | `estado-apertura.tsx` | verde abierto, ámbar si abre más tarde hoy, gris cerrado (antes era rojo) |
| Avisos | `globals.css` | con la barra en pantalla, los toasts suben a 96 px |

### Decisiones tomadas por mí en la fase 3

- **Reservar mesa:** la ficha usa siempre la hoja nueva (personas, día y hora como preferencia). Con el módulo de reservas activo, la hoja manda al número de reservas, no deja pasar del aforo y, si hay cupo diario, toma la plaza en `/api/reservas` antes de abrir WhatsApp, como el formulario de la carta. **La plantilla de mensaje del dueño no se usa en la ficha** (pide nombre y hora exacta, que la hoja no pregunta); sigue en la carta `/m`. El formulario de fecha y hora exactas (`ReservaWhatsApp`) queda en Información para las reservas de tipo cita y apartado.
- **Pedir presupuesto sin foto:** no hay subida para visitantes, así que el botón «Añadir una foto» no se pinta.
- **Pedido con productos:** el resumen después de elegir es la pastilla de `PedidoProvider` que ya existía («Ver pedido · N productos»); mientras está, la barra nueva se esconde para no apilar dos. Mide 56 px, no 64: se iguala en la fase 4.
- **La cifra junto al estado:** solo «Responde en …» del servicio técnico. Los seguidores no tienen recuento público, así que no se pinta ninguna cifra inventada.
- **Pestaña en la URL:** se cambia con `history.replaceState`, no con el router, para no pedir nada al servidor. La página se sirve de caché sin `searchParams`: el HTML sale en «Todo» y al montar se abre la de la URL.
- **Atrás cierra las hojas:** se apila una entrada con la misma URL (el `pushState` de Next copia su estado, así que el router no recarga) y el aviso de carga no salta porque la URL no cambia.
- **Precios:** los bloques usan `formatPrecioItem` / `formatMenuPrice`, la utilidad que ya usan la carta y el pedido. Pinta `1,500.00 CUP`; quitar los decimales sobrantes cambia también los mensajes de pedido y sus pruebas, así que queda fuera de esta fase.
- **Resumen:** se conserva la tarjeta que ya había (dirección, presupuesto estimado, reparto, pagos, planta, servicios, redes), que es más que lo que pide la lista. Sin fila de horario: el estado ya está bajo el nombre.
- **Tira clave:** con menos de dos datos no sale; un dato solo en una tira de columnas parece un hueco.
- **ThemeToggle:** se queda en la portada, junto a Compartir y Más.
- **Equipos de «Qué reparamos»:** lista cerrada de 12 (`EQUIPOS`), con su nombre en singular para el mensaje («para una laptop»).

### Lo que queda para la fase 4 (resuelto abajo)

Ver «Sesión 3 (segunda parte)».

### Verificación

- `npm run typecheck`: limpio.
- `npm test`: 863 pruebas, 857 pasan; las 6 que fallan son las de Estados de la sesión 2. Nuevas: mensajes, canal, pestañas, pestaña de la URL, barra en los dos estados por arquetipo, sin canal no hay envío, días que abre y días para reservar, bloques sin datos.

## Sesión 3 (segunda parte): fase 4, las 7 plantillas

### Qué hay ahora

| Pieza | Dónde |
|---|---|
| Barra con selección: «N productos apartados → Enviar» (tienda) y «Corte + barba · 45 min / Hoy por la tarde → Pedir cita» | `estructura.ts` (`barraDe`), `ficha-view.tsx` (`enviar`) |
| Pastilla del carrito a 64 px, con el mismo formato de barra («N productos / total → Ver pedido») | `pedido-whatsapp.tsx` |
| «Novedades»: 4 (o 2) tarjetas con existencias y «Apartar» | `ficha-view.tsx`, `TarjetaCuadricula` |
| Servicios: 3 primeros en «Todo», todos en su pestaña; «Elegir», selección múltiple; «¿Qué día…?» y «¿A qué hora…?» | `FilaServicio`, `CuandoCita` |
| Existencias en la tienda: «Disponible» verde, «Quedan N» ámbar (≤ 3), sin dato no hay etiqueta | `etiquetaExistencias` |
| Buscador de tienda: sigue filtrando en el cliente; sin resultados: «No hay nada con ese nombre. Pregúntale a la tienda por WhatsApp.» | `catalogo.tsx` |
| Subtítulos: «Se pide en el local», «Se pide en la barra», «Elige tus servicios», «Puedes marcar varios…» y «¿No está tu caso? Pide presupuesto» al pie de Precios | `ficha-view.tsx` |
| Categoría secundaria en el subtítulo («Cafetería y bar · Barrio»), solo si aporta | `categoriaConSecundaria` |

### Decisiones tomadas por mí en la fase 4

- **Buscador en el cliente.** El catálogo público llega entero con la ficha (ya se pagó la descarga) y filtrar en el servidor añadiría una petición por tecla con datos móviles limitados.
- **«Lo último que entró» no se puede saber:** la carta no guarda fecha de alta. Van primero los productos con la chapita «Nuevo» y después los del final de la lista (donde el dueño añade). Si quieres fecha real hace falta una columna.
- **Umbral de «Quedan N»:** 3 por defecto; en la fase 5 el dueño lo cambia (`datosTipo.umbralPocas`, sin columna nueva). Corrijo lo que dije antes: no hacía falta migración.
- **Tallas y colores en ropa:** el producto no tiene esos datos; no se pintan.
- **Cita sin día y hora:** «Pedir cita» no envía; avisa («Elige el día y la hora más o menos») y lleva a Servicios. No mando una cita con un día inventado.
- **Sin canal no hay selección:** sin WhatsApp ni teléfono no se pintan «Apartar» ni «Elegir» (con teléfono, el botón dice «Llamar»).
- **Un solo conjunto de elegidos** (`elegidos`): una ficha es o tienda o cita, nunca las dos.
- **Precios (servicio técnico):** agrupa por la categoría que puso el dueño, como el resto de catálogos; no hay «tipo de equipo» como campo del producto.
- **Pastilla del carrito:** se rehízo con el formato de la barra; solo la usa la ficha (`pastilla`), no `/m`.

### Respaldos: función → con ella / sin ella

| Función (según `funcionesDe`) | Con ella | Sin ella |
|---|---|---|
| Pedidos con carrito | Pedir abre el Menú; «+» en la carta; barra «Ver menú» y luego «Ver pedido» | Botón principal pasa a WhatsApp (o Llamar); la carta es de lectura; barra «Escribir» |
| Reservas por sistema (cupo diario) | La hoja guarda la reserva y avisa por WhatsApp | La hoja envía el mensaje por WhatsApp; sin canal, no hay botón Reservar |
| Tarjeta de sellos | Bloque «Tarjeta de sellos» en «Todo» | El bloque no sale |
| Catálogo publicado | Pestaña Menú/Productos/Servicios/Precios y bloques que lo usan | Sin pestaña ni bloques; la barra deja de mandar a ella y abre el canal |
| Canal (WhatsApp o teléfono) | Apartar, Elegir y Enviar | No se pintan; queda «Cómo llegar» si hay ubicación |
| Existencias | Etiquetas «Disponible» / «Quedan N» | Sin etiqueta |

Pruebas: `estructura.test.ts` («sin función contratada la plantilla cae a su versión sencilla», «apartar y cita…») y `bloques.test.ts` (novedades, cuándo se pide la cita).

### Verificación

- `npm run typecheck`: limpio.
- Pruebas nuevas de barra, novedades, cita, secundaria y respaldos pasan.

### Fase 5: panel del dueño

| Pieza | Dónde |
|---|---|
| «Tu ficha»: porcentaje y «Te falta: …» con un chip por punto que abre su sección. Suma lo propio del tipo a lo común (logo, descripción, horario, mapa, contacto) | `tu-ficha.ts` (`puntosTipo`, `teFalta`), `business-panel.tsx` |
| Campos por tipo: umbral (tienda); qué reparas, revisión, garantía, zona y «responde en» (servicio técnico); entrada, vestimenta y edad mínima (plan) | `datos-tipo-editor.tsx`, dentro de «Tipo de negocio y bloques» |
| Lo que ya tenía su editor (tiempo, envío y mínimo; atributos; especial de hoy; cómo compra; cómo atiende) | `modulos-editor.tsx`, sin cambios |
| Guardado y validación de `datosTipo` (servidor manda) | `datos-tipo.ts`, `api/places/[id]/route.ts`, `mappers.ts` |
| Imprescindibles: fotos del lugar (local, plan) y trabajos (cita, técnico) marcados «· imprescindible» | `tu-ficha.ts` |
| «Ver mi ficha» abre la ficha pública real | `business-panel.tsx` |
| Cambiar de tipo desde el panel pide confirmación y dice que no se borra nada | `cambiarTipo` |

Decisiones mías:
- **Imprescindibles: solo se avisa**, como pediste hasta que respondas. **PREGUNTA:** ¿bloqueamos la publicación sin esas fotos? Recomiendo seguir avisando: bloquear deja fuera a negocios que ya están publicados.
- **No creé un segundo editor:** los campos nuevos viven en la misma sección «Tipo de negocio y bloques», con el mismo guardado y borrador.
- **Los datos del tipo anterior no se borran** porque `datosTipo` es una columna aparte; al cambiar de tipo solo deja de leerse lo que no toca.
- **Confirmación de cambio de tipo con `window.confirm`:** es lo más corto; si quieres un diálogo con el diseño del panel, es un cambio pequeño.
- **«Qué reparas» es la lista cerrada de 12.** «Ampliable desde el admin» es de la fase 6.
- **Pares antes y después:** el panel conserva los que ya hubiera, pero **no hay todavía formulario para subirlos** (necesita subida de pares de fotos). Lo dejo para después de la fase 6 salvo que lo quieras antes.

## Pendiente para la sesión 3 (segunda parte)

1. Pares antes y después (formulario de subida), fases 6 y 7 y el informe final.

## Prueba manual

Se escribirá al final (sesión 4).
