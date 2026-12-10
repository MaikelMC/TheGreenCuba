import { FAMILIA_INTER } from "../fuentes";
import { contraste, conAlfa, hexARgb } from "../estilos";
import type { EstiloPoster } from "../tipos";

/**
 * Las herramientas de dibujo de las plantillas v2.
 *
 * Las referencias (`docs/estados-v2/referencia/`) están maquetadas a 360 × 640
 * px CSS. En vez de multiplicar cada medida por tres, la v2 dibuja con
 * `ctx.scale(3, 3)` y escribe las medidas tal como están en el HTML: así los
 * `d` de los SVG se copian sin tocar y una plantilla se puede leer al lado de
 * su referencia. Lo único que el `scale` no escala son las sombras —canvas las
 * mide en píxeles del lienzo—, y por eso `sombra()` las multiplica.
 */

export const ESCALA = 3;
export const ANCHO = 360;
export const ALTO = 640;

/* Métricas verticales de Inter (OS/2 typo, que la fuente marca para usar):
   1984 y 494 sobre 2048 unidades. Con ellas se coloca la línea base igual que
   la coloca el navegador en una caja de `line-height` dado. */
export const ASC = 1984 / 2048;
export const DESC = 494 / 2048;
/** `line-height: normal` de Inter. */
export const LH_NORMAL = ASC + DESC;

export type Peso = 400 | 600 | 700 | 800 | 900;

export interface Letra {
  tam: number;
  peso: Peso;
  /** `letter-spacing` en px CSS. */
  ls?: number;
}

/** Alto de la caja de una línea y dónde cae su línea base, desde arriba. */
export function caja(tam: number, lh?: number): { alto: number; base: number } {
  const alto = lh === undefined ? tam * LH_NORMAL : tam * lh;
  return { alto, base: (alto - tam * LH_NORMAL) / 2 + tam * ASC };
}

/* `ctx.letterSpacing` no está en todos los navegadores (Safari < 17.4). Sin
   él, se dibuja letra a letra: se pierde el kerning, pero el ancho cuadra. */
function conLetterSpacing(ctx: CanvasRenderingContext2D): boolean {
  return "letterSpacing" in ctx;
}

function prepararLetra(ctx: CanvasRenderingContext2D, letra: Letra): void {
  ctx.font = `${letra.peso} ${letra.tam}px "${FAMILIA_INTER}"`;
  if (conLetterSpacing(ctx)) ctx.letterSpacing = `${letra.ls ?? 0}px`;
}

/** Ancho del texto como lo mide CSS, con el espaciado detrás de cada letra. */
export function medir(
  ctx: CanvasRenderingContext2D,
  texto: string,
  letra: Letra,
): number {
  prepararLetra(ctx, letra);
  if (conLetterSpacing(ctx) || !letra.ls) return ctx.measureText(texto).width;
  let ancho = 0;
  for (const c of texto) ancho += ctx.measureText(c).width + letra.ls;
  return ancho;
}

/**
 * Pinta una línea con la línea base en `y`. `x` es el borde izquierdo, el
 * centro o el borde derecho según `align`; el centrado se calcula con el ancho
 * de CSS (espaciado final incluido), como lo centra un `flex`.
 */
export function texto(
  ctx: CanvasRenderingContext2D,
  cadena: string,
  x: number,
  y: number,
  letra: Letra,
  color: string,
  align: "left" | "center" | "right" = "left",
): number {
  const ancho = medir(ctx, cadena, letra);
  let izq = x;
  if (align === "center") izq = x - ancho / 2;
  if (align === "right") izq = x - ancho;
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  if (conLetterSpacing(ctx) || !letra.ls) {
    ctx.fillText(cadena, izq, y);
  } else {
    for (const c of cadena) {
      ctx.fillText(c, izq, y);
      izq += ctx.measureText(c).width + letra.ls;
    }
  }
  return ancho;
}

/**
 * El tamaño más grande, hasta `letra.tam`, con el que `cadena` cabe en
 * `maxAncho`. El espaciado se escala con el tamaño, como haría un `em`.
 */
export function ajustar(
  ctx: CanvasRenderingContext2D,
  cadena: string,
  letra: Letra,
  maxAncho: number,
  tamMin = letra.tam * 0.45,
): Letra {
  for (let tam = letra.tam; tam > tamMin; tam -= 0.5) {
    const prueba = { ...letra, tam, ls: ((letra.ls ?? 0) * tam) / letra.tam };
    if (medir(ctx, cadena, prueba) <= maxAncho) return prueba;
  }
  return { ...letra, tam: tamMin, ls: ((letra.ls ?? 0) * tamMin) / letra.tam };
}

/**
 * Corta `cadena` en dos líneas por la palabra que mejor las equilibra. Es el
 * paso siguiente cuando ni con el tamaño mínimo cabe en una.
 */
export function partirEnDos(cadena: string): [string, string] {
  const palabras = cadena.trim().split(/\s+/);
  if (palabras.length < 2) return [cadena, ""];
  let mejor: [string, string] = [cadena, ""];
  let diferencia = Infinity;
  for (let i = 1; i < palabras.length; i += 1) {
    const a = palabras.slice(0, i).join(" ");
    const b = palabras.slice(i).join(" ");
    const d = Math.abs(a.length - b.length);
    if (d < diferencia) {
      diferencia = d;
      mejor = [a, b];
    }
  }
  return mejor;
}

/** Recorta con «…» hasta que quepa. Para nombres de producto en una fila. */
export function recortar(
  ctx: CanvasRenderingContext2D,
  cadena: string,
  letra: Letra,
  maxAncho: number,
): string {
  if (medir(ctx, cadena, letra) <= maxAncho) return cadena;
  let corte = cadena.length;
  while (corte > 1 && medir(ctx, `${cadena.slice(0, corte).trimEnd()}…`, letra) > maxAncho) {
    corte -= 1;
  }
  return `${cadena.slice(0, corte).trimEnd()}…`;
}

/**
 * Texto sobre una circunferencia, como un `<textPath>` que arranca en el punto
 * más a la izquierda y avanza en sentido horario (por arriba). Canvas no tiene
 * `textPath`: cada letra se coloca con su centro sobre el arco, girada tangente
 * al círculo y con la línea base en el radio. Las letras cuyo centro se sale
 * del recorrido no se pintan, igual que en SVG.
 */
export function textoCircular(
  ctx: CanvasRenderingContext2D,
  cadena: string,
  cx: number,
  cy: number,
  radio: number,
  letra: Letra,
  color: string,
): void {
  const sinEspaciado = { ...letra, ls: 0 };
  const largo = 2 * Math.PI * radio;
  let s = 0;
  ctx.save();
  ctx.fillStyle = color;
  for (const c of cadena) {
    const ancho = medir(ctx, c, sinEspaciado);
    const medio = s + ancho / 2;
    if (medio > largo) break;
    const angulo = Math.PI + medio / radio;
    ctx.save();
    ctx.translate(cx + Math.cos(angulo) * radio, cy + Math.sin(angulo) * radio);
    ctx.rotate(angulo + Math.PI / 2);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(c, -ancho / 2, 0);
    ctx.restore();
    s += ancho + (letra.ls ?? 0);
  }
  ctx.restore();
}

/* ── Formas ─────────────────────────────────────────────────────────────── */

/** Rectángulo con esquinas de arco, como `border-radius` (no curvas cuadráticas). */
export function rrect(
  ruta: CanvasRenderingContext2D | Path2D,
  x: number,
  y: number,
  ancho: number,
  alto: number,
  radio: number,
): void {
  const r = Math.max(0, Math.min(radio, ancho / 2, alto / 2));
  ruta.moveTo(x + r, y);
  ruta.arcTo(x + ancho, y, x + ancho, y + alto, r);
  ruta.arcTo(x + ancho, y + alto, x, y + alto, r);
  ruta.arcTo(x, y + alto, x, y, r);
  ruta.arcTo(x, y, x + ancho, y, r);
  ruta.closePath();
}

export function rutaRrect(
  x: number,
  y: number,
  ancho: number,
  alto: number,
  radio: number,
): Path2D {
  const p = new Path2D();
  rrect(p, x, y, ancho, alto, radio);
  return p;
}

export function rutaCirculo(cx: number, cy: number, r: number): Path2D {
  const p = new Path2D();
  p.arc(cx, cy, r, 0, Math.PI * 2);
  return p;
}

/** Rellena un `d` de SVG. */
export function rellenar(
  ctx: CanvasRenderingContext2D,
  d: string | Path2D,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fill(typeof d === "string" ? new Path2D(d) : d);
}

export interface Trazo {
  color: string;
  ancho: number;
  cap?: CanvasLineCap;
  join?: CanvasLineJoin;
  guion?: number[];
}

/** Traza un `d` de SVG. */
export function trazar(
  ctx: CanvasRenderingContext2D,
  d: string | Path2D,
  trazo: Trazo,
): void {
  ctx.save();
  ctx.strokeStyle = trazo.color;
  ctx.lineWidth = trazo.ancho;
  ctx.lineCap = trazo.cap ?? "butt";
  ctx.lineJoin = trazo.join ?? "miter";
  ctx.setLineDash(trazo.guion ?? []);
  ctx.lineDashOffset = 0;
  ctx.stroke(typeof d === "string" ? new Path2D(d) : d);
  ctx.restore();
}

/**
 * Pone una sombra de `box-shadow`. El desenfoque y el desplazamiento de canvas
 * no siguen a `scale`, así que van × 3; y si la forma está girada, el
 * desplazamiento se gira con ella, como lo gira `transform` en CSS.
 */
export function sombra(
  ctx: CanvasRenderingContext2D,
  color: string,
  desenfoque: number,
  desplazamientoY: number,
  giroGrados = 0,
): void {
  const a = (giroGrados * Math.PI) / 180;
  ctx.shadowColor = color;
  ctx.shadowBlur = desenfoque * ESCALA;
  ctx.shadowOffsetX = -Math.sin(a) * desplazamientoY * ESCALA;
  ctx.shadowOffsetY = Math.cos(a) * desplazamientoY * ESCALA;
}

export function sinSombra(ctx: CanvasRenderingContext2D): void {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

/** Gira alrededor de `(cx, cy)`, en grados, como `rotate(g cx cy)` de SVG. */
export function girar(
  ctx: CanvasRenderingContext2D,
  grados: number,
  cx: number,
  cy: number,
): void {
  ctx.translate(cx, cy);
  ctx.rotate((grados * Math.PI) / 180);
  ctx.translate(-cx, -cy);
}

/**
 * Coloca un `<svg>` de la referencia: lo lleva a `(x, y)` y escala su
 * `viewBox` al tamaño con el que se pinta. Se usa entre `save` y `restore`.
 */
export function viewBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  escala: number,
): void {
  ctx.translate(x, y);
  ctx.scale(escala, escala);
}

/* ── La etiqueta de resalte ─────────────────────────────────────────────── */

export interface Etiqueta {
  cadena: string;
  letra: Letra;
  /** `line-height` del span. */
  lh: number;
  padX: number;
  padY: number;
  radio: number;
  relleno: string;
  color: string;
  giro: number;
  sombra?: { color: string; desenfoque: number; y: number };
}

/** Medidas sin girar de la etiqueta: lo que ocupa en el `flex`. */
export function medirEtiqueta(
  ctx: CanvasRenderingContext2D,
  e: Etiqueta,
): { ancho: number; alto: number } {
  return {
    ancho: medir(ctx, e.cadena, e.letra) + e.padX * 2,
    alto: e.letra.tam * e.lh + e.padY * 2,
  };
}

/**
 * La palabra clave en su caja de color, girada alrededor de su centro como en
 * la pose de reposo de la animación `pop` (escala 1, giro final).
 */
export function dibujarEtiqueta(
  ctx: CanvasRenderingContext2D,
  e: Etiqueta,
  x: number,
  y: number,
): void {
  const { ancho, alto } = medirEtiqueta(ctx, e);
  ctx.save();
  girar(ctx, e.giro, x + ancho / 2, y + alto / 2);
  if (e.sombra) sombra(ctx, e.sombra.color, e.sombra.desenfoque, e.sombra.y, e.giro);
  rellenar(ctx, rutaRrect(x, y, ancho, alto, e.radio), e.relleno);
  sinSombra(ctx);
  texto(
    ctx,
    e.cadena,
    x + e.padX,
    y + e.padY + caja(e.letra.tam, e.lh).base,
    e.letra,
    e.color,
  );
  ctx.restore();
}

/* ── Color ──────────────────────────────────────────────────────────────── */

const BLANCO = "#FFFFFF";
/** La tinta de las tarjetas blancas cuando el texto del estilo es claro. */
export const TINTA_TARJETA = "#13201A";

/** ¿Es un color con alfa (`rgba(...)`)? Esos no sirven sobre una tarjeta blanca. */
export function esTranslucido(color: string): boolean {
  return !hexARgb(color);
}

/**
 * El texto que va sobre una tarjeta blanca: el del estilo si se lee ahí, o la
 * tinta oscura si el estilo es de texto claro (Verde, Noche, Cielo, Bosque).
 */
export function tintaSobreBlanco(estilo: EstiloPoster): string {
  return contraste(estilo.texto, BLANCO) >= 4.5 ? estilo.texto : TINTA_TARJETA;
}

/**
 * El color de las etiquetas cuando se pinta sobre blanco (rejillas, líneas
 * punteadas). Las de los estilos oscuros son blanco translúcido, invisible
 * sobre la tarjeta: entonces se usa la tinta al 15 %.
 */
export function etiquetaSobreBlanco(estilo: EstiloPoster): string {
  return esTranslucido(estilo.etiquetaFondo)
    ? conAlfa(TINTA_TARJETA, 0.15)
    : estilo.etiquetaFondo;
}

/** De los dos colores, el que más contrasta con `fondo`. */
export function masContraste(fondo: string, a: string, b: string): string {
  return contraste(fondo, a) >= contraste(fondo, b) ? a : b;
}

/**
 * El primer color que se distingue de `fondo` (contraste de 1,5:1 o más).
 * Sirve para los adornos: un sol amarillo pálido sobre una tarjeta blanca o
 * una franja blanca junto a otra blanca. Si ninguno pasa, `reserva`.
 */
export function primeroVisible(
  fondo: string,
  colores: readonly string[],
  reserva: string,
): string {
  for (const color of colores) {
    if (esTranslucido(color) || esTranslucido(fondo)) return color;
    if (contraste(color, fondo) >= 1.5) return color;
  }
  return reserva;
}
