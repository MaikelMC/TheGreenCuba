import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

import { accesoNegocio, respuestaSinAcceso } from "@/lib/admin-server";
import { getAppUser } from "@/lib/auth/user";
import { db } from "@/lib/db";
import { stickers } from "@/lib/db/schema";
import { fase2Activa } from "@/lib/estados/marca-server";

/**
 * Los bytes de un sticker, por el mismo origen.
 *
 * El canvas necesita leer los píxeles para exportar el PNG. Dibujar la imagen
 * del bucket directamente lo mancha si el bucket no manda CORS, y entonces
 * `toBlob` falla y el dueño se queda sin estado. Servirla desde aquí deja el
 * canvas limpio y, de paso, el service worker puede guardarla para usarla sin
 * conexión.
 *
 * No es una puerta abierta: exige sesión, permiso `estados` y la fase 2, igual
 * que la biblioteca, y solo sirve stickers activos.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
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

  const { id } = await params;
  const [fila] = await db
    .select({ archivo: stickers.archivo })
    .from(stickers)
    .where(and(eq(stickers.id, id), eq(stickers.activo, true)))
    .limit(1);
  if (!fila) {
    return NextResponse.json({ error: "Sticker no encontrado" }, { status: 404 });
  }

  let respuesta: Response;
  try {
    respuesta = await fetch(fila.archivo);
  } catch {
    return NextResponse.json(
      { error: "No se pudo leer el sticker." },
      { status: 502 },
    );
  }
  if (!respuesta.ok || !respuesta.body) {
    return NextResponse.json(
      { error: "No se pudo leer el sticker." },
      { status: 502 },
    );
  }

  return new NextResponse(respuesta.body, {
    headers: {
      "Content-Type": respuesta.headers.get("content-type") ?? "image/webp",
      /* Un sticker es inmutable: su URL lleva un id aleatorio. */
      "Cache-Control": "private, max-age=86400, stale-while-revalidate=604800",
    },
  });
}
