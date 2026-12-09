# Plan del Paso 0 — Estados de WhatsApp en La Verde (fase 1)

Documento de trabajo para aprobar antes de escribir código. Acompaña a `Prompt-Estados-WhatsApp-La-Verde.md`.

---

## 1. Punto de partida (verificado en el repo)

| Área | Cómo está hoy | Consecuencia para el plan |
| --- | --- | --- |
| Framework | Next.js 16.3.5, App Router, React 19, TS strict, Tailwind 3, Drizzle | Sin cambios de stack. `next lint` y `tsc --noEmit` son la puerta. |
| Auth | Better Auth; `getAppUser()`, `accesoNegocio`, `esDuenoDePlace` | Las rutas de `/estados` y `/api/business/estados` reutilizan esos guardias. |
| Planes | `FUNCIONES`/`MODULOS`/`PACKS` + `ClaveLimite` en `src/lib/plans.ts`; catálogo editable en `/admin/planes` | Estados entra como función + módulo + clave de límite, no como flag nueva. |
| Permisos de equipo | `PERMISOS_NEGOCIO` + `business_owners.permissions` (jsonb) | Añadir `estados` es solo código. |
| Ficha | Canon `/<provincia>/<slug>`; `/place/<id>` es legado; `/m/<slug>` es la carta | El QR codifica `fichaPath(place)`, nunca `/place/<slug>`. |
| Marca | `name`, `logoUrl`, `slug`, `color_marca` (un hex) vía `getPlaceBrandBySlug` | Logo por endpoint same-origin (patrón `/api/menu/[slug]/icono`). Estilo «Tu marca» desde un color. |
| Catálogo | `places.menu` jsonb con `disponibilidad`, `oculto`, `agotadoHasta` | «Hoy hay» preselecciona disponibles; no hay flag «Hoy hay activo». |
| Reservas | `reservas_dias` con `personas` por fecha; `ocupacionDesde`, `aforo_diario_personas` | Se pueden proponer fechas y cupo. **No hay horas.** |
| Cocina | `entrega.pausa` con `motivo`; negocio `closed` con `cerradoMensaje` | «Cerrado hoy» usa el motivo de la pausa o el mensaje del negocio. |
| IA | `src/lib/ai` con cadena OpenRouter/Gemini/Cerebras y `chatJSON` | «Dame ideas» usa el wrapper, sin configuración nueva. |
| PWA | `src/app/manifest.ts` raíz; `public/sw.js`; manifiestos hijos ya resueltos por route handler en la carta | Manifiesto de Estados = route handler + `metadata.manifest` + `id` propio. |
| Offline | `src/lib/offline/` (`la-verde-offline`, stores `cola` y snapshots), `encolar`/`pendientes` | Reutilizar la cola; añadir el tipo de acción `estado`. |
| Métricas | `trackEvent` + `analytics_events`; `eventos_diarios` es del panel | Los `estado_*` van a analítica de producto. |
| Tipografía | Space Grotesk 300–700 y Plus Jakarta Sans 200–800, locales | Póster con esas fuentes; máximo 800. Copia estable en `public/fonts/`. |
| Migraciones | Última `0077_low_moon_knight.sql` | La nueva será `0078`, generada con `npm run db:generate`. |

No hay sistema de feature flags ni tabla `events`. No hay Inter. No existe `/place/<slug>`.

---

## 2. Decisiones que toma este plan

1. **Horas de «Turnos» capturadas por el dueño con un editor de franjas en fase 1.** Reservas solo aporta fechas y cupo; nunca horas. En «Detalles», el dueño elige el día y añade horas con un selector nativo de 30 en 30 minutos; cada hora se pinta como chip editable y se guarda en `payload.horas` (máximo 6, ordenadas y sin repetir). El editor es el mismo componente en vista previa y en el alta, y la validación del servidor replica la del cliente.
2. **QR de la ficha** (`fichaPath`) por defecto; `/m/<slug>` sería una decisión de producto distinta y no se implementa salvo que lo pidas.
3. **Interruptor de despliegue + catálogo**: `places.estados_whatsapp_activo` (apagado) *y* `estados_whatsapp` en el catálogo. El interruptor nunca concede acceso solo.
4. **Tope semanal por índice único** (`unique(negocio_id, semana, orden)`), no por transacción ni tabla de contadores.
5. **Semana en hora de Cuba**, con helper propio probado (no `semanaDe`, que es UTC).
6. **Sin librerías nuevas**: `react-qr-code` para el QR, `sharp` (ya en `icono-pwa`) para el logo, `ai` para las ideas.
7. **Fuentes del póster** desde `public/fonts/` para poder precachearlas y cargarlas con `FontFace`.
8. **Piloto**: Gratis con 3/semana y marca de agua; el módulo «Estados» (1 USD) quita tope y marca. Las dos funciones nacen en «Próximamente» y el módulo y su entrada en Gratis y en Publicidad Max se añaden en el paso de lanzamiento: el catálogo no puede anunciar (ni cobrar) lo que todavía no tiene interfaz. Si prefieres lanzar solo con módulo, se cambia una línea en `GRATIS`.

---

## 3. Arquitectura

```
src/lib/poster-engine/        motor puro de canvas (sin React, sin red)
  index.ts                    render(ctx, { template, style, brand, content, options })
  tipos.ts                    Brand, Content, StyleKey, TemplateKey, RenderOptions
  estilos.ts                  los 7 estilos + «Tu marca» (contraste 4,5:1)
  medidas.ts                  rejilla 1080×1920, tipografía, ajuste de texto
  texto.ts                    partir en líneas, reducir hasta el mínimo
  qr.ts                       SVG de react-qr-code → bitmap para canvas
  logo.ts                     carga del PNG same-origin con cache
  fuentes.ts                  FontFace.load de public/fonts
  adornos.ts                  círculos, sol, halo, caja, ruta, cartel
  plantillas/                 remesas, turnos, hoy-hay, mercancia, domicilio, cerrado, libre

src/lib/estados/              dominio puro (compartido cliente/servidor)
  frases.ts                   catálogo de frases y plantilla por defecto
  semana.ts                   semana ISO en hora de Cuba + textos «2 de 3 libres»
  franjas.ts                  horas «HH:MM»: normalizar, añadir, quitar, ordenar, validar
  validar.ts                  frase ≤ 40, día, horas, productos, palabras clave

src/lib/estados-server.ts     guardias, cuota, alta y listado (DB)
src/lib/db/schema/estados.ts  estados_publicados + estados_ideas_uso
```

UI: `src/app/estados/` con tres pantallas en un solo flujo de cliente (`estados-cliente.tsx`), layout de servidor que resuelve negocio, permisos, límite y marca.

---

## 4. Pasos

### Paso 1 — Andamiaje de planes, permiso y datos

**Objetivo:** que el servicio exista pero esté cerrado y no cambie nada visible.

**Nuevo**
- `src/lib/db/schema/estados.ts` — `estadosPublicados`, `estadosIdeasUso`.
- `src/lib/estados/frases.ts`, `semana.ts`, `franjas.ts`, `validar.ts` (+ tests de `franjas` y `semana`).
- Migración `0078` (generada).

**Tocado**
- `src/lib/plans.ts` — `FUNCIONES.estados_whatsapp` (texto, beneficio, `limite: 3`, `disponible: false`), `FUNCIONES.estados_ilimitados` (`disponible: false`), `ClaveLimite` + `limiteDe` con `estados_semana` (3, o `null` con `estados_ilimitados`). **El módulo `estados`, su entrada en `PROPUESTA_MODULOS`, en `GRATIS` y en `PUBLICIDAD_MAX` se añaden en el Paso 9**, al lanzar: la prueba del catálogo impide que un pack o un módulo anuncie una función en «Próximamente», y una tarjeta de 1 USD comprable sin servicio sería peor que no tenerla.
- `src/lib/plans-server.ts` — sin cambios de API; `puede`, `limite` y `funcionesDeNegocio` sirven tal cual.
- `src/lib/permisos-negocio.ts` — permiso `estados`.
- `src/lib/db/schema/places.ts` — `estadosWhatsappActivo` (`default false`).
- `src/lib/db/schema/index.ts` — exportar el esquema nuevo.
- `src/lib/plans.test.ts` — casos del tope y del módulo.

**Verificación:** `npm run db:generate`, `npm run typecheck`, tests de planes y del dominio; con el interruptor apagado no hay ninguna entrada nueva visible en la app ni en las tarjetas de planes.

**SQL generado** (`src/lib/db/migrations/0078_classy_george_stacy.sql`, aditivo):
```sql
ALTER TABLE "places" ADD COLUMN "estados_whatsapp_activo" boolean DEFAULT false NOT NULL;
CREATE TABLE "estados_publicados" (
  "id" text PRIMARY KEY,
  "negocio_id" text NOT NULL REFERENCES "places"("id") ON DELETE CASCADE,
  "creado_por" text REFERENCES "users"("id") ON DELETE SET NULL,
  "plantilla" text NOT NULL,
  "estilo" text NOT NULL,
  "frase" text NOT NULL,
  "palabra_clave" text,
  "payload" jsonb,
  "marca_agua" boolean DEFAULT true NOT NULL,
  "origen" text DEFAULT 'panel' NOT NULL,
  "semana" text NOT NULL,
  "orden" integer NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "estados_publicados_plaza_unique" UNIQUE ("negocio_id", "semana", "orden")
);
CREATE INDEX "estados_publicados_negocio_idx" ON "estados_publicados" ("negocio_id", "created_at");
CREATE TABLE "estados_ideas_uso" (
  "negocio_id" text NOT NULL REFERENCES "places"("id") ON DELETE CASCADE,
  "fecha" text NOT NULL,
  "conteo" integer DEFAULT 0 NOT NULL,
  CONSTRAINT "estados_ideas_uso_clave_unique" UNIQUE ("negocio_id", "fecha")
);
```

### Paso 2 — Motor de render y las 7 plantillas

**Objetivo:** PNG 1080×1920 reproducible, con vista previa idéntica.

**Nuevo**
- Todo `src/lib/poster-engine/` con las 7 plantillas y los adornos vectoriales.
- `src/lib/poster-engine/*.test.ts` — ajuste de texto (frase de 40 caracteres), contraste de estilos, medidas del pie.
- Endpoint `src/app/api/business/estados/logo/route.ts` (o `/api/estados/logo/[negocio]`) que sirve el logo en PNG cuadrado same-origin con `sharp`, reutilizando `iconoDelNegocio` (`src/lib/icono-pwa.ts`).
- `public/fonts/space-grotesk.woff2` y `plus-jakarta-sans.woff2` (copia estable; mismas variables de Google ya usadas).

**Tocado**
- `public/sw.js` — precachear `/fonts/…` del póster (aquí o en el Paso 9; se hace una vez).

**Verificación:** test de que cada plantilla × cada estilo produce contenido dentro de los márgenes; comprobación manual de un PNG de cada plantilla; `typecheck`.

### Paso 3 — Pantalla 2 (elige estilo) con vista previa real

**Objetivo:** ver exactamente lo que se descarga.

**Nuevo**
- `src/app/estados/layout.tsx`, `src/app/estados/page.tsx`.
- `src/components/estados/pantalla-estilos.tsx`, `muestra-estilo.tsx`, `preview-poster.tsx` (canvas 234×416 escalado del render real).

**Verificación:** cambiar de estilo repinta sin recargar; con `prefers-reduced-motion` no hay animación.

### Paso 4 — Pantalla 1 (nuevo estado)

**Nuevo**
- `src/components/estados/pantalla-frase.tsx`, `chips-frase.tsx`, `tarjeta-detalles.tsx`, `etiqueta-limite.tsx`.
- `src/components/estados/editor-franjas.tsx` y `chip-hora.tsx` — el editor de horas de «Turnos disponibles».
- `src/app/estados/estados-cliente.tsx` (máquina de estados de las tres pantallas).

**Tocado**
- `src/app/estados/page.tsx` — resolver negocio, funciones, límite, uso de la semana y datos de solo lectura.

**Editor de franjas (detalle)**

- **Interacción:** el botón «+» con borde discontinuo abre un `<dialog>` (Radix Dialog, ya en el proyecto) con un `<input type="time" step="1800">`, botón «Añadir» y «Cancelar». Al añadir, la hora se normaliza a `HH:MM` y aparece como chip relleno `#DCFCE7` / `#166534` con su etiqueta «Libre» y una «×» de 44 px.
- **Chips:** se muestran en orden ascendente, en formato 12 h con `horaAmPm` (`src/lib/hora-ampm.ts`): «9:00 AM», «11:30 AM». Tocar un chip lo quita; la «×» lleva `aria-label="Quitar la hora 9:00 AM"`.
- **Límites y duplicados:** máximo 6 horas por estado (la tarjeta de agenda no admite más sin romper la composición). Una hora repetida no se añade y el diálogo muestra «Esa hora ya está»; el estado vacío del bloque dice «Añade al menos una hora».
- **Errores:** el selector deshabilita horas fuera del rango 00:00–23:30 y el servidor rechaza lo mismo (no confía en el cliente). No se admiten horas en el pasado para el día de hoy, comparando en hora de Cuba (`partesEnCuba`).
- **Accesibilidad y táctil:** el «+» y la «×» miden 44 × 44 px, el foco vuelve al botón al cerrar el diálogo y todo el flujo funciona con teclado. Con `prefers-reduced-motion` los chips aparecen sin salto.
- **Persistencia:** la selección vive en el estado del cliente mientras se edita y viaja al servidor solo al confirmar «Crear estado», en `payload`:
  ```ts
  type PayloadTurnos = {
    dia: string;      // "YYYY-MM-DD" en hora de Cuba
    horas: string[];  // ["09:00", "11:30", "14:00"] — máx. 6, ordenadas
  };
  ```
  No hay consulta a Reservas para las horas: el día puede venir de una fecha con cupo, pero las horas son siempre las que escribió el dueño. Al reabrir un estado guardado se editan las mismas horas.
- **Vista previa:** `editor-franjas` es el mismo componente en la pantalla 1 y en la vista previa de la pantalla 2; el póster pinta una fila por hora con la etiqueta «Libre», y si hay más de 4 reduce el interlineado antes de recortar (las 6 caben siempre).

**Verificación:** añadir 6 horas, intentar la séptima, repetir una hora, quitar una, día de hoy con hora pasada, teclado y lector (labels), y que el PNG resultante pinta exactamente las horas elegidas en orden.

### Paso 5 — Pantalla 3, compartir y descargar

**Nuevo**
- `src/components/estados/pantalla-listo.tsx`, `animacion-visto.tsx`, `compartir.ts` (share con archivo, fallback a descarga y aviso iOS).

**Verificación:** `navigator.share` con `File` en Android; descarga en Safari; «Crear otro» reinicia sin perder el negocio.

### Paso 6 — Alta en servidor, cuota y límites

**Nuevo**
- `src/lib/estados-server.ts` — `crearEstado` (guardia, función, plaza libre, `onConflictDoNothing` → 409), `usoDeLaSemana`, `listarEstados`, `puedeCrear`. Valida `payload.horas` con las mismas reglas de `franjas.ts` (máx. 6, `HH:MM`, sin duplicados, ordenadas) y rechaza el alta si no casan.
- `src/app/api/business/estados/route.ts` — `GET` (uso y límite) y `POST` (alta).
- `src/lib/estados-server.test.ts` — dos altas simultáneas no pasan del tope.

**Tocado**
- `src/app/estados/page.tsx` y cliente: el contador se descuenta al confirmar, no en la vista previa.

**Verificación:** pruebas con dos peticiones concurrentes; cambiar `placeId` ajeno devuelve 401/403.

### Paso 7 — Conexión de solo lectura

**Nuevo**
- `src/lib/estados/datos-negocio.ts` — `fechasConCupo` (Reservas: fecha + personas libres), `productosDisponibles` (`places.menu`), `motivoCierre` (cocina/negocio).

**Tocado**
- Pantalla 1: «Desde tus Reservas» aparece **solo** junto al chip del día, porque es lo único que aporta Reservas. Las horas nunca se rellenan desde ahí.

**El día y las horas, por separado**

- **Día:** si hay función de reservas y `aforo_diario_personas`, el chip del día propone la próxima fecha con cupo (`ocupacionDesde` + capacidad) y muestra «Quedan N». Si el día elegido está lleno, avisa en línea («Ese día ya está lleno») pero **no bloquea** el estado: el dueño puede anunciarlo igual. Sin Reservas, el chip abre un `<input type="date">` y se guarda en hora de Cuba.
- **Horas:** cambiar el día **no borra** las horas ya capturadas (se conservan para no perder el trabajo); el dueño las quita con la «×» si no aplican. El editor de franjas del Paso 4 es la única puerta de escritura.
- **Vista previa:** la cabecera de la tarjeta de agenda usa el día elegido (nombre del día en mayúsculas, en español y hora de Cuba) y una fila por hora de `payload.horas`.

**Verificación:** negocio sin reservas (día manual), día lleno (aviso sin bloqueo), cambio de día conserva horas, negocio sin catálogo y cerrado siguen funcionando a mano.

### Paso 8 — «Dame ideas»

**Nuevo**
- `src/content/estados-frases.ts` — frases por categoría.
- `src/app/api/business/estados/ideas/route.ts` — `chatJSON` con timeout de 8 s, validación, limpieza y respaldo.
- Cuota diaria en `estados_ideas_uso` (Cuba), 10/negocio/día.

**Verificación:** proveedor caído devuelve las predefinidas; la petición 11 responde 429 con las predefinidas o un mensaje claro.

### Paso 9 — PWA instalable, atajos y entrada desde el panel

**Nuevo**
- `src/app/estados/manifest.webmanifest/route.ts` (`id: "/estados"`, scope, shortcuts con `?frase=`).
- Iconos `public/icons/estados-{192,512,512-maskable}.png` (extender `scripts/generate-icons.mjs` o script hermano).
- `src/components/business/tarjeta-estados.tsx` — «Crea tu estado de hoy».

**Tocado**
- `src/app/estados/layout.tsx` — `metadata.manifest`, `apple-touch-icon`, `dynamic = "force-dynamic"`.
- Panel (`hoy-view.tsx` o `business-panel.tsx`) para montar la tarjeta solo con interruptor + función.
- `public/sw.js` — precachear el manifiesto hijo.

**Verificación:** instalar «Estados» produce un icono distinto del de La Verde y abre en `/estados` con sesión; la PWA principal sigue igual.

### Paso 10 — Sin conexión

**Nuevo**
- Nada nuevo de base de datos.

**Tocado**
- `public/sw.js` — `/estados` como documento privado, fuentes del póster, subida de `CACHE_VERSION`.
- `src/lib/offline/cola.ts` — `TipoAccion` con `estado` y su reenvío.
- Cliente: si no hay red, `encolar` y registrar al volver; reconciliar el contador con el servidor.

**Verificación:** crear un estado en modo avión, volver la red y comprobar que aparece una sola fila; el PNG se genera igual con y sin red.

### Paso 11 — Métricas y cierre

**Tocado**
- `src/lib/analytics/events.ts` — eventos `estado_*` (o `analytics_events` directo).
- Puntos de llamada en pantallas 1, 2, 3 y en el alta.

**Verificación final:** `npm run lint && npm run typecheck && npm test`; recorrido de las secciones existentes con el interruptor apagado.

---

## 5. Archivos que se tocan (lista corta)

- `src/lib/plans.ts`, `src/lib/plans.test.ts`
- `src/lib/permisos-negocio.ts`
- `src/lib/db/schema/places.ts`, `src/lib/db/schema/index.ts`
- `src/lib/offline/cola.ts`
- `src/app/(main)/business/page.tsx` o el componente del inicio del panel
- `public/sw.js`
- `public/fonts/*.woff2` (copia), `public/icons/estados-*`
- `scripts/generate-icons.mjs` (o script hermano)

Todo lo demás es nuevo y no toca código existente.

---

## 6. Variables de entorno

Ninguna nueva obligatoria. «Dame ideas» usa `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` (y la cadena de respaldo) que ya existen en `src/lib/ai/providers-store.ts`. Si se quiere forzar otro modelo gratuito para esta función, se hace con una variable opcional `ESTADOS_AI_MODEL`, no con una integración nueva.

---

## 7. Riesgos y comprobaciones que pueden cambiar el plan

1. **Logo remoto y canvas.** Si el bucket no sirve CORS, el endpoint same-origin es obligatorio (ya previsto). Sin él, `toBlob` falla.
2. **Pesos tipográficos.** El mockup pide 900; las fuentes llegan a 800. Si el diseño exige 900, hay que añadir una fuente nueva (asset + precache) y eso se aprueba aparte.
3. **`apple-touch-icon` por ruta.** iOS no lee iconos del manifiesto; si no basta el layout, la instalación en iPhone usará el icono por defecto y habrá que documentarlo.
4. **Manifiesto hijo y Next 16.** Solo la raíz admite el archivo `manifest`; el route handler está verificado como patrón, pero hay que comprobar en el build que el `<link rel="manifest">` de `/estados` no queda duplicado con el global.
5. **Semana cubana.** `semanaDe` es UTC; el helper nuevo necesita tests propios con el cambio de hora (Cuba cambia a medianoche).
6. **Cupo de ideas.** 10/día en tabla propia; si se prefiere reutilizar `rate-limit.ts`, el tope real será 10 × instancias y por IP, no por negocio.

---

## 8. Hueco de la fase 2 (no se construye)

- Selector «Menú» deshabilitado con «Pronto» en la pantalla 1.
- El motor ya recibe `template` como clave: añadir `menu` será una plantilla más, sin tocar la interfaz del motor.
- `payload` es jsonb libre: los productos del menú caben sin migración.
- El estilo «Tu marca» y los adornos son reutilizables por Combazo.
