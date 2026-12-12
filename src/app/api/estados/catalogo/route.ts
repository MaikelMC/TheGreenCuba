import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt, lte } from "drizzle-orm";

import { accesoNegocio, respuestaSinAcceso } from "@/lib/admin-server";
import { getAppUser } from "@/lib/auth/user";
import { db } from "@/lib/db";
import { ofertas, places } from "@/lib/db/schema";
import { estaAgotado } from "@/lib/disponibilidad";
import { fase2Activa, leerMarca } from "@/lib/estados/marca-server";
import type { ProductoMenu } from "@/lib/estados/menu";
import { precioConOferta } from "@/lib/ofertas";
import { BLOQUE_DE_USO } from "@/config/estados-fase2";
import {
  bloqueDeEstadosCerrado,
  respuestaPremiumRequerida,
} from "@/lib/estados-entitlements-server";

/**
 * El catálogo del negocio para el menú de hoy.
 *
 * Devuelve **todos** los productos visibles, con `disponible` ya resuelto en el
 * servidor: el cliente no decide qué se agotó. La marca aporta las
 * descripciones cortas de las categorías y el horario del pie.
 *
 * La sesión manda: el `placeId` es solo la puerta; un trabajador necesita el
 * permiso `estados`, y sin `estados_fase2` no se sirve nada.
 */
export async function GET(req: NextRequest) {
  const placeId = new URL(req.url).searchParams.get("placeId")?.trim() ?? "";
  if (!placeId) {
    return NextResponse.json({ error: "Falta placeId" }, { status: 400 });
  }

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

  /* Los datos del catálogo son premium: con el bloqueo encendido y sin pieza,
     403 `ESTADOS_PREMIUM_REQUIRED`. `uso` dice para qué tipo se piden. */
  const usoParam = new URL(req.url).searchParams.get("uso") ?? "menu";
  const bloque =
    BLOQUE_DE_USO[usoParam as keyof typeof BLOQUE_DE_USO] ?? BLOQUE_DE_USO.menu;
  if (await bloqueDeEstadosCerrado(placeId, bloque)) {
    return await respuestaPremiumRequerida(placeId, bloque);
  }

  const [fila] = await db
    .select({
      menu: places.menu,
      tasaUsdCup: places.tasaUsdCup,
      tasaActiva: places.tasaActiva,
      whatsapp: places.whatsapp,
      phone: places.phone,
    })
    .from(places)
    .where(eq(places.id, placeId))
    .limit(1);
  if (!fila) {
    return NextResponse.json(
      { error: "Negocio no encontrado" },
      { status: 404 },
    );
  }

  const marca = await leerMarca(placeId);
  const ahora = Date.now();
  const productos: ProductoMenu[] = (fila.menu ?? [])
    .filter((p) => !p.oculto && p.name.trim())
    .map((p, i) => ({
      id: p.id ?? `menu-${i}`,
      nombre: p.name.trim(),
      categoria: p.category?.trim() || null,
      variante: p.variante?.trim() || null,
      descripcion: p.description?.trim() || null,
      precio: p.price,
      moneda: (p.currency || "CUP").toUpperCase(),
      especialidad: Boolean(p.especialidad),
      disponible: !estaAgotado(p, ahora),
    }));

  /* Ofertas vivas del catálogo: precio ya resuelto (el rebajado, o el de
     aplicar el porcentaje) y cuándo terminan. Solo las que tienen cifra. */
  const ahoraDate = new Date(ahora);
  const vivas = await db
    .select()
    .from(ofertas)
    .where(
      and(
        eq(ofertas.negocioId, placeId),
        lte(ofertas.inicia, ahoraDate),
        gt(ofertas.termina, ahoraDate),
      ),
    );
  const ofertasVivas = vivas.flatMap((o) => {
    const carta = (fila.menu ?? []).find((p) => p.id === o.productoId);
    const par = carta
      ? precioConOferta(carta.price, {
          id: o.id,
          productoId: o.productoId,
          titulo: o.titulo,
          precioOferta: o.precioOferta ?? undefined,
          descuentoPct: o.descuentoPct ?? undefined,
          inicia: o.inicia.getTime(),
          termina: o.termina.getTime(),
        })
      : null;
    return par
      ? [{ productoId: o.productoId, precio: par.por, termina: o.termina.getTime() }]
      : [];
  });

  const tasa =
    fila.tasaActiva && fila.tasaUsdCup && fila.tasaUsdCup > 0
      ? fila.tasaUsdCup
      : null;

  return NextResponse.json(
    {
      productos,
      ofertas: ofertasVivas,
      descripciones: marca?.marca.categorias ?? {},
      tasa,
      telefono: (fila.whatsapp ?? fila.phone ?? "").trim(),
      horario: marca?.marca.horario ?? "",
      negocio: marca?.ficha.nombre ?? "",
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
