import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import type { BloquePremiumEstados } from "@/config/estados-fase2";
import { db } from "@/lib/db";
import { places } from "@/lib/db/schema";
import {
  bloqueado,
  decidirEntitlements,
  TEXTO_DESBLOQUEO,
  type EstadosEntitlements,
} from "@/lib/estados/entitlements";
import {
  modulosDe,
  packMedidaVigenteDe,
  planEfectivoDe,
} from "@/lib/plans-server";

/**
 * El interruptor global del bloqueo. Apagado por defecto: con él apagado todo
 * queda desbloqueado, como antes. Se enciende con `ESTADOS_PREMIUM_LOCK=1`.
 * ponytail: es una variable de entorno (cambiarla pide redeploy); pasarla a una
 * tabla editable desde /admin cuando haga falta encenderla sin desplegar.
 */
function lockActivo(): boolean {
  const v = process.env.ESTADOS_PREMIUM_LOCK?.trim().toLowerCase();
  return v === "1" || v === "true";
}

/** Un minuto: el desbloqueo al pagar llega sin pelearse con la caché. */
const CACHE_MS = 60_000;
const cache = new Map<string, { hasta: number; valor: EstadosEntitlements }>();

/** Limpia la caché de un negocio (al contratar, vencer o cancelar una pieza). */
export function limpiarEntitlements(negocioId: string): void {
  cache.delete(negocioId);
}

export async function getEstadosEntitlements(
  negocioId: string,
): Promise<EstadosEntitlements> {
  if (!lockActivo()) {
    return decidirEntitlements({
      lock: false,
      premiumHasta: null,
      plan: "gratis",
      modulos: [],
      packMedida: false,
    });
  }

  const ahora = Date.now();
  const guardado = cache.get(negocioId);
  if (guardado && guardado.hasta > ahora) return guardado.valor;

  const [fila] = await db
    .select({ hasta: places.estadosPremiumHasta })
    .from(places)
    .where(eq(places.id, negocioId))
    .limit(1);
  const [plan, modulos, pack] = await Promise.all([
    planEfectivoDe(negocioId),
    modulosDe(negocioId),
    packMedidaVigenteDe(negocioId),
  ]);
  const valor = decidirEntitlements({
    lock: true,
    premiumHasta: fila?.hasta ?? null,
    plan,
    modulos,
    packMedida: pack !== null,
  });
  cache.set(negocioId, { hasta: ahora + CACHE_MS, valor });
  return valor;
}

/** ¿Está este bloque cerrado para el negocio? */
export async function bloqueDeEstadosCerrado(
  negocioId: string,
  bloque: BloquePremiumEstados,
): Promise<boolean> {
  return bloqueado(await getEstadosEntitlements(negocioId), bloque);
}

/** El 403 de los endpoints de datos: `ESTADOS_PREMIUM_REQUIRED`. */
export async function respuestaPremiumRequerida(
  negocioId: string,
  bloque: BloquePremiumEstados,
): Promise<NextResponse> {
  const ent = await getEstadosEntitlements(negocioId);
  return NextResponse.json(
    {
      error: {
        code: "ESTADOS_PREMIUM_REQUIRED",
        message: TEXTO_DESBLOQUEO,
        block: bloque,
        unlockWith: ent.unlockWith,
        recommended: ent.recommended[bloque] ?? null,
      },
    },
    { status: 403 },
  );
}
