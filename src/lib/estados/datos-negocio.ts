/**
 * Lo que el estado puede tomar prestado del negocio, en solo lectura.
 *
 * Es la parte pura: recibe lo que el servidor ya leyó (la ocupación de
 * Reservas y la carta) y decide qué se propone. Nada de aquí escribe ni
 * consulta la base, así que lo pueden usar la página y el navegador.
 *
 * Reservas aporta fechas y cupo, **nunca horas**: las horas de «Turnos» las
 * escribe siempre el dueño en el editor de franjas.
 */

import { estaAgotado, type EstadoDisponibilidad } from "@/lib/disponibilidad";

/** El cupo diario del negocio y lo ya comprometido por fecha. */
export interface CupoReservas {
  /** `places.aforo_diario_personas`. */
  capacidad: number;
  /** «YYYY-MM-DD» → personas comprometidas. Una fecha sin entrada está libre. */
  ocupacion: Record<string, number>;
}

/** Fechas reservables hacia delante: las mismas 30 del formulario de reservas. */
const VENTANA_DIAS = 30;

/** Plazas libres ese día. Nunca negativo. */
export function quedanEnDia(cupo: CupoReservas, dia: string): number {
  return Math.max(0, cupo.capacidad - (cupo.ocupacion[dia] ?? 0));
}

/** «YYYY-MM-DD» + n días, contado en UTC para que no se corra la fecha. */
function sumarDias(iso: string, n: number): string {
  const [anio, mes, dia] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(anio, mes - 1, dia + n)).toISOString().slice(0, 10);
}

/**
 * El primer día desde `hoy` que todavía tiene cupo, o `null` si los 30 están
 * llenos. Es la propuesta del chip del día; el dueño puede cambiarla.
 */
export function proximoDiaConCupo(
  cupo: CupoReservas,
  hoy: string,
): string | null {
  for (let i = 0; i < VENTANA_DIAS; i++) {
    const dia = sumarDias(hoy, i);
    if (quedanEnDia(cupo, dia) > 0) return dia;
  }
  return null;
}

/** El póster «Hoy hay» tiene sitio para cuatro productos. */
const MAX_PRODUCTOS = 4;

/**
 * Los nombres que «Hoy hay» propone: visibles en la carta y no agotados ahora,
 * con los destacados primero. Pasa por `estaAgotado`, así que un agotado cuya
 * fecha de vuelta ya pasó cuenta como disponible, igual que en la carta.
 */
export function productosDisponibles(
  menu: readonly (EstadoDisponibilidad & {
    name: string;
    oculto?: boolean;
    destacado?: boolean;
  })[],
  ahora: number = Date.now(),
): string[] {
  return menu
    .filter((p) => !p.oculto && p.name.trim() && !estaAgotado(p, ahora))
    .sort((a, b) => Number(Boolean(b.destacado)) - Number(Boolean(a.destacado)))
    .slice(0, MAX_PRODUCTOS)
    .map((p) => p.name.trim());
}
