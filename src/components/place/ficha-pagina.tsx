import type { Metadata } from "next";
import { cache } from "react";
import { PlaceView } from "@/app/(main)/place/[id]/place-view";
import { JsonLd } from "@/components/seo/json-ld";
import { getAppUser } from "@/lib/auth/user";
import { getPlaceById, listCategories } from "@/lib/db/queries";
import {
  DEV_PLACE_ID,
  canViewDevPlace,
  devPlaceIndexable,
} from "@/lib/dev-place";
import { configPedidoDe } from "@/lib/pedido-config-server";
import type { UserPlace } from "@/lib/places-store";
import { provinciaDeSlog } from "@/lib/map/provincias";
import {
  absoluteUrl,
  breadcrumbJsonLd,
  categoryPath,
  fichaPath,
  placeJsonLd,
  provinceCategoryPath,
  provincePath,
} from "@/lib/structured-data";
import { describirFicha } from "@/lib/ficha-meta";
import { configTasaDe } from "@/lib/tasa-server";
import { slugify } from "@/lib/utils";

/**
 * La ficha pública de un negocio, servida desde dos URLs:
 * `/<provincia>/<slug>` (la buena) y `/place/<id>` (la antigua, que el proxy
 * redirige con 301 salvo para el negocio de prueba y los casos sin provincia).
 *
 * Aquí, en el servidor, se resuelve el lugar, la metadata y el marcado
 * estructurado; `place-view.tsx` se queda con lo que de verdad es interacción.
 * Sin JavaScript la ficha sigue teniendo su nombre, su dirección y su horario
 * en el HTML, que es lo que necesita un buscador.
 */

/**
 * Una sola consulta por petición: `generateMetadata` y la página piden el mismo
 * lugar. El `try` devuelve `null` en vez de propagar: si la base no contesta es
 * mejor un 404 limpio que un error en una URL que la gente comparte.
 */
export const cargarFicha = cache(async (id: string) => {
  try {
    /* Solo el negocio de prueba pregunta por la sesión. Ver `dev-place.ts`. */
    const isDev = id === DEV_PLACE_ID;
    const viewer = isDev ? await getAppUser() : null;
    const includeDev = canViewDevPlace(viewer?.email);
    return await getPlaceById(id, {
      includeDev: isDev ? includeDev : false,
      overrideFor: includeDev ? (viewer?.id ?? undefined) : undefined,
    });
  } catch {
    return null;
  }
});

/**
 * Las categorías una vez por petición: el slug real de la de esta ficha —para
 * que la miga apunte a una página que existe; «Vida nocturna» se guarda como
 * `discoteca`— y el conjunto de slugs para saber si la URL legible choca con un
 * listado.
 */
const cargarCategorias = cache(async () => {
  try {
    return await listCategories();
  } catch {
    return [];
  }
});

async function contexto(place: UserPlace) {
  const categorias = await cargarCategorias();
  const slugs = new Set(categorias.map((categoria) => categoria.value));
  const categorySlug =
    categorias.find((categoria) => categoria.label === place.category)?.value ??
    null;
  return { slugs, categorySlug };
}

export async function metadataDeFicha(place: UserPlace): Promise<Metadata> {
  const { slugs } = await contexto(place);
  const { title, description } = describirFicha(place);
  const path = fichaPath(place, slugs);
  /* La misma portada que usa la carta online: el logo del negocio manda y, si
     no hay, su primera foto. La tarjeta generada queda como último recurso,
     para un negocio sin imágenes. Antes la ficha siempre generaba la tarjeta,
     así que la miniatura al compartir no coincidía con la del catálogo. */
  const cover = place.logoUrl ?? place.photos?.[0]?.url;
  const imagen = cover
    ? { url: cover, alt: title }
    : {
        url: `/api/og?place=${encodeURIComponent(place.id)}`,
        width: 1200,
        height: 630,
        alt: title,
      };

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      title,
      description,
      url: path,
      images: [imagen],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imagen.url],
    },
    /* Una ficha pendiente de aprobación o cerrada abre —el enlace está
       compartido— pero no entra en el índice. El negocio de prueba, nunca. */
    robots:
      place.isActive && place.status === "active" && devPlaceIndexable(place.id)
        ? undefined
        : { index: false, follow: true },
  };
}

export async function FichaPagina({ place }: { place: UserPlace }) {
  /* La configuración del pedido solo si el negocio recibe pedidos. */
  const [{ slugs, categorySlug }, configTasa, configPedido] = await Promise.all(
    [
      contexto(place),
      configTasaDe(place.id),
      place.pedidosHabilitado
        ? configPedidoDe(place.id).catch(() => null)
        : null,
    ],
  );

  /* Migas: Inicio › Provincia › Categoría en la provincia › Negocio. Son las
     páginas que existen y enlazan de vuelta a esta. */
  const provinciaSlugRaw = slugify(place.province ?? "");
  const provinciaSlug = provinciaDeSlog(provinciaSlugRaw)
    ? provinciaSlugRaw
    : "";
  const migas: { name: string; path: string }[] = [
    { name: "Inicio", path: "/" },
    provinciaSlug
      ? { name: place.province ?? "", path: provincePath(provinciaSlug) }
      : { name: "Directorio", path: "/lugares" },
    ...(categorySlug
      ? [
          {
            name: place.category,
            path: provinciaSlug
              ? provinceCategoryPath(categorySlug, provinciaSlug)
              : categoryPath(categorySlug),
          },
        ]
      : []),
    { name: place.name, path: fichaPath(place, slugs) },
  ];

  return (
    <>
      <JsonLd
        data={[
          placeJsonLd(place, slugs),
          breadcrumbJsonLd(
            migas.map((miga) => ({
              name: miga.name,
              url: absoluteUrl(miga.path),
            })),
          ),
        ]}
      />
      <PlaceView
        id={place.id}
        initialPlace={place}
        /* El «Abierto»/«Cerrado» del HTML inicial lo calcula el servidor con
           esta hora; si lo hiciera el navegador al hidratar saldría sin estado. */
        nowIso={new Date().toISOString()}
        configTasa={configTasa}
        configPedido={configPedido}
      />
      {/* Las migas visibles: de la ficha a su provincia y a su categoría en la
          provincia, que es el enlazado interno que un buscador sigue. Al pie,
          para no competir con la ficha. */}
      {migas.length > 2 && (
        <nav
          aria-label="Miga de pan"
          className="mx-auto flex max-w-container flex-wrap items-center gap-2 px-gutter pb-gap-xl pt-gap-md text-meta text-ink-soft/75 md:px-gutter-lg"
        >
          {migas.slice(0, -1).map((miga, index) => (
            <span key={miga.path} className="inline-flex items-center gap-2">
              {index > 0 && <span aria-hidden>/</span>}
              <a
                href={miga.path}
                className="inline-flex min-h-11 items-center underline-offset-4 hover:text-verde-700 hover:underline"
              >
                {miga.name}
              </a>
            </span>
          ))}
        </nav>
      )}
    </>
  );
}
