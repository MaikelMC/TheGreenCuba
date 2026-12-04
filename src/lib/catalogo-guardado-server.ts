import { desc, eq, sql } from "drizzle-orm";
import { generateId } from "@/lib/utils";
import { ACCION, registrarActividad } from "@/lib/admin-actividad";
import { getAppUser } from "@/lib/auth/user";
import { cambiosDeCatalogo, type UsoNegocio } from "@/lib/catalogo-cambios";
import {
  ESQUEMA_CATALOGO,
  normalizarCatalogo,
} from "@/lib/catalogo-normalizar";
import {
  ConflictoDeVersion,
  restaurarCatalogo,
  type ResultadoGuardado,
} from "@/lib/catalogo-restaurar";
import { db } from "@/lib/db";
import { catalogoPlanes, CATALOGO_ID } from "@/lib/db/schema/catalogo_planes";
import { catalogoVersiones } from "@/lib/db/schema/catalogo_versiones";
import { suscripciones } from "@/lib/db/schema/suscripciones";
import {
  aSuscripcion,
  CATALOGO,
  packEfectivo,
  type Catalogo,
  type ClaveModulo,
} from "@/lib/plans";

/**
 * El guardado del catálogo de planes y su historial. Es lo único que escribe
 * `catalogo_planes` y `catalogo_versiones`, y lo hace **en una transacción**:
 * no puede quedar un catálogo guardado sin su versión ni una versión sin
 * catálogo. Quien llama ya comprobó que es administrador.
 */

/* La restauración y lo que devuelve el guardado viven en `catalogo-restaurar`,
   sin base de datos; se reexportan porque las rutas ya los importan de aquí. */
export { ConflictoDeVersion, type ResultadoGuardado } from "@/lib/catalogo-restaurar";

/**
 * Guarda `catalogo` (ya validado) como el vigente y crea su versión.
 *
 * `esperada` es la versión que tenía el editor: si el catálogo guardado ya es
 * otro, no se escribe nada. Si el respaldo de la tasa cambió, se fecha ahora.
 * Si aún no hay historial y había un catálogo guardado, ese catálogo queda como
 * «versión inicial» antes de pisarlo: es la vuelta atrás de la primera edición.
 */
export async function guardarCatalogo(opciones: {
  catalogo: Catalogo;
  esperada: Date | null;
  restauraDe?: string | null;
}): Promise<ResultadoGuardado> {
  const user = await getAppUser().catch(() => null);
  const adminId = user?.id ?? null;
  const adminNombre = user?.name ?? "Administración";

  const r = await db.transaction(async (tx) => {
    const [previo] = await tx
      .select({ datos: catalogoPlanes.datos })
      .from(catalogoPlanes)
      .where(eq(catalogoPlanes.id, CATALOGO_ID))
      .limit(1);
    const antes = previo ? normalizarCatalogo(previo.datos) : CATALOGO;

    const [{ n } = { n: 0 }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(catalogoVersiones);
    if (previo && n === 0) {
      await tx.insert(catalogoVersiones).values({
        id: generateId(),
        adminId: null,
        adminNombre: "Sistema",
        cambios: ["Versión inicial: el catálogo guardado antes del historial."],
        catalogo: previo.datos,
      });
    }

    const final: Catalogo = {
      ...opciones.catalogo,
      tasaRespaldoActualizadaEn:
        opciones.catalogo.tasaRespaldo !== antes.tasaRespaldo
          ? new Date().toISOString()
          : (opciones.catalogo.tasaRespaldoActualizadaEn ??
            antes.tasaRespaldoActualizadaEn),
    };
    const datos = { esquema: ESQUEMA_CATALOGO, ...final };

    /* La condición va dentro del upsert: sin carrera entre leer y escribir.
       `date_trunc` y `::timestamp`: `defaultNow()` guarda microsegundos y
       drizzle escribe el ISO en UTC. */
    const escritas = await tx
      .insert(catalogoPlanes)
      .values({ id: CATALOGO_ID, datos })
      .onConflictDoUpdate({
        target: catalogoPlanes.id,
        set: { datos, updatedAt: new Date() },
        ...(opciones.esperada
          ? {
              setWhere: sql`date_trunc('milliseconds', ${catalogoPlanes.updatedAt}) = ${opciones.esperada.toISOString()}::timestamp`,
            }
          : {}),
      })
      .returning({ updatedAt: catalogoPlanes.updatedAt });
    if (escritas.length === 0) throw new ConflictoDeVersion();

    const cambios = cambiosDeCatalogo(antes, final);
    const versionId = generateId();
    await tx.insert(catalogoVersiones).values({
      id: versionId,
      adminId,
      adminNombre,
      cambios,
      catalogo: datos,
      restauraDe: opciones.restauraDe ?? null,
    });
    return {
      version: escritas[0]!.updatedAt.toISOString(),
      versionId,
      cambios,
    };
  });

  await registrarActividad({
    accion: ACCION.editarPrecios,
    objetoTipo: "plan",
    objetoId: CATALOGO_ID,
    resumen: opciones.restauraDe
      ? "Restauró una versión del catálogo de planes y precios"
      : "Guardó el catálogo de planes y precios",
    datos: {
      versionId: r.versionId,
      restauraDe: opciones.restauraDe ?? null,
      cambios: r.cambios,
    },
  });
  return r;
}

export interface VersionResumen {
  id: string;
  creadaEn: string;
  adminNombre: string;
  cambios: string[];
  restauraDe: string | null;
}

/** Las versiones, de la más nueva a la más vieja, sin el catálogo entero. */
export async function listarVersiones(limite = 50): Promise<VersionResumen[]> {
  const filas = await db
    .select({
      id: catalogoVersiones.id,
      creadaEn: catalogoVersiones.creadaEn,
      adminNombre: catalogoVersiones.adminNombre,
      cambios: catalogoVersiones.cambios,
      restauraDe: catalogoVersiones.restauraDe,
    })
    .from(catalogoVersiones)
    .orderBy(desc(catalogoVersiones.creadaEn))
    .limit(limite);
  return filas.map((f) => ({ ...f, creadaEn: f.creadaEn.toISOString() }));
}

/** El catálogo de una versión, normalizado, o `null` si no existe. */
export async function catalogoDeVersion(id: string): Promise<Catalogo | null> {
  const [fila] = await db
    .select({ catalogo: catalogoVersiones.catalogo })
    .from(catalogoVersiones)
    .where(eq(catalogoVersiones.id, id))
    .limit(1);
  return fila ? normalizarCatalogo(fila.catalogo) : null;
}

/**
 * Restaura una versión: no borra nada, guarda su catálogo como una versión
 * nueva (con `restauraDe`) y lo deja vigente.
 *
 * La escritura pasa por `guardarCatalogo` —la única que crea versiones y deja
 * registro de actividad— para que restaurar no tenga un camino propio que se
 * salte el control de versión ni el historial. El catálogo se lee normalizado
 * por `catalogoDeVersion`; si el id no existe, no se guarda nada.
 */
export async function restaurarVersion(
  id: string,
  esperada: Date | null,
): Promise<ResultadoGuardado | null> {
  return restaurarCatalogo(id, esperada, {
    catalogoDeVersion,
    guardarCatalogo,
  });
}

/**
 * Lo que tiene contratado cada negocio, para el impacto de un cambio de precio
 * y el ingreso por pieza. Una fila por suscripción **activa**: el pack es el
 * contratado y vigente (la prueba de Pro no cuenta: no paga) y los módulos, los
 * que no han vencido.
 */
export async function usoDeSuscripciones(cat: Catalogo): Promise<UsoNegocio[]> {
  const filas = await db
    .select({
      plan: suscripciones.plan,
      estado: suscripciones.estado,
      trialHasta: suscripciones.trialHasta,
      venceEn: suscripciones.venceEn,
      modulos: suscripciones.modulos,
      descuentoPct: suscripciones.descuentoPct,
    })
    .from(suscripciones);
  const ahora = new Date();
  return filas
    .filter((f) => f.estado === "activa")
    .map((f) => ({
      plan: packEfectivo(aSuscripcion(f), ahora, cat),
      modulos: f.modulos
        .filter(
          (m) =>
            m.clave in cat.modulos &&
            (!m.hasta || new Date(m.hasta).getTime() > ahora.getTime()),
        )
        .map((m) => m.clave as ClaveModulo),
      descuentoPct: f.descuentoPct,
    }));
}
