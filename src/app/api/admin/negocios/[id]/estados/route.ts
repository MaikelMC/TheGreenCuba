import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { isAdminRequest } from "@/lib/admin-server";
import { db } from "@/lib/db";
import { places } from "@/lib/db/schema";

/**
 * El interruptor de despliegue de los estados de WhatsApp, solo para
 * administración.
 *
 * Es la puerta del piloto: enciende el servicio para **un** negocio sin tocar
 * el catálogo ni publicarlo. No se puede llamar desde el panel del dueño —lo
 * impide `isAdminRequest`— porque encenderlo es decidir quién prueba, no un
 * ajuste de la ficha.
 *
 * El tope y la marca de agua no se guardan aquí: los resuelve
 * `estadoDelServicio` a partir del interruptor y del plan.
 */

type Params = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await params;
  const [fila] = await db
    .select({ activo: places.estadosWhatsappActivo })
    .from(places)
    .where(eq(places.id, id))
    .limit(1);

  if (!fila) {
    return NextResponse.json(
      { error: "Negocio no encontrado" },
      { status: 404 },
    );
  }

  return NextResponse.json(fila);
}

export async function PATCH(req: NextRequest, { params }: Params) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  let body: { activo?: unknown };
  try {
    body = (await req.json()) as { activo?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Cuerpo JSON inválido" },
      { status: 400 },
    );
  }

  /* Booleano de verdad: `Boolean("false")` es `true` y encendería justo lo que
     se venía a apagar. */
  if (typeof body.activo !== "boolean") {
    return NextResponse.json(
      { error: "El interruptor tiene que ser verdadero o falso." },
      { status: 400 },
    );
  }

  const { id } = await params;
  const [fila] = await db
    .update(places)
    .set({ estadosWhatsappActivo: body.activo })
    .where(eq(places.id, id))
    .returning({ activo: places.estadosWhatsappActivo });

  if (!fila) {
    return NextResponse.json(
      { error: "Negocio no encontrado" },
      { status: 404 },
    );
  }

  return NextResponse.json(fila);
}
