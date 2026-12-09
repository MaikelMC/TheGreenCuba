import { NextRequest, NextResponse } from "next/server";

import { iconoDelNegocio } from "@/lib/icono-pwa";
import { esTamanoIcono } from "@/lib/tarjeta-icono";

/**
 * El icono de la app instalada «Estados»: el de La Verde con la insignia de
 * estados, para que no se confunda con la PWA principal en la pantalla de
 * inicio. Es el mismo para todos —la app es de la cuenta, no de un negocio—,
 * así que no lleva logo ni consulta la base.
 *
 * Es público a propósito: Chrome pide los iconos del manifiesto sin cookies.
 */

type Params = { params: Promise<{ size: string }> };

const CACHE = "public, max-age=86400, s-maxage=604800";

export async function GET(req: NextRequest, { params }: Params) {
  const lado = Number((await params).size);
  if (!Number.isInteger(lado) || !esTamanoIcono(lado)) {
    return new NextResponse(null, { status: 404 });
  }

  const maskable = req.nextUrl.searchParams.get("maskable") === "1";
  const png = await iconoDelNegocio(null, lado, { maskable, insignia: "estados" });
  if (!png) return new NextResponse(null, { status: 404 });

  return new NextResponse(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": CACHE },
  });
}
