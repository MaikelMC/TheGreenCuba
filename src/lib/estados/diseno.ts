/**
 * «Otra versión»: propuestas de diseño, nunca datos.
 *
 * La IA solo puede proponer cosas de listas cerradas (franja, variante de
 * paleta, un titular sin cifras, una línea superior, un producto del negocio y
 * un sticker activo). Todo lo que llega se valida aquí; lo que no valide se
 * descarta y el cliente conserva su valor. Si la IA falla o tarda, el móvil
 * recorre combinaciones con `variacionLocal`.
 */

import { ESTADOS_FASE2 } from "@/config/estados-fase2";

import {
  CONTRASTE_GRANDE,
  CONTRASTE_TEXTO,
  FRANJAS_ESTADO,
  contraste,
  fondoParaTextoBlanco,
  mezclar,
  type FranjaEstado,
  type MarcaEstado,
} from "./marca";

export const VARIANTES_PALETA = ["base", "invertida", "acento_fuerte"] as const;
export type VariantePaleta = (typeof VARIANTES_PALETA)[number];

export interface Diseno {
  franja: FranjaEstado | null;
  variantePaleta: VariantePaleta | null;
  titular: string | null;
  lineaSuperior: string | null;
  productoDestacadoId: string | null;
  stickerId: string | null;
}

/** El titular no lleva cifras ni símbolos de moneda: los precios son del catálogo. */
export function limpiarTitular(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor
    .replace(/[0-9$€£¢%]/g, "")
    .replace(/\b(cup|usd|mlc|eur)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, ESTADOS_FASE2.maxTitularIa)
    .trim();
  return limpio || null;
}

function limpiarLinea(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor
    .replace(/[$€£¢]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, ESTADOS_FASE2.maxLineaSuperiorIa)
    .trim();
  return limpio || null;
}

export function limpiarDiseno(
  crudo: unknown,
  permitidos: {
    productoIds: ReadonlySet<string>;
    stickerIds: ReadonlySet<string>;
  },
): Diseno {
  const c = (crudo && typeof crudo === "object" ? crudo : {}) as Record<
    string,
    unknown
  >;
  const franja = (FRANJAS_ESTADO as readonly string[]).includes(String(c.franja))
    ? (c.franja as FranjaEstado)
    : null;
  const variantePaleta = (VARIANTES_PALETA as readonly string[]).includes(
    String(c.variantePaleta),
  )
    ? (c.variantePaleta as VariantePaleta)
    : null;
  const producto =
    typeof c.productoDestacadoId === "string" &&
    permitidos.productoIds.has(c.productoDestacadoId)
      ? c.productoDestacadoId
      : null;
  const sticker =
    typeof c.stickerId === "string" && permitidos.stickerIds.has(c.stickerId)
      ? c.stickerId
      : null;
  return {
    franja,
    variantePaleta,
    titular: limpiarTitular(c.titular),
    lineaSuperior: limpiarLinea(c.lineaSuperior),
    productoDestacadoId: producto,
    stickerId: sticker,
  };
}

/**
 * La combinación número `n` de franja × variante de paleta (0 = la original).
 * Es el respaldo en el móvil cuando la IA no responde.
 */
export function variacionLocal(n: number): {
  franja: FranjaEstado;
  variantePaleta: VariantePaleta;
} {
  const total = FRANJAS_ESTADO.length * VARIANTES_PALETA.length;
  const i = ((n % total) + total) % total;
  return {
    franja: FRANJAS_ESTADO[i % FRANJAS_ESTADO.length] as FranjaEstado,
    variantePaleta: VARIANTES_PALETA[
      Math.floor(i / FRANJAS_ESTADO.length) % VARIANTES_PALETA.length
    ] as VariantePaleta,
  };
}

/**
 * Aplica una propuesta a la marca. Solo se mueven el fondo y la franja: los
 * colores que llevan texto (superficie, acento, texto) no se tocan, así que no
 * puede salir nada ilegible. Si un fondo nuevo no llega al contraste, se queda
 * el de la marca.
 */
export function aplicarDiseno(
  marca: MarcaEstado,
  d: { franja?: FranjaEstado | null; variantePaleta?: VariantePaleta | null },
): MarcaEstado {
  let salida: MarcaEstado = { ...marca };
  if (d.franja) salida.franja = d.franja;

  if (d.variantePaleta === "invertida") {
    const fondo = fondoParaTextoBlanco(marca.secundario).color;
    salida = { ...salida, fondo, secundario: marca.fondo };
  } else if (d.variantePaleta === "acento_fuerte") {
    const fondo = fondoParaTextoBlanco(mezclar(marca.precio, "#000000", 0.35)).color;
    salida = { ...salida, fondo };
  }

  const legible =
    contraste(salida.superficie, salida.fondo) >= CONTRASTE_TEXTO &&
    contraste(salida.acento, salida.fondo) >= CONTRASTE_GRANDE;
  return legible ? salida : { ...salida, fondo: marca.fondo, secundario: marca.secundario };
}
