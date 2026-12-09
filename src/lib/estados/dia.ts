/**
 * El día del estado, leído en el calendario de Cuba.
 *
 * El dueño elige un día y unas horas; las dos cosas se comparan con el reloj de
 * La Habana, no con el del servidor ni con el del móvil. Este módulo es la
 * versión pura de esa lectura: hoy, el día en palabras para la tarjeta del
 * póster y si una hora ya pasó.
 *
 * No hay zona horaria guardada en ningún sitio: `YYYY-MM-DD` es una fecha de
 * pared y las comparaciones se hacen número a número, así que el resultado no
 * depende de dónde corra el proceso.
 */

import { partesEnCuba } from "@/lib/hora-cuba";
import { minutosDeHora } from "./franjas";

/** «2026-10-10» del reloj de Cuba en ese instante. */
export function hoyCuba(fecha: Date = new Date()): string {
  const { anio, mes, dia } = partesEnCuba(fecha);
  return `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

const DIA_LARGO = new Intl.DateTimeFormat("es-CU", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});

/**
 * «SÁBADO 10 DE OCTUBRE»: la cabecera de la tarjeta de agenda.
 *
 * La fecha se arma en UTC porque `YYYY-MM-DD` no es un instante, y se formatea
 * con la misma zona para que no se corra un día al leerla. Si el texto no es una
 * fecha válida, devuelve cadena vacía y la plantilla usa su reserva.
 */
export function diaLargoCuba(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return "";
  const fecha = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  /* `Intl` pone una coma entre el día de la semana y la fecha («sábado, 10 de
     octubre»); la tarjeta del póster no la lleva. */
  return DIA_LARGO.format(fecha).replace(",", "").toUpperCase();
}

/**
 * «SÁBADO 10»: lo que cabe en el chip del día de la pantalla 1.
 *
 * Es el mismo día que pinta el póster, acortado. Se corta por la coma que pone
 * `Intl` entre el día de la semana y el resto, en vez de por un `slice` fijo,
 * para que un mes largo no se lleve el número.
 */
export function diaChipCuba(iso: string): string {
  const largo = diaLargoCuba(iso);
  if (!largo) return "";
  return largo.split(" DE ")[0] || largo;
}

/**
 * ¿Esa hora del día elegido ya pasó?
 *
 * Solo se puede afirmar cuando el día es el de hoy en Cuba; para otro día la
 * respuesta es que no. La comparación es por minutos, así que a las 09:30 la
 * hora «09:30» ya no se puede añadir.
 */
export function esHoraPasadaHoy(
  dia: string,
  hora: string,
  ahora: Date = new Date(),
): boolean {
  if (dia !== hoyCuba(ahora)) return false;
  const { hora: h, minuto } = partesEnCuba(ahora);
  return minutosDeHora(hora) <= h * 60 + minuto;
}
