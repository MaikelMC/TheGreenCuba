/**
 * Color y contraste de la marca de un negocio.
 *
 * Genérico a propósito: hoy lo usan la tarjeta de cliente frecuente y el
 * póster de los estados, y lo usará la app del negocio. Sin React ni base de
 * datos, para que lo lean el servidor, el panel y los tests.
 *
 * Los umbrales son los de WCAG: 4,5:1 para texto y 3:1 para piezas de
 * interfaz (sellos, botones, el borde de la tarjeta contra la página).
 */

const HEX = /^#?([0-9a-f]{6})$/i;

/** El verde de La Verde: el color de quien todavía no eligió el suyo. */
export const VERDE_LA_VERDE = "#0F7A41";

/** Fondo de página en modo claro (`sand`). */
export const PAGINA_CLARA = "#F6F3EC";

/** Fondo de página en modo oscuro (ver `globals.css`). */
export const PAGINA_OSCURA = "#08130D";

export const CONTRASTE_TEXTO = 4.5;
export const CONTRASTE_PIEZA = 3;

/** `#16A34A` → `[22, 163, 74]`. `null` si no es un hex de seis dígitos. */
export function hexARgb(hex: string): [number, number, number] | null {
  const m = HEX.exec(hex.trim());
  if (!m) return null;
  const n = Number.parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `[22,163,74]` → `#16A34A`. */
export function rgbAHex([r, g, b]: [number, number, number]): string {
  const par = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${par(r)}${par(g)}${par(b)}`.toUpperCase();
}

/** `16a34a` o `#16a34a` → `#16A34A`. `null` si no es un hex de seis dígitos. */
export function normalizarHex(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const rgb = hexARgb(valor);
  return rgb ? rgbAHex(rgb) : null;
}

/** Luminancia relativa según WCAG. */
export function luminancia(hex: string): number {
  const rgb = hexARgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Ratio de contraste entre dos colores, de 1 a 21. */
export function contraste(a: string, b: string): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  const claro = Math.max(la, lb);
  const oscuro = Math.min(la, lb);
  return (claro + 0.05) / (oscuro + 0.05);
}

/** `#16A34A` + 0.2 → `rgba(22,163,74,0.2)`. Si no es hex, lo devuelve tal cual. */
export function conAlfa(hex: string, alfa: number): string {
  const rgb = hexARgb(hex);
  return rgb ? `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alfa})` : hex;
}

/** Mezcla `hex` con blanco (factor > 0) o con negro (factor < 0). */
export function mezclar(hex: string, factor: number): string {
  const rgb = hexARgb(hex);
  if (!rgb) return hex;
  const destino = factor >= 0 ? 255 : 0;
  const t = Math.min(1, Math.abs(factor));
  return rgbAHex(
    rgb.map((c) => c + (destino - c) * t) as [number, number, number],
  );
}

/** El blanco o el negro que mejor se lee sobre `fondo`. */
export function textoLegible(fondo: string): string {
  return contraste(fondo, "#FFFFFF") >= contraste(fondo, "#13201A")
    ? "#FFFFFF"
    : "#13201A";
}

/**
 * Oscurece o aclara `fondo` hasta que `texto` se lea a 4,5:1.
 *
 * El color es libre y puede ser un amarillo pálido que deja el blanco
 * ilegible. En vez de rechazarlo, se mueve el fondo lo justo —hacia el negro
 * si el texto es claro, hacia el blanco si es oscuro— y se conserva el tono.
 */
export function fondoLegible(fondo: string, texto: string): string {
  if (contraste(fondo, texto) >= CONTRASTE_TEXTO) return fondo;
  const haciaBlanco = luminancia(texto) < 0.5;
  let actual = fondo;
  for (let paso = 1; paso <= 20; paso += 1) {
    actual = mezclar(fondo, haciaBlanco ? paso / 20 : -paso / 20);
    if (contraste(actual, texto) >= CONTRASTE_TEXTO) return actual;
  }
  return haciaBlanco ? "#FFFFFF" : "#000000";
}

/* ── Variantes de una marca ─────────────────────────────────────────────── */

/** Un fondo de marca con el texto que va encima. */
export interface VarianteColor {
  fondo: string;
  texto: string;
}

/**
 * El color de marca listo para pintarse sobre `pagina`.
 *
 * Pide las dos cosas a la vez: el texto encima a 4,5:1 y el bloque contra la
 * página a 3:1. Si el color tal cual no llega, se mueve en pasos del 5 % hacia
 * donde gana contraste con la página —más oscuro en modo claro, más claro en
 * modo oscuro— y se elige otra vez el texto. Siempre converge: en el extremo
 * queda negro con texto blanco, o blanco con texto oscuro.
 */
export function varianteSobre(base: string, pagina: string): VarianteColor {
  const haciaBlanco = luminancia(pagina) < 0.5;
  for (let paso = 0; paso <= 20; paso += 1) {
    const fondo = paso === 0 ? base : mezclar(base, (haciaBlanco ? 1 : -1) * (paso / 20));
    const texto = textoLegible(fondo);
    if (
      contraste(fondo, texto) >= CONTRASTE_TEXTO &&
      contraste(fondo, pagina) >= CONTRASTE_PIEZA
    ) {
      return { fondo, texto };
    }
  }
  /* No debería llegar aquí; si llega, al menos el texto se lee. */
  const texto = textoLegible(base);
  return { fondo: fondoLegible(base, texto), texto };
}

export interface ColoresMarca {
  /** El color elegido, normalizado. */
  base: string;
  /** Para la página clara. */
  claro: VarianteColor;
  /** Para la página oscura. */
  oscuro: VarianteColor;
  /**
   * Si el color elegido no se puede usar tal cual en modo claro. Es lo que
   * dispara «Lo oscurecimos un poco…»: el modo claro es el que el dueño ve
   * por defecto, y el oscuro se ajusta solo sin preguntar.
   */
  ajustado: boolean;
}

/** Las dos variantes de un color. `null` si no es un hex válido. */
export function coloresDeMarca(color: string): ColoresMarca | null {
  const base = normalizarHex(color);
  if (!base) return null;
  const claro = varianteSobre(base, PAGINA_CLARA);
  const oscuro = varianteSobre(base, PAGINA_OSCURA);
  return { base, claro, oscuro, ajustado: claro.fondo !== base };
}

/**
 * Colores de sugerencia que se leen bien tal cual en modo claro.
 * `color.test.ts` comprueba que ninguno necesita ajuste.
 */
export const PALETA_SUGERIDA = [
  VERDE_LA_VERDE,
  "#B9431A",
  "#1D4ED8",
  "#7C3AED",
  "#BE185D",
  "#0F766E",
  "#92400E",
  "#1F2937",
] as const;

/* ── Colores de un logo ─────────────────────────────────────────────────── */

/**
 * Los colores con más presencia en una imagen RGBA, sin blancos, negros ni
 * grises casi puros.
 *
 * Agrupa los píxeles en cubos de 16 niveles por canal, ordena los cubos por
 * cuántos píxeles tienen y devuelve el color medio de cada uno. Descarta los
 * transparentes (el fondo de un PNG), los cubos con menos del 1 % de los
 * píxeles útiles (bordes suavizados) y los que se parecen demasiado a uno ya
 * elegido, para que no salgan cinco naranjas casi iguales.
 */
export function coloresDominantes(rgba: Uint8Array, maximo = 5): string[] {
  const cubos = new Map<number, { n: number; r: number; g: number; b: number }>();
  let utiles = 0;

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const r = rgba[i]!;
    const g = rgba[i + 1]!;
    const b = rgba[i + 2]!;
    const a = rgba[i + 3]!;
    if (a < 128) continue;
    const mayor = Math.max(r, g, b);
    const menor = Math.min(r, g, b);
    if (mayor < 40) continue; // casi negro
    if (menor > 215) continue; // casi blanco
    if (mayor - menor < 28) continue; // gris
    utiles += 1;
    const clave = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const cubo = cubos.get(clave);
    if (cubo) {
      cubo.n += 1;
      cubo.r += r;
      cubo.g += g;
      cubo.b += b;
    } else {
      cubos.set(clave, { n: 1, r, g, b });
    }
  }

  if (utiles === 0) return [];
  const minimo = utiles * 0.01;
  const elegidos: [number, number, number][] = [];
  const ordenados = [...cubos.values()].sort((x, y) => y.n - x.n);

  for (const cubo of ordenados) {
    if (cubo.n < minimo || elegidos.length >= maximo) break;
    const color: [number, number, number] = [cubo.r / cubo.n, cubo.g / cubo.n, cubo.b / cubo.n];
    const parecido = elegidos.some(
      (e) => Math.hypot(e[0] - color[0], e[1] - color[1], e[2] - color[2]) < 48,
    );
    if (!parecido) elegidos.push(color);
  }

  return elegidos.map(rgbAHex);
}
