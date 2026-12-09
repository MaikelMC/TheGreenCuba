import { palabraClaveDe } from "@/lib/estados/validar";
import type { PosterContenido } from "../tipos";

/** El texto oscuro de las tarjetas blancas, que no cambia con el estilo. */
export const TINTA_TARJETA = "#13201A";
export const TINTA_SUAVE = "#4B5B52";

/** La palabra que va en la etiqueta de resalte, en mayúsculas. */
export function claveDe(contenido: PosterContenido): string {
  const clave = contenido.palabraClave?.trim() || palabraClaveDe(contenido.frase);
  if (clave) return clave.toUpperCase();
  return (contenido.frase.trim().split(/\s+/)[0] ?? "").toUpperCase();
}

/**
 * La línea de apoyo `i`: la que escribió el dueño o, si no tocó nada, la de la
 * plantilla. Vacía significa que la quitó y no se pinta.
 */
export function apoyoDe(
  contenido: PosterContenido,
  i: number,
  porDefecto: string,
): string {
  const linea = contenido.apoyo ? (contenido.apoyo[i] ?? "") : porDefecto;
  return linea.trim();
}

/**
 * Los chips del estado: los del dueño si los editó —aunque los haya vaciado
 * todos, que significa «sin chips»— o los de la plantilla si no llegó ninguno.
 */
export function etiquetasDe(
  contenido: PosterContenido,
  porDefecto: readonly string[],
): readonly string[] {
  if (!contenido.etiquetas) return porDefecto;
  return contenido.etiquetas.map((t) => t.trim()).filter(Boolean);
}
