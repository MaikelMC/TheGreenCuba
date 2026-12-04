import { NextResponse } from "next/server";

import { versionBuild } from "@/lib/version-build";

// La versión se lee del `.next` al arrancar el servidor, no al construir: que
// Next no convierta esta ruta en estática con el valor de otro build.
export const dynamic = "force-dynamic";

/**
 * Comprobación de vida del contenedor. No toca la base de datos ni requiere sesión.
 * El proxy excluye todas las rutas /api/* del matcher, así que llega sin filtros.
 *
 * Devuelve además el build que está sirviendo la petición: `buildId` cambia en
 * cada `next build`, así que sirve para confirmar que producción ya corre la
 * imagen nueva antes de dar por bueno un arreglo. Sin caché: un proxy que
 * guardara la respuesta seguiría enseñando el build anterior tras desplegar.
 */
export function GET() {
  return NextResponse.json(
    { ok: true, version: versionBuild() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
