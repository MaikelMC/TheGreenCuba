import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { places } from "@/lib/db/schema";
import type { TipoNegocio } from "@/lib/ficha/tipos";
import { coloresDelLogo } from "@/lib/marca/logo-server";
import {
  aparienciaEfectiva,
  cambiarColor,
  deshacerColor,
  leerApariencia,
  puedeDeshacerColor,
  type AparienciaEfectiva,
  type AparienciaTarjeta,
} from "@/lib/tarjeta-apariencia";
import {
  esSelloTarjeta,
  ofreceTarjeta,
  sellosDelTipo,
  type SelloTarjeta,
} from "@/lib/tarjeta-tipos";

/**
 * Servidor de «Cómo se ve tu tarjeta».
 *
 * Solo escribe `places.tarjeta_apariencia`: el color de la tarjeta no es
 * `color_marca` y no cambia la portada ni los estados.
 */

/** Lo que necesita el panel para pintar el selector y la vista previa. */
export interface AparienciaPanel {
  nombre: string;
  logoUrl: string | null;
  tipo: TipoNegocio | null;
  ofreceTarjeta: boolean;
  /** El color elegido. `null` = todavía no eligió. */
  color: string | null;
  efectiva: AparienciaEfectiva;
  coloresLogo: string[];
  sellos: SelloTarjeta[];
  puedeDeshacer: boolean;
  /** El color al que se volvería. `null` = a «sin elegir». */
  anterior: string | null;
}

function aPanel(
  fila: { nombre: string; logoUrl: string | null; tipo: TipoNegocio | null },
  apariencia: AparienciaTarjeta,
): AparienciaPanel {
  return {
    nombre: fila.nombre,
    logoUrl: fila.logoUrl,
    tipo: fila.tipo,
    ofreceTarjeta: ofreceTarjeta(fila.tipo),
    color: apariencia.color,
    efectiva: aparienciaEfectiva(apariencia, fila.tipo),
    coloresLogo: apariencia.logo?.colores ?? [],
    sellos: sellosDelTipo(fila.tipo),
    puedeDeshacer: puedeDeshacerColor(apariencia),
    anterior: apariencia.anterior,
  };
}

async function leerFila(placeId: string) {
  const [fila] = await db
    .select({
      nombre: places.name,
      logoUrl: places.logoUrl,
      tipo: places.tipoNegocio,
      apariencia: places.tarjetaApariencia,
    })
    .from(places)
    .where(eq(places.id, placeId))
    .limit(1);
  return fila ?? null;
}

/** El tipo del negocio, para las reglas que dependen de él. */
export async function tipoNegocioDe(placeId: string): Promise<TipoNegocio | null> {
  const [fila] = await db
    .select({ tipo: places.tipoNegocio })
    .from(places)
    .where(eq(places.id, placeId))
    .limit(1);
  return fila?.tipo ?? null;
}

/**
 * La apariencia para el panel. Si el logo cambió desde la última vez, vuelve
 * a sacar sus colores y los guarda: así la tarjeta del cliente los lee sin
 * bajar el logo en cada visita.
 */
export async function aparienciaParaPanel(placeId: string): Promise<AparienciaPanel | null> {
  const fila = await leerFila(placeId);
  if (!fila) return null;

  let apariencia = leerApariencia(fila.apariencia);
  const logoUrl = fila.logoUrl ?? null;

  if (logoUrl && apariencia.logo?.url !== logoUrl) {
    const colores = await coloresDelLogo(logoUrl);
    /* Si el bucket no respondió no se guarda nada: se reintenta la próxima vez. */
    if (colores.length > 0) {
      const logo = { url: logoUrl, colores };
      apariencia = { ...apariencia, logo };
      /* Solo la clave `logo`, para no pisar un color guardado a la vez. */
      await db
        .update(places)
        .set({
          tarjetaApariencia: sql`coalesce(${places.tarjetaApariencia}, '{}'::jsonb) || jsonb_build_object('logo', ${JSON.stringify(logo)}::jsonb)`,
        })
        .where(eq(places.id, placeId));
    }
  } else if (!logoUrl && apariencia.logo) {
    apariencia = { ...apariencia, logo: null };
  }

  return aPanel({ nombre: fila.nombre, logoUrl, tipo: fila.tipo }, apariencia);
}

/** Color y sello se guardan juntos; deshacer va solo. */
export type CambioApariencia =
  | { color?: string; sello?: string; deshacer?: never }
  | { deshacer: true };

export type ResultadoApariencia =
  | { ok: true; panel: AparienciaPanel }
  | { ok: false; status: 400 | 404 | 409; error: string };

/**
 * Cambia el color, el sello o vuelve al color anterior.
 *
 * Lee y escribe dentro de una transacción con la fila bloqueada: el color
 * anterior sale de lo que había justo antes, aunque dos personas del equipo
 * guarden a la vez.
 */
export async function cambiarApariencia(
  placeId: string,
  cambio: CambioApariencia,
): Promise<ResultadoApariencia> {
  return db.transaction(async (tx) => {
    const [fila] = await tx
      .select({
        nombre: places.name,
        logoUrl: places.logoUrl,
        tipo: places.tipoNegocio,
        apariencia: places.tarjetaApariencia,
      })
      .from(places)
      .where(eq(places.id, placeId))
      .for("update")
      .limit(1);
    if (!fila) return { ok: false, status: 404, error: "Negocio no encontrado." } as const;

    const actual = leerApariencia(fila.apariencia);
    let nueva: AparienciaTarjeta = actual;

    if (!cambio.deshacer) {
      if (cambio.color !== undefined) {
        const resultado = cambiarColor(nueva, cambio.color);
        if (!resultado.ok) return { ok: false, status: 400, error: resultado.error } as const;
        nueva = resultado.apariencia;
      }
      if (cambio.sello !== undefined) {
        if (!esSelloTarjeta(cambio.sello) || !sellosDelTipo(fila.tipo).includes(cambio.sello)) {
          return { ok: false, status: 400, error: "Ese sello no es de tu tipo de negocio." } as const;
        }
        nueva = { ...nueva, sello: cambio.sello };
      }
    } else {
      const deshecha = deshacerColor(actual);
      if (!deshecha) {
        return {
          ok: false,
          status: 409,
          error: "Ya no se puede volver al color anterior.",
        } as const;
      }
      nueva = deshecha;
    }

    await tx.update(places).set({ tarjetaApariencia: nueva }).where(eq(places.id, placeId));
    return { ok: true, panel: aPanel(fila, nueva) } as const;
  });
}
