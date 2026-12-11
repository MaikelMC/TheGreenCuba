/**
 * Cómo se ve la tarjeta de cliente frecuente de un negocio: su color y su
 * sello.
 *
 * Es solo de la tarjeta: no toca `places.color_marca`, que es el color de la
 * portada y de los estados. Se guarda en `places.tarjeta_apariencia` con las
 * variantes ya calculadas, para no recalcularlas en cada visita del cliente.
 */

import {
  coloresDeMarca,
  normalizarHex,
  VERDE_LA_VERDE,
  type VarianteColor,
} from "./marca/color";
import type { TipoNegocio } from "./ficha/tipos";
import { esSelloTarjeta, selloDe, type SelloTarjeta } from "./tarjeta-tipos";

/** Días en los que se puede volver al color anterior. */
export const DIAS_DESHACER_COLOR = 7;

export interface AparienciaTarjeta {
  /** El color elegido por el dueño. `null` = todavía no eligió. */
  color: string | null;
  /** Variantes del color elegido, calculadas al guardar. */
  claro: VarianteColor | null;
  oscuro: VarianteColor | null;
  /** El color de antes del último cambio. `null` = no había color elegido. */
  anterior: string | null;
  /** ISO del último cambio de color. */
  cambiadoEn: string | null;
  /** El sello elegido. `null` = el de su tipo. */
  sello: SelloTarjeta | null;
  /** Colores sacados del logo, con la URL de la que salieron. */
  logo: { url: string; colores: string[] } | null;
}

export const APARIENCIA_VACIA: AparienciaTarjeta = {
  color: null,
  claro: null,
  oscuro: null,
  anterior: null,
  cambiadoEn: null,
  sello: null,
  logo: null,
};

function esVariante(valor: unknown): valor is VarianteColor {
  if (!valor || typeof valor !== "object") return false;
  const v = valor as Partial<VarianteColor>;
  return Boolean(normalizarHex(v.fondo) && normalizarHex(v.texto));
}

/** Lee el jsonb con cuidado: un valor raro cuenta como «sin elegir». */
export function leerApariencia(valor: unknown): AparienciaTarjeta {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return APARIENCIA_VACIA;
  const v = valor as Partial<AparienciaTarjeta>;
  const color = normalizarHex(v.color);
  let claro = esVariante(v.claro) ? v.claro : null;
  let oscuro = esVariante(v.oscuro) ? v.oscuro : null;
  /* Solo se recalcula si el jsonb llegó sin variantes. */
  if (color && (!claro || !oscuro)) {
    const colores = coloresDeMarca(color)!;
    claro = colores.claro;
    oscuro = colores.oscuro;
  }
  const logo =
    v.logo && typeof v.logo.url === "string" && Array.isArray(v.logo.colores)
      ? { url: v.logo.url, colores: v.logo.colores.filter((c) => typeof c === "string") }
      : null;
  return {
    color,
    claro: color ? claro : null,
    oscuro: color ? oscuro : null,
    anterior: typeof v.anterior === "string" ? v.anterior : null,
    cambiadoEn: typeof v.cambiadoEn === "string" ? v.cambiadoEn : null,
    sello: esSelloTarjeta(v.sello) ? v.sello : null,
    logo,
  };
}

/** Lo que se pinta: siempre hay color y sello. */
export interface AparienciaEfectiva {
  base: string;
  claro: VarianteColor;
  oscuro: VarianteColor;
  sello: SelloTarjeta;
  /** De dónde sale el color, para el aviso del panel. */
  origen: "elegido" | "logo" | "la_verde";
}

/**
 * El color y el sello que ve el cliente.
 *
 * Sin color elegido se usa el primero del logo y, sin logo, el verde de La
 * Verde. Las variantes del fallback se calculan aquí: son baratas y no hay
 * nada guardado que leer.
 */
export function aparienciaEfectiva(
  apariencia: AparienciaTarjeta,
  tipo: TipoNegocio | null | undefined,
): AparienciaEfectiva {
  const sello = selloDe(tipo, apariencia.sello);
  if (apariencia.color && apariencia.claro && apariencia.oscuro) {
    return {
      base: apariencia.color,
      claro: apariencia.claro,
      oscuro: apariencia.oscuro,
      sello,
      origen: "elegido",
    };
  }
  const delLogo = apariencia.logo?.colores[0];
  const colores = coloresDeMarca(delLogo ?? VERDE_LA_VERDE)!;
  return {
    base: colores.base,
    claro: colores.claro,
    oscuro: colores.oscuro,
    sello,
    origen: delLogo ? "logo" : "la_verde",
  };
}

/** Si todavía se puede volver al color anterior. */
export function puedeDeshacerColor(apariencia: AparienciaTarjeta, ahora = new Date()): boolean {
  if (!apariencia.cambiadoEn) return false;
  const cambio = Date.parse(apariencia.cambiadoEn);
  if (!Number.isFinite(cambio)) return false;
  return ahora.getTime() - cambio <= DIAS_DESHACER_COLOR * 86_400_000;
}

export type CambioColor =
  | { ok: true; apariencia: AparienciaTarjeta }
  | { ok: false; error: string };

/**
 * Aplica un color nuevo.
 *
 * Rechaza el color que en modo claro no se lee tal cual: el panel ya le
 * propuso al dueño la versión ajustada, y lo que llega aquí tiene que ser
 * esa. Así nunca queda guardado un color con texto ilegible.
 */
export function cambiarColor(
  actual: AparienciaTarjeta,
  color: string,
  ahora = new Date(),
): CambioColor {
  const colores = coloresDeMarca(color);
  if (!colores) return { ok: false, error: "Ese color no es válido. Usa el formato #RRGGBB." };
  if (colores.ajustado) {
    return {
      ok: false,
      error: "Con ese color el texto no se lee bien. Usa la versión ajustada que te proponemos.",
    };
  }
  if (colores.base === actual.color) return { ok: true, apariencia: actual };
  return {
    ok: true,
    apariencia: {
      ...actual,
      color: colores.base,
      claro: colores.claro,
      oscuro: colores.oscuro,
      anterior: actual.color,
      cambiadoEn: ahora.toISOString(),
    },
  };
}

/** Vuelve al color anterior. `null` si ya pasaron los días o no hay cambio. */
export function deshacerColor(
  actual: AparienciaTarjeta,
  ahora = new Date(),
): AparienciaTarjeta | null {
  if (!puedeDeshacerColor(actual, ahora)) return null;
  const colores = actual.anterior ? coloresDeMarca(actual.anterior) : null;
  return {
    ...actual,
    color: colores?.base ?? null,
    claro: colores?.claro ?? null,
    oscuro: colores?.oscuro ?? null,
    anterior: null,
    cambiadoEn: null,
  };
}
