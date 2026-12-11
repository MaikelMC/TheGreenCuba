import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { listCategories, listPlaces } from "@/lib/db/queries";
import { FILLER_PLACE_IDS } from "@/lib/places";
import { slugProducto } from "@/lib/productos";
import { provinciaDeSlog } from "@/lib/map/provincias";
import { GUIAS_PUBLICADAS, guiaPath } from "@/content/guias";
import {
  absoluteUrl,
  categoryCityPath,
  categoryPath,
  cityPath,
  fichaPath,
  provinceCategoryPath,
  provincePath,
} from "@/lib/structured-data";
import { slugify } from "@/lib/utils";
import { enCategoria } from "@/lib/ficha/clasificacion";
import { SERVICIOS } from "@/content/servicios";
import { CATEGORIAS, SLUG_GENERAL } from "@/content/servicios-categorias";

/**
 * Las URL públicas que queremos que un buscador descubra.
 *
 * Además de la portada y las fichas, entran los hubs que compiten por consultas
 * genéricas: categoría, ciudad y la pareja de las dos. Solo se listan los que
 * tienen al menos una ficha; una URL de categoría vacía es contenido delgado y
 * el buscador aprende a desconfiar del archivo entero.
 *
 * El menú `/m/{slug}` solo entra si tiene entradas: la página se marca `noindex`
 * cuando está vacía, y mandar al sitemap una URL `noindex` es una contradicción.
 */
export const revalidate = 3600;

function latest(
  dates: (number | string | Date | undefined)[],
): Date | undefined {
  const times = dates
    .filter((value): value is number | string | Date => Boolean(value))
    .map((value) => new Date(value).getTime())
    .filter((value) => Number.isFinite(value));
  return times.length > 0 ? new Date(Math.max(...times)) : undefined;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteConfig.url.replace(/\/$/, "");

  const entries: MetadataRoute.Sitemap = [
    {
      url: `${base}/`,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${base}/negocios`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${base}/lugares`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${base}/ranking`,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${base}/terminos`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${base}/servicios`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    /* Una página por tipo de negocio. La general es `/servicios`. */
    ...CATEGORIAS.filter((c) => c.slug !== SLUG_GENERAL).map((c) => ({
      url: `${base}/servicios/${c.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ...SERVICIOS.map((s) => ({
      url: `${base}/servicios/${s.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    /* Las guías solo existen cuando hay alguna publicada: sin ellas no hay ni
       listado ni entradas. */
    ...(GUIAS_PUBLICADAS.length > 0
      ? [
          {
            url: `${base}/guias`,
            lastModified: new Date(GUIAS_PUBLICADAS[0]!.fecha),
            changeFrequency: "weekly" as const,
            priority: 0.6,
          },
          ...GUIAS_PUBLICADAS.map((guia) => ({
            url: absoluteUrl(guiaPath(guia.slug)),
            lastModified: new Date(guia.actualizada ?? guia.fecha),
            changeFrequency: "monthly" as const,
            priority: 0.6,
          })),
        ]
      : []),
  ];

  try {
    const places = (await listPlaces({ onlyActive: true, limit: 500 })).filter(
      (place) =>
        place.reviewStatus === "approved" && !FILLER_PLACE_IDS.has(place.id),
    );

    /* Todas las claves deciden la URL de las fichas: un slug de negocio que
       choca con una categoría (aunque esté oculta) se queda en `/place/<id>`
       (ver `fichaPath`). Solo las visibles generan hubs. */
    let todas: { value: string; visible?: boolean }[] = [];
    try {
      todas = await listCategories();
    } catch {
      /* Sin categorías se publican fichas y ciudades; el archivo sigue válido. */
    }
    const categorySlugs = new Set(todas.map((c) => c.value));
    const visibles = todas.filter((c) => c.visible !== false).map((c) => c.value);

    /* Cada producto visible tiene su página pública (`/producto/[slug]`),
       también cuando solo lo vende un negocio: es la URL que se comparte y la
       que puede aparecer en una búsqueda de internet. */
    const productos = new Map<string, (number | undefined)[]>();

    for (const place of places) {
      if (place.status === "active") {
        entries.push({
          url: absoluteUrl(fichaPath(place, categorySlugs)),
          lastModified: place.updatedAt ? new Date(place.updatedAt) : undefined,
          changeFrequency: "weekly",
          priority: 0.8,
        });
      }
      if (place.status === "active" && place.menu.length > 0) {
        entries.push({
          url: `${base}/m/${place.slug}`,
          lastModified: place.updatedAt ? new Date(place.updatedAt) : undefined,
          changeFrequency: "weekly",
          priority: 0.6,
        });
      }

      /* Una entrada por producto y negocio, no por fila de la carta: el dueño
         puede repetir el mismo nombre en dos categorías. El conteo de negocios
         decide si la página comparadora tiene algo que comparar. */
      const vistos = new Set<string>();
      for (const item of place.menu) {
        if (item.oculto) continue;
        const slug = slugProducto(item.name);
        if (!slug || vistos.has(slug)) continue;
        vistos.add(slug);

        const dates = productos.get(slug);
        if (dates) dates.push(place.updatedAt);
        else productos.set(slug, [place.updatedAt]);
      }
    }

    for (const [slug, dates] of productos) {
      entries.push({
        url: absoluteUrl(`/producto/${slug}`),
        lastModified: latest(dates),
        changeFrequency: "weekly",
        priority: 0.4,
      });
    }

    const categories = new Map<
      string,
      { slug: string; dates: (number | undefined)[] }
    >();
    const cities = new Map<
      string,
      { slug: string; dates: (number | undefined)[] }
    >();
    const provinces = new Map<
      string,
      { slug: string; name: string; dates: (number | undefined)[] }
    >();
    const combos = new Map<
      string,
      { category: string; city: string; dates: (number | undefined)[] }
    >();
    const provinceCombos = new Map<
      string,
      { category: string; province: string; dates: (number | undefined)[] }
    >();

    for (const place of places) {
      /* Un negocio sale en el hub de su principal, de su secundaria y, si es
         cafetería o restaurante que reparte, en «Comida a domicilio». */
      for (const categorySlug of visibles.filter((c) => enCategoria(place, c))) {
        anotar(place, categorySlug);
      }
      const citySlug = slugify(place.city ?? "");
      const provinceSlugRaw = slugify(place.province ?? "");
      if (citySlug) {
        const entry = cities.get(citySlug);
        if (entry) entry.dates.push(place.updatedAt);
        else cities.set(citySlug, { slug: citySlug, dates: [place.updatedAt] });
      }
      if (provinciaDeSlog(provinceSlugRaw)) {
        const entry = provinces.get(provinceSlugRaw);
        if (entry) {
          entry.dates.push(place.updatedAt);
          entry.name = entry.name || (place.province ?? "");
        } else
          provinces.set(provinceSlugRaw, {
            slug: provinceSlugRaw,
            name: place.province ?? "",
            dates: [place.updatedAt],
          });
      }
    }

    function anotar(place: (typeof places)[number], categorySlug: string) {
      const citySlug = slugify(place.city ?? "");
      /* Solo provincias de verdad: la ruta de raíz da 404 a cualquier otra. */
      const provinceSlugRaw = slugify(place.province ?? "");
      const provinceSlug = provinciaDeSlog(provinceSlugRaw)
        ? provinceSlugRaw
        : "";
      const entry = categories.get(categorySlug);
      if (entry) entry.dates.push(place.updatedAt);
      else categories.set(categorySlug, { slug: categorySlug, dates: [place.updatedAt] });
      if (citySlug) {
        const key = `${categorySlug}/${citySlug}`;
        const entry = combos.get(key);
        if (entry) entry.dates.push(place.updatedAt);
        else
          combos.set(key, {
            category: categorySlug,
            city: citySlug,
            dates: [place.updatedAt],
          });
      }
      if (provinceSlug) {
        const key = `${categorySlug}/${provinceSlug}`;
        const entry = provinceCombos.get(key);
        if (entry) entry.dates.push(place.updatedAt);
        else
          provinceCombos.set(key, {
            category: categorySlug,
            province: provinceSlug,
            dates: [place.updatedAt],
          });
      }
    }

    for (const category of categories.values()) {
      entries.push({
        url: `${base}${categoryPath(category.slug)}`,
        lastModified: latest(category.dates),
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }

    for (const city of cities.values()) {
      entries.push({
        url: `${base}${cityPath(city.slug)}`,
        lastModified: latest(city.dates),
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }

    for (const combo of combos.values()) {
      entries.push({
        url: `${base}${categoryCityPath(combo.category, combo.city)}`,
        lastModified: latest(combo.dates),
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }

    for (const province of provinces.values()) {
      entries.push({
        url: `${base}${provincePath(province.slug)}`,
        lastModified: latest(province.dates),
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }

    for (const combo of provinceCombos.values()) {
      entries.push({
        url: `${base}${provinceCategoryPath(combo.category, combo.province)}`,
        lastModified: latest(combo.dates),
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }
  } catch {
    /* Si la base no contesta se sirve lo estático. Un sitemap incompleto se
       corrige en la siguiente revalidación; un 500, no. */
  }

  return entries;
}
