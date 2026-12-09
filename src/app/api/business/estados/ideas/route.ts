import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { frasesDeRespaldo } from "@/content/estados-frases";
import { accesoNegocio, respuestaSinAcceso } from "@/lib/admin-server";
import { trackEvent } from "@/lib/analytics/events";
import { chatJSON } from "@/lib/ai";
import { getAppUser } from "@/lib/auth/user";
import { db } from "@/lib/db";
import { categories, places } from "@/lib/db/schema";
import {
  IDEAS_POR_DIA,
  estadoDelServicio,
  tomarIdeaDelDia,
} from "@/lib/estados-server";
import { LARGO_MAX_FRASE, MAX_IDEAS, limpiarIdeas } from "@/lib/estados/validar";

/** Lo que se espera a la IA antes de responder con las frases de respaldo. */
const ESPERA_MS = 8_000;

/**
 * «Dame ideas»: frases cortas para el estado, pensadas para este negocio.
 *
 * Siempre responde con ideas usables: si la IA falla, tarda o devuelve algo
 * raro, se completan o se sustituyen por las de respaldo de su categoría. El
 * tope diario (10 por negocio, día de Cuba) se cuenta en la base y no por IP,
 * porque lo que cuesta es la llamada al proveedor, no quién la pide.
 */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido" }, { status: 400 });
  }

  const placeId = typeof body.placeId === "string" ? body.placeId.trim() : "";
  if (!placeId) {
    return NextResponse.json({ error: "Falta placeId" }, { status: 400 });
  }

  const user = await getAppUser();
  if (!user) return respuestaSinAcceso();

  const acceso = await accesoNegocio(user, placeId);
  if (!acceso) return respuestaSinAcceso();
  if (!acceso.esDueno && !acceso.permisos.includes("estados")) {
    return respuestaSinAcceso();
  }

  const servicio = await estadoDelServicio(placeId);
  if (!servicio.activo) {
    return NextResponse.json(
      { error: "Los estados de WhatsApp no están activos para este negocio." },
      { status: 403 },
    );
  }

  const [negocio] = await db
    .select({ nombre: places.name, categoria: categories.name })
    .from(places)
    .leftJoin(categories, eq(categories.id, places.categoryId))
    .where(eq(places.id, placeId))
    .limit(1);
  const respaldo = frasesDeRespaldo(negocio?.categoria);

  const registrar = (fuente: "ia" | "respaldo" | "tope") =>
    trackEvent({
      type: "estado_ideas_pedidas",
      userId: user.id,
      businessId: placeId,
      metadata: { fuente },
    });

  if (!(await tomarIdeaDelDia(placeId))) {
    registrar("tope");
    return NextResponse.json(
      {
        ideas: limpiarIdeas(respaldo),
        error: `Ya usaste las ${IDEAS_POR_DIA} ideas de hoy. Mañana hay más; mientras, aquí tienes unas frases.`,
      },
      { status: 429 },
    );
  }

  try {
    const { data } = await Promise.race([
      chatJSON<{ frases?: unknown }>({
        system:
          "Escribes estados de WhatsApp para pequeños negocios de Cuba. " +
          `Devuelve solo JSON: {"frases": [${MAX_IDEAS} textos]}. ` +
          `Cada frase en español de Cuba, de 2 a 6 palabras y como mucho ${LARGO_MAX_FRASE} caracteres, ` +
          "sin emojis, sin comillas y sin el nombre del negocio. Que anuncien algo concreto: " +
          "lo que hay hoy, horarios, ofertas o servicios.",
        user: `Negocio: ${negocio?.nombre ?? "sin nombre"}. Tipo: ${negocio?.categoria ?? "general"}.`,
        maxTokens: 300,
        temperature: 0.9,
        reasoningEffort: "low",
      }),
      new Promise<never>((_, rechazar) =>
        setTimeout(() => rechazar(new Error("tiempo agotado")), ESPERA_MS),
      ),
    ]);
    registrar("ia");
    return NextResponse.json({ ideas: limpiarIdeas(data.frases, respaldo) });
  } catch {
    registrar("respaldo");
    return NextResponse.json({ ideas: limpiarIdeas(respaldo) });
  }
}
