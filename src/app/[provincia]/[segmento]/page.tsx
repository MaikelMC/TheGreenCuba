import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { HubPage } from "@/components/directory/hub-page";
import {
  FichaPagina,
  cargarFicha,
  metadataDeFicha,
} from "@/components/place/ficha-pagina";
import { FichaShell } from "@/components/place/ficha-shell";
import { categoriaPublica, listPlaces } from "@/lib/db/queries";
import { tituloCategoria } from "@/lib/ficha/tipos";
import { DEV_PLACE_ID } from "@/lib/dev-place";
import { idDeSlug, slugsDeCategorias } from "@/lib/ficha-url-server";
import { provinciaDeSlog } from "@/lib/map/provincias";
import { FILLER_PLACE_IDS } from "@/lib/places";
import {
  resumenProvincia,
  textoResumenProvincia,
} from "@/lib/provincia-directorio";
import {
  OG_IMAGEN,
  categoryPath,
  fichaPath,
  provinceCategoryPath,
  provincePath,
} from "@/lib/structured-data";
import { slugify } from "@/lib/utils";

/**
 * Dos cosas bajo la misma forma de URL, `/<provincia>/<tramo>`:
 *
 * - **un listado** —«Cafeterías en Santiago de Cuba»,
 *   `/santiago-de-cuba/cafeteria`— si el tramo es una categoría con fichas en
 *   esa provincia;
 * - **una ficha** —`/santiago-de-cuba/yoyi-sabor`— si el tramo es el slug de
 *   un negocio.
 *
 * La categoría gana siempre. Por eso un negocio cuyo slug coincida con una
 * categoría conserva `/place/<id>` como URL buena (`fichaPath`), y nunca quedan
 * dos páginas peleando por la misma dirección.
 *
 * Una ficha pedida con otra provincia en la URL —el dueño cambió la suya—
 * redirige a la buena. Lo que no es ni una cosa ni la otra es 404, también las
 * parejas categoría/provincia sin fichas: no se publican listados vacíos.
 */
/* 15 minutos: los listados dicen cuántos están abiertos ahora. */
export const revalidate = 900;

type Params = { params: Promise<{ provincia: string; segmento: string }> };

type Resuelto =
  | { tipo: "listado"; data: NonNullable<Awaited<ReturnType<typeof cargarListado>>> }
  | { tipo: "ficha"; place: NonNullable<Awaited<ReturnType<typeof cargarFicha>>> }
  | { tipo: "mover"; destino: string }
  | null;

async function cargarListado(provinciaSlug: string, categorySlug: string) {
  const category = await categoriaPublica(categorySlug);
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

async function resolver(provincia: string, segmento: string): Promise<Resuelto> {
  if (!provinciaDeSlog(provincia)) return null;
  try {
    const listado = await cargarListado(provincia, segmento);
    if (listado) return { tipo: "listado", data: listado };

    const id = await idDeSlug(segmento);
    if (!id || id === DEV_PLACE_ID) return null;
    const place = await cargarFicha(id);
    if (!place) return null;

    const destino = fichaPath(place, await slugsDeCategorias());
    if (destino !== `/${provincia}/${segmento}`) return { tipo: "mover", destino };
    return { tipo: "ficha", place };
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { provincia, segmento } = await params;
  const r = await resolver(provincia, segmento);
  if (!r) notFound();
  if (r.tipo === "mover") permanentRedirect(r.destino);
  if (r.tipo === "ficha") return metadataDeFicha(r.place);

  const { category, provincia: nombre, places } = r.data;
  const resumen = resumenProvincia(places, new Date());
  const title = `${tituloCategoria(category.slug, category.name)} en ${nombre}`;
  const description = textoResumenProvincia(nombre, resumen).replace(
    "negocios publicados",
    `negocios de ${category.name.toLowerCase()} publicados`,
  );
  const path = provinceCategoryPath(category.slug, provincia);

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", title, description, url: path, images: [OG_IMAGEN] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGEN.url] },
  };
}

export default async function ProvinciaSegmentoPage({ params }: Params) {
  const { provincia, segmento } = await params;
  const r = await resolver(provincia, segmento);
  if (!r) notFound();
  if (r.tipo === "mover") permanentRedirect(r.destino);
  if (r.tipo === "ficha") {
    return (
      <FichaShell>
        <FichaPagina place={r.place} />
      </FichaShell>
    );
  }

  const { category, provincia: nombre, places } = r.data;
  const resumen = resumenProvincia(places, new Date());

  /* Las otras provincias con esta categoría: enlaces laterales para que el
     listado no sea un callejón sin salida. */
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
      title={`${tituloCategoria(category.slug, category.name)} en ${nombre}`}
      intro={`${textoResumenProvincia(nombre, resumen)} Dirección, horario, precios y formas de pago en cada ficha.`}
      crumbs={[
        { name: "Inicio", href: "/" },
        { name: nombre, href: provincePath(provincia) },
        { name: `${category.name} en ${nombre}`, href: provinceCategoryPath(category.slug, provincia) },
      ]}
      links={[
        ...provinceLinks,
        { name: `${category.name} en toda Cuba`, href: categoryPath(category.slug) },
      ]}
      linksLabel="Otras provincias"
      places={places}
    />
  );
}
