import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HubPage } from "@/components/directory/hub-page";
import { GUIAS_PUBLICADAS, getGuia, guiaPath } from "@/content/guias";
import { getPlaceBySlug } from "@/lib/db/queries";
import type { UserPlace } from "@/lib/places-store";
import { OG_IMAGEN, absoluteUrl } from "@/lib/structured-data";

/**
 * Una guía local: `/guias/<slug>`.
 *
 * El texto sale de `src/content/guias.ts` y los negocios, de la base: solo se
 * pintan los que siguen publicados y aprobados, en el orden de la guía. Solo
 * existen las rutas de guías publicadas; cualquier otra es 404.
 */
export const dynamicParams = false;
export const revalidate = 900;

export function generateStaticParams() {
  return GUIAS_PUBLICADAS.map((guia) => ({ slug: guia.slug }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const guia = getGuia(slug);
  if (!guia) notFound();
  const path = guiaPath(guia.slug);
  return {
    title: guia.titulo,
    description: guia.resumen,
    alternates: { canonical: path },
    openGraph: {
      type: "article",
      title: guia.titulo,
      description: guia.resumen,
      url: path,
      images: [OG_IMAGEN],
    },
    twitter: {
      card: "summary_large_image",
      title: guia.titulo,
      description: guia.resumen,
      images: [OG_IMAGEN.url],
    },
  };
}

async function negociosDe(slugs: readonly string[]): Promise<UserPlace[]> {
  const places = await Promise.all(
    slugs.map((slug) => getPlaceBySlug(slug).catch(() => null)),
  );
  return places.filter(
    (place): place is UserPlace =>
      Boolean(place) && place!.isActive && place!.reviewStatus === "approved",
  );
}

export default async function GuiaPage({ params }: Params) {
  const { slug } = await params;
  const guia = getGuia(slug);
  if (!guia) notFound();

  const places = await negociosDe(guia.negocios);
  const path = guiaPath(guia.slug);

  return (
    <HubPage
      eyebrow={`Guía · ${guia.ciudad}`}
      title={guia.titulo}
      intro={guia.resumen}
      crumbs={[
        { name: "Inicio", href: "/" },
        { name: "Guías", href: "/guias" },
        { name: guia.titulo, href: path },
      ]}
      places={places}
      extraJsonLd={{
        "@context": "https://schema.org",
        "@type": "Article",
        headline: guia.titulo,
        description: guia.resumen,
        datePublished: guia.fecha,
        dateModified: guia.actualizada ?? guia.fecha,
        inLanguage: "es-CU",
        mainEntityOfPage: absoluteUrl(path),
        publisher: { "@type": "Organization", name: "La Verde" },
      }}
    >
      <div className="mt-gap-lg max-w-[68ch] space-y-gap-sm text-body leading-relaxed text-ink-soft">
        {guia.cuerpo.map((parrafo, index) => (
          <p key={index}>{parrafo}</p>
        ))}
      </div>
    </HubPage>
  );
}
