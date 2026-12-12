import { NextRequest, NextResponse } from "next/server";
import { canManagePlace, respuestaSinAcceso } from "@/lib/admin-server";
import { tieneFuncion } from "@/lib/plans-server";
import {
  aparienciaParaPanel,
  cambiarApariencia,
  type CambioApariencia,
} from "@/lib/tarjeta-apariencia-server";

type Params = { params: Promise<{ id: string }> };

/**
 * «Cómo se ve tu tarjeta»: el color y el sello de la tarjeta de sellos.
 *
 * `GET` lo lee cualquiera del equipo (es lo que pinta la vista previa).
 * `PATCH` es de `ficha`, como el resto de la configuración de la tarjeta, y
 * pide la función del plan. El color se valida aquí: el panel propone la
 * versión legible, pero el servidor es el que no deja guardar otra.
 */
export async function GET(req: NextRequest, { params }: Params) {
  const { id } = await params;
  if (!(await canManagePlace(req, id))) {
    return await respuestaSinAcceso();
  }

  const panel = await aparienciaParaPanel(id);
  if (!panel) {
    return NextResponse.json({ error: "Negocio no encontrado." }, { status: 404 });
  }
  return NextResponse.json(panel);
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const { id } = await params;
  if (!(await canManagePlace(req, id, "ficha"))) {
    return await respuestaSinAcceso();
  }
  if (!(await tieneFuncion(id, "cliente_frecuente"))) {
    return NextResponse.json(
      { error: "La tarjeta de cliente frecuente no está en tu plan." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido" }, { status: 400 });
  }

  const b = (body ?? {}) as Record<string, unknown>;
  let cambio: CambioApariencia;
  if (b.deshacer === true) {
    cambio = { deshacer: true };
  } else if (typeof b.color === "string" || typeof b.sello === "string") {
    cambio = {
      color: typeof b.color === "string" ? b.color : undefined,
      sello: typeof b.sello === "string" ? b.sello : undefined,
    };
  } else {
    return NextResponse.json({ error: "No hay nada que cambiar." }, { status: 400 });
  }

  const resultado = await cambiarApariencia(id, cambio);
  if (!resultado.ok) {
    return NextResponse.json({ error: resultado.error }, { status: resultado.status });
  }
  return NextResponse.json(resultado.panel);
}
