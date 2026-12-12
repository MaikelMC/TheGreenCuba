# DESIGN.md — Sistema de Diseño de La Verde

Auditoría completa del estado actual (2026-11-11). No es especulación: cada
entrada viene de leer el código.

---

## 1. Tokens de color

### Escala verde (token canónico, hex)

| Token | Valor | Uso |
|---|---|---|
| `verde-50` | `#EAF7EF` | fondos tenues, chips vacíos |
| `verde-100` | `#CEEEDB` | chip Abierto, fondos hover |
| `verde-200` | `#9FDDB9` | bordes de acento suave |
| `verde-300` | `#67C792` | bordes hover, barras de progreso |
| `verde-400` | `#35AF6D` | **acción principal**, spinner, botón primario |
| `verde-500` | `#18954F` | bordes de sección activa |
| `verde-600` | `#0F7A41` | texto de acento, iconos de acción |
| `verde-700` | `#0C6136` | nav activo, labels primarios |
| `verde-800` | `#0A4B2C` | — |
| `verde-950` | `#052017` | texto sobre fondo verde |

### Escala de tinta (texto, bordes)

| Token | Valor | Uso |
|---|---|---|
| `ink` | `#08130D` | texto principal |
| `ink-soft` | `#1B2A21` | texto secundario; con opacidad: `/75` cuerpo, `/60` meta, `/55` deshabilitado |

Bordes de UI: `border-ink/5` (muy sutil), `border-ink/10` (control), `border-ink/15` (ghosted).

### Arenas (fondos de superficie)

| Token | Valor | Uso |
|---|---|---|
| `sand` | `#F6F3EC` | fondo de tarjeta en paneles, panel shell |
| `sand-warm` | `#FBF9F4` | fondo de header |
| `sand-deep` | `#EAE4D6` | chips secundarios, fondos de control, skeletons |

### Tokens semánticos de shadcn — NO usar en UI nueva

Estos tokens son variables CSS (`--primary`, `--surface`, `--border`, etc.) que
**solo se actualizan con la clase `.dark`**. Next-themes aplica
`data-theme="dark"`, no `.dark`: las variables se quedan en sus valores claros
en modo oscuro. El dark mode del sistema usa `!important` en `globals.css`.

**Regla**: usa tokens reales (`verde-*`, `ink`, `sand-*`), nunca los semánticos
(`bg-surface`, `border-input`, `text-foreground`) en componentes nuevos.

### Dark mode

Activado por `data-theme="dark"` en `<html>`. Tailwind compila las variantes
`dark:` correctamente (el `tailwind.config.ts` incluye el selector). Los overrides
globales viven en `globals.css` bajo `html[data-theme="dark"]`.

Paleta oscura de referencia:
- Fondo de página: `#08130d`
- Superficie (tarjeta): `#0e1720`
- Superficie elevada: `#16212b`
- Verde-50 oscuro: `#173522`
- Verde-100 oscuro: `#21442e`
- Texto claro: `#edf7f0`
- Verde de acento oscuro: `#9be3b4`

---

## 2. Tipografía

| Token Tailwind | Familia | Uso |
|---|---|---|
| `font-lv-display` | Space Grotesk (`var(--font-lv-display)`, `src/lib/fonts.ts`) | **Principal en la app**: títulos, labels, botones, chips, nombres |
| `font-lv` | Plus Jakarta Sans (`var(--font-lv-sans)`) | Cuerpo del panel de negocio (`.business-panel … font-lv`) |
| `font-display` / `font-body` | DM Sans / Source Sans 3 por nombre literal | Probablemente caen a la fuente del sistema: `next/font/local` no registra esos nombres y nadie lee `--font-display` / `--font-body`. No usar en UI nueva |
| `.lv-mono` (clase CSS) | ui-monospace | Micro-labels en uppercase, categorías |

### Escala de tamaños

| Token | Valor | Uso típico |
|---|---|---|
| `text-hero` | clamp(40–72px), lh 1.05 | Hero de portada |
| `text-h1` | clamp(32–52px), lh 1.1 | Título de página |
| `text-h2` | clamp(26–40px), lh 1.15 | Sección grande |
| `text-h3` | 22px, lh 1.3 | Título de tarjeta/modal |
| `text-lead` | 18px, lh 1.6 | Párrafo de entrada |
| `text-body` | 16px, lh 1.55 | Cuerpo estándar |
| `text-small` | 14px, lh 1.5 | Texto de soporte, labels de formulario |
| `text-meta` | 12px, lh 1.4 | Chips, fechas, metadata |
| `text-xs` | 11px, lh 1.3 | Etiquetas en uppercase muy pequeñas |

---

## 3. Espaciado

| Token | Valor |
|---|---|
| `gap-2xs` | 4 px |
| `gap-xs` | 8 px |
| `gap-sm` | 12 px |
| `gap-md` | 16 px |
| `gap-lg` | 24 px |
| `gap-xl` | 32 px |
| `gap-2xl` | 48 px |
| `gap-3xl` | 64 px |
| `gap-4xl` | 96 px |
| `gutter` | 20 px — padding horizontal de páginas en móvil |
| `gutter-lg` | 32 px — padding horizontal en escritorio |
| `pb-dock-clear` | 6.5rem + safe-area — hueco bajo el dock flotante |

---

## 4. Radios

| Token | Valor | Uso |
|---|---|---|
| `rounded-lv` | 10 px | Botones por defecto |
| `rounded-lv-lg` | 14 px | Thumb de logo en tarjeta (64×64) |
| `rounded-lv-xl` | 20 px | Tarjetas medianas |
| `rounded-2xl` | ~16 px | **Estándar de tarjetas**, chips, controles de formulario |
| `rounded-3xl` | ~24 px | Tarjetas anchas, secciones CTA |
| `rounded-4xl` | 2 rem | Diálogos modales |
| `rounded-full` | 9999 px | Botones icono, chips redondeados, nav pills |

---

## 5. Sombras

| Token | Uso |
|---|---|
| `shadow-soft` | Tarjeta en reposo (home, servicios) |
| `shadow-card` | Tarjeta hover, diálogos, popups, sheet |
| `shadow-card-hover` | Tarjeta al levantar con translate |
| `shadow-primary-halo` | Único en botón CTA verde principal |
| `shadow-lv-xs` → `lv-xl` | Escala secundaria para tarjetas del panel admin |

---

## 6. Curvas y duración

| Token | Valor | Uso |
|---|---|---|
| `ease-outquint` | `cubic-bezier(0.22, 1, 0.36, 1)` | **Estándar**: hover, focus, transiciones de UI |
| `ease-spring` | `cubic-bezier(0.16, 1, 0.3, 1)` | Entradas, chips animados, `motion` |
| `duration-300` | 300 ms | Transiciones cortas (colores de borde, fondo) |
| `duration-500` | 500 ms | Transiciones largas (nav, dropdowns) |
| `.lv-view-in` | CSS keyframe 180 ms | Entrada de vistas en paneles (`translateY 6px → 0`) |

---

## 7. Componentes existentes

### Botón
**Archivo**: `src/components/ui/button.tsx`
Variantes: `default` (verde), `destructive`, `outline`, `secondary`, `ghost`, `link`.
Tamaños: `default` h-11, `sm` h-9, `lg` h-12, `icon` size-10 redondeado.
Focus: `ring-ring ring-offset-2`.

> **Inconsistencia**: usa `font-body` en vez de `font-lv-display`. Los botones
> CTA inline creados en páginas lo corrigen con `font-lv-display` directo.
> Al crear botones inline, usa `font-lv-display`.

### Input de texto
**Archivo**: `src/components/ui/input.tsx`
Altura 48 px, `rounded-lv`, `text-body`.

> **Inconsistencia CRÍTICA**: usa `bg-surface border-input` (vars CSS que no
> se actualizan en dark). En modo oscuro el campo queda blanco sin el
> `!important` del sistema global.

**Patrón correcto** (igual que `SelectTrigger`):
```tsx
"h-12 w-full rounded-lv border border-ink/10 bg-white px-4
 font-lv-display text-body text-ink placeholder:text-ink-soft/60
 transition-colors duration-500 ease-outquint outline-none
 focus:border-verde-400 focus:ring-2 focus:ring-verde-400/30
 disabled:opacity-50"
```

### Select
**Archivo**: `src/components/ui/select.tsx`
Este SÍ usa tokens reales. **Es la referencia correcta** para todos los controles
de formulario. Altura 48 px, `bg-white border-ink/10`, focus `border-verde-400 ring-verde-400/30`.

### Label
**Archivo**: `src/components/ui/label.tsx`

> **Inconsistencia**: usa `font-display` en vez de `font-lv-display`.
> Al crear labels inline, usa `font-lv-display text-small font-medium text-ink`.

### Badge
**Archivo**: `src/components/ui/badge.tsx`
Usa `font-mono text-xs rounded-full`. Tiene variantes semánticas de color.

> **Inconsistencia**: los chips reales de la app (`PlaceCard`, paneles) usan un
> patrón diferente. El Badge se usa solo en contextos admin puntuales.

**Patrón de chip real** (definido en `PlaceCard` como `chipBase`):
```tsx
"inline-flex h-[22px] shrink-0 items-center gap-1 whitespace-nowrap
 rounded-full px-2 font-lv-display text-[12px] font-medium leading-none"
```
Colores por variante:
- Abierto: `bg-verde-100 text-verde-700`
- Cerrado / neutro: `bg-sand-deep text-ink-soft/75`
- Oferta: `bg-[#fdf1d6] text-[#8a5a00]` (amber)
- Top del mes: `border border-[#c9963a] text-[#8a5a00]` (outline amber)

### Card (contenedor genérico)
**Archivo**: `src/components/ui/card.tsx`
Exporta `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`.

> **Inconsistencia**: usa `border-border bg-card` (vars rotas en dark). Las tarjetas
> reales de la app se construyen inline con tokens reales.

**Patrón de tarjeta real**:
```tsx
"rounded-2xl border border-ink/5 bg-white shadow-soft
 transition duration-300 ease-outquint
 hover:-translate-y-[2px] hover:border-verde-300 hover:shadow-card"
```

### Dialog / Modal
**Archivo**: `src/components/ui/dialog.tsx`
Tokens correctos: `bg-white border-ink/5 shadow-card rounded-4xl`.
Overlay: `bg-ink/40 backdrop-blur-sm`.
Botón cierre: `size-11 rounded-full hover:bg-sand-deep` (el del `Sheet` inferior mide `size-9`; `hideClose` lo quita).
Focus: `ring-verde-400/40`.

**Mejor ejemplo**: `src/components/ui/image-crop-dialog.tsx`.

### Sheet (panel lateral / inferior)
**Archivo**: `src/components/ui/sheet.tsx`
Panel: `bg-white border-ink/5 shadow-card ease-outquint duration-500`.
Botón cierre: igual que Dialog.

**Mejor ejemplo**: `src/components/business/panel-shell.tsx` (cajón de nav móvil).

### Estado vacío / error
**Archivo**: `src/components/ui/state-view.tsx`
Variantes: `empty` (`bg-verde-50 text-verde-600`), `error`/`offline` (`bg-destructive/10`).
Tamaños: `lg` (pantalla completa) y `sm` (dentro de tarjeta).
Props: `icon` (Lucide), `title`, `description`, `actions`.

**Siempre usar este componente**. No inventar estados vacíos inline.

### Spinner / Skeleton / LoadingState
**Archivo**: `src/components/ui/loading.tsx`
- `<Spinner>`: `border-verde-400 border-t-transparent animate-spin`. Tamaños `sm/md/lg`.
- `<Skeleton>`: `animate-pulse rounded-2xl bg-sand-deep`. Forma libre con `className`.
- `<LoadingState>`: spinner + label centrado. `label={null}` deja solo el spinner.

### TasaCambioNota
**Archivo**: `src/components/pricing/tasa-cambio-nota.tsx`
Tasa USD→CUP con su fuente y fecha. Tres variantes:
- `compacta` (por defecto): píldora para el catálogo de servicios.
- `destacada`: tarjeta de la portada (precios de la landing).
- `panel`: tarjeta del panel (Planes). Patrón de tarjeta real, icono
  `bg-verde-50 text-verde-700`, cifra en `text-h3`, línea de fuente con punto
  verde (CambioCUP) o ámbar (respaldo).

### CargandoNavegacion
**Archivo**: `src/components/layout/cargando-navegacion.tsx`
Aviso global entre páginas, montado una sola vez en `src/app/layout.tsx`.
Logo (`<Logo>`) dentro de un círculo `bg-white shadow-card` con `<Spinner>`
alrededor, sobre `bg-ink/10`. Aparece a los 250 ms de tocar un enlace interno
y se va cuando cambia la URL, a los 20 s (4 s al retroceder), al salir o volver
a la página (`pagehide`/`pageshow`, por la memoria del navegador) y al perderse
la red. Sin conexión no aparece. No montarlo en otras pantallas.

### PlaceCard
**Archivo**: `src/components/layout/place-card.tsx`
Tarjeta de lista canónica. Layout: logo 64×64 (`rounded-lv-lg`) + columna info.
Entrada animada con `motion` (stagger, máximo 8 tarjetas).
Hover: `y: -2`, `border-verde-300`, `shadow-soft`.

> **Inconsistencias**: `metaText` usa hex `#5b6b7a` / `#9fb0c0` sin token.
> El corazón usa `#ff6b81` hardcodeado. El bg dark usa `#121e2a` sin token.

### Ficha pública (maqueta de la demo de Yoyi Sabor)
**Archivo**: `src/components/place/ficha/ficha-view.tsx`
Copia la estructura de `/demo/yoyi`. Una columna `max-w-[440px]`, también en
escritorio: portada de 210 px deslizable (scroll-snap) con contador «N / M
fotos» y discos flotantes (`bg-ink/55 text-white`, fijos en los dos temas) →
logo `size-28` montado con `-mt-14` y anillo `border-4 border-sand-warm` →
nombre 28 px, «categoría · ciudad», estado, presentación con «Ver más» →
rejilla de 3 botones (principal, WhatsApp, «Más» que abre un `Sheet`) →
pestañas pegajosas (activa `bg-verde-50 text-verde-700`): Todo (Resumen, «Del
menú», fotos, reseñas), catálogo, Fotos, Reseñas, Información. Títulos de
sección 20 px semibold; tarjetas `rounded-2xl border-ink/5 bg-white p-gap-md`
sin sombra. El carrito usa `PedidoProvider pastilla`: barra recogida en
barra flotante de 64 px «N productos / total → Ver pedido».
`DelMenu` (`ficha/del-menu.tsx`): tira deslizable de 8 productos.

Plantillas por tipo (fase 3): pestañas, botones y bloques de «Todo» salen de
`RECETAS` (`src/lib/ficha/tipos.ts`); la pestaña activa va en `?pestana=`.
- **Bloques** (`ficha/bloques.tsx`): `Seccion` (título 20 px + enlace a su
  pestaña), `TiraClave`, `EspecialDeHoy` (`bg-verde-50`), `EstaNoche`
  (`bg-ink` con filo `border-verde-300/20`, que en oscuro es el fondo),
  `Atributos`, `AntesDeIr`, `ComoComprar`, `QueReparamos`,
  `PreciosOrientativos`, `AntesDespues`, `CartaTexto` (filas «nombre ·····
  precio»), `LoQueOfrecemos`, `TarjetaSellos`, `MosaicoFotos` (una grande y
  dos pequeñas). Reciben datos ya calculados (`src/lib/ficha/bloques.ts`); un
  bloque sin datos no se monta.
- **Hojas** (`ficha/hojas.tsx`): `HojaFicha` (asa, título 22 px, subtítulo;
  se cierra también con el atrás), `HojaReserva`, `HojaPresupuesto`. Chips
  `min-h-11`, activo `border-verde-400 bg-verde-50 text-verde-700` con
  `aria-pressed`.
- **Barra de acción**: píldora `h-16 bg-white border-ink/5 shadow-card`, a
  12 px de los lados y 14 px del fondo, dato `text-meta` + línea en negrita y
  `BTN_PRI`. Marca `data-barra-ficha`: con ella en pantalla los avisos suben
  (regla en `globals.css`).
- **Apartar y cita** (fase 4): en la tienda, `TarjetaCuadricula` lleva el
  botón «Apartar» (`h-10`, activo `bg-verde-400` con check, `aria-pressed`) y
  la etiqueta de existencias; en la cita, `FilaServicio` lleva «Elegir» y
  `CuandoCita` (chips de día y hora). La barra pasa a «N productos apartados →
  Enviar» o «Corte + barba · 45 min → Pedir cita». El pedido con carrito usa la
  misma píldora (`pedido-whatsapp.tsx`).
- **Datos del tipo** (`business/datos-tipo-editor.tsx`): caja `rounded-xl border-ink/5 bg-sand-warm p-gap-md` dentro de «Tipo de negocio y bloques»; chips de equipo `min-h-11` con `aria-pressed`, campos con `INPUT`. «Tu ficha» (tarjeta de arriba del editor) lista lo que falta con chips ámbar, y marca «· imprescindible» las fotos del lugar y los trabajos.
- **Estado**: verde abierto, `text-amber-700` si abre más tarde hoy,
  `text-ink-soft/75` cerrado.

### Agregos (modal y marca)
**Archivos**: `src/components/menu/marca-agregos.tsx`, `ModalAgregos` en `src/components/menu/pedido-whatsapp.tsx`.
`MarcaAgregos`: «+» en círculo y «con agregos», `text-meta text-ink-soft/75`, sin borde ni relleno (no es un botón). Sale junto al nombre en la carta `/m` y bajo la descripción en la ficha, solo en productos con `admiteAgregos` y cuando la carta tiene agregos.
`ModalAgregos`: `Dialog` con foto, nombre, descripción, tarjetas rectangulares tocables (foto `size-12 rounded-xl` o icono del producto, nombre, «+precio» en `text-verde-700` y check; elegida: `border-verde-400 bg-verde-50 ring-1`) y el botón primario «Añadir al pedido · precio de la unidad». Lo abre `useCarritoPedido().elegir(producto)`.

### FormSection (acordeón de formulario)
**Archivo**: `src/components/business/form-section.tsx`
Tarjeta plegable. Abierta: `border-verde-500 ring-verde-200/70`. Cerrada: `border-ink/5`.
Inválida: `border-destructive/40 ring-destructive/15`. Contenido animado con `motion` height.

**Mejor ejemplo**: editor de ficha en `/business`.

### Componentes base del panel de negocio
**Carpeta**: `src/components/business/ui/`. Úsalos en todo lo nuevo del panel en vez
de copiar clases. Combinan con `clsx`, **no** con `cn`: `tailwind-merge` no conoce
`text-small`/`text-meta`/`text-body` y los borra si detrás va un color de texto.

| Pieza | Archivo | Notas |
|---|---|---|
| `INPUT`, `INPUT_NATIVO`, `INPUT_NATIVO_ANILLO`, `INPUT_NATIVO_HOLGADO`, `INPUT_COMPACTO` | `clases.ts` | `INPUT` va sobre `ui/input.tsx`; los demás, sobre `<input>`/`<textarea>` nativos |
| `BotonPrimario` / `BOTON_PRIMARIO` | `botones.tsx` / `clases.ts` | `bg-verde-400 text-verde-950 shadow-primary-halo`, `alto="md"` (h-11) o `"lg"` (h-12). Nunca texto blanco sobre verde |
| `BotonSecundario`, `BotonTexto`, `BotonIcono` | `botones.tsx` | `BotonIcono` exige `aria-label`, 44 px y foco visible |
| `TarjetaPanel`, `TarjetaAjuste`, `FilaAjuste`, `Chapita` | `tarjeta.tsx` | Tarjeta de ajuste = título con icono + chapita + apoyo + fila con hairline. `Chapita` tonos `activa`, `neutra`, `ambar`, `candado` |
| `Switch` | `switch.tsx` | Único interruptor. `tamano="md"` (48×28) o `"sm"` (44×24); área táctil de 44 px; pulgar `panel-switch-thumb`, claro en los dos temas |
| `CandadoPlan` | `candado-plan.tsx` | «Ver los planes» + línea meta. El texto de `bloqueoDe` va en la `Chapita` de la cabecera |
| `HojaPanel` | `hoja-panel.tsx` | `Sheet` inferior en móvil, `Dialog` en escritorio (≥ 1024 px). Lleva `panel-portal` y aspa de 44 px |
| `AvisoGuardado` + `useEstadoGuardado` | `estado-guardado.tsx` | Guardado automático de tarjetas de ajustes: «Guardando…» → «Guardado ✓» en `role="status"`. Interruptores y selectores guardan al cambiar; texto y número al salir del campo; si falla, vuelve a lo guardado y toast |

Piezas de pantalla reutilizables (en `src/components/business/`):

| Pieza | Archivo | Notas |
|---|---|---|
| `DarSello` | `dar-sello.tsx` | Sello a mano por teléfono/nombre (búsqueda mientras se escribe, «Deshacer» 6 s) o por código. Hoy, Pedidos y Clientes |
| `AparienciaTarjeta` | `apariencia-tarjeta.tsx` | «Cómo se ve tu tarjeta»: vista previa con interruptor Modo claro / Modo oscuro (el fondo imita la página del cliente, no el tema del panel), `SelectorColor`, sello del tipo (radios de 44 px) y «Volver al color anterior» 7 días |

### Color de marca y tarjeta de sellos

Colores que salen de la base, no de los tokens: van en `style`, siempre resueltos
con `src/lib/marca/color.ts` (texto a 4,5:1, bloque contra la página a 3:1, en
claro y en oscuro). Nunca pintar un hex del negocio sin pasar por ahí.

| Pieza | Archivo | Notas |
|---|---|---|
| `SelectorColor` | `src/components/marca/selector-color.tsx` | «Sacados de tu logo», «Sugerencias» (`PALETA_SUGERIDA`) y «Otro color» (`<input type="color">` + hex). Muestras de 44 px con `aria-pressed`. Si el color no se lee, propone el ajustado («Lo oscurecimos un poco…») con `role="status"`; no guarda |
| `CaraTarjeta` | `src/components/tarjeta/cara-tarjeta.tsx` | La tarjeta de sellos con el color del negocio: «Cliente frecuente», nombre, «3/10», casillas redondas (llena con el sello, vacía discontinua, premio con regalo) de 44 px o más, una sola frase. Panel y tarjeta del cliente |
| `ICONO_SELLO` | `src/components/tarjeta/icono-sello.tsx` | Clave de sello → icono de `lucide-react`. Las claves y cuáles van con cada tipo, en `src/lib/tarjeta-tipos.ts` |
| `OfertaRapida` | `oferta-rapida.tsx` | Producto + rebaja + duración, con `validarOferta` y el tope del plan |
| `AvisosPedidosCard` | `avisos-pedidos-card.tsx` | Sonido/vibración (por teléfono) y alta de push con botón explícito |
| `PendientesProvider` / `usePedidosPendientes` | `pedidos-pendientes.tsx` | Sondeo ligero de pedidos pendientes en el armazón: contador, título y sonido |
| Fila de aviso de Hoy | `hoy-view.tsx` | Disco de icono 40 px + título + detalle + `BotonSecundario` con la acción; ámbar `bg-lv-amber/10` para lo urgente |

**Portales**: todo `SheetContent`, `DialogContent` o `SelectContent` abierto desde el
panel lleva la clase `panel-portal`; `globals.css` le extiende los overrides
oscuros de `.business-panel`. Scroll vertical fino: `scrollbar-fino`.

### PanelShell
**Archivo**: `src/components/business/panel-shell.tsx` (navegación en `panel-nav.ts`)
Header: `bg-sand-warm/90 backdrop-blur-[16px] border-b border-ink/5 h-header`. Izquierda:
logo o inicial (36 px) + nombre del negocio (abre «Tus negocios» con dos o más) + píldora
de estado (`estado-negocio.tsx`). Derecha: `UserMenu` con las entradas del panel.
Sidebar (≥ lg): `<nav>` `bg-white border-r border-ink/5 w-[260px]`, principales arriba y
grupos de «Más» debajo. Móvil: `MobileDock` (`pb-dock-clear` en el contenido; barras
fijas y avisos con `bottom-above-nav`, 6 rem).
Nav activo: `bg-verde-50 text-verde-700 font-semibold` + highlight deslizante `motion`.
Nav inactivo: `text-ink-soft/75 hover:bg-sand`.
Subpantallas: flecha (`BotonIcono`) + `h1` `font-lv-display text-h3 font-bold`.
**Navegación**: `usePanelNav()` → `ir(destino)`, `volver()`, `abrirHoja(id)`, `cerrarHoja()`.
La URL manda (`?seccion=&sub=&hoja=`); cada cambio usa `pushState` y el atrás del sistema
cierra la hoja o vuelve atrás. Nunca navegar el panel con `<Link href="?seccion=">`.

---

## 8. Patrones de página

### Header de sección
```tsx
<p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
  Categoría
</p>
<h1 className="mt-3 font-lv-display text-h1 font-bold tracking-[-0.04em] text-ink text-balance">
  Título principal
</h1>
<p className="mt-4 max-w-2xl text-lead text-ink-soft/75 text-pretty">
  Descripción de apoyo.
</p>
```
**Referencia**: `src/app/(main)/servicios/comida-a-domicilio/page.tsx`

### Tarjeta de lista (hover interactiva)
```tsx
<div className="rounded-2xl border border-ink/5 bg-white shadow-soft
                transition duration-300 ease-outquint
                hover:-translate-y-[2px] hover:border-verde-300 hover:shadow-card">
```

### Tarjeta de panel (sin hover, borde sutil)
```tsx
<div className="rounded-2xl border border-ink/5 bg-white p-gap-md">
```

### Separador entre grupos
```tsx
<div className="h-px bg-ink/5 mx-gap-md" />
```

### Botón de retroceso
```tsx
<Link href="…" className="inline-flex items-center gap-1.5 text-meta font-semibold
                           text-ink-soft/70 transition-colors duration-300 hover:text-verde-700">
  <ArrowLeft size={13} aria-hidden />
  Volver
</Link>
```

---

## 9. Inconsistencias

| # | Elemento | Problema | Versión correcta |
|---|---|---|---|
| 1 | `ui/input.tsx` | `bg-surface border-input` (vars rotas en dark) | `bg-white border-ink/10 focus:border-verde-400 focus:ring-verde-400/30` |
| 2 | `ui/badge.tsx` | `font-mono text-xs` — no coincide con chips reales | `font-lv-display text-[12px] h-[22px] rounded-full px-2` |
| 3 | `ui/card.tsx` | `border-border bg-card` (vars rotas en dark) | `border-ink/5 bg-white shadow-soft rounded-2xl` |
| 4 | `ui/label.tsx` | `font-display` en vez de `font-lv-display` | `font-lv-display text-small font-medium` |
| 5 | `ui/button.tsx` | `font-body` en vez de `font-lv-display` | Botones CTA: añadir `font-lv-display` |
| 6 | `PlaceCard` meta | Hex suelto `#5b6b7a` / `#9fb0c0` | `text-ink-soft/60` + override dark en globals.css |
| 7 | `PlaceCard` liked | `#ff6b81` hardcodeado | No hay token rosa; documentar si se reutiliza |
| 8 | `PlaceCard` dark | `dark:bg-[#121e2a]` sin token | Valor real: equivale a superficie ligeramente más oscura que `#0e1720` |

---

## 10. Dónde mirar antes de crear UI nueva

| Qué quieres hacer | Archivo de referencia |
|---|---|
| Tarjeta en lista (hover) | `src/components/layout/place-card.tsx` |
| Tarjeta en panel | `src/components/business/dashboard-stats.tsx` |
| Formulario con acordeón | `src/components/business/form-section.tsx` |
| Modal / diálogo | `src/components/ui/dialog.tsx` |
| Panel deslizante | `src/components/ui/sheet.tsx` |
| Estado vacío | `src/components/ui/state-view.tsx` |
| Spinner / skeleton | `src/components/ui/loading.tsx` |
| Header de página | `src/app/(main)/servicios/comida-a-domicilio/page.tsx` |
| Nav activa con highlight | `src/components/business/panel-shell.tsx` |
| Chip de estado | `src/components/layout/place-card.tsx` (chipBase) |
| Tokens dark mode | `src/app/globals.css` → `html[data-theme="dark"]` |
| Input / Select correcto | `src/components/ui/select.tsx` |
