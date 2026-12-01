/**
 * «Hoy hay»: la disponibilidad de un producto.
 *
 * Los productos no son filas sino entradas del jsonb `places.menu`, así que su
 * estado vive dentro de cada entrada: `disponibilidad` y `agotadoHasta`. Este
 * módulo es puro a propósito —lo leen el servidor y el navegador— y aquí está
 * **la única regla que importa**: un producto marcado como agotado se vuelve a
 * considerar disponible solo cuando pasa `agotadoHasta`, sin cron ni trabajo
 * programado. La comparación se hace al leer, que es el único momento en que el
 * «ahora» significa algo.
 */

import { inicioDelDiaSiguienteCuba } from "@/lib/hora-cuba";

export type Disponibilidad = "disponible" | "agotado";

/** Lo mínimo que hace falta para saber si un producto está agotado ahora. */
export interface EstadoDisponibilidad {
  disponibilidad?: Disponibilidad;
  /** Epoch en ms. `null`/ausente = agotado sin fecha de vuelta. */
  agotadoHasta?: number | null;
}

/**
 * ¿Está agotado **ahora mismo**?
 *
 * `true` solo si el dueño lo marcó como agotado y, o no puso fecha de vuelta, o
 * esa fecha todavía no ha pasado. Cuando `agotadoHasta` queda atrás, el producto
 * vuelve solo a estar disponible: nadie tiene que recorrer la base ni despertar
 * ningún proceso.
 */
export function estaAgotado(
  item: EstadoDisponibilidad,
  now: number = Date.now(),
): boolean {
  if (item.disponibilidad !== "agotado") return false;
  if (item.agotadoHasta != null && item.agotadoHasta <= now) return false;
  return true;
}

/**
 * Una lista partida en lo que se puede pedir ahora y lo agotado ahora.
 *
 * Pasa por `estaAgotado`, así que un producto con `agotadoHasta` vencido vuelve
 * solo al grupo de disponibles, igual que en el panel y en la carta pública.
 */
export function separarAgotados<T extends EstadoDisponibilidad>(
  items: readonly T[],
  now: number = Date.now(),
): { disponibles: T[]; agotados: T[] } {
  const disponibles: T[] = [];
  const agotados: T[] = [];
  for (const item of items) {
    (estaAgotado(item, now) ? agotados : disponibles).push(item);
  }
  return { disponibles, agotados };
}

/**
 * La marca de tiempo para «agotado hasta mañana»: la medianoche siguiente **de Cuba**.
 *
 * A medianoche en punto el producto vuelve a estar disponible durante todo el
 * día, que es lo que el dueño quiere decir con «mañana lo tengo». Se calcula en
 * el calendario de Cuba y no sumando 24 h: sumar 24 h dejaría el producto
 * agotado hasta la misma hora de mañana, media mañana de más para quien abre
 * temprano. Tampoco vale `setHours(24)`, que es lo que hacía antes: eso da la
 * medianoche del servidor, y con el proceso en UTC cae a las 19:00 o 20:00 de
 * Cuba. Marcado de día, el producto volvía esa misma tarde, horas antes de
 * «mañana»; marcado de noche, se quedaba hasta la tarde siguiente.
 */
export function hastaManana(now: Date = new Date()): number {
  return inicioDelDiaSiguienteCuba(now).getTime();
}
