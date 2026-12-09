import {
  ajustarTamano,
  limitarLineas,
  type Medidor,
} from "./texto";

/**
 * Los gestos de dibujo que comparten las siete plantillas.
 *
 * Aquí se decide cómo se ve un título, una etiqueta girada, un chip o una
 * tarjeta; las plantillas solo dicen qué va y dónde. Todo se dibuja con la
 * fuente puesta por `fuente()` y sin depender de la app: este módulo no importa
 * React, Next ni la base.
 */

/** Familias propias del póster. Las carga `fuentes.ts` desde `public/fonts/`. */
export const FAMILIA_TITULO = "LV Poster Display";
export const FAMILIA_TEXTO = "LV Poster Text";

export type PesoFuente = 400 | 600 | 700 | 800;

/** La cadena `font` de canvas. */
export function fuente(
  tam: number,
  peso: PesoFuente = 700,
  familia: string = FAMILIA_TEXTO,
): string {
  return `${peso} ${Math.round(tam)}px "${familia}"`;
}

/** Rectángulo redondeado. `roundRect` no está en todos los navegadores. */
export function rrect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ancho: number,
  alto: number,
  radio: number,
): void {
  const r = Math.max(0, Math.min(radio, ancho / 2, alto / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + ancho - r, y);
  ctx.quadraticCurveTo(x + ancho, y, x + ancho, y + r);
  ctx.lineTo(x + ancho, y + alto - r);
  ctx.quadraticCurveTo(x + ancho, y + alto, x + ancho - r, y + alto);
  ctx.lineTo(x + r, y + alto);
  ctx.quadraticCurveTo(x, y + alto, x, y + alto - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function circulo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radio: number,
  color: string,
): void {
  ctx.beginPath();
  ctx.arc(x, y, radio, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

/** Un texto en una línea, encogido si no cabe. Devuelve el tamaño usado. */
export interface OpcionesTexto {
  x: number;
  y: number;
  tam: number;
  tamMin?: number;
  peso?: PesoFuente;
  familia?: string;
  color: string;
  align?: CanvasTextAlign;
  /** Si se pasa, la línea se encoge hasta caber. */
  maxAncho?: number;
}

export function dibujarTexto(
  ctx: CanvasRenderingContext2D,
  texto: string,
  opciones: OpcionesTexto,
): number {
  const {
    x,
    y,
    tam,
    tamMin = Math.max(12, tam * 0.4),
    peso = 700,
    familia = FAMILIA_TEXTO,
    color,
    align = "left",
    maxAncho,
  } = opciones;

  const tamFinal = maxAncho
    ? ajustarTamano(texto, {
        medir: (t, s) => {
          ctx.font = fuente(s, peso, familia);
          return ctx.measureText(t).width;
        },
        maxAncho,
        tamMax: tam,
        tamMin,
      })
    : tam;

  ctx.font = fuente(tamFinal, peso, familia);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(texto, x, y);
  return tamFinal;
}

export interface OpcionesParrafo extends Omit<OpcionesTexto, "maxAncho"> {
  maxAncho: number;
  maxLineas?: number;
  /** Múltiplo del tamaño para la distancia entre líneas. */
  interlineado?: number;
}

/**
 * Un texto de hasta `maxLineas`, centrado o alineado, que se encoge hasta
 * caber. Devuelve dónde terminó la última línea, para colocar lo siguiente.
 */
export function dibujarParrafo(
  ctx: CanvasRenderingContext2D,
  texto: string,
  opciones: OpcionesParrafo,
): { finY: number; tam: number; lineas: string[] } {
  const {
    x,
    y,
    tam,
    tamMin = Math.max(12, tam * 0.35),
    peso = 800,
    familia = FAMILIA_TITULO,
    color,
    align = "center",
    maxAncho,
    maxLineas = 2,
    interlineado = 1.05,
  } = opciones;

  let tamFinal = tam;
  let lineas: string[] = [];
  for (let s = tam; s >= tamMin; s -= 2) {
    ctx.font = fuente(s, peso, familia);
    lineas = limitarLineas(ctx as Medidor, texto, maxAncho, maxLineas);
    const cabe =
      lineas.length <= maxLineas &&
      lineas.every((l) => ctx.measureText(l).width <= maxAncho);
    tamFinal = s;
    if (cabe) break;
  }

  ctx.font = fuente(tamFinal, peso, familia);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  const paso = tamFinal * interlineado;
  lineas.forEach((linea, i) => ctx.fillText(linea, x, y + i * paso));

  return {
    finY: y + Math.max(0, lineas.length - 1) * paso,
    tam: tamFinal,
    lineas,
  };
}

export interface OpcionesEtiqueta {
  texto: string;
  /** Centro de la etiqueta, ya girada. */
  x: number;
  y: number;
  tam: number;
  relleno: string;
  color: string;
  rotacion?: number;
  /** Relleno horizontal, en múltiplos del tamaño. */
  padX?: number;
  /** Si la etiqueta es más ancha, se encoge hasta caber. */
  maxAncho?: number;
}

/**
 * La etiqueta de resalte: la palabra girada con la sombra suave.
 *
 * Se dibuja centrada en `x, y` y rotada alrededor de ese punto, que es lo que
 * permite colocarla sin calcular esquinas. Devuelve el tamaño de la caja sin
 * girar, por si la plantilla necesita reservar espacio.
 */
export function dibujarEtiqueta(
  ctx: CanvasRenderingContext2D,
  opciones: OpcionesEtiqueta,
): { ancho: number; alto: number } {
  const {
    texto,
    x,
    y,
    tam,
    relleno,
    color,
    rotacion = 0,
    padX = 0.55,
    maxAncho,
  } = opciones;

  let tamFinal = tam;
  let ancho = 0;
  for (; tamFinal >= 20; tamFinal -= 2) {
    ctx.font = fuente(tamFinal, 800, FAMILIA_TITULO);
    ancho = ctx.measureText(texto).width + tamFinal * padX * 2;
    if (!maxAncho || ancho <= maxAncho) break;
  }

  ctx.save();
  const alto = tamFinal * 1.55;
  const radio = Math.min(48, alto / 2);

  ctx.translate(x, y);
  ctx.rotate((rotacion * Math.PI) / 180);

  ctx.shadowColor = "rgba(15, 23, 42, 0.20)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  rrect(ctx, -ancho / 2, -alto / 2, ancho, alto, radio);
  ctx.fillStyle = relleno;
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(texto, 0, 2);
  ctx.restore();

  return { ancho, alto };
}

export interface OpcionesChips {
  chips: readonly string[];
  x: number;
  y: number;
  maxAncho: number;
  tam: number;
  relleno: string;
  color: string;
  /** Centrar cada fila en `x + maxAncho / 2`. */
  centrado?: boolean;
}

/**
 * Los chips opcionales, en varias filas. Devuelve la Y donde terminó la última.
 *
 * Se pinta texto con fondo redondeado y no una imagen: así los chips cambian de
 * color con el estilo sin preparar un asset por combinación.
 */
export function dibujarChips(
  ctx: CanvasRenderingContext2D,
  opciones: OpcionesChips,
): number {
  const { chips, x, y, maxAncho, tam, relleno, color, centrado = false } = opciones;
  const alto = tam * 1.95;
  const gap = tam * 0.5;
  const pad = tam * 0.7;
  const centro = x + maxAncho / 2;

  ctx.font = fuente(tam, 600, FAMILIA_TEXTO);
  ctx.textBaseline = "middle";

  let fila: { texto: string; ancho: number }[] = [];
  let filaAncho = 0;
  let cursorY = y + alto / 2;

  const pintarFila = () => {
    let desde = centrado ? centro - filaAncho / 2 : x;
    for (const chip of fila) {
      rrect(ctx, desde, cursorY - alto / 2, chip.ancho, alto, alto / 2);
      ctx.fillStyle = relleno;
      ctx.fill();
      ctx.fillStyle = color;
      ctx.textAlign = "center";
      ctx.fillText(chip.texto, desde + chip.ancho / 2, cursorY + 1);
      desde += chip.ancho + gap;
    }
    fila = [];
    filaAncho = 0;
    cursorY += alto + gap;
  };

  for (const texto of chips) {
    const ancho = ctx.measureText(texto).width + pad * 2;
    const siguiente = filaAncho === 0 ? ancho : filaAncho + gap + ancho;
    if (siguiente > maxAncho && fila.length > 0) pintarFila();
    fila.push({ texto, ancho });
    filaAncho = filaAncho === 0 ? ancho : filaAncho + gap + ancho;
  }
  if (fila.length > 0) pintarFila();

  return cursorY - gap - alto / 2;
}

export interface OpcionesTarjeta {
  x: number;
  y: number;
  ancho: number;
  alto: number;
  radio?: number;
  relleno?: string;
  sombra?: boolean;
}

/** La tarjeta blanca (agenda, productos) con su sombra. */
export function dibujarTarjeta(
  ctx: CanvasRenderingContext2D,
  opciones: OpcionesTarjeta,
): void {
  const {
    x,
    y,
    ancho,
    alto,
    radio = 40,
    relleno = "#FFFFFF",
    sombra = true,
  } = opciones;

  ctx.save();
  if (sombra) {
    ctx.shadowColor = "rgba(15, 23, 42, 0.16)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
  }
  rrect(ctx, x, y, ancho, alto, radio);
  ctx.fillStyle = relleno;
  ctx.fill();
  ctx.restore();
}

/** Las iniciales del negocio: dos letras como mucho. */
export function inicialesDe(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/** Línea discontinua entre dos puntos. */
export function lineaDiscontinua(
  ctx: CanvasRenderingContext2D,
  desde: { x: number; y: number },
  hasta: { x: number; y: number },
  color: string,
  grosor = 10,
  guion: [number, number] = [28, 22],
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = grosor;
  ctx.lineCap = "round";
  ctx.setLineDash(guion);
  ctx.beginPath();
  ctx.moveTo(desde.x, desde.y);
  ctx.lineTo(hasta.x, hasta.y);
  ctx.stroke();
  ctx.restore();
}

