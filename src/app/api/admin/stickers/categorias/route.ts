import { NextRequest, NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin-server";
import {
  actualizarCategoriaSticker,
  crearCategoriaSticker,
  listarBibliotecaAdmin,
  reordenarCategoriasSticker,
} from "@/lib/stickers-server";

/**
 * Las categorías de la biblioteca de stickers.
 *
 * Crear y ordenar, solo administración. Borrar una categoría se lleva sus
 * stickers por la clave foránea, así que no se ofrece desde aquí sin una
 * pantalla que avise de lo que se pierde.
 */

export async function GET(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return NextResponse.json(await listarBibliotecaAdmin());
}

export async function POST(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  let cuerpo: unknown;
  try {
    cuerpo = await req.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido" }, { status: 400 });
  }

  const resultado = await crearCategoriaSticker(cuerpo);
  if (!resultado.ok) {
    return NextResponse.json(
      { error: resultado.error },
      { status: resultado.status },
    );
  }
  return NextResponse.json({
    categoria: resultado.categoria,
    biblioteca: await listarBibliotecaAdmin(),
  });
}

export async function PATCH(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido" }, { status: 400 });
  }

  if (Array.isArray(cuerpo.orden)) {
    await reordenarCategoriasSticker(
      cuerpo.orden.filter((id): id is string => typeof id === "string"),
    );
    return NextResponse.json({ biblioteca: await listarBibliotecaAdmin() });
  }

  const resultado = await actualizarCategoriaSticker(cuerpo);
  if (!resultado.ok) {
    return NextResponse.json(
      { error: resultado.error },
      { status: resultado.status },
    );
  }
  return NextResponse.json({
    categoria: resultado.categoria,
    biblioteca: await listarBibliotecaAdmin(),
  });
}
