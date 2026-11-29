import { NextRequest, NextResponse } from "next/server";
import { ACCION, registrarActividad } from "@/lib/admin-actividad";
import { isAdminRequest } from "@/lib/admin-server";
import { marcarSolicitudAtendida } from "@/lib/solicitudes-landing-server";

/**
 * Marca una solicitud del diagnóstico como atendida (o la reabre).
 *
 * Solo administración. No borra nada: la solicitud sigue en la lista con su
 * estado, que es justo lo que hace falta para saber qué sigue pendiente.
 */

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await params;
  const body = (await req.json().catch(() => null)) as {
    atendida?: unknown;
  } | null;
  if (!body || typeof body.atendida !== "boolean") {
    return NextResponse.json(
      { error: "El cuerpo no tiene el formato esperado." },
      { status: 400 },
    );
  }

  const ok = await marcarSolicitudAtendida(id, body.atendida);
  if (!ok) {
    return NextResponse.json(
      { error: "Solicitud no encontrada." },
      { status: 404 },
    );
  }

  await registrarActividad({
    accion: ACCION.solicitudLanding,
    objetoTipo: "solicitud_landing",
    objetoId: id,
    resumen: body.atendida
      ? "Marcó una solicitud del landing como atendida"
      : "Reabrió una solicitud del landing",
  });

  return NextResponse.json({ ok: true });
}
