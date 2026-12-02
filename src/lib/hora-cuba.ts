/**
 * La hora de Cuba, en un solo sitio.
 *
 * Hay una trampa de la que este módulo existe para acordarse: **un `Date` no
 * está en ninguna zona**. Guarda un instante, y el reloj con el que se lee
 * depende de dónde esté el servidor. Todo lo que el dueño ve —la reapertura de
 * la cocina, cuándo se actualizó la tasa, la hora de un pedido programado— tiene
 * que leerse en hora de La Habana aunque el proceso corra en UTC, y la única
 * forma de hacerlo bien es fijar `timeZone` en el formateador.
 *
 * Por eso aquí no hay un `ahoraCuba()` que devuelva un `Date`: sería un `Date`
 * con los mismos milisegundos que cualquier otro y el nombre mentiría. Lo que
 * hay son las dos cosas que de verdad se piden: **dónde empieza el día de Cuba**
 * —para contar cuotas y filtrar por fecha— y **formateadores ya anclados** a la
 * zona —para pintar horas—.
 *
 * Cuba cambia de hora: UTC-5 en invierno y UTC-4 en verano, y el cambio cae a
 * medianoche. Por eso el desfase no se escribe a mano: se mide con `Intl`, que
 * trae la base de zonas del sistema.
 */

import { horaAmPm } from "./hora-ampm";

/** La zona horaria de Cuba, tal como la conoce `Intl`. */
export const ZONA_CUBA = "America/Havana";

/** El idioma de los textos del producto. */
export const LOCALE_CUBA = "es-CU";

export interface PartesCuba {
  anio: number;
  mes: number;
  dia: number;
  /** 0–23, sin el «24» que se cuela con algunos locales. */
  hora: number;
  minuto: number;
  segundo: number;
}

const PARTES = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONA_CUBA,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** El reloj de La Habana en un instante dado, como números. */
export function partesEnCuba(fecha: Date = new Date()): PartesCuba {
  const mapa: Record<string, string> = {};
  for (const parte of PARTES.formatToParts(fecha)) {
    if (parte.type !== "literal") mapa[parte.type] = parte.value;
  }
  return {
    anio: Number(mapa.year),
    mes: Number(mapa.month),
    dia: Number(mapa.day),
    hora: Number(mapa.hour),
    minuto: Number(mapa.minute),
    segundo: Number(mapa.second),
  };
}

/**
 * Cuánto va retrasado el reloj de La Habana respecto a UTC, en milisegundos.
 *
 * Se obtiene formateando el instante en la zona y volviendo a leer esos números
 * como si fueran UTC: la diferencia con el instante original **es** el desfase.
 * Negativo cuando Cuba va por detrás (siempre), y cambia solo con el horario de
 * verano, porque lo resuelve `Intl`.
 */
function desfaseMs(instante: number): number {
  const p = partesEnCuba(new Date(instante));
  const reloj = Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo);
  /* `Intl` da segundos enteros, así que se comparan segundos enteros: sin esto
     los milisegundos del instante se colarían en el desfase. */
  return reloj - Math.floor(instante / 1000) * 1000;
}

/**
 * El instante en que empezó (o empieza) el día de Cuba de esa fecha.
 *
 * Es lo que hace falta para «la cuota se renueva a medianoche de Cuba»: con el
 * servidor en UTC, cortar por `setHours(0,0,0,0)` renueva a las 20:00 de La
 * Habana. Se toma el día del reloj cubano, se arma su medianoche como si fuera
 * UTC y se le resta el desfase medido en ese punto.
 *
 * En el día en que entra el horario de verano, la medianoche cubana no existe
 * (el reloj salta de las 23:59 a la 01:00); el resultado cae en la 01:00, que es
 * cuando ese día empieza de verdad.
 */
/**
 * El instante de una medianoche cubana, a partir de una fecha de calendario.
 *
 * `Date.UTC` normaliza el día fuera de rango —día 32 es el 1 del mes siguiente—
 * y eso es justo lo que hace falta para «el día siguiente» del 31 de diciembre.
 */
function medianocheCuba(anio: number, mes: number, dia: number): Date {
  const medianocheDePared = Date.UTC(anio, mes - 1, dia);
  return new Date(medianocheDePared - desfaseMs(medianocheDePared));
}

export function inicioDelDiaCuba(fecha: Date = new Date()): Date {
  const { anio, mes, dia } = partesEnCuba(fecha);
  return medianocheCuba(anio, mes, dia);
}

/**
 * El instante en que empieza el día **siguiente** al de Cuba de esa fecha.
 *
 * Es el «hasta mañana» de la disponibilidad: el momento en que un producto
 * marcado como agotado vuelve solo. Se avanza un día en el calendario cubano y se
 * busca su medianoche; sumar 24 h no vale, porque el día del cambio de hora
 * cubano tiene 23 o 25. Y buscarla en hora local, como se hacía antes, daba la
 * medianoche del servidor: con el proceso en UTC, «hasta mañana» puesto a las
 * 20:00 se levantaba a las 19:00 del día siguiente, 23 horas después en vez de
 * cuatro.
 */
export function inicioDelDiaSiguienteCuba(fecha: Date = new Date()): Date {
  const { anio, mes, dia } = partesEnCuba(fecha);
  return medianocheCuba(anio, mes, dia + 1);
}

const SOLO_FECHA = new Intl.DateTimeFormat(LOCALE_CUBA, {
  timeZone: ZONA_CUBA,
  day: "numeric",
  month: "long",
});

/**
 * «3:30 PM», en hora de Cuba. Las horas salen de `partesEnCuba` —en 24 horas y
 * sin el «24» que se cuela con algunos locales— y se pasan a 12 con AM/PM al
 * final, así que el resultado no depende de cómo formatee el servidor.
 */
export function horaCuba(fecha: Date): string {
  const { hora, minuto } = partesEnCuba(fecha);
  return horaAmPm(hora * 60 + minuto);
}

/** «1 de diciembre, 3:30 PM», en hora de Cuba. */
export function fechaHoraCuba(fecha: Date): string {
  return `${SOLO_FECHA.format(fecha)}, ${horaCuba(fecha)}`;
}
