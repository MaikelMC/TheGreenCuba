import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import { canManagePlace, respuestaSinAcceso } from "@/lib/admin-server";
import { db } from "@/lib/db";
import { asistenteLog } from "@/lib/db/schema";
import { esAccionLog } from "@/lib/asistente-log";

type Params = { params: Promise<{ id: string }> };

/** Una página de historial. Bastante para mirar, poco para scrollear. */
const POR_PAGINA = 25;

/** `YYYY-MM-DD` tal como lo manda un input de fecha, o cadena vacía. */
function fechaDeDia(valor: string | null): string {
  const limpio = valor?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(limpio)) return "";
  /* Una fecha imposible (`2026-13-45`) se descarta aquí y no en Postgres, que
     tiraría la consulta entera por un parámetro escrito a mano. */
  const [anio, mes, dia] = limpio.split("-").map(Number) as [number, number, number];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  const valida =
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia;
  return valida ? limpio : "";
}

function paginaDe(valor: string | null): number {
  const numero = Number.parseInt(valor ?? "", 10);
  return Number.isFinite(numero) && numero > 0 ? numero : 0;
}

/**
 * Lo que hizo el asistente en este negocio, lo más reciente primero.
 *
 * Es la lectura de `asistente_log` que faltaba: hasta ahora la tabla solo se
 * escribía, y sin una vista el dueño no podía saber qué tocó el bot ni quién dio
 * un sello. `canManagePlace` sin permiso concreto deja entrar a cualquier
 * miembro del negocio —dueño o trabajador—, porque es el historial de su propia
 * casa; lo que no sale de aquí es de otro negocio.
 *
 * Filtros, todos opcionales: `accion` (solo valores de `ACCIONES_LOG`; lo
 * inventado se ignora), `desde` y `hasta` como días de **Cuba**, y `pagina`.
 *
 * Las fechas se comparan con `AT TIME ZONE 'America/Havana'` y no con la zona
 * del servidor: `"2026-12-01"` es el día que ve el dueño, y el servidor puede
 * estar en UTC. Así el filtro sigue valiendo en horario de verano sin calcular
 * desplazamientos a mano.
 *
 * Las fechas viajan en ISO y el cliente las pinta en hora de Cuba: el servidor
 * no sabe en qué zona está quien mira.
 */
export async function GET(req: NextRequest, { params }: Params) {
  const { id } = await params;
  if (!(await canManagePlace(req, id))) {
    return await respuestaSinAcceso();
  }

  const busqueda = req.nextUrl.searchParams;
  const accionPedida = busqueda.get("accion");
  const accion = esAccionLog(accionPedida) ? accionPedida : null;
  const desde = fechaDeDia(busqueda.get("desde"));
  const hasta = fechaDeDia(busqueda.get("hasta"));
  const pagina = paginaDe(busqueda.get("pagina"));

  const condiciones: SQL[] = [eq(asistenteLog.negocioId, id)];
  if (accion) condiciones.push(eq(asistenteLog.accion, accion));
  if (desde) {
    condiciones.push(
      sql`${asistenteLog.ts} >= (${desde}::date::timestamp AT TIME ZONE 'America/Havana')`,
    );
  }
  if (hasta) {
    /* El día `hasta` entra entero: se compara contra el comienzo del siguiente. */
    condiciones.push(
      sql`${asistenteLog.ts} < ((${hasta}::date + 1)::timestamp AT TIME ZONE 'America/Havana')`,
    );
  }
  const filtro = and(...condiciones);

  const [conteo, filas] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(asistenteLog)
      .where(filtro),
    db
      .select({
        id: asistenteLog.id,
        accion: asistenteLog.accion,
        via: asistenteLog.via,
        chatId: asistenteLog.chatId,
        mensaje: asistenteLog.mensaje,
        antes: asistenteLog.antes,
        despues: asistenteLog.despues,
        pendiente: asistenteLog.pendiente,
        deshechoEn: asistenteLog.deshechoEn,
        ts: asistenteLog.ts,
      })
      .from(asistenteLog)
      .where(filtro)
      .orderBy(desc(asistenteLog.ts))
      .limit(POR_PAGINA)
      .offset(pagina * POR_PAGINA),
  ]);

  return NextResponse.json({
    registros: filas.map((fila) => ({
      ...fila,
      ts: fila.ts.toISOString(),
      deshechoEn: fila.deshechoEn?.toISOString() ?? null,
    })),
    total: conteo[0]?.total ?? 0,
    pagina,
    porPagina: POR_PAGINA,
  });
}
