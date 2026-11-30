# Reconocimiento — `/servicios` (Fase 0)

Solo lectura. Todo lo que sigue está comprobado contra el código, no contra la documentación. Las cifras salen de contar `CATEGORIAS`, `FUNCIONES`, `MODULOS` y `PACKS`.

**Estado de partida:** los arreglos de packs de la sesión anterior ya están aplicados. Este informe describe el código **tal como está hoy**, no el de antes del arreglo.

---

## 1. Rutas y navegación

| URL | Archivo | Qué pinta | Cómo se entra |
|---|---|---|---|
| `/servicios` | `src/app/(main)/servicios/page.tsx` | Cabecera, 3 pasos, tasa, y el catálogo con filtro | Footer (`components/layout/footer.tsx:36`), landing (`components/landing/lo-que-lleva.tsx:40`), enlaces «Cómo funciona» del panel (`components/business/business-panel.tsx:496, 562, 577, 668`) |
| `/servicios/[slug]` | `src/app/(main)/servicios/[slug]/page.tsx` | Ficha «Cómo funciona» | `generateStaticParams` (`:25`) con las 8 fichas; `notFound()` si el slug no existe (`:59`); `generateMetadata` (`:29`) |
| `/servicios/comida-a-domicilio` | `src/app/(main)/servicios/comida-a-domicilio/page.tsx` | Vista especial: filtra las fichas por `categoria` (`:23`) | Enlace directo y sitemap (`src/app/sitemap.ts:70`) |

- Las tres rutas llevan `export const revalidate = 600` (`page.tsx:39`, `[slug]/page.tsx:23`, `comida-a-domicilio/page.tsx:9`): el CUP se refresca al ritmo de CambioCUP.
- Layout: `src/app/(main)/servicios/layout.tsx` monta `<Header />` y compensa `--header-h`. No hay navegación propia de la sección.
- **La categoría no está en la URL.** El filtro es estado de cliente: `useState("todas")` en `components/servicios/catalogo-servicios.tsx:69`. No existe `/servicios?tipo=` ni redirección.
- «Todas» no es una categoría: se construye uniendo las listas por nombre (`unir`, `:37`) y se le pone el pack general (`:78`).
- La categoría elegida añade, además de lo suyo, los servicios de «Cualquier negocio» (`:91-93`).
- Los chips van en un carril con `overflow-x-auto` (`:150`). Son **16 botones** (15 específicos + «Todas»).
- `/servicios` **no está en el sitemap**. Sí están comida a domicilio (`sitemap.ts:70`) y las 8 fichas (`:74-75`). Las fichas no tienen `canonical`.

## 2. Estructura de los datos

### `src/content/servicios-categorias.ts`

| Pieza | Línea | Contenido |
|---|---|---|
| `ServicioCatalogo` | 27 | `nombre`, `estado` (`ya`/`proximo`), `ficha?`, `modulo?`, `plan?` |
| `PackSugerido` | 38 | `nombre`, `lema`, `modulos[]`, `completa[]` |
| `CategoriaServicios` | 46 | `slug`, `nombre`, `corto`, `descripcion`, `pack`, `servicios[]` |
| `CATEGORIAS` | 62 | 16 entradas: **15 específicas + `cualquier-negocio`** |

- El pack de cada categoría se declara entre las líneas 69 y 76 para la general (y en cada bloque de categoría después).
- Un servicio sin `modulo` ni `plan` es de Gratis.
- `estado: "proximo"` **no se publica**: `src/app/(main)/servicios/page.tsx:24` filtra `CATEGORIAS_PUBLICAS`, y la lista privada vive en `/admin/servicios`.

### `src/lib/plans.ts` — el catálogo canónico

| Pieza | Línea | Qué es |
|---|---|---|
| `FUNCIONES` | 51 | 34 funciones con `texto` y `disponible` |
| `GRATIS` | 184 | 7 funciones gratuitas |
| `MODULOS` | 202 | 9 módulos con `nombre`, `lema`, `texto`, `usd`, `funciones` |
| `PROPUESTA_MODULOS` | 360 | Por módulo: `beneficio`, `detalles`, `nota`, `requiere`, `proximamente` |
| `ESENCIAL` / `PUBLICIDAD_MAX` / `PRO` | 456 / 482 / 493 | Listas de funciones de cada pack |
| `PACKS` | 509 | 3 packs: 3,5 / 6 / 10 USD |
| `CATALOGO` | 647 | Todo lo anterior como objeto pisable desde admin |
| `cupDe` / `textoCup` | 683 / 688 | **Único** formato de CUP: decena, `es-CU` |
| `moduloDe` / `packDe` | 699 / 707 | Vía más barata que abre una función |
| `funcionesDe` | 1040 | Resolutor de permisos |
| `DIAS_PRIMER_PAGO` | 800 | 60 días del primer pago |

### `src/content/servicios` — fichas

`SERVICIOS` (8) y `getServicio` en `index.ts:12` y `:23`. Tipos en `_tipos.ts`. Las 8 declaran `categoria: "comida-a-domicilio"` en su línea 9; por eso la vista especial es un filtro de fichas, no de categorías.

### Cifras reales

| Dato | Valor |
|---|---|
| Categorías | 16 (15 + «Cualquier negocio») |
| Filas `ya` publicadas | **64** |
| Funciones `ya` únicas | **34** |
| Filas `proximo` | 61 |
| Funciones `proximo` únicas | 51 |
| Módulos | 9 |
| Packs estándar | 3 |
| Fichas | 8 |
| Funciones sin ninguna vía | 5, todas `disponible: false` (`eventos`, `flyers`, `destacado_semana`, `cupones_whatsapp`, `reporte_mensual`) |

## 3. Precios, tasa y `/admin/planes`

- **Editor:** `src/components/admin/planes-editor.tsx`. Lee con `fetch("/api/admin/planes")` (`:128`), guarda con POST (`:220`). Edita nombre, lema, texto y precio de módulos y packs; de cada función edita **`texto`** (`:624`) y el interruptor **`disponible`** (`:631`).
- **Lectura del servidor:** `src/lib/catalogo-server.ts`. `normalizarCatalogo` valida campo a campo y cae al valor de fábrica; `cargarCatalogo` cachea 5 min con etiqueta `catalogo`.
- **Merge:** `funcionesMerge` **solo añade** lo nuevo de fábrica. Si el admin guardó una versión anterior, lo que había se queda: un `eventos` guardado dentro de Publicidad Max seguirá concediéndose hasta que se vuelva a guardar desde `/admin/planes`.
- **Tasa:** `src/lib/tasa-cambio.ts`. CambioCUP en `https://www.cambiocup.com/api` (`:21`), caché de 600 s (`:24`), timeout de 5 s, y tras un fallo espera un minuto. Si no contesta, manda la tasa manual guardada en el catálogo. La fecha y la fuente las pinta `TasaCambioNota` (`src/components/pricing/tasa-cambio-nota.tsx:30`, variantes `compacta`/`destacada`/`panel`).
- **2×1 — corrección importante.** Hay **dos** cosas distintas:
  - `OFERTA_2X1_VIGENTE = true` en `src/content/landing-negocios.ts:23` es **solo texto**: enseña u oculta la chapita del landing (`components/landing/pack-medida-card.tsx:20`).
  - El cobro da 60 días **siempre**, sin mirar esa bandera: `src/lib/pagos-server.ts:114, 132, 165` usan `DIAS_PRIMER_PAGO`.
  - El pack a medida tiene su propio `oferta2x1` por fila (`packs_medida`), que sí se decide al crearlo.
  - Conclusión: no hay una sola fuente que una «se anuncia» con «se cobra». Hoy se anuncia y se cobra, pero por caminos separados.

### Packs hoy (precio del pack frente a módulos sueltos)

| Pack | Precio | Suelto equivalente | ¿Descuento? |
|---|---|---|---|
| Esencial | 3,5 | Menú Pro 1 + Reservas y pedidos 1,5 + Agente de Telegram 1 + Facebook 1 = 4,5 | Sí, 1 USD |
| Publicidad Max | 6 | Facebook ×3 = 3 (Eventos ya no entra) | No |
| Pro | 10 | 4,5 + 3 + Agente IA 2,5 = 10 | No |
| Por categoría | 2,5 / 3 / 4 / **5,5** (general) | Suma exacta de sus módulos | No |

La frase «con descuento» de `catalogo-servicios.tsx:347` y `plans-section.tsx:354` solo es cierta en Esencial.

## 4. Botones y contratación

| Botón | Dónde | Destino | Cuándo se pinta |
|---|---|---|---|
| «Ir al panel» | `cta-servicio.tsx:53-58` | `servicio.anclaPanel` | Sesión + negocio + **ya tiene** la función |
| «Contratar por WhatsApp» | `cta-servicio.tsx:83` | `wa.me` con el nombre del servicio | Sesión + negocio, sin la función |
| «Preguntar por WhatsApp» / «Iniciar sesión» | `cta-servicio.tsx:98, 102` | WhatsApp / `/login` | Visitante |
| «Comenzar» / «Ir a planes» | `catalogo-servicios.tsx:118-137` | `hrefPago()` | Visitante → «Comenzar»; sesión + negocio → «Ir a planes» |
| «Ir al panel» (fila sin módulo) | `catalogo-servicios.tsx:130-137` | `/business` | Sesión + negocio, servicio gratuito |
| «Contratar y pagar» | `catalogo-servicios.tsx:332` | `hrefPago(pack)` | Siempre, por categoría |
| «Empezar gratis» | `catalogo-servicios.tsx` | `hrefPago()` | Visitante, servicio gratuito |

- `hrefPago()` (`catalogo-servicios.tsx:104`) decide: con sesión y negocio → `/business?seccion=planes&plan=…` o `&modulos=…`; con sesión sin negocio → `/onboarding…`; visitante → `/register?next=<onboarding>`.
- **Alta:** `src/app/(auth)/register/page.tsx:13` sanea el `next` con `safeNext`. **Onboarding:** `src/app/onboarding/page.tsx` lee `plan` y `modulos` del `window` (`:529-540`), valida `plan` contra `PACKS_ORDER` y cada módulo contra `MODULOS` (`:531-540`), omite el paso «Tu plan» (`:407`) y al terminar empuja a `/business?seccion=planes&plan=…` o `&modulos=…` (`:783-787`).
- **Panel:** `src/app/(main)/business/page.tsx:82-92` repite la validación del lado servidor y pasa `planElegido`/`modulosElegidos` a `PlansSection` (`:252-253, 296-297`), que los marca.
- La selección **sobrevive** al alta. El camino con sesión existe; no hace falta inventarlo.

## 5. Métodos de pago reales

`src/lib/pagos-config.ts`:

- **QvaPay**: siempre (`metodosDisponibles`, `:62-68`). Es el único automático: `fetch("/api/pagos/qvapay")` desde `plans-section.tsx:209`, webhook en `src/app/api/pagos/qvapay/webhook/route.ts`.
- **Transferencia CUP**: siempre. No es automática: abre un diálogo y acuerda el pago por WhatsApp (`plans-section.tsx:237-267, 517-567`).
- **Efectivo**: solo si `PAGOS_EFECTIVO=true` **y** la provincia es Santiago (`esSantiago`, `:45`; `:66-67`). Requiere negocio, así que **no se puede ofrecer en `/servicios` a un visitante anónimo**: no hay provincia.
- Las facturas se pagan también desde su enlace público (`src/app/api/facturas/[id]/qvapay/route.ts`) y administración confirma pagos manuales (`src/app/api/admin/pagos/[id]/confirmar/route.ts`).

## 6. Diagnóstico y pack a medida

- **Diagnóstico:** `Recomendador` (`src/components/landing/recomendador.tsx:39`, `id="diagnostico"`), montado en `/negocios` (`src/app/negocios/page.tsx:94`). Valida en `src/lib/diagnostico-landing.ts:50` y manda a `/api/recomendar-servicios` (`POST`, `:173`): pide recomendación a la IA, **guarda la solicitud** para administración y registra `diagnostico_sent`.
- **Pack a medida:** tarjeta del landing (`components/landing/pack-medida-card.tsx:38`) que ancla en `#diagnostico`. El dueño solicita desde `/api/business/packs-medida` (`POST`; solo el dueño, uno pendiente a la vez). Administración lo edita/acepta en `components/admin/pack-medida-editor.tsx` y `/api/admin/packs-medida/[id]`.
- **Cálculo:** `src/lib/pack-medida.ts`. `serviciosEfectivos` (`:49`) quita Menú Pro cuando entra Reservas y pedidos; `precioSugeridoPack` (`:79`) suma módulos. Es la misma regla de no solapar que usan los packs por categoría.
- **Enlace recomendado para el rediseño:** «Hacer el diagnóstico» → `/negocios#diagnostico`; «Lo quiero» del pack a medida → solicitud en el panel, no pago directo (ver PREGUNTA 3 del prompt).

## 7. Hallazgos que condicionan las fases siguientes

1. **Contadores inflados.** Cada sección cuenta filas (`catalogo-servicios.tsx:196-200`), no funciones: 64 frente a 34. La `description` de la página también dice 64 (`page.tsx:43`).
2. **Lemas heredados.** Cada fila pinta el `lema` del módulo o del pack (`catalogo-servicios.tsx:208-214, 225-228`), no un beneficio propio.
3. **Precio repetido.** El precio de la fila es el del módulo (`:213-214, 242-258`): casi todas dicen 1 o 1,5 USD.
4. **Pack al final, sin ahorro y con una línea ajena.** Bloque `:269-333`, tras la lista. El texto `completa` de la general incluye «Avisos a seguidores incluidos en el plan Esencial» (`servicios-categorias.ts`, pack general).
5. **Categoría fuera de la URL** y «Todas» por defecto (`:69`).
6. **Próximos ocultos en público.** La regla está escrita en la cabecera de `servicios-categorias.ts` y en `/admin/servicios`. Volver a enseñarlos es la PREGUNTA 0, no una decisión técnica.
7. **Packs arreglados hoy.** Base + asistente ya depende de Reservas y pedidos (5,5 USD); Pro abre ranking, estadísticas completas y soporte; Esencial abre sello y visitas; Publicidad Max abre prioridad en IA y ya no vende Eventos. Queda pendiente: si el catálogo está guardado en la base, re-guardar en `/admin/planes`; y decidir el precio de Publicidad Max (6 USD por 3 USD de módulos).
8. **Admin sin sitio para lo nuevo.** `/admin/planes` edita el texto de cada función y su `disponible`, pero no hay campo de **beneficio por función** ni **nombre adaptado por categoría**. El primero exige tocar `FUNCIONES`, `FuncionCatalogo`, `normalizarCatalogo` y el editor; el segundo vive en contenido estático.
9. **SEO.** `/servicios` fuera del sitemap; fichas sin `canonical`; la categoría no genera URL propia.
10. **Analítica.** Dos sistemas: PostHog en cliente (`src/lib/analytics.ts`) y eventos en base con lista blanca (`src/lib/analytics/events.ts`). Los gestos del constructor son de cliente: PostHog, salvo que se amplíe `AnalyticsEventType`.
11. **Módulo «Eventos».** Sigue vendiendo `eventos` y `destacado_semana` con la chapita «Próximamente». Coherente con la regla actual de módulos, incoherente con «solo se vende lo que está en producción». Decisión de producto.

## 8. Corrección al prompt

La Fase 2.3 decía que el 2×1 es «una constante sin interruptor». Falso a medias: existe `OFERTA_2X1_VIGENTE` (`content/landing-negocios.ts:23`) para el texto, y el cobro da 60 días siempre. Corregido en el prompt: mostrar «2×1 en el primer pago» y unificar anuncio y cobro es trabajo de Fase 4/7, no un cambio de copy.

## 9. Entradas para la Fase 1

- Reconciliar **34 filas únicas** con **34 claves de `FUNCIONES`**: no son el mismo conjunto. Las filas que no son funciones están listadas en el informe de revisión; las claves sin categoría son `verificado`, `prioridad_ia`, `stats_basicas`, `ranking`, `stats_completas`, `soporte_prioritario`, `cupones_whatsapp`, `reporte_mensual` (estas dos últimas, próximas).
- Beneficios de módulo: ya escritos en `PROPUESTA_MODULOS.beneficio`. No reescribir.
- Dependencias: `pedidos_programados.requiere` y `cliente_frecuente.requiere`, ambos `pedidos_reservas`. El constructor debe leerlas de ahí.
- Packs por categoría: precio suelto y precio de pack se calculan en servidor; hoy son iguales salvo la general, que también.
- Fichas: 8, todas de comida a domicilio. El botón «Añadir a mi selección» puede reutilizar `hrefPago()` para el módulo de la ficha.
