import { NextRequest, NextResponse } from "next/server";

import { canManagePlace, respuestaSinAcceso } from "@/lib/admin-server";
import {
  fase2Activa,
  guardarMarca,
  leerMarca,
} from "@/lib/estados/marca-server";

/**
 * El kit de marca de los estados de la fase 2.
 *
 * `GET` devuelve la marca guardada —o una sembrada con la ficha— y `PUT` la
 * guarda. Las dos comprueban el negocio de la sesión y el flag `estados_fase2`:
 * con el flag apagado el endpoint no existe para nadie, aunque conozca el
 * `placeId`.
 */

/** `null` si se puede seguir; si no, la respuesta que hay que devolver. */
async function autorizar(
  req: NextRequest,
  placeId: string,
): Promise<NextResponse | null> {
  if (!(await canManagePlace(req, placeId, "estados"))) {
    return await respuestaSinAcceso();
  }
  if (!(await fase2Activa(placeId))) {
    return NextResponse.json(
      { error: "La fase 2 de los estados no está activa para este negocio." },
      { status: 403 },
    );
  }
  return null;
}

export async function GET(req: NextRequest) {
  const placeId =
    new URL(req.url).searchParams.get("placeId")?.trim() ?? "";
  if (!placeId) {
    return NextResponse.json({ error: "Falta placeId" }, { status: 400 });
  }

  const negado = await autorizar(req, placeId);
  if (negado) return negado;

  const marca = await leerMarca(placeId);
  if (!marca) {
    return NextResponse.json({ error: "Negocio no encontrado" }, { status: 404 });
  }
  return NextResponse.json(marca);
}

export async function PUT(req: NextRequest) {
  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido" }, { status: 400 });
  }

  const placeId =
    typeof cuerpo.placeId === "string" ? cuerpo.placeId.trim() : "";
  if (!placeId) {
    return NextResponse.json({ error: "Falta placeId" }, { status: 400 });
  }

  const negado = await autorizar(req, placeId);
  if (negado) return negado;

  const resultado = await guardarMarca(placeId, cuerpo.marca);
  if (!resultado) {
    return NextResponse.json({ error: "Negocio no encontrado" }, { status: 404 });
  }
  return NextResponse.json(resultado);
}
