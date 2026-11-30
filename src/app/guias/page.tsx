import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HubPage } from "@/components/directory/hub-page";
import { GUIAS_PUBLICADAS, guiaPath } from "@/content/guias";
import { OG_IMAGEN } from "@/lib/structured-data";

/**
 * El listado de guías locales.
 *
 * Mientras no haya ninguna publicada es 404: una página que dice «todavía no
 * hay guías» no ayuda a nadie y Google la trataría como contenido vacío. Las
 * guías se escriben en `src/content/guias.ts`.
 */
const TITLE = "Guías · dónde comer, comprar y resolver en Cuba";
/* Con la plantilla «%s | La Verde» del layout: el título no repite el nombre. */
const TITLE_COMPARTIR = `${TITLE} | La Verde`;
const DESCRIPTION =
  "Guías escritas a mano con negocios reales: dónde desayunar pagando en CUP, quién tiene planta, qué abre esta noche.";

export function generateMetadata(): Metadata {
  if (GUIAS_PUBLICADAS.length === 0) notFound();
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: "/guias" },
    openGraph: { type: "website", title: TITLE_COMPARTIR, description: DESCRIPTION, url: "/guias", images: [OG_IMAGEN] },
    twitter: { card: "summary_large_image", title: TITLE_COMPARTIR, description: DESCRIPTION, images: [OG_IMAGEN.url] },
  };
}

export default function GuiasPage() {
  if (GUIAS_PUBLICADAS.length === 0) notFound();

  return (
    <HubPage
      eyebrow="Guías"
      title="Guías de La Verde"
      intro={DESCRIPTION}
      crumbs={[
        { name: "Inicio", href: "/" },
        { name: "Guías", href: "/guias" },
      ]}
      places={[]}
    >
      <ul className="mt-gap-lg grid gap-gap-sm sm:grid-cols-2">
        {GUIAS_PUBLICADAS.map((guia) => (
          <li key={guia.slug}>
            <Link
              href={guiaPath(guia.slug)}
              className="group flex h-full flex-col rounded-2xl border border-ink/10 bg-white p-gap-md shadow-soft transition duration-300 ease-outquint hover:-translate-y-[2px] hover:border-verde-300 hover:shadow-card"
            >
              <span className="text-meta text-ink-soft/75">{guia.ciudad}</span>
              <span className="mt-1 font-lv-display text-body font-bold leading-snug text-ink group-hover:text-verde-700">
                {guia.titulo}
              </span>
              <span className="mt-gap-xs text-small leading-relaxed text-ink-soft/75">
                {guia.resumen}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HubPage>
  );
}
