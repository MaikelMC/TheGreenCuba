/**
 * Validación de `datosTipo` (lo que el dueño escribe en «Datos de tu tipo»).
 * El servidor la aplica siempre; el panel solo la usa para no mandar basura.
 * Puro: sin React ni base de datos.
 */

import { EQUIPOS } from "@/lib/ficha/bloques";
import type { DatosTipo } from "@/lib/ficha/tipos";

const TEXTOS = { revision: 40, zona: 80, respondeEn: 30, entrada: 40, vestimenta: 40 } as const;

const entero = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;

/**
 * El `datosTipo` limpio, o `null` si no es válido. Lo vacío se quita (un campo
 * sin valor no se guarda) y lo desconocido se ignora.
 */
export function validarDatosTipo(v: unknown): DatosTipo | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const d = v as Record<string, unknown>;
  const salida: DatosTipo = {};

  for (const campo of Object.keys(TEXTOS) as (keyof typeof TEXTOS)[]) {
    const valor = d[campo];
    if (valor === undefined || valor === null || valor === "") continue;
    if (typeof valor !== "string" || valor.length > TEXTOS[campo]) return null;
    if (valor.trim()) salida[campo] = valor.trim();
  }
  for (const [campo, min, max] of [
    ["umbralPocas", 1, 99],
    ["garantiaDias", 0, 3650],
    ["edadMinima", 0, 99],
  ] as const) {
    const valor = d[campo];
    if (valor === undefined || valor === null) continue;
    const n = entero(valor, min, max);
    if (n === null) return null;
    salida[campo] = n;
  }
  if (d.equipos !== undefined && d.equipos !== null) {
    if (
      !Array.isArray(d.equipos) ||
      d.equipos.length > Object.keys(EQUIPOS).length ||
      !d.equipos.every((e) => typeof e === "string" && e in EQUIPOS)
    ) {
      return null;
    }
    if (d.equipos.length > 0) salida.equipos = [...new Set(d.equipos as string[])];
  }
  if (d.antesDespues !== undefined && d.antesDespues !== null) {
    const pares = d.antesDespues;
    if (
      !Array.isArray(pares) ||
      pares.length > 12 ||
      !pares.every(
        (p) =>
          p &&
          typeof p.antes === "string" &&
          typeof p.despues === "string" &&
          typeof p.texto === "string" &&
          p.texto.length <= 200,
      )
    ) {
      return null;
    }
    if (pares.length > 0) salida.antesDespues = pares;
  }
  return salida;
}
