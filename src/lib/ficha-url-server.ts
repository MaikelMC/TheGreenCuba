import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { categories, places } from "@/lib/db/schema";
import { DEV_PLACE_ID } from "@/lib/dev-place";
import { fichaPath } from "@/lib/structured-data";

/**
 * Los slugs de las categorías, para saber qué `/<provincia>/<tramo>` es un
 * listado y no una ficha. Consulta directa y no `listCategories`: el proxy
 * importa este módulo y no tiene por qué cargar todas las consultas del sitio.
 */
export async function slugsDeCategorias(): Promise<ReadonlySet<string>> {
  try {
    const filas = await db.select({ slug: categories.slug }).from(categories);
    return new Set(filas.map((fila) => fila.slug));
  } catch {
    return new Set();
  }
}

/** El id de la ficha con ese slug, o `null`. La ficha entera la lee `getPlaceById`. */
export async function idDeSlug(slug: string): Promise<string | null> {
  const [fila] = await db
    .select({ id: places.id })
    .from(places)
    .where(eq(places.slug, slug))
    .limit(1);
  return fila?.id ?? null;
}

/**
 * A dónde manda `/place/<id>`: la URL legible de la ficha, o `null` si se queda
 * donde está (no existe, es el negocio de prueba, no tiene provincia o su slug
 * choca con una categoría).
 *
 * La usa el proxy, que no pasa por la caché de Next: son dos consultas por
 * índice y solo cuando alguien abre un enlace antiguo.
 */
export async function destinoDeFichaAntigua(id: string): Promise<string | null> {
  if (id === DEV_PLACE_ID) return null;
  const [place] = await db
    .select({ id: places.id, slug: places.slug, province: places.province })
    .from(places)
    .where(eq(places.id, id))
    .limit(1);
  if (!place) return null;

  const [choque] = await db
    .select({ slug: categories.slug })
    .from(categories)
    .where(eq(categories.slug, place.slug))
    .limit(1);
  const destino = fichaPath(place, new Set(choque ? [choque.slug] : []));
  return destino.startsWith("/place/") ? null : destino;
}
