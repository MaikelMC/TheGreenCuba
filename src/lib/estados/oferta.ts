/**
 * La oferta: un producto del catálogo con un precio rebajado.
 *
 * Módulo **puro**, como el menú y el destacado. El precio normal sale siempre
 * del catálogo; el de oferta es del dueño (o de una oferta ya activa del
 * catálogo) y se valida aquí **y** en el servidor con la misma función:
 * `validarPrecioOferta`. Nunca se inventa una cifra.
 */

import { TEXTOS_FASE2 } from "@/config/estados-fase2";
import { inicioDelDiaSiguienteCuba } from "@/lib/hora-cuba";
import { parsePrecio } from "@/lib/ofertas";

import { diaLargoCuba, hoyCuba } from "./dia";
import { partirTitulo, partesPrecio, recortarTexto } from "./destacado";
import {
  formatoCupMenu,
  formatoUsdMenu,
  precioDeFila,
  type ProductoMenu,
} from "./menu";

export type Vigencia =
  | { tipo: "hoy" }
  | { tipo: "finde" }
  | { tipo: "hasta"; fecha: string };

export const LARGO_MAX_DETALLE_OFERTA = 40;

export type PrecioValidado =
  | { ok: true; normal: number; oferta: number }
  | { ok: false; error: string };

/**
 * El precio de oferta tiene que ser una cifra mayor que cero y **menor** que el
 * normal del catálogo. Si el normal no es una cifra («3–5 USD», «A convenir»)
 * no hay ahorro que calcular y se pide otro producto.
 */
export function validarPrecioOferta(
  precioNormal: string,
  precioOferta: string,
): PrecioValidado {
  const normal = parsePrecio(precioNormal);
  if (normal === null) {
    return {
      ok: false,
      error:
        "Este producto no tiene un precio de cifra fija en tu carta, así que no se puede calcular el ahorro.",
    };
  }
  const oferta = parsePrecio(precioOferta);
  if (oferta === null || oferta <= 0) {
    return { ok: false, error: "Escribe el precio de oferta, solo la cifra." };
  }
  if (oferta >= normal) {
    return {
      ok: false,
      error: `El precio de oferta tiene que ser menor que el normal (${normal}).`,
    };
  }
  return { ok: true, normal, oferta };
}

/** La vigencia escrita: «solo hoy», «este fin de semana», «hasta el viernes 11 de diciembre». */
export function textoVigencia(vigencia: Vigencia): string {
  if (vigencia.tipo === "hoy") return "solo hoy";
  if (vigencia.tipo === "finde") return "este fin de semana";
  const dia = diaLargoCuba(vigencia.fecha).toLowerCase();
  return dia ? `hasta el ${dia}` : "";
}

/** Una vigencia «hasta» no puede estar en el pasado (reloj de Cuba). */
export function vigenciaValida(
  vigencia: Vigencia,
  hoy: string = hoyCuba(),
): boolean {
  if (vigencia.tipo !== "hasta") {
    return vigencia.tipo === "hoy" || vigencia.tipo === "finde";
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(vigencia.fecha) && vigencia.fecha >= hoy;
}

/**
 * El instante en que deja de valer (ms, exclusivo): el inicio del día siguiente
 * al último día de la vigencia, en hora de Cuba. «Fin de semana» llega hasta el
 * domingo, o hoy si hoy es domingo.
 */
export function finDeVigencia(
  vigencia: Vigencia,
  ahora: Date = new Date(),
): number {
  const hoy = hoyCuba(ahora);
  let fecha = hoy;
  if (vigencia.tipo === "hasta") {
    fecha = vigencia.fecha;
  } else if (vigencia.tipo === "finde") {
    const [y = 0, m = 1, d = 1] = hoy.split("-").map(Number);
    const falta = (7 - new Date(Date.UTC(y, m - 1, d)).getUTCDay()) % 7;
    fecha = new Date(Date.UTC(y, m - 1, d + falta)).toISOString().slice(0, 10);
  }
  return inicioDelDiaSiguienteCuba(new Date(`${fecha}T12:00:00-05:00`)).getTime();
}

/** Lee una vigencia que llega de fuera; `null` si no es una de las tres. */
export function leerVigencia(valor: unknown): Vigencia | null {
  if (!valor || typeof valor !== "object") return null;
  const v = valor as { tipo?: unknown; fecha?: unknown };
  if (v.tipo === "hoy" || v.tipo === "finde") return { tipo: v.tipo };
  if (v.tipo === "hasta" && typeof v.fecha === "string") {
    return { tipo: "hasta", fecha: v.fecha };
  }
  return null;
}

/**
 * Comprueba el payload de un estado de oferta contra el producto del catálogo:
 * es lo que repite el servidor al registrarlo. Devuelve el error o `null`.
 */
export function validarPayloadOferta(
  payload: Record<string, unknown> | null,
  producto: { precio: string } | undefined,
  hoy: string = hoyCuba(),
): string | null {
  if (!producto) return "Ese producto ya no está en tu carta.";
  const precio = validarPrecioOferta(
    producto.precio,
    typeof payload?.precioOferta === "string" ? payload.precioOferta : "",
  );
  if (!precio.ok) return precio.error;
  const vigencia = leerVigencia(payload?.vigencia);
  if (!vigencia || !vigenciaValida(vigencia, hoy)) {
    return "La vigencia de la oferta no es válida.";
  }
  return null;
}

/** La vigencia de una oferta del catálogo a partir de su `termina` (ms, exclusivo). */
export function vigenciaDeTermina(
  termina: number,
  hoy: string = hoyCuba(),
): Vigencia {
  const fecha = hoyCuba(new Date(termina - 1));
  return fecha <= hoy ? { tipo: "hoy" } : { tipo: "hasta", fecha };
}

export interface Oferta {
  producto: ProductoMenu;
  etiqueta: string;
  /** El nombre partido en una o dos líneas. */
  lineas: readonly string[];
  /** «Queso gouda · ración de 2»; `null` si no hay. */
  detalle: string | null;
  /** El precio de oferta: cifra grande y moneda. */
  precio: { cifra: string; unidad: string };
  /** El precio normal, tachado. */
  precioAntes: string;
  /** El sello: «AHORRA» / «350» / «CUP». */
  ahorro: { rotulo: string; cifra: string; unidad: string };
  /** «2.53 USD · solo hoy». */
  linea: string;
}

export type ResultadoOferta =
  | { ok: true; oferta: Oferta }
  | { ok: false; error: string };

function formatoMoneda(valor: number, moneda: string): string {
  return moneda === "USD" ? formatoUsdMenu(valor) : formatoCupMenu(valor);
}

export function construirOferta(
  producto: ProductoMenu | null | undefined,
  opciones: {
    precioOferta: string;
    vigencia: Vigencia;
    tasa?: number | null;
    hoy?: string;
  },
): ResultadoOferta {
  if (!producto) {
    return { ok: false, error: "Elige un producto de tu catálogo." };
  }
  if (!producto.disponible) {
    return {
      ok: false,
      error: "Ese producto está agotado hoy. Elige uno disponible.",
    };
  }
  if (!producto.nombre.trim()) {
    return { ok: false, error: "Ese producto no tiene nombre en tu carta." };
  }
  const precio = validarPrecioOferta(producto.precio, opciones.precioOferta);
  if (!precio.ok) return precio;
  if (!vigenciaValida(opciones.vigencia, opciones.hoy)) {
    return { ok: false, error: "La fecha de la oferta ya pasó." };
  }

  const moneda = producto.moneda.trim().toUpperCase() || "CUP";
  const tasa = opciones.tasa ?? null;
  const principal = precioDeFila(
    { precio: String(precio.oferta), moneda },
    tasa,
  );
  const partes = partesPrecio(principal);
  const detalle = recortarTexto(
    [producto.variante, producto.descripcion]
      .map((t) => t?.trim())
      .filter(Boolean)
      .join(" · "),
    LARGO_MAX_DETALLE_OFERTA,
  );
  const vigencia = textoVigencia(opciones.vigencia);

  return {
    ok: true,
    oferta: {
      producto,
      etiqueta: TEXTOS_FASE2.ofertaEtiqueta,
      lineas: partirTitulo(producto.nombre, 14),
      detalle: detalle || null,
      precio: partes,
      precioAntes: formatoMoneda(precio.normal, moneda),
      ahorro: {
        rotulo: TEXTOS_FASE2.ofertaAhorra,
        cifra: formatoMoneda(precio.normal - precio.oferta, moneda),
        unidad: moneda,
      },
      linea: [principal.secundario, vigencia].filter(Boolean).join(" · "),
    },
  };
}
