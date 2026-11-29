import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { trackEvent, type AnalyticsEventType } from "@/lib/analytics/events";
import { getAppUser } from "@/lib/auth/user";
import { db } from "@/lib/db";
import { placeMetrics, places } from "@/lib/db/schema";
import { generateId } from "@/lib/utils";

/**
 * Registro de métricas de negocio desde el cliente.
 *
 * Es público a propósito: lo llaman visitantes sin sesión al abrir una ficha o
 * tocar un pin, y pedirles autenticación dejaría fuera a casi todo el tráfico.
 * El riesgo —que alguien infle los contadores a mano— existe y se acepta:
 * son rankings de panel, no pagos. La validación se limita a que el `kind`
 * exista y el cuerpo sea razonable.
 *
 * La fila se crea al primer evento con `onConflictDoUpdate`: `place_id` es
 * único y el contador se incrementa en SQL (`views + 1`), no en JavaScript,
 * para que dos peticiones simultáneas no se pisen.
 */

/**
 * `kind` del cliente → columna de `place_metrics`.
 *
 * `key` es la **propiedad de TypeScript**, no el nombre de la columna en la
 * base, y la distinción no es cosmética: Drizzle arma el `SET` del conflicto
 * por propiedad, así que una clave como `ai_matches` se descarta en silencio.
 * Ese fue el fallo real —`ai_matches`, `map_clicks` y `route_requests` llevaban
 * meses sin subir mientras `views`, `saves` y `shares` sí, porque en esas tres
 * la propiedad y la columna se llaman igual—. El `updated_at` automático hacía
 * que la fila pareciera recién escrita.
 */
const KINDS = {
  view: { column: placeMetrics.views, key: "views" },
  map_click: { column: placeMetrics.mapClicks, key: "mapClicks" },
  route: { column: placeMetrics.routeRequests, key: "routeRequests" },
  ai_match: { column: placeMetrics.aiMatches, key: "aiMatches" },
  save: { column: placeMetrics.saves, key: "saves" },
  share: { column: placeMetrics.shares, key: "shares" },
} satisfies Record<
  string,
  { column: PgColumn; key: keyof typeof placeMetrics.$inferInsert }
>;

/**
 * El mismo gesto, traducido al vocabulario de eventos internos.
 *
 * `share` no tiene equivalente a propósito: compartir no es una acción sobre el
 * negocio que el panel necesite medir. `route` y `map_click` son los dos «cómo
 * llegar» y caen en el mismo tipo — separarlos pedía dos eventos que el
 * dashboard nunca distinguiría.
 */
const EVENT_BY_KIND: Record<string, AnalyticsEventType> = {
  view: "business_viewed",
  map_click: "business_map_clicked",
  route: "business_map_clicked",
  ai_match: "business_impression",
  save: "place_saved",
};

/**
 * La atribución que manda el cliente en el cuerpo.
 *
 * Antes se leía de una cookie `lv_utm`; se quitó para que la única cookie del
 * sitio sea la de sesión. Se acota cada valor para que un cuerpo hostil no
 * meta texto arbitrario en `analytics_events`.
 */
function leerUtm(value: unknown): {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
} {
  const vacio = { utm_source: null, utm_medium: null, utm_campaign: null };
  if (!value || typeof value !== "object") return vacio;
  const datos = value as Record<string, unknown>;
  const texto = (clave: string): string | null => {
    const v = datos[clave];
    return typeof v === "string" && v.length > 0 ? v.slice(0, 200) : null;
  };
  return {
    utm_source: texto("utm_source"),
    utm_medium: texto("utm_medium"),
    utm_campaign: texto("utm_campaign"),
  };
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    placeId?: unknown;
    kind?: unknown;
    utm?: unknown;
  } | null;

  const placeId = typeof body?.placeId === "string" ? body.placeId.trim() : "";
  if (!placeId || placeId.length > 64) {
    return NextResponse.json({ error: "placeId inválido" }, { status: 400 });
  }
  const entrada =
    typeof body?.kind === "string"
      ? KINDS[body.kind as keyof typeof KINDS]
      : undefined;
  if (!entrada) {
    return NextResponse.json({ error: "kind inválido" }, { status: 400 });
  }

  // Get province and categoryId for the place
  const placeData = await db
    .select({ province: places.province, categoryId: places.categoryId })
    .from(places)
    .where(sql`${places.id} = ${placeId}`)
    .limit(1);

  const province = placeData[0]?.province ?? "";
  const categoryId = placeData[0]?.categoryId ?? "";

  try {
    await db
      .insert(placeMetrics)
      .values({
        id: generateId(),
        placeId,
        province,
        categoryId,
      })
      .onConflictDoUpdate({
        target: placeMetrics.placeId,
        set: {
          [entrada.key]: sql`${entrada.column} + 1`,
          province: province, // Ensure province is updated (though it shouldn't change)
          categoryId: categoryId, // Ensure categoryId is updated (though it shouldn't change)
        },
      });
  } catch (error) {
    /* Métrica perdida, no página rota: el visitante no debe enterarse. Un
       `placeId` que ya no existe (negocio borrado) cae aquí y se ignora. */
    console.error(
      "[metrics] No se pudo registrar el evento:",
      error instanceof Error ? error.message : error,
    );
  }

  /* El mismo gesto alimenta el evento interno, sin una petición extra: esta
     ruta ya la llama el cliente. El usuario se resuelve aquí, no se acepta del
     cuerpo. */
  const internalType =
    typeof body?.kind === "string" ? EVENT_BY_KIND[body.kind] : undefined;
  if (internalType) {
    const user = await getAppUser().catch(() => null);
    const utm = leerUtm(body?.utm);

    trackEvent({
      type: internalType,
      userId: user?.id ?? null,
      businessId: placeId,
      source: utm.utm_source,
      medium: utm.utm_medium,
      campaign: utm.utm_campaign,
    });
  }

  return NextResponse.json({ ok: true });
}
