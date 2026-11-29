import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { solicitudesLanding } from "@/lib/db/schema";

/**
 * Las solicitudes que llegan por el diagnóstico del landing.
 *
 * Las lee la administración en `/admin/solicitudes`. No se cachean: es una cola
 * de trabajo y tiene que verse al momento. El `limit` es un tope de pantalla, no
 * de retención; el registro completo sigue en la tabla.
 */
export interface SolicitudLandingResumen {
  id: string;
  negocio: string;
  categoria: string;
  problemas: string;
  detalle: string | null;
  whatsapp: string;
  /** Nombres de los servicios recomendados, para leerla de un vistazo. */
  recomendados: string[];
  totalUsd: number | null;
  estado: "nueva" | "atendida";
  creadoEn: string;
}

interface RecomendacionGuardada {
  servicios?: { nombre?: unknown }[];
  totalUsd?: unknown;
}

/** Lo que la IA devolvió, reducido a lo que pinta la lista. */
export function resumenRecomendacion(
  valor: unknown,
): { recomendados: string[]; totalUsd: number | null } {
  if (!valor || typeof valor !== "object") {
    return { recomendados: [], totalUsd: null };
  }
  const rec = valor as RecomendacionGuardada;
  const recomendados = Array.isArray(rec.servicios)
    ? rec.servicios
        .map((s) => (typeof s?.nombre === "string" ? s.nombre : null))
        .filter((n): n is string => Boolean(n))
    : [];
  const totalUsd =
    typeof rec.totalUsd === "number" && Number.isFinite(rec.totalUsd)
      ? rec.totalUsd
      : null;
  return { recomendados, totalUsd };
}

export async function listarSolicitudesLanding(
  limit = 50,
): Promise<SolicitudLandingResumen[]> {
  const filas = await db
    .select()
    .from(solicitudesLanding)
    .orderBy(desc(solicitudesLanding.creadoEn))
    .limit(limit);

  return filas.map((fila) => {
    const { recomendados, totalUsd } = resumenRecomendacion(fila.recomendacion);
    return {
      id: fila.id,
      negocio: fila.negocio,
      categoria: fila.categoria,
      problemas: fila.problemas,
      detalle: fila.detalle,
      whatsapp: fila.whatsapp,
      recomendados,
      totalUsd,
      estado: fila.estado,
      creadoEn: fila.creadoEn.toISOString(),
    };
  });
}

/** Marca una solicitud como atendida (o la reabre). */
export async function marcarSolicitudAtendida(
  id: string,
  atendida: boolean,
): Promise<boolean> {
  const [fila] = await db
    .update(solicitudesLanding)
    .set({ estado: atendida ? "atendida" : "nueva" })
    .where(eq(solicitudesLanding.id, id))
    .returning({ id: solicitudesLanding.id });
  return Boolean(fila);
}
