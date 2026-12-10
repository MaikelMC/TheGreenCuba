/**
 * Las horas de «Turnos disponibles», como dato puro.
 *
 * El dueño las escribe a mano —Reservas no tiene franjas, solo cupo por día— y
 * este módulo es la única puerta: normaliza, ordena, añade, quita y valida.
 * Lo comparten el editor del navegador y el alta del servidor, así que las dos
 * partes aplican exactamente las mismas reglas y no hay una que acepte lo que
 * la otra rechaza.
 *
 * Se guardan y se comparan en `HH:MM` de 24 horas; el formato de 12 horas es
 * solo para pintar (`horaAmPmDeTexto`, `src/lib/hora-ampm.ts`).
 */

import { horaAmPmDeTexto } from "@/lib/hora-ampm";

/** Cuántas horas caben en la tarjeta de agenda del póster. */
export const MAX_HORAS = 6;

/** Una hora `HH:MM` de 24 horas, entre 00:00 y 23:59. */
const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;
/** Lo que se acepta al normalizar: `H:MM` o `HH:MM` (el `<input type="time">` da el segundo). */
const HORA_FLOJA = /^(\d{1,2}):([0-5]\d)$/;

export type ResultadoHoras =
  | { ok: true; horas: string[] }
  | { ok: false; error: string };

/** ¿Es una hora `HH:MM` válida? */
export function esHoraValida(valor: unknown): valor is string {
  return typeof valor === "string" && HORA.test(valor);
}

/**
 * `"9:00"` → `"09:00"`. `null` si no es una hora real.
 *
 * Se acepta sin el cero delante porque el dueño puede escribirla a mano; lo que
 * no se acepta es `24:00` ni los minutos fuera de `00–59`.
 */
export function normalizarHora(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const m = HORA_FLOJA.exec(valor.trim());
  if (!m) return null;
  const hora = Number(m[1]);
  /* El patrón deja pasar dos dígitos cualesquiera; la hora tiene que ser real
     (`24:00` y `25:00` no lo son). Los minutos ya los limita a `00–59`. */
  if (hora > 23) return null;
  return `${String(hora).padStart(2, "0")}:${m[2]!}`;
}

/** Los minutos desde medianoche de una hora válida. */
export function minutosDeHora(hora: string): number {
  const [h, m] = hora.split(":");
  return Number(h) * 60 + Number(m);
}

/** Copia ordenada de menor a mayor. No muta la entrada. */
export function ordenarHoras(horas: readonly string[]): string[] {
  return [...horas].sort((a, b) => minutosDeHora(a) - minutosDeHora(b));
}

/** `"09:00"` → `"9:00 AM"`. Texto vacío si la hora no es válida. */
export function formatearHora(hora: string): string {
  return esHoraValida(hora) ? horaAmPmDeTexto(hora) : "";
}

/**
 * Añade una hora a la lista, ya normalizada y ordenada.
 *
 * Rechaza lo que el editor también rechaza: hora inválida, repetida y pasarse
 * del máximo. Devuelve una lista nueva; no toca la que entra.
 */
export function agregarHora(
  horas: readonly string[],
  valor: unknown,
  max: number = MAX_HORAS,
): ResultadoHoras {
  const hora = normalizarHora(valor);
  if (!hora) return { ok: false, error: "Hora no válida" };
  if (horas.includes(hora)) return { ok: false, error: "Esa hora ya está" };
  if (horas.length >= max) {
    return { ok: false, error: `Máximo ${max} horas por estado` };
  }
  return { ok: true, horas: ordenarHoras([...horas, hora]) };
}

/** Quita una hora. Si no estaba, devuelve la misma lista. */
export function quitarHora(horas: readonly string[], hora: string): string[] {
  return horas.filter((h) => h !== hora);
}

/**
 * Valida una lista tal como llega del cliente (o de la base).
 *
 * Exige al menos una hora: un estado de «Turnos» sin horas no enseña nada. No
 * deduplica en silencio —un duplicado es un dato mal formado, no una lista que
 * haya que arreglar— y devuelve la lista ordenada.
 */
export function validarHoras(valor: unknown): ResultadoHoras {
  if (!Array.isArray(valor) || valor.length === 0) {
    return { ok: false, error: "Añade al menos una hora" };
  }
  if (valor.length > MAX_HORAS) {
    return { ok: false, error: `Máximo ${MAX_HORAS} horas por estado` };
  }

  const horas: string[] = [];
  for (const item of valor) {
    const hora = normalizarHora(item);
    if (!hora) return { ok: false, error: "Hora no válida" };
    if (horas.includes(hora)) return { ok: false, error: "Esa hora ya está" };
    horas.push(hora);
  }

  return { ok: true, horas: ordenarHoras(horas) };
}
