import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";

import { accesoNegocio, respuestaSinAcceso } from "@/lib/admin-server";
import { getAppUser } from "@/lib/auth/user";
import { db } from "@/lib/db";
import { ofertas } from "@/lib/db/schema";
import { fase2Activa } from "@/lib/estados/marca-server";
import {
  finDeVigencia,
  leerVigencia,
  validarPrecioOferta,
  vigenciaValida,
} from "@/lib/estados/oferta";
import { trackEvent } from "@/lib/analytics/events";
import { cargarCatalogo } from "@/lib/catalogo-server";
import { limite, puede } from "@/lib/plans-server";
import { textoBloqueo } from "@/lib/plans";
import { productosDe } from "@/lib/productos-server";
import { generateId } from "@/lib/utils";
import {
  bloqueDeEstadosCerrado,
  respuestaPremiumRequerida,
} from "@/lib/estados-entitlements-server";

/**
 * «¿Publicarla también en tu catálogo?»: crea la oferta del estado en el
 * sistema de ofertas de siempre (`ofertas`), con las mismas reglas que el
 * guardado del panel: pieza `ofertas_flash`, tope del plan, producto de la
 * carta y precio menor que el normal.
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

  if (await bloqueDeEstadosCerrado(placeId, "oferta_catalogo")) {
    return await respuestaPremiumRequerida(placeId, "oferta_catalogo");
  }

  const productoId = typeof body.productoId === "string" ? body.productoId : "";
  const carta = await productosDe(placeId);
  const producto = carta.find((p) => p.id === productoId);
  if (!producto) {
    return NextResponse.json({ error: "Ese producto ya no está en tu carta." }, { status: 400 });
  }
  const precio = validarPrecioOferta(
    producto.price,
    typeof body.precioOferta === "string" ? body.precioOferta : "",
  );
  if (!precio.ok) return NextResponse.json({ error: precio.error }, { status: 400 });
  const vigencia = leerVigencia(body.vigencia);
  if (!vigencia || !vigenciaValida(vigencia)) {
    return NextResponse.json({ error: "La vigencia de la oferta no es válida." }, { status: 400 });
  }

  if (!(await puede(placeId, "ofertas_flash"))) {
    const via = textoBloqueo("ofertas_flash", await cargarCatalogo());
    return NextResponse.json(
      { error: `Las ofertas flash no entran en tu plan. ${via}.` },
      { status: 403 },
    );
  }

  const ahora = new Date();
  const tope = await limite(placeId, "ofertas_vigentes_max");
  if (tope !== null) {
    const enPie = await db
      .select({ id: ofertas.id })
      .from(ofertas)
      .where(and(eq(ofertas.negocioId, placeId), gt(ofertas.termina, ahora)));
    if (enPie.length >= tope) {
      return NextResponse.json(
        { error: `Tu plan permite ${tope} ofertas a la vez. Quita alguna o espera a que caduque.` },
        { status: 400 },
      );
    }
  }

  const id = generateId();
  await db.insert(ofertas).values({
    id,
    negocioId: placeId,
    productoId,
    titulo: `Oferta: ${producto.name}`.slice(0, 80),
    descripcion: null,
    precioOferta: String(precio.oferta),
    descuentoPct: null,
    inicia: new Date(Math.floor(ahora.getTime() / 60_000) * 60_000),
    termina: new Date(finDeVigencia(vigencia, ahora)),
  });

  trackEvent({
    type: "estado_oferta_publicada_en_catalogo",
    userId: user.id,
    businessId: placeId,
    metadata: { vigencia: vigencia.tipo },
  });

  return NextResponse.json({ ok: true, id }, { status: 201 });
}
