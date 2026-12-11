import { NextRequest, NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin-server";
import {
  actualizarSticker,
  listarBibliotecaAdmin,
  reordenarStickers,
  subirStickers,
} from "@/lib/stickers-server";

/**
 * La administración de la biblioteca de stickers.
 *
 * `GET` devuelve todo lo que pinta la pantalla; `POST` sube uno o varios
 * archivos a una categoría; `PATCH` edita un sticker o reordena la lista. Solo
 * administración: la biblioteca es de La Verde, no de cada negocio.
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

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 });
  }

  try {
    const resultado = await subirStickers(form);
    return NextResponse.json({
      ...resultado,
      biblioteca: await listarBibliotecaAdmin(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo subir." },
      { status: 400 },
    );
  }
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
    await reordenarStickers(
      cuerpo.orden.filter((id): id is string => typeof id === "string"),
    );
    return NextResponse.json({ biblioteca: await listarBibliotecaAdmin() });
  }

  const resultado = await actualizarSticker(cuerpo);
  if (!resultado.ok) {
    return NextResponse.json(
      { error: resultado.error },
      { status: resultado.status },
    );
  }
  return NextResponse.json({
    sticker: resultado.sticker,
    biblioteca: await listarBibliotecaAdmin(),
  });
}
