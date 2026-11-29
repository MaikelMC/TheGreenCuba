import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { ACCION, registrarActividad } from "@/lib/admin-actividad";
import { isAdminRequest } from "@/lib/admin-server";
import { getAppUser } from "@/lib/auth/user";
import { db } from "@/lib/db";
import { places, testimonios } from "@/lib/db/schema";
import { generateId } from "@/lib/utils";

/**
 * El permiso de prueba social de un negocio y su testimonio.
 *
 * Solo administración, por sesión o `x-admin-key`. El `GET` devuelve lo que hay
 * para pintar el editor; el `PATCH` enciende o apaga el permiso —con fecha y
 * quién lo dio— y guarda, cambia o borra la cita. La landing solo lee negocios
 * con `mostrar_en_landing` y testimonios con `permiso`, así que apagar esto
 * retira al negocio de «Ya están en La Verde» sin tocar la landing.
 */

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

interface Cuerpo {
  mostrarEnLanding?: unknown;
  testimonio?: unknown;
}

function textoRecortado(valor: unknown, max: number): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim().slice(0, max);
  return limpio || null;
}

export async function GET(req: NextRequest, { params }: Params) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await params;
  const [negocio] = await db
    .select({
      name: places.name,
      mostrarEnLanding: places.mostrarEnLanding,
      desde: places.mostrarEnLandingDesde,
      por: places.mostrarEnLandingPor,
    })
    .from(places)
    .where(eq(places.id, id))
    .limit(1);

  if (!negocio) {
    return NextResponse.json(
      { error: "Negocio no encontrado." },
      { status: 404 },
    );
  }

  const [cita] = await db
    .select({
      id: testimonios.id,
      texto: testimonios.texto,
      autor: testimonios.autor,
      permiso: testimonios.permiso,
    })
    .from(testimonios)
    .where(eq(testimonios.negocioId, id))
    .limit(1);

  return NextResponse.json(
    {
      negocio: negocio.name,
      mostrarEnLanding: negocio.mostrarEnLanding,
      permisoEn: negocio.desde?.toISOString() ?? null,
      permisoPor: negocio.por,
      testimonio: cita ?? null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(req: NextRequest, { params }: Params) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await params;
  const body = (await req.json().catch(() => null)) as Cuerpo | null;
  if (!body) {
    return NextResponse.json(
      { error: "El cuerpo no tiene el formato esperado." },
      { status: 400 },
    );
  }

  const [negocio] = await db
    .select({ name: places.name })
    .from(places)
    .where(eq(places.id, id))
    .limit(1);
  if (!negocio) {
    return NextResponse.json(
      { error: "Negocio no encontrado." },
      { status: 404 },
    );
  }

  const usuario = await getAppUser();
  const quien = usuario?.name?.trim() || usuario?.email || "Administración";
  const cambios: string[] = [];

  if (typeof body.mostrarEnLanding === "boolean") {
    const encender = body.mostrarEnLanding;
    await db
      .update(places)
      .set({
        mostrarEnLanding: encender,
        mostrarEnLandingDesde: encender ? new Date() : null,
        mostrarEnLandingPor: encender ? quien : null,
      })
      .where(eq(places.id, id));
    cambios.push(
      encender
        ? `Registró el permiso de «${negocio.name}» para aparecer en la landing`
        : `Retiró el permiso de «${negocio.name}» para aparecer en la landing`,
    );
  }

  if (body.testimonio === null) {
    await db.delete(testimonios).where(eq(testimonios.negocioId, id));
    cambios.push(`Borró el testimonio de «${negocio.name}»`);
  } else if (body.testimonio && typeof body.testimonio === "object") {
    const dato = body.testimonio as Record<string, unknown>;
    const texto = textoRecortado(dato.texto, 600);
    const autor = textoRecortado(dato.autor, 120);
    if (!texto || !autor) {
      return NextResponse.json(
        { error: "El testimonio necesita texto y autor." },
        { status: 400 },
      );
    }
    const permiso = dato.permiso === true;
    const [existente] = await db
      .select({ id: testimonios.id })
      .from(testimonios)
      .where(eq(testimonios.negocioId, id))
      .limit(1);

    await db
      .insert(testimonios)
      .values({
        id: existente?.id ?? generateId(),
        negocioId: id,
        texto,
        autor,
        permiso,
        permisoEn: permiso ? new Date() : null,
      })
      .onConflictDoUpdate({
        target: testimonios.id,
        set: {
          texto,
          autor,
          permiso,
          /* La fecha solo se escribe cuando hay permiso: retirarlo la borra. */
          ...(permiso ? { permisoEn: new Date() } : { permisoEn: null }),
        },
      });
    cambios.push(`Guardó el testimonio de «${negocio.name}»`);
  }

  if (cambios.length === 0) {
    return NextResponse.json(
      { error: "No hay nada que guardar." },
      { status: 400 },
    );
  }

  await registrarActividad({
    accion: ACCION.pruebaSocial,
    objetoTipo: "negocio",
    objetoId: id,
    resumen: cambios.join(". "),
  });

  return NextResponse.json({ ok: true });
}
