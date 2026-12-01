import { getAppUser } from "@/lib/auth/user";
import { ownerPlaces } from "@/lib/db/queries";
import type { Sesion } from "@/lib/constructor-modulos";

/**
 * Quién mira `/servicios`: con sesión o sin ella, y con negocio o sin él. Lo
 * comparten la página general y la de cada categoría. Nunca lanza: sin base o
 * sin sesión, es un visitante.
 */
export async function sesionDeServicios(): Promise<Sesion> {
  const usuario = await getAppUser().catch(() => null);
  if (!usuario) return { autenticado: false, tieneNegocio: false };
  const lugares = await ownerPlaces(usuario.id).catch(() => []);
  return { autenticado: true, tieneNegocio: lugares.length > 0 };
}
