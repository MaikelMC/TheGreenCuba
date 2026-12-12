import { NextRequest, NextResponse } from "next/server";

import { accesoNegocio, respuestaSinAcceso } from "@/lib/admin-server";
import { getAppUser } from "@/lib/auth/user";
import {
  crearEstado,
  listarEstados,
  usoDeLaSemana,
} from "@/lib/estados-server";

/**
 * Los estados del negocio desde el panel.
 *
 * Es la puerta del dueño y del trabajador con permiso `estados`, no la de
 * administración: el `placeId` lo manda el cliente, así que **siempre** pasa por
 * `accesoNegocio`. Sin eso, cualquier cuenta con sesión podría crear estados en
 * la ficha de otro.
 *
 * El alta no guarda el PNG —la imagen se dibuja en el móvil—: apunta la
 * plantilla, la frase y el payload para contar la plaza de la semana y saber qué
 * se usa. El tope lo impone la base (`unique` por negocio, semana y orden).
 */

/** El uso de la semana, el tope y los últimos estados. */
export async function GET(req: NextRequest) {
  const placeId = req.nextUrl.searchParams.get("placeId")?.trim() ?? "";
  if (!placeId) {
    return NextResponse.json({ error: "Falta placeId" }, { status: 400 });
  }

  const user = await getAppUser();
  if (!user) return respuestaSinAcceso();

  const acceso = await accesoNegocio(user, placeId);
  if (!acceso) return respuestaSinAcceso();
  if (!acceso.esDueno && !acceso.permisos.includes("estados")) {
    return respuestaSinAcceso();
  }

  const [uso, estados] = await Promise.all([
    usoDeLaSemana(placeId),
    listarEstados(placeId),
  ]);

  return NextResponse.json({ ...uso, estados });
}

/** Guarda un estado y devuelve la fila creada. */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Cuerpo JSON inválido" },
      { status: 400 },
    );
  }

  const placeId =
    typeof body.placeId === "string" ? body.placeId.trim() : "";
  if (!placeId) {
    return NextResponse.json({ error: "Falta placeId" }, { status: 400 });
  }

  const user = await getAppUser();
  if (!user) return respuestaSinAcceso();

  const acceso = await accesoNegocio(user, placeId);
  if (!acceso) return respuestaSinAcceso();
  if (!acceso.esDueno && !acceso.permisos.includes("estados")) {
    return respuestaSinAcceso();
  }

  const resultado = await crearEstado({
    id: body.id,
    negocioId: placeId,
    creadoPor: user.id,
    plantilla: body.plantilla,
    estilo: body.estilo,
    frase: body.frase,
    palabraClave: body.palabraClave,
    dias: body.dias,
    dia: body.dia,
    horas: body.horas,
    origen: body.origen,
    kind: body.kind,
    pages: body.pages,
    imageSource: body.imageSource,
    stickerId: body.stickerId,
    payload: body.payload,
  });

  if (!resultado.ok) {
    return NextResponse.json(
      { error: resultado.error, ...(resultado.code ? { code: resultado.code } : {}) },
      { status: resultado.status },
    );
  }

  return NextResponse.json({ estado: resultado.estado }, { status: 201 });
}
