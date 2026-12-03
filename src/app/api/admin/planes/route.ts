import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { isAdminRequest } from "@/lib/admin-server";
import { db } from "@/lib/db";
import { catalogoPlanes, CATALOGO_ID, suscripciones } from "@/lib/db/schema";
import {
  ConflictoDeVersion,
  guardarCatalogo,
  usoDeSuscripciones,
} from "@/lib/catalogo-guardado-server";
import { validarCatalogo } from "@/lib/catalogo-validar";
import { cargarCatalogo, CATALOGO_TAG } from "@/lib/catalogo-server";
import { invalidarCatalogo } from "@/lib/db/queries";
import {
  aSuscripcion,
  planEfectivo,
  PLAN_ORDER,
  type ClaveModulo,
  type Plan,
} from "@/lib/plans";

/**
 * El catálogo de planes, para administración.
 *
 * Es la única puerta que escribe `catalogo_planes`, y escribe **una sola fila**:
 * el catálogo es uno para todo el sitio, no uno por negocio.
 *
 * Aquí no se crea ni se borra nada del catálogo. Las claves —qué funciones,
 * qué módulos, qué packs existen— son el vocabulario del código: `qr_sin_marca`
 * existe porque hay código detrás. Lo que se edita son sus **valores**: precios,
 * nombres, textos y qué trae cada módulo y cada pack.
 *
 * `validarCatalogo` es la frontera al escribir: un precio roto, un nombre vacío o
 * una función inexistente se rechazan con su motivo. Cada guardado crea una
 * versión (`catalogo_versiones`) y deja su entrada en el registro de actividad.
 *
 * `isAdminRequest` acepta la sesión de administrador o la cabecera
 * `x-admin-key`, igual que el resto de rutas de administración.
 */

/**
 * La versión del catálogo guardado: su `updated_at` en ISO, o `null` si nunca se
 * guardó (rige el de fábrica). El editor la manda al guardar, en la cabecera
 * `x-version`, para no pisar lo que otro administrador guardó mientras tanto.
 */
async function versionGuardada(): Promise<string | null> {
  const [row] = await db
    .select({ updatedAt: catalogoPlanes.updatedAt })
    .from(catalogoPlanes)
    .where(eq(catalogoPlanes.id, CATALOGO_ID))
    .limit(1);
  return row?.updatedAt.toISOString() ?? null;
}

export async function GET(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const [catalogo, version, filas] = await Promise.all([
    cargarCatalogo(),
    versionGuardada(),
    db
      .select({
        plan: suscripciones.plan,
        estado: suscripciones.estado,
        trialHasta: suscripciones.trialHasta,
        venceEn: suscripciones.venceEn,
        modulos: suscripciones.modulos,
      })
      .from(suscripciones),
  ]);

  /* Lo que hay contratado hoy, para que el editor enseñe a quién afecta antes
     de guardar. El plan es el **efectivo** —prueba y vencimiento incluidos—,
     no la columna `plan`: un pack vencido cuenta como gratis. */
  const ahora = new Date();
  const negociosPorPlan: Record<Plan, number> = {
    gratis: 0,
    esencial: 0,
    publicidad_max: 0,
    pro: 0,
  };
  const ingresosModulo = Object.fromEntries(
    (Object.keys(catalogo.modulos) as ClaveModulo[]).map((clave) => [
      clave,
      { negocios: 0, usdMes: 0 },
    ]),
  ) as Record<ClaveModulo, { negocios: number; usdMes: number }>;

  for (const fila of filas) {
    const plan = planEfectivo(aSuscripcion(fila), ahora, catalogo);
    negociosPorPlan[plan] += 1;
    if (fila.estado !== "activa") continue;

    for (const modulo of fila.modulos) {
      if (modulo.hasta && new Date(modulo.hasta).getTime() <= ahora.getTime())
        continue;
      if (!(modulo.clave in catalogo.modulos)) continue;
      const clave = modulo.clave as ClaveModulo;
      ingresosModulo[clave].negocios += 1;
      ingresosModulo[clave].usdMes =
        Math.round(
          (ingresosModulo[clave].usdMes + catalogo.modulos[clave].usd) * 100,
        ) / 100;
    }
  }

  const totalModulosUsd =
    Math.round(
      Object.values(ingresosModulo).reduce(
        (total, fila) => total + fila.usdMes,
        0,
      ) * 100,
    ) / 100;

  return NextResponse.json({
    catalogo,
    version,
    resumen: { negociosPorPlan, ingresosModulo, totalModulosUsd },
    /* Lo contratado por cada negocio, para calcular el impacto de un cambio de
       precio antes de guardar: sin esto el editor solo podría avisar en general. */
    uso: await usoDeSuscripciones(catalogo),
  });
}

export async function PUT(req: NextRequest) {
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

  /* Estricto: un precio roto se rechaza con su motivo, no se corrige en silencio. */
  const valido = validarCatalogo(body);
  if (!valido.ok) {
    return NextResponse.json(
      { error: valido.errores[0], errores: valido.errores },
      { status: 400 },
    );
  }

  const cabecera = req.headers.get("x-version");
  const esperada = cabecera ? new Date(cabecera) : null;
  if (esperada && Number.isNaN(esperada.getTime())) {
    return NextResponse.json(
      { error: "Versión del catálogo no válida." },
      { status: 400 },
    );
  }

  let guardado;
  try {
    guardado = await guardarCatalogo({ catalogo: valido.catalogo, esperada });
  } catch (e) {
    if (e instanceof ConflictoDeVersion) {
      return NextResponse.json({ error: e.message }, { status: 409 });
    }
    throw e;
  }

  /* Las dos etiquetas: la del catálogo de planes y la del catálogo de lugares.
     Un negocio lleva suscripción dentro de la ficha cacheada, así que cambiar
     un pack cambia también lo que esa ficha resuelve —y el `plan` que enseña el
     listado de administración—. */
  revalidateTag(CATALOGO_TAG, { expire: 0 });
  invalidarCatalogo();

  /* Se devuelve el catálogo **vivo**, no el normalizado: el editor tiene que
     ver la misma tasa de mercado que verá el panel, no la manual que acaba de
     guardar como respaldo. */
  return NextResponse.json({
    catalogo: await cargarCatalogo(),
    version: guardado.version,
    versionId: guardado.versionId,
    cambios: guardado.cambios,
  });
}
