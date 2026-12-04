import { unstable_cache } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { catalogoPlanes, CATALOGO_ID } from "@/lib/db/schema/catalogo_planes";
import { CATALOGO, type Catalogo } from "@/lib/plans";
import { normalizarCatalogo } from "@/lib/catalogo-normalizar";
import { tasaMercadoActual } from "@/lib/tasa-cambio";

/**
 * El catálogo, del lado del servidor: leerlo de la base y **validarlo**.
 *
 * Hay dos funciones y cada una tiene un trabajo distinto. `normalizarCatalogo`
 * es la **frontera de confianza**: convierte lo que haya en la columna —o lo
 * que llegue por la API— en un `Catalogo` que cumple el tipo, campo a campo,
 * cayendo al valor de fábrica en todo lo que no valide. `cargarCatalogo` es la
 * lectura con caché.
 *
 * La separación no es decorativa: `normalizarCatalogo` es lo que garantiza que
 * un jsonb a medias —guardado por una versión anterior del panel, o escrito a
 * mano en la base— no pueda reventar la resolución de permisos de
 * todo el sitio. Un `usd: "gratis"` o una clave de módulo inventada se guardan,
 * sí, pero se leen como el valor por defecto.
 */

export { ESQUEMA_CATALOGO, normalizarCatalogo } from "@/lib/catalogo-normalizar";

/** Etiqueta con la que se invalida el catálogo cacheado. */
export const CATALOGO_TAG = "catalogo";

/** Lo mismo que el catálogo de lugares: cinco minutos sin que nadie invalide. */
const CACHE_TTL_S = 300;

/** La fila guardada, normalizada. Catálogo de fábrica si no hay fila. */
async function leer(): Promise<Catalogo> {
  const [row] = await db
    .select({ datos: catalogoPlanes.datos })
    .from(catalogoPlanes)
    .where(eq(catalogoPlanes.id, CATALOGO_ID))
    .limit(1);
  return row ? normalizarCatalogo(row.datos) : CATALOGO;
}

/* Igual que el catálogo de lugares: en desarrollo no se cachea, porque aquí el
   catálogo se toca a mano y una caché de cinco minutos convertiría el cambio en
   un misterio. La caché es para producción, que es donde está el tráfico. */
const leerCacheado = unstable_cache(leer, ["catalogo-planes"], {
  tags: [CATALOGO_TAG],
  revalidate: CACHE_TTL_S,
});

/**
 * El catálogo con la tasa de mercado encima.
 *
 * La tasa guardada en administración es el **respaldo**, no la fuente. Cuando
 * CambioCUP contesta, su valor manda y el catálogo viaja al navegador con la
 * procedencia y la fecha para que la interfaz pueda decirlo. Cuando no
 * contesta, se queda la manual y se marca como tal.
 */
async function conTasaDeMercado(cat: Catalogo): Promise<Catalogo> {
  const mercado = await tasaMercadoActual();
  if (!mercado) {
    return { ...cat, tasaCupFuente: "manual", tasaCupActualizadaEn: null };
  }
  return {
    ...cat,
    tasaCup: mercado.usdCup,
    tasaCupFuente: "cambiocup",
    tasaCupActualizadaEn: mercado.actualizadaEn,
  };
}

/**
 * El catálogo guardado, normalizado, sin la tasa de mercado encima.
 *
 * Es lo que necesitan los permisos y las ofertas: que un pack traiga una función
 * o que el 2×1 siga vigente no depende de la cotización del día. Evita además
 * pedirle la tasa a CambioCUP en un camino que no la pinta, como un cobro.
 *
 * Si la tabla está vacía o la lectura falla —base caída, red de esta máquina—
 * devuelve el de fábrica: un catálogo de planes que no se puede leer no puede
 * dejar el sitio sin permisos resueltos, que es peor que unos precios viejos.
 */
export async function cargarCatalogoGuardado(): Promise<Catalogo> {
  try {
    return process.env.NODE_ENV === "production"
      ? await leerCacheado()
      : await leer();
  } catch {
    return CATALOGO;
  }
}

/**
 * El catálogo vigente. Es lo que llama la capa servidor para pintar precios.
 *
 * Igual que `cargarCatalogoGuardado`, pero con la tasa de mercado encima: la
 * guardada es el respaldo, no la fuente.
 */
export async function cargarCatalogo(): Promise<Catalogo> {
  return conTasaDeMercado(await cargarCatalogoGuardado());
}
