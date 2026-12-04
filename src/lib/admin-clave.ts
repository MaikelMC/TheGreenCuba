import { createHash, timingSafeEqual } from "node:crypto";

/**
 * La clave de administración, sin base de datos ni sesión: solo la decisión de
 * si una clave vale. Vive aparte para poder probarla sola; `admin-server` la
 * reexporta y la combina con el rol de la cuenta.
 */

/** Clave de administración. Falla en seco si no está configurada (sin fallback). */
export function getAdminKey(): string | null {
  const key = process.env.ADMIN_KEY;
  return key && key.trim().length > 0 ? key.trim() : null;
}

/**
 * Se comparan los `sha256` y no las cadenas en crudo.
 *
 * `timingSafeEqual` exige dos buffers del mismo tamaño, así que comparando el
 * texto tal cual hace falta un `a.length !== b.length` antes, y ese `return`
 * temprano filtra cuánto mide `ADMIN_KEY`: quien pruebe claves de longitud
 * creciente ve cuál es la buena por el tiempo, sin acertar ni un carácter. Un
 * hash mide siempre 32 bytes, así que la comparación recorre lo mismo pase lo
 * que pase y la longitud deja de ser un dato.
 *
 * El coste es un sha256 de una cadena corta, y esta función corre una vez por
 * petición de administración, por detrás de una consulta a la base.
 */
export function isValidAdminKey(key: string): boolean {
  const expected = getAdminKey();
  if (!expected || !key) return false;
  const a = createHash("sha256").update(key).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
