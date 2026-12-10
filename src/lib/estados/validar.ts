/**
 * Las reglas de lo que se puede guardar como estado, sin base ni React.
 *
 * Las llama el servidor antes de insertar y el editor antes de dejar avanzar,
 * así que un cuerpo manipulado no puede colar una frase de 400 caracteres ni un
 * día que no existe. Si las dos partes tuvieran sus propias reglas, la primera
 * que se quede atrás abre un agujero silencioso.
 */

import { validarHoras } from "./franjas";

/** El tope de la frase. El póster está medido para 40; más no cabe sin cortar. */
export const LARGO_MAX_FRASE = 40;

/** El tope de cada línea de apoyo. Va en letra pequeña y se encoge para caber. */
export const LARGO_MAX_APOYO = 45;

/** El tope de cada etiqueta: un chip más largo no cabe en la fila del póster. */
export const LARGO_MAX_CHIP = 24;

/** Minúsculas con acentos incluidas: lo que separa una palabra de la siguiente. */
const PALABRA = /[\p{L}\p{N}]+/gu;

export type ResultadoFrase =
  | { ok: true; frase: string }
  | { ok: false; error: string };

/**
 * Recorta y une los espacios de la frase. No toca tildes ni mayúsculas: lo que
 * el dueño escribió es lo que va al póster.
 */
export function limpiarFrase(valor: unknown): string {
  return typeof valor === "string"
    ? valor.trim().replace(/\s+/g, " ")
    : "";
}

/** Una frase de 1 a 40 caracteres, ya limpia. */
export function validarFrase(valor: unknown): ResultadoFrase {
  const frase = limpiarFrase(valor);
  if (!frase) return { ok: false, error: "Escribe una frase" };
  if (frase.length > LARGO_MAX_FRASE) {
    return {
      ok: false,
      error: `La frase no puede pasar de ${LARGO_MAX_FRASE} caracteres`,
    };
  }
  return { ok: true, frase };
}

/** Cuántas ideas enseña «Dame ideas». */
export const MAX_IDEAS = 6;

/**
 * Lo que vuelve de la IA, convertido en ideas que se pueden usar tal cual:
 * solo textos, limpios, de 1 a 40 caracteres, sin repetir y como mucho seis.
 * Si faltan, se completan con `respaldo` para que la lista nunca salga corta.
 */
export function limpiarIdeas(
  valor: unknown,
  respaldo: readonly string[] = [],
): string[] {
  const lista = Array.isArray(valor) ? valor : [];
  const vistas = new Set<string>();
  const ideas: string[] = [];
  for (const item of [...lista, ...respaldo]) {
    const r = validarFrase(typeof item === "string" ? item.replace(/^["'«]|["'»]$/g, "") : "");
    if (!r.ok) continue;
    const clave = r.frase.toLocaleLowerCase("es");
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    ideas.push(r.frase);
    if (ideas.length === MAX_IDEAS) break;
  }
  return ideas;
}

/**
 * La palabra que se resalta: la más larga de la frase.
 *
 * Se ignoran los signos —`¡Llegó mercancía!` da `MERCANCÍA`— y, si hay empate,
 * gana la primera: «Hoy hay» resalta `HOY`, que es lo que el dueño espera. Sin
 * palabras devuelve `""` y el póster no pinta etiqueta.
 */
export function palabraClaveDe(frase: string): string {
  const palabras = frase.match(PALABRA) ?? [];
  let mejor = "";
  for (const palabra of palabras) {
    if (palabra.length > mejor.length) mejor = palabra;
  }
  return mejor.toUpperCase();
}

/**
 * Una fecha de calendario `YYYY-MM-DD` que existe de verdad.
 *
 * El regex por sí solo acepta `2026-02-30`; se comprueba que al reconstruirla
 * en UTC los tres números sigan siendo los mismos.
 */
export function esFechaISO(valor: unknown): valor is string {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return false;
  }
  const [anio, mes, dia] = valor.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}

/** Días que caben en un estado de turnos sin apretar el póster. */
export const MAX_DIAS_TURNOS = 3;

/** Un día de la agenda de turnos. */
export interface TurnoDia {
  /** «YYYY-MM-DD» en hora de Cuba. */
  dia: string;
  /** Horas libres, `HH:MM`, máximo 6 y ordenadas. */
  horas: string[];
}

/** Lo que guarda la plantilla de turnos en `payload`. */
export interface PayloadTurnos {
  /** De 1 a `MAX_DIAS_TURNOS` días, sin repetir y en orden. */
  dias: TurnoDia[];
}

export type ResultadoPayloadTurnos =
  | { ok: true; payload: PayloadTurnos }
  | { ok: false; error: string };

/**
 * Valida el `payload` de «Turnos disponibles».
 *
 * Acepta `{ dias: [{ dia, horas }] }` y la forma antigua de un solo día
 * `{ dia, horas }`: la cola sin conexión puede reenviar altas hechas antes del
 * cambio.
 *
 * No comprueba que las horas sean futuras: eso depende de cuándo se pinta y se
 * hace con el reloj de Cuba en la pantalla (`partesEnCuba`). Aquí solo se
 * asegura de que el dato tiene forma.
 */
export function validarPayloadTurnos(
  valor: unknown,
): ResultadoPayloadTurnos {
  if (!valor || typeof valor !== "object") {
    return { ok: false, error: "Falta el día y las horas" };
  }
  const payload = valor as Record<string, unknown>;
  const entrada = Array.isArray(payload.dias)
    ? (payload.dias as unknown[])
    : [{ dia: payload.dia, horas: payload.horas }];

  if (entrada.length === 0) {
    return { ok: false, error: "Falta el día y las horas" };
  }
  if (entrada.length > MAX_DIAS_TURNOS) {
    return { ok: false, error: `Máximo ${MAX_DIAS_TURNOS} días por estado` };
  }

  const dias: TurnoDia[] = [];
  for (const item of entrada) {
    const d = (item ?? {}) as Record<string, unknown>;
    if (!esFechaISO(d.dia)) {
      return { ok: false, error: "Elige un día válido" };
    }
    if (dias.some((otro) => otro.dia === d.dia)) {
      return { ok: false, error: "Ese día ya está" };
    }
    const horas = validarHoras(d.horas);
    if (!horas.ok) return horas;
    dias.push({ dia: d.dia, horas: horas.horas });
  }

  dias.sort((a, b) => a.dia.localeCompare(b.dia));
  return { ok: true, payload: { dias } };
}
