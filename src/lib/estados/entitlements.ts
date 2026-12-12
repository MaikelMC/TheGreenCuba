/**
 * Quién puede usar los bloques de la fase 2 que traen datos del catálogo.
 *
 * Parte pura y sin base de datos: `decidirEntitlements` recibe lo ya leído
 * (flag, override de fundador, plan, módulos, pack a medida) y devuelve la
 * decisión. La lectura vive en `estados-entitlements-server.ts`.
 *
 * Con el flag `ESTADOS_PREMIUM_LOCK` apagado todo está desbloqueado, como hoy.
 * Tener **cualquiera** de las piezas desbloquea **todos** los bloques.
 */

import { PREMIUM_ESTADOS, type BloquePremiumEstados } from "@/config/estados-fase2";

export interface EntradaEntitlements {
  /** El flag global está encendido. */
  lock: boolean;
  /** `places.estados_premium_hasta`: override de Negocios Fundadores. */
  premiumHasta: Date | null;
  /** `gratis`, `esencial`, `publicidad_max`, `pro`… */
  plan: string;
  /** Módulos sueltos vigentes (`menu_pro`, `pedidos_reservas`…). */
  modulos: readonly string[];
  /** Tiene un pack a medida vigente. */
  packMedida: boolean;
  ahora?: Date;
}

export interface EstadosEntitlements {
  unlocked: boolean;
  /** Por qué: `flag_apagado`, `fundador`, `plan:pro`, `menu_pro`, `pack_a_medida`. */
  via: string | null;
  premiumBlocks: readonly BloquePremiumEstados[];
  unlockWith: readonly string[];
  recommended: Readonly<Record<string, string>>;
}

/** Los módulos del catálogo que valen por «Reservas» o «Pedidos». */
const MODULOS_QUE_DESBLOQUEAN = ["menu_pro", "pedidos_reservas"];

export function decidirEntitlements(e: EntradaEntitlements): EstadosEntitlements {
  const ahora = e.ahora ?? new Date();
  let via: string | null = null;

  if (!e.lock) via = "flag_apagado";
  else if (e.premiumHasta && e.premiumHasta.getTime() > ahora.getTime()) via = "fundador";
  else if (e.plan !== "gratis") via = `plan:${e.plan}`;
  else {
    via = MODULOS_QUE_DESBLOQUEAN.find((m) => e.modulos.includes(m)) ?? null;
    if (!via && e.packMedida) via = "pack_a_medida";
  }

  return {
    unlocked: via !== null,
    via,
    premiumBlocks: PREMIUM_ESTADOS.premiumBlocks,
    unlockWith: PREMIUM_ESTADOS.unlockWith,
    recommended: PREMIUM_ESTADOS.recommendedUnlock,
  };
}

/** ¿Está este bloque bloqueado para este negocio? */
export function bloqueado(
  ent: Pick<EstadosEntitlements, "unlocked" | "premiumBlocks">,
  bloque: BloquePremiumEstados,
): boolean {
  return !ent.unlocked && ent.premiumBlocks.includes(bloque);
}

/** El texto de ayuda de un bloque cerrado. */
export const TEXTO_DESBLOQUEO =
  "Se activa con Menú Pro, Reservas, Pedidos o un pack.";
