# Informe — Tarjeta de cliente frecuente con la marca del negocio

Prompt: `prompt-tarjeta-fidelidad-rediseno.md`. Mockups en `docs/mockups/app-negocio/`.

## Sesión 1 · Fase 0 — Reconocimiento

### Material de referencia

| Referencia | Estado |
|---|---|
| `docs/mockups/app-negocio/Sellos.dc.html` | Copiado. PQTT, 4 estados, hoja de código y canje. |
| `docs/mockups/app-negocio/SellosTipos.dc.html` | Copiado. Barbería, cafetería, discoteca. |
| `SellosDueno` (panel «Tus clientes fieles») | **Falta.** Se necesita para la fase 4. |
| `RECONOCIMIENTO-DISENO.md` | **No existe.** Se usa `DESIGN.md`. |
| `prompt-plantillas-ficha-y-clasificacion.md` | **No existe.** Se usan los tipos de `src/lib/ficha/tipos.ts`. |

### 1. Rutas y modelo

- **Tarjeta del cliente:** `src/app/m/[slug]/tarjeta/[token]/page.tsx` (página, metadata y manifest),
  componente `src/components/menu/tarjeta-cliente.tsx` (484 líneas).
  - Datos para refrescar: `src/app/api/tarjeta/[token]/route.ts`.
  - Manifest: `src/app/api/tarjeta/[token]/manifest/route.ts`, con `theme_color` fijo `#06211a` (líneas 67-68).
  - Icono: `src/app/api/tarjeta/[token]/icono/[size]/route.ts` con `src/lib/tarjeta-icono.ts` (sharp).
  - DTO público: `src/lib/tarjeta-vista.ts`, con el teléfono ya enmascarado en el servidor.
- **Configuración en el panel:** `src/components/business/clientes-frecuentes-view.tsx` (1411 líneas), API
  `src/app/api/places/[id]/fidelidad/route.ts`.
- **Modelo:**
  - `places.fidelidad` (jsonb `FidelidadConfig`): `activo`, `nombre`, `metas[]` (de 1 a 4 `{sellos, premio}`) y `compraMinima`.
    Reglas puras en `src/lib/fidelidad.ts`.
  - `clientes_frecuentes` (`src/lib/db/schema/fidelidad.ts:27`): `telefono`, `nombre`, `sellos`, `sellos_totales`, `ciclo`,
    `token`, `origen`.
  - `movimientos_sellos` (`fidelidad.ts:82`): `sello`, `ajuste`, `canje` y `reversion`, con `usuario_id`, `pedido_id`, `meta_indice`,
    `ciclo` y `anulado`.
- **Identidad del cliente:** el **teléfono** dentro del negocio (único `place_id + telefono`). Desde fuera solo se
  entra por el **token** largo del enlace.

### 2. Cómo se pone hoy un sello

- **Pedidos:** al completarse, `alCompletarPedido` y `sellarPedido` (`src/lib/fidelidad-server.ts:349, 426`). Un índice
  único parcial impide dos sellos por pedido. Al cancelar se revierte el sello (`alCancelarPedido`).
- **A mano:** `src/components/business/dar-sello.tsx`. Se busca por teléfono o nombre, o se da el sello por código de pedido.
  Se usa desde Hoy, desde el pedido y desde Clientes. Tiene «Deshacer» durante 6 s (`deshacerSelloManual`).
- **Quién:** `canManagePlace(req, id, "pedidos")`, es decir el dueño o el equipo con permiso de pedidos. Queda en `usuario_id`.
- **Código o QR del cliente:** **no existe.** Solo está el token del enlace. Hay `react-qr-code` para **generar** QR,
  pero **ningún lector**.

### 3. Canje

**Ya existe.** `POST /api/places/[id]/clientes-frecuentes/[clienteId]/canje` llama a `canjearMeta`
(`fidelidad-server.ts:635`).

- Se registra como movimiento `canje` con `usuario_id` y `creado_en`.
- Un índice único (`cliente, ciclo, meta_indice`) impide canjes duplicados.
- La última meta reinicia la tarjeta (`aplicarCanje`).
- **Se reutiliza tal cual.** No hace falta una tabla nueva.

### 4. Color de marca

**Ya existe `places.color_marca`** (`src/lib/db/schema/places.ts:296`). Es un hex libre y nulo si no hay color elegido.

- **Se edita en:**
  - el panel, sección «Color de marca» (`business-panel.tsx:1870-1905`), con `<input type="color">` y un campo hex;
  - el admin (`business-form.tsx:891`).
- **Validación en el servidor:** `src/app/api/places/[id]/route.ts:399`.
- **Se usa en:**
  - la portada sin fotos (`portada-marca.tsx`) y el monograma (`monograma.tsx`);
  - el estilo «Tu marca» de los estados de WhatsApp (`poster-engine/estilos.ts:211`);
  - el top mensual y la prueba social de la landing.
- **Contraste ya resuelto:** `src/lib/poster-engine/estilos.ts:103-180` tiene `hexARgb`, `luminancia`, `contraste`,
  `mezclar`, `textoLegible` y `fondoLegible` (oscurece o aclara hasta 4.5:1), con pruebas en `estilos.test.ts`.
- **Verde actual de la tarjeta:** clases `verde-*` en `tarjeta-cliente.tsx` (por ejemplo, la línea 323) y `#06211a` en el manifest.

### 5. Avisos a seguidores

`src/lib/seguidores.ts` y `src/lib/db/schema/seguidores.ts`:

- Solo funcionan por **Telegram**.
- Son **anónimos**: guardan un `chat_id`, sin teléfono ni nombre.
- El negocio ve cuántos seguidores tiene, no quiénes son.
- Un aviso va a **todos** los seguidores del negocio.

**No hay forma de unir un seguidor con un cliente de la tarjeta** → «A N clientes les falta 1 sello · Avisarles»
**no se puede conectar y no se pinta** (fase 4).

### 6. Cifras disponibles con los datos actuales

- **Clientes con tarjeta:** `count(clientes_frecuentes)` por negocio.
- **Volvieron este mes:** clientes distintos con un `sello` activo en el mes.
- **Compras de clientes con tarjeta:** `sello` con `pedido_id` no nulo y no anulado.
- **% de pedidos con tarjeta:** lo anterior dividido entre los pedidos completados del mes.
- **Premios entregados:** movimientos `canje`.
- Hoy existe `estadisticasFidelidad` (`fidelidad-server.ts:844`).

Todo sale de tablas que ya se llenan, así que no hace falta «Contamos desde…», salvo lo que dependa del código nuevo de cliente.

### 7. Riesgos

- **Tarjetas instaladas, enlaces y QR impresos:** apuntan a `/m/[slug]/tarjeta/[token]`. La ruta y el token **no cambian**.
  El manifest pasará a tomar el color del negocio. Las ya instaladas lo actualizan cuando el sistema refresca el manifest, no al momento.
- **Ciclos completados:** `ciclo` sigue en la base. Solo desaparece la palabra de la interfaz.
- **Un solo color para todo:** cambiar el color desde la tarjeta también cambia la portada sin fotos, el monograma y «Tu marca»
  en los estados. Es lo que pide el prompt (campo del negocio, no de la tarjeta).
- **Caché offline:** el service worker guarda la tarjeta (`lv-tarjetas-`). Cambiar el DTO debe tolerar copias viejas en el cliente.
- **Tipos sin equivalencia:** el prompt da 5 grupos y el proyecto tiene 16 tipos. **No existe un tipo «vida nocturna»**.

### Plan propuesto (a confirmar)

**Fase 1 — Datos**

1. **Reutilizar `color_marca`**, sin campo nuevo ni pregunta de valor inicial: ya es el color del negocio.
   Columnas nuevas en `places`:
   - `color_marca_claro`, `color_marca_oscuro` y `color_marca_texto` (calculadas al guardar);
   - `color_marca_anterior` y `color_marca_cambiado_en`, para «volver al color anterior» durante 7 días.
2. **Módulo `src/lib/marca/`:** mover las funciones de color y contraste de `poster-engine/estilos.ts`. `estilos.ts` las reexporta
   para no tocar a sus 10 importadores. Añadir:
   - `variantesMarca(hex)`, que da claro, oscuro, texto y si hubo ajuste;
   - la extracción de colores del logo.
3. **Sello por tipo:** en `src/lib/fidelidad-tipos.ts`, tipo → grupo → icono por defecto, iconos permitidos y reglas por defecto.
   Mapeo propuesto:
   - comida_domicilio y dulceria → comida (porción de pizza, 8 sellos);
   - cafeteria, restaurante y bar → cafetería (taza, 8);
   - belleza → belleza (tijeras, 6);
   - mipyme, ropa y ferreteria → tienda (bolsa, 10);
   - eventos → vida nocturna (ticket, 5);
   - hospedaje, taller, clases, transporte y otro → estrella genérica, «cada visita», 8;
   - **servicio_tecnico → sin tarjeta.**
4. **Icono elegido:** campo `sello` opcional dentro de `places.fidelidad` (jsonb, sin migración).
5. **Plantillas de premio:** funciones puras para generar y reconocer las plantillas. El panel marca las que no encajan.
6. **Código de cliente:** columna `codigo` en `clientes_frecuentes`, única por negocio. Prefijo con las 2 letras del negocio
   y 4 dígitos aleatorios (`PQ · 4838`), con relleno de los existentes en la migración. El QR lleva **ese código**, sin teléfono.
   El panel lo resuelve con permiso `pedidos`.
7. **Canje:** se reutiliza `canjearMeta`.

**Fase 2 — «Cómo se ve tu tarjeta»**

- `src/components/marca/selector-color.tsx`, reutilizable, con:
  - logo, paleta y «Otro color» con input nativo y hex;
  - la comprobación de contraste y la propuesta «Lo oscurecimos un poco…».
- Va aparte de la vista previa de la tarjeta.
- Colores del logo extraídos con **sharp en el servidor** (ya instalado).
- Guardado validado en el servidor, con «Volver al color anterior».

### Preguntas

1. **SellosDueno:** ¿lo tienes? Hace falta para la fase 4.
2. **Mapeo de tipos:** ¿vale el de arriba? En particular eventos → vida nocturna, y bar en cafetería y no en vida nocturna.
3. **Color compartido:** al elegir el color de la tarjeta también cambian la portada sin fotos y «Tu marca» de los estados. ¿Correcto?
4. **Lector de QR:** no hay ninguno. Para la fase 4 la opción por defecto es escribir el número o el código. ¿Añado un lector
   (`BarcodeDetector` nativo donde exista, sin dependencia)?

### Respuestas (2026-12-11)

1. SellosDueno: **espera**.
2. Mapeo de tipos: **correcto**.
3. Color compartido: **no**. El color **solo afecta a la tarjeta** → columna propia, no `color_marca`.
   Esto sustituye los puntos 1 y 4 del plan de arriba.
4. Lector de QR: **se decide al terminar las fases anteriores**.

---

## Sesión 1 · Fases 1 y 2 — Hechas

### Fase 1 — Datos

**Migración** `src/lib/db/migrations/0080_remarkable_tyger_tiger.sql`. Solo añade:

- `places.tarjeta_apariencia jsonb`
- `clientes_frecuentes.codigo text`
- el índice único `clientes_frecuentes_place_codigo_idx (place_id, codigo)`

**No está aplicada:** hace falta el túnel y `npm run db:migrate`. Para revertirla:

```sql
DROP INDEX IF EXISTS "clientes_frecuentes_place_codigo_idx";
ALTER TABLE "clientes_frecuentes" DROP COLUMN IF EXISTS "codigo";
ALTER TABLE "places" DROP COLUMN IF EXISTS "tarjeta_apariencia";
```

**Color de la tarjeta.** `places.tarjeta_apariencia` (`src/lib/tarjeta-apariencia.ts`) guarda:

- `color`;
- las variantes calculadas `claro` y `oscuro` (`{ fondo, texto }`);
- `anterior` y `cambiadoEn`, para deshacer durante 7 días;
- `sello`;
- `logo: { url, colores }`, la caché de los colores del logo.

`color_marca` **no se toca**.

**Módulo genérico `src/lib/marca/`:**

- `color.ts`:
  - funciones de contraste, movidas desde `poster-engine/estilos.ts`, que las reexporta (sus importadores no cambian);
  - `varianteSobre` y `coloresDeMarca`: texto a 4,5:1 y bloque a 3:1 contra la página, en claro y en oscuro;
  - `PALETA_SUGERIDA`;
  - `coloresDominantes`, para los colores del logo.
- `logo-server.ts` (`coloresDelLogo`): usa sharp, ya instalado, y la descarga del bucket que ya existía
  (`leerLogoDelBucket`, ahora exportada desde `icono-pwa.ts`).

**Sello y reglas por tipo** en `src/lib/tarjeta-tipos.ts`:

- los 16 tipos se agrupan en 6 grupos;
- servicio técnico no tiene tarjeta: el `PATCH` de `fidelidad` no deja activarla;
- el sello elegido solo vale si es de su tipo, y si no se usa el del tipo;
- `reglasPorDefecto` es la tarjeta con la que arranca el editor cuando aún no hay ninguna.

**Plantillas de premio** (`PLANTILLAS_PREMIO` y `sigueUnaPlantilla` en `src/lib/fidelidad.ts`):

- el editor marca con «Revisa este texto» los premios que no siguen ninguna;
- los premios escritos no se cambian;
- **pendiente para la fase 4:** cambiar a una plantilla con un toque, usando productos del catálogo.

**Frase única** (`fraseTarjeta` y `paraTuPremio`): «Te faltan 2 para tu bambina gratis».

**Código del cliente** en `src/lib/codigo-cliente.ts`:

- 4 cifras con `crypto.getRandomValues`, únicas por negocio;
- el prefijo sale del nombre (`PQ · 4838`) y el QR lleva `PQ4838`;
- `leerCodigo` acepta lo que se escriba o se escanee.

La columna se rellena **al asignarse por primera vez** (fase 3), no en la migración. Las funciones de servidor que lo asignan y lo
resuelven se escriben en las fases 3 y 4, donde se usan.

**Canje:** se reutiliza `canjearMeta`. La prueba de canje sin duplicados ya existía (`fidelidad.test.ts`).

### Fase 2 — «Cómo se ve tu tarjeta»

- **API** `src/app/api/places/[id]/fidelidad/apariencia/route.ts`:
  - `GET` (equipo): lee la apariencia y, si el logo cambió, saca sus colores y los guarda;
  - `PATCH` (`ficha` + función del plan): `{ color?, sello? }` o `{ deshacer: true }`.
  - El servidor rechaza un color que no se lee en modo claro.
  - Toda la lógica de servidor está en `src/lib/tarjeta-apariencia-server.ts`, con transacción y fila bloqueada.
- **Panel:** `src/components/business/apariencia-tarjeta.tsx`, en «Ajustes de la tarjeta», debajo del editor. Tiene:
  - vista previa con interruptor Modo claro / Modo oscuro;
  - el selector de color y el sello del tipo;
  - «Guardar»: «Listo. Tus clientes ya ven tu tarjeta con este color.»;
  - «Volver al color anterior» durante 7 días;
  - el aviso «Elige el color de tu tarjeta…» si aún no hay color.
  - Solo carga al abrir Ajustes.
- **Selector reutilizable:** `src/components/marca/selector-color.tsx`.
- **Cara de la tarjeta reutilizable:** `src/components/tarjeta/cara-tarjeta.tsx` e `icono-sello.tsx`.
- **Sin color elegido:** se usa el primero del logo y, sin logo, el verde de La Verde (`aparienciaEfectiva`).

### Decisiones mías

- **Interruptor en vez de dos tarjetas lado a lado:** a 360 px no caben dos tarjetas legibles.
- **El color sin ajustar no se guarda.** El panel propone el ajustado («Sí, usar este») y «Guardar» no se activa hasta aceptarlo.
  El modo oscuro se ajusta solo, sin preguntar.
- **Colores del logo:** se calculan al abrir Ajustes y se guardan. La tarjeta del cliente (fase 3) solo leerá la caché y nunca bajará el logo.
- **`SellosTipos` usa dos colores** (fondo y acento). El prompt pide uno solo: se usa uno.

### Verificación

- `npm run typecheck`: limpio.
- `npm test`: 824 de 830. Fallan 6, todas de planes y packs (`plans.test.ts`, `servicios-catalogo.test.ts`, `catalogo-reglas.test.ts`):
  - comparan los packs con `estados_whatsapp` y `estados_ilimitados`;
  - **son ajenas a este cambio:** esos archivos no importan nada de lo tocado.
- Pruebas nuevas, las 37 en verde:
  - `marca/color.test.ts`: contraste, ajuste y logo transparente, sin logo o monocromo;
  - `tarjeta-tipos.test.ts`: reglas, sellos, plantillas y frases;
  - `codigo-cliente.test.ts`;
  - `tarjeta-apariencia.test.ts`: guardar, deshacer y rechazo del ilegible.

### Prueba manual (sesión 1)

- [ ] Aplicar la migración (`npm run db:migrate` con el túnel levantado).
- [ ] Panel → Clientes frecuentes → Ajustes de la tarjeta: aparece «Cómo se ve tu tarjeta» con la vista previa.
- [ ] En PQTT salen los colores del logo en «Sacados de tu logo».
- [ ] Elegir un amarillo claro (`#FDE047`):
  - aparece «Lo oscurecimos un poco…» con los dos colores;
  - «Guardar» sigue desactivado hasta tocar «Sí, usar este».
- [ ] Guardar → toast «Listo…». Recargar: el color sigue. «Volver al color anterior» vuelve al de antes.
- [ ] Cambiar el sello (pizza → plato) y guardar.
- [ ] Pasar la vista previa a Modo oscuro: la tarjeta se ve y se lee.
- [ ] Todo en 360 px y con el panel en modo oscuro.
- [ ] Un negocio nuevo de belleza sin tarjeta: el editor arranca con 6 sellos y «Tu corte gratis».
- [ ] Un premio «Un pedido completo en transferencia» sale con «Revisa este texto».

### Listo para integrar en la app (avance)

- **Color y contraste:**
  - `src/lib/marca/color.ts`: `coloresDeMarca(hex)` → `{ base, claro, oscuro, ajustado }`;
  - `src/lib/marca/logo-server.ts`.
- **Selector:** `SelectorColor({ valor, onCambio, coloresLogo })` en `src/components/marca/selector-color.tsx`.
- **Cara de la tarjeta:** `CaraTarjeta({ nombreNegocio, colores, sello, metas, sellos, frase, nombreCliente? })`.
- **Ruta de la tarjeta del cliente:** `src/app/m/[slug]/tarjeta/[token]/page.tsx`, sin cambios.
