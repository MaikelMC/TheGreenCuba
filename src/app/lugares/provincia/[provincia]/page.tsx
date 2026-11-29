import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HubPage } from "@/components/directory/hub-page";
import { siteConfig } from "@/config/site";
import { listCategories } from "@/lib/db/queries";
import {
  cargarProvincia,
  resumenProvincia,
  textoResumenProvincia,
} from "@/lib/provincia-directorio";
import {
  provinceCategoryPath,
  provincePath,
} from "@/lib/structured-data";
import { slugify } from "@/lib/utils";

/**
 * Un hub por provincia: `/lugares/provincia/santiago-de-cuba`.
 *
 * No es lo mismo que el hub de ciudad: una provincia cubana agrupa varios
 * municipios, así que esta página enseña todo lo publicado en ella y enlaza a
 * cada categoría dentro de la provincia. El titular y la introducción se arman
 * con los números reales —cuántos hay, cuántos abiertos ahora, cuántos aceptan
 * CUP, cuántos tienen planta—, que es justo lo que un hub de ciudad no puede
 * decir sin sumar municipios.
 *
 * Comparte la carcasa `HubPage`, que ya emite `BreadcrumbList` e `ItemList`; lo
 * que añade esta ruta es el nivel y sus metadatos.
 */
export const revalidate = 3600;

type Params = { params: Promise<{ provincia: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { provincia } = await params;
  const data = await cargarProvincia(provincia);
  if (!data) {
    return { title: "Provincia no encontrada", robots: { index: false, follow: true } };
  }

  const resumen = resumenProvincia(data.places, new Date());
  const title = `Negocios y lugares en ${data.provincia}`;
  const description = `${textoResumenProvincia(data.provincia, resumen)} Dirección, horario, precios y formas de pago en cada ficha.`;
  const path = provincePath(provincia);

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      title,
      description,
      url: `${siteConfig.url.replace(/\/$/, "")}${path}`,
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ProvincePage({ params }: Params) {
  const { provincia } = await params;
  const data = await cargarProvincia(provincia);
  if (!data) notFound();

  const { provincia: nombre, places } = data;
  const resumen = resumenProvincia(places, new Date());

  let categorySlugByName = new Map<string, string>();
  try {
    categorySlugByName = new Map(
      (await listCategories()).map((category) => [category.label, category.value]),
    );
  } catch {
    /* Sin catálogo se enseña la lista; solo faltan los atajos por categoría. */
  }
  const categoryLinks = Array.from(new Set(places.map((place) => place.category)))
    .map((name) => ({ name, slug: categorySlugByName.get(name) }))
    .filter((item): item is { name: string; slug: string } => Boolean(item.slug))
    .sort((a, b) => a.name.localeCompare(b.name, "es"))
    .map((item) => ({
      name: item.name,
      href: provinceCategoryPath(item.slug, provincia),
    }));

  /* Las ciudades de la provincia se nombran en la introducción cuando hay más
     de una: es la diferencia con el hub de ciudad, y ayuda a quien busca por
     municipio. */
  const municipios = Array.from(
    new Set(places.map((place) => place.city).filter((city): city is string => Boolean(city))),
  ).sort((a, b) => a.localeCompare(b, "es"));

  return (
    <HubPage
      eyebrow="Provincia"
      title={`Negocios y lugares en ${nombre}`}
      intro={[
        textoResumenProvincia(nombre, resumen),
        municipios.length > 1
          ? `Municipios con fichas: ${municipios.join(", ")}.`
          : "",
      ]
        .filter(Boolean)
        .join(" ")}
      crumbs={[
        { name: "Inicio", href: "/" },
        { name: "Directorio", href: "/lugares" },
        { name: nombre, href: provincePath(provincia) },
      ]}
      links={categoryLinks}
      linksLabel="Por categoría"
      places={places}
    />
  );
}
