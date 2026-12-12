import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { ESTADOS_FASE2 } from "@/config/estados-fase2";
import { accesoNegocio, respuestaSinAcceso } from "@/lib/admin-server";
import { trackEvent } from "@/lib/analytics/events";
import { chatJSON } from "@/lib/ai";
import { getAppUser } from "@/lib/auth/user";
import { db } from "@/lib/db";
import { places } from "@/lib/db/schema";
import { estaAgotado } from "@/lib/disponibilidad";
import { tomarDisenoDelDia } from "@/lib/estados-server";
import { VARIANTES_PALETA, limpiarDiseno } from "@/lib/estados/diseno";
import { FRANJAS_ESTADO } from "@/lib/estados/marca";
import { fase2Activa } from "@/lib/estados/marca-server";
import { listarStickersPublicos } from "@/lib/stickers-server";

/**
 * «Otra versión»: una propuesta de diseño de la IA, validada contra listas
 * cerradas. **Nunca** toca datos: ni precios, ni nombres, ni disponibilidad.
 *
 * Responde siempre 200 con `fuente`: `"ia"` y la propuesta, o `"local"` sin
 * propuesta cuando la IA falla, tarda más de 8 s o el negocio gastó sus 20 del
 * día; entonces el móvil recorre combinaciones por su cuenta, que es gratis.
 */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido" }, { status: 400 });
  }
  const placeId = typeof body.placeId === "string" ? body.placeId.trim() : "";
  if (!placeId) return NextResponse.json({ error: "Falta placeId" }, { status: 400 });
  const kind = typeof body.kind === "string" ? body.kind.slice(0, 20) : "";

  const user = await getAppUser();
  if (!user) return await respuestaSinAcceso();
  const acceso = await accesoNegocio(user, placeId);
  if (!acceso) return await respuestaSinAcceso();
  if (!acceso.esDueno && !acceso.permisos.includes("estados")) {
    return await respuestaSinAcceso();
  }
  if (!(await fase2Activa(placeId))) {
    return NextResponse.json(
      { error: "La fase 2 de los estados no está activa para este negocio." },
      { status: 403 },
    );
  }

  const registrar = (fuente: "ia" | "local" | "tope") =>
    trackEvent({
      type: "estado_otra_version",
      userId: user.id,
      businessId: placeId,
      metadata: { fuente, kind },
    });

  if (!(await tomarDisenoDelDia(placeId))) {
    registrar("tope");
    return NextResponse.json({ fuente: "local", diseno: null, tope: true });
  }

  const [fila] = await db
    .select({ nombre: places.name, menu: places.menu })
    .from(places)
    .where(eq(places.id, placeId))
    .limit(1);
  const ahora = Date.now();
  const productos = (fila?.menu ?? [])
    .filter((p) => !p.oculto && p.name.trim())
    .map((p, i) => ({
      id: p.id ?? `menu-${i}`,
      nombre: p.name.trim(),
      libre: !estaAgotado(p, ahora),
    }))
    .filter((p) => p.libre)
    .slice(0, 40);
  const stickers = (await listarStickersPublicos()).stickers.slice(0, 40);

  try {
    const { data } = await Promise.race([
      chatJSON<unknown>({
        system:
          "Propones el diseño de un estado de WhatsApp para un negocio de Cuba. " +
          "Devuelve solo JSON con estas claves y valores de listas cerradas: " +
          `{"franja": "${FRANJAS_ESTADO.join(" | ")}", ` +
          `"variantePaleta": "${VARIANTES_PALETA.join(" | ")}", ` +
          `"titular": "máximo ${ESTADOS_FASE2.maxTitularIa} caracteres, sin números, sin precios ni monedas", ` +
          `"lineaSuperior": "máximo ${ESTADOS_FASE2.maxLineaSuperiorIa} caracteres, en mayúsculas", ` +
          '"productoDestacadoId": "un id de la lista de productos o null", ' +
          '"stickerId": "un id de la lista de stickers o null"}. ' +
          "No inventes ids. No escribas ningún precio.",
        user:
          `Negocio: ${fila?.nombre ?? "sin nombre"}. Tipo de estado: ${kind || "general"}.\n` +
          `Productos: ${JSON.stringify(productos.map((p) => ({ id: p.id, nombre: p.nombre })))}\n` +
          `Stickers: ${JSON.stringify(stickers.map((s) => ({ id: s.id, nombre: s.nombre })))}`,
        maxTokens: 300,
        temperature: 0.9,
        reasoningEffort: "low",
      }),
      new Promise<never>((_, rechazar) =>
        setTimeout(() => rechazar(new Error("tiempo agotado")), ESTADOS_FASE2.esperaIaMs),
      ),
    ]);
    const diseno = limpiarDiseno(data, {
      productoIds: new Set(productos.map((p) => p.id)),
      stickerIds: new Set(stickers.map((s) => s.id)),
    });
    registrar("ia");
    const sticker = stickers.find((s) => s.id === diseno.stickerId);
    return NextResponse.json({
      fuente: "ia",
      diseno,
      stickerNombre: sticker?.nombre ?? null,
    });
  } catch {
    registrar("local");
    return NextResponse.json({ fuente: "local", diseno: null });
  }
}
