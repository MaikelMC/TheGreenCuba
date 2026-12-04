import { lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { diagnosticos } from "@/lib/db/schema";
import { rutaAgrupada } from "@/lib/diagnostico/api";
import {
  limpiarDatosDiagnostico,
  limpiarMensaje,
  limpiarRuta,
} from "@/lib/diagnostico/errores";
import { generateId } from "@/lib/utils";
import { avisarFalloAdmin } from "@/lib/telegram-admin-server";

/**
 * Errores del servidor en `diagnosticos`.
 *
 * Lo llama `onRequestError` (`src/instrumentation.ts`), que es el único punto
 * de Next por el que pasan los errores no capturados de rutas, renders y
 * acciones de servidor. Se guarda el mismo formato que los del cliente
 * —`tipo: "servidor"`, `datos.mensaje`— para que la pantalla de diagnóstico los
 * agrupe junto al resto, y además una línea en `console.error` para que el log
 * del contenedor del VPS también lo muestre.
 *
 * Sin cabeceras ni cuerpos de petición: solo ruta, método, pila, `digest` y
 * agente. Nunca lanza: si falla la base, queda el log y la petición sigue.
 */

const DIA = 24 * 60 * 60 * 1000;
const RETENCION_MS = 30 * DIA;

let ultimaLimpieza = 0;

export interface PeticionError {
  path?: string;
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

export interface ContextoErrorServidor {
  routePath?: string;
  routeType?: string;
  renderSource?: string;
}

/** Borra los diagnósticos de más de 30 días, como mucho una vez al día. */
async function limpiarViejos(): Promise<void> {
  const ahora = Date.now();
  if (ahora - ultimaLimpieza < DIA) return;
  ultimaLimpieza = ahora;

  try {
    await db
      .delete(diagnosticos)
      .where(lt(diagnosticos.creadoEn, new Date(ahora - RETENCION_MS)));
  } catch {
    /* La limpieza no puede impedir guardar el error actual. */
  }
}

export async function registrarErrorServidor(
  error: unknown,
  peticion: PeticionError,
  contexto: ContextoErrorServidor,
): Promise<void> {
  const err = error instanceof Error ? error : null;
  const original =
    err?.message || (typeof error === "string" ? error : "Error desconocido");
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String((error as { digest?: unknown }).digest ?? "")
      : "";
  const ruta = rutaAgrupada(limpiarRuta(peticion.path));
  const metodo = (peticion.method ?? "GET").toUpperCase();
  const mensaje = limpiarMensaje(
    `Servidor: ${original} (${metodo} ${ruta})`,
    700,
  );

  /* Primero el log, para que exista aunque la base esté caída. */
  console.error(
    `[servidor] ${mensaje}${digest ? ` · ref ${digest}` : ""}`,
    err?.stack ?? "",
  );

  const agente = peticion.headers?.["user-agent"];
  const userAgent = Array.isArray(agente) ? agente[0] : agente;

  try {
    await db.insert(diagnosticos).values({
      id: generateId(),
      tipo: "servidor",
      datos: limpiarDatosDiagnostico({
        mensaje,
        ruta,
        metodo,
        stack: err?.stack ?? null,
        digest: digest || null,
        capa: contexto.routeType ?? null,
        rutaPlantilla: contexto.routePath ?? null,
        userAgent: userAgent ? String(userAgent).slice(0, 300) : null,
      }) as Record<string, unknown>,
    });

    /* Al chat de administración, con la misma información que ve el panel. Se
       lanza sin esperar: un fallo del bot no puede tumbar la petición que ya
       falló. */
    void avisarFalloAdmin({
      tipo: "servidor",
      mensaje,
      ruta,
      metodo,
      pila: err?.stack ?? null,
    });

    void limpiarViejos();
  } catch (e) {
    console.error(
      "[servidor] no se pudo guardar el error",
      e instanceof Error ? e.message : e,
    );
  }
}
