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
