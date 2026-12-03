import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";

import { isAdminRequest } from "@/lib/admin-server";
import {
  ConflictoDeVersion,
  catalogoDeVersion,
  listarVersiones,
  restaurarVersion,
} from "@/lib/catalogo-guardado-server";
import { CATALOGO_TAG } from "@/lib/catalogo-server";
import { invalidarCatalogo } from "@/lib/db/queries";

/**
 * El historial del catálogo de planes.
 *
 * `GET` lista las versiones (sin el catálogo entero) o, con `?id=`, devuelve el
 * catálogo de una versión para verlo antes de restaurar. `POST` restaura una
 * versión: no borra ninguna, guarda su catálogo como una versión nueva —con
 * `restauraDe`— y la deja vigente.
 *
 * Solo administración, y la escritura pasa por `guardarCatalogo`, que es la que
 * crea la versión y registra la actividad: restaurar no tiene un camino propio
 * que se pueda saltar el registro ni el control de versión.
 */

export async function GET(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (id) {
    const catalogo = await catalogoDeVersion(id);
    if (!catalogo) {
      return NextResponse.json(
        { error: "Versión no encontrada." },
        { status: 404 },
      );
    }
    return NextResponse.json({ catalogo });
  }

  return NextResponse.json({ versiones: await listarVersiones() });
}

export async function POST(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Cuerpo JSON inválido" },
      { status: 400 },
    );
  }

  const { id, version } = (body ?? {}) as { id?: unknown; version?: unknown };
  if (typeof id !== "string" || !id) {
    return NextResponse.json(
      { error: "Falta la versión a restaurar." },
      { status: 400 },
    );
  }

  const esperada = typeof version === "string" ? new Date(version) : null;
  if (esperada && Number.isNaN(esperada.getTime())) {
    return NextResponse.json(
      { error: "Versión del catálogo no válida." },
      { status: 400 },
    );
  }

  try {
    const guardado = await restaurarVersion(id, esperada);
    if (!guardado) {
      return NextResponse.json(
        { error: "Versión no encontrada." },
        { status: 404 },
      );
    }

    /* Igual que el guardado: el catálogo restaurado tiene que verse ya en la
       landing, los servicios y las fichas cacheadas. */
    revalidateTag(CATALOGO_TAG, { expire: 0 });
    invalidarCatalogo();
    return NextResponse.json(guardado);
  } catch (e) {
    if (e instanceof ConflictoDeVersion) {
      return NextResponse.json({ error: e.message }, { status: 409 });
    }
    throw e;
  }
}
