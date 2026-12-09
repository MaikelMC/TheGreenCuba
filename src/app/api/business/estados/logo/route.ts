import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { esDuenoDePlace } from "@/lib/admin-server";
import { db } from "@/lib/db";
import { places } from "@/lib/db/schema";
import { iconoDelNegocio } from "@/lib/icono-pwa";

/**
 * El logo del negocio en PNG cuadrado, para pintarlo en el canvas del estado.
 *
 * Es un endpoint del propio dominio a propósito. El logo vive en el bucket y
 * dibujarlo desde allí sin CORS contamina el canvas: `toBlob` fallaría al final
 * del flujo, cuando el dueño ya cree que tiene su PNG. Aquí se sirve ya
 * recortado y cuadrado, así que el canvas solo ve `laverde.cu`.
 *
 * Solo el dueño (o un administrador, que `esDuenoDePlace` también acepta) puede
 * pedirlo: el `placeId` viene en la URL y sin esta comprobación cualquiera con
 * sesión podría enumerar logos de fichas ajenas.
 */

const LADOS = [128, 256, 512] as const;
type Lado = (typeof LADOS)[number];

/** Un día en el navegador: el logo cambia poco y la clave del bucket es única. */
const CACHE = "private, max-age=86400, stale-while-revalidate=604800";

export async function GET(req: NextRequest) {
  const params = new URL(req.url).searchParams;
  const placeId = params.get("placeId")?.trim() ?? "";
  if (!placeId) {
    return NextResponse.json({ error: "Falta placeId" }, { status: 400 });
  }
  if (!(await esDuenoDePlace(req, placeId))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const pedido = Number(params.get("lado") ?? 256);
  if (!LADOS.includes(pedido as Lado)) {
    return NextResponse.json({ error: "Tamaño no válido" }, { status: 400 });
  }

  const [fila] = await db
    .select({ logoUrl: places.logoUrl })
    .from(places)
    .where(eq(places.id, placeId))
    .limit(1);

  if (!fila?.logoUrl) {
    /* Sin logo no hay imagen: el póster pinta las iniciales, que es lo que
       corresponde. Devolver el icono de La Verde haría creer que el negocio
       tiene uno que no tiene. */
    return new NextResponse(null, { status: 404 });
  }

  const png = await iconoDelNegocio(fila.logoUrl, pedido);
  if (!png) return new NextResponse(null, { status: 404 });

  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": CACHE,
    },
  });
}
