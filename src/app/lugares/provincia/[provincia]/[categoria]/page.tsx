import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HubPage } from "@/components/directory/hub-page";
import { siteConfig } from "@/config/site";
import { findCategoryBySlug, listPlaces } from "@/lib/db/queries";
import { FILLER_PLACE_IDS } from "@/lib/places";
import {
  resumenProvincia,
  textoResumenProvincia,
} from "@/lib/provincia-directorio";
import {
  categoryPath,
  provinceCategoryPath,
  provincePath,
} from "@/lib/structured-data";
import { slugify } from "@/lib/utils";

/**
 * «Cafeterías en Santiago de Cuba», a nivel de provincia:
 * `/lugares/provincia/santiago-de-cuba/cafeteria`.
 *
 * Es la página que compite por esa búsqueda cuando el negocio puede estar en
 * cualquier municipio. Solo se publica si la pareja tiene fichas: una categoría
 * que existe pero sin negocios en la provincia devuelve 404, no un listado
 * vacío que Google acabe indexando.
 */
export const revalidate = 3600;

type Params = { params: Promise<{ provincia: string; categoria: string }> };

async function load(provinciaSlug: string, categorySlug: string) {
  const category = await findCategoryBySlug(categorySlug);
  if (!category) return null;

  const places = (
    await listPlaces({ categorySlug, onlyActive: true, limit: 500 })
  ).filter(
    (place) =>
      place.reviewStatus === "approved" &&
      !FILLER_PLACE_IDS.has(place.id) &&
      slugify(place.province ?? "") === provinciaSlug,
  );
  if (places.length === 0) return null;

  const provincia = places[0]!.province ?? provinciaSlug;
  return { category, provincia, places };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { provincia, categoria } = await params;
  const data = await load(provincia, categoria);
  if (!data) {
    return { title: "Página no encontrada", robots: { index: false, follow: true } };
  }

  const resumen = resumenProvincia(data.places, new Date());
  const title = `${data.category.name} en ${data.provincia}`;
  const description = `${textoResumenProvincia(data.provincia, resumen).replace(
    "negocios publicados",
    `negocios de ${data.category.name.toLowerCase()} publicados`,
  )}`;
  const path = provinceCategoryPath(categoria, provincia);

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

export default async function ProvinceCategoryPage({ params }: Params) {
  const { provincia, categoria } = await params;
  const data = await load(provincia, categoria);
  if (!data) notFound();

  const { category, provincia: nombre, places } = data;
  const resumen = resumenProvincia(places, new Date());

  /* Las otras provincias con esta categoría: enlaces laterales para que esta
     página no sea un callejón sin salida. */
  const allInCategory = (
    await listPlaces({ categorySlug: category.slug, onlyActive: true, limit: 500 })
  ).filter(
    (place) => place.reviewStatus === "approved" && !FILLER_PLACE_IDS.has(place.id),
  );
  const provinceLinks = Array.from(
    new Map(
      allInCategory.map((place) => [
        slugify(place.province ?? ""),
        place.province ?? "",
      ]),
    ),
  )
    .filter(([slug]) => Boolean(slug) && slug !== provincia)
    .sort((a, b) => a[1].localeCompare(b[1], "es"))
    .map(([slug, name]) => ({
      name,
      href: provinceCategoryPath(category.slug, slug),
    }));

  return (
    <HubPage
      eyebrow="Categoría y provincia"
      title={`${category.name} en ${nombre}`}
      intro={`${textoResumenProvincia(nombre, resumen)} Dirección, horario, precios y formas de pago en cada ficha.`}
      crumbs={[
        { name: "Inicio", href: "/" },
        { name: "Directorio", href: "/lugares" },
        { name: category.name, href: categoryPath(category.slug) },
        { name: nombre, href: provincePath(provincia) },
        { name: `${category.name} en ${nombre}`, href: provinceCategoryPath(categoria, provincia) },
      ]}
      links={provinceLinks}
      linksLabel="Otras provincias"
      places={places}
    />
  );
}
