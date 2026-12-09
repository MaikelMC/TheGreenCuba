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

/** Los chips del estado, o los de la plantilla si el dueño no puso ninguno. */
export function etiquetasDe(
  contenido: PosterContenido,
  porDefecto: readonly string[],
): readonly string[] {
  const propias =
    contenido.etiquetas?.map((t) => t.trim()).filter(Boolean) ?? [];
  return propias.length > 0 ? propias : porDefecto;
}
