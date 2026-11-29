import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HubPage } from "@/components/directory/hub-page";
import { listCategories } from "@/lib/db/queries";
import { provinciaDeSlog } from "@/lib/map/provincias";
import {
  cargarProvincia,
  resumenProvincia,
  textoResumenProvincia,
} from "@/lib/provincia-directorio";
import {
  OG_IMAGEN,
  provinceCategoryPath,
  provincePath,
} from "@/lib/structured-data";

/**
 * Un hub por provincia: `/santiago-de-cuba`. La URL antigua,
 * `/lugares/provincia/santiago-de-cuba`, redirige aquí con 301
 * (`next.config.ts`).
 *
 * Una provincia cubana agrupa varios municipios, así que esta página enseña todo
 * lo publicado en ella y enlaza a cada categoría dentro de la provincia. La
 * introducción se arma con los números reales —cuántos hay, cuántos abiertos
 * ahora, cuántos aceptan CUP, cuántos tienen planta—.
 *
 * Es un segmento dinámico en la raíz, así que recoge cualquier URL de un solo
 * nivel que no sea una ruta fija (`/negocios`, `/lugares`…, que ganan siempre).
 * Lo que no es una provincia de Cuba es 404 sin preguntar a la base, y una
 * provincia sin fichas también: no se publican páginas vacías.
 */
/* 15 minutos: los listados dicen cuántos están abiertos ahora. */
export const revalidate = 900;

type Params = { params: Promise<{ provincia: string }> };

async function cargar(provincia: string) {
  if (!provinciaDeSlog(provincia)) return null;
  return cargarProvincia(provincia).catch(() => null);
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { provincia } = await params;
  const data = await cargar(provincia);
  if (!data) notFound();

  const resumen = resumenProvincia(data.places, new Date());
  const title = `Negocios en ${data.provincia} · abiertos ahora`;
  const description = `${textoResumenProvincia(data.provincia, resumen)} Dirección, horario, precios y formas de pago en cada ficha.`;
  const path = provincePath(provincia);

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", title, description, url: path, images: [OG_IMAGEN] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGEN.url] },
  };
}

export default async function ProvincePage({ params }: Params) {
  const { provincia } = await params;
  const data = await cargar(provincia);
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

  /* Las ciudades de la provincia se nombran cuando hay más de una: ayuda a
     quien busca por municipio. */
  const municipios = Array.from(
    new Set(places.map((place) => place.city).filter((city): city is string => Boolean(city))),
  ).sort((a, b) => a.localeCompare(b, "es"));

  return (
    <HubPage
      eyebrow="Provincia"
      title={`Negocios en ${nombre}`}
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
        { name: nombre, href: provincePath(provincia) },
      ]}
      links={categoryLinks}
      linksLabel="Por categoría"
      places={places}
    />
  );
}
