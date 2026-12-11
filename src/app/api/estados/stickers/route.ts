import { NextRequest, NextResponse } from "next/server";

import { accesoNegocio, respuestaSinAcceso } from "@/lib/admin-server";
import { getAppUser } from "@/lib/auth/user";
import { fase2Activa } from "@/lib/estados/marca-server";
import { listarStickersPublicos } from "@/lib/stickers-server";

/**
 * La biblioteca de stickers para el selector de imagen de `/estados`.
 *
 * Filtra por la categoría del producto (`categoria`, por slug o id) y por texto
 * (`q`). Los stickers son globales, pero la consulta exige la sesión de un
 * negocio con la fase 2 encendida: no se sirve la biblioteca a quien no la va
 * a usar.
 */
export async function GET(req: NextRequest) {
  const params = new URL(req.url).searchParams;
  const placeId = params.get("placeId")?.trim() ?? "";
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

  const biblioteca = await listarStickersPublicos({
    categoria: params.get("categoria")?.trim() || undefined,
    q: params.get("q")?.trim() || undefined,
  });

  return NextResponse.json(biblioteca, {
    headers: {
      "Cache-Control": "private, max-age=300, stale-while-revalidate=86400",
    },
  });
}
