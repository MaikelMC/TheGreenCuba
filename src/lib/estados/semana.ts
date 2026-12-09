/**
 * La semana del tope de estados, en hora de Cuba.
 *
 * `semanaDe` (`src/lib/publicaciones.ts`) calcula la semana ISO en UTC, y para
 * Facebook está bien porque el corte no le importa a nadie. Aquí sí: el dueño
 * lee «2 de 3 libres» y espera que se renueve el lunes a medianoche **de La
 * Habana**, no a las 8 de la noche del domingo. Por eso el calendario se lee con
 * `partesEnCuba` y la aritmética se hace sobre esa fecha de pared.
 *
 * La clave es la de la ISO 8601 («2026-W50»): el lunes es el primer día y la
 * semana 1 es la que contiene el primer jueves del año. Es la misma forma que
 * ya usa `publicaciones.semana`, para que las dos se lean igual en la base.
 */

import { partesEnCuba } from "@/lib/hora-cuba";

const MS_DIA = 86_400_000;

/** La fecha de pared de Cuba (año, mes, día), como un `Date` en UTC. */
function fechaDeParedCuba(fecha: Date): Date {
  const p = partesEnCuba(fecha);
  return new Date(Date.UTC(p.anio, p.mes - 1, p.dia));
}

/**
 * La semana ISO de un instante, leída en el calendario de Cuba.
 *
 * `2026-W01`, con dos dígitos siempre. Se calcula moviendo la fecha al jueves
 * de su semana ISO —el día que decide a qué año pertenece la semana— y contando
 * desde el 1 de enero de ese año.
 */
export function semanaCubaDe(fecha: Date = new Date()): string {
  const d = fechaDeParedCuba(fecha);

  /* Domingo (0) cuenta como 7 para que la semana empiece el lunes. */
  const diaIso = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - diaIso);

  const anio = d.getUTCFullYear();
  const primeroDeAnio = Date.UTC(anio, 0, 1);
  const semana = Math.ceil(((d.getTime() - primeroDeAnio) / MS_DIA + 1) / 7);

  return `${anio}-W${String(semana).padStart(2, "0")}`;
}

/**
 * «2 de 3 libres»: lo que dice la etiqueta del límite.
 *
 * `tope === null` es ilimitado y no hay etiqueta que enseñar (`""`). `0` no es
 * «sin tope»: es «no puedes», y por eso el texto es «0 de 0 libres» y no una
 * cadena vacía. Se recorta a cero para que un uso por encima del tope —una
 * bajada de plan a mitad de semana— no diga «-1 de 3».
 */
export function textoLimite(usadas: number, tope: number | null): string {
  if (tope === null) return "";
  const libres = Math.max(0, tope - Math.max(0, usadas));
  return `${libres} de ${tope} libres`;
}
