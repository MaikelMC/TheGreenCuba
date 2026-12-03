import type { Metadata } from "next";
import { ComoFunciona } from "@/components/landing/como-funciona";
import { CTANegocios } from "@/components/landing/cta-negocios";
import {
  FAQNegocios,
  PREGUNTAS_NEGOCIOS,
} from "@/components/landing/faq-negocios";
import { Kynari } from "@/components/landing/kynari";
import { LoQueLleva } from "@/components/landing/lo-que-lleva";
import { NegociosHeader } from "@/components/landing/negocios-header";
import { NegociosHero } from "@/components/landing/negocios-hero";
import { PackMedidaCard } from "@/components/landing/pack-medida-card";
import { Pricing } from "@/components/landing/pricing";
import { PruebaSocial } from "@/components/landing/prueba-social";
import { Recomendador } from "@/components/landing/recomendador";
import { RastreoLanding } from "@/components/landing/rastreo";
import { Footer } from "@/components/layout/footer";
import { JsonLd } from "@/components/seo/json-ld";
import { cargarCatalogo } from "@/lib/catalogo-server";
import { faqPageJsonLd } from "@/lib/faq-page-jsonld";
import { organizacionesJsonLd } from "@/lib/organizaciones-jsonld";
import { cargarPruebaSocial } from "@/lib/landing-social";
import { ofertaVigente } from "@/lib/plans";

/**
 * La página de los dueños.
 *
 * Es el landing que antes vivía en `/`, reorganizado para vender el pack a
 * medida: primero lo que se gana, después la prueba —solo negocios con permiso
 * registrado—, el diagnóstico y los precios con la tasa de una sola fuente.
 *
 * Comparte la revalidación con la portada: los precios en CUP no se pueden
 * quedar congelados en el build.
 */
export const revalidate = 600;

/* Tarjeta propia de 1200×630: la vista previa de WhatsApp dice «para negocios»
   y no se confunde con la de la portada. La genera `/api/og?negocios=1`. */
const OG_NEGOCIOS = {
  url: "/api/og?negocios=1",
  width: 1200,
  height: 630,
  alt: "La Verde para negocios",
} as const;

export const metadata: Metadata = {
  /* El sufijo «| La Verde» lo pone la plantilla del layout raíz. */
  title: "Para negocios · Tu negocio en el mapa de Cuba",
  description:
    "Tu carta con QR, pedidos por WhatsApp y tu ficha en el mapa de Cuba. Un pack a medida con el precio en CUP y USD desde el principio.",
  alternates: { canonical: "/negocios" },
  openGraph: {
    type: "website",
    title: "Para negocios · Tu negocio en el mapa de Cuba | La Verde",
    description:
      "Tu carta con QR, pedidos por WhatsApp y tu ficha en el mapa. Un pack a medida hecho para tu negocio.",
    url: "/negocios",
    images: [OG_NEGOCIOS],
  },
  twitter: {
    card: "summary_large_image",
    title: "Para negocios · Tu negocio en el mapa de Cuba | La Verde",
    description:
      "Tu carta con QR, pedidos por WhatsApp y tu ficha en el mapa. Un pack a medida hecho para tu negocio.",
    images: [OG_NEGOCIOS.url],
  },
};

export default async function NegociosPage() {
  const [catalogo, pruebaSocial] = await Promise.all([
    cargarCatalogo(),
    cargarPruebaSocial(),
  ]);
  /* La oferta se anuncia solo mientras está vigente en el catálogo: no es una
     bandera de código aparte que pueda contradecir a los cobros. */
  const oferta2x1 = ofertaVigente(catalogo.ofertas.dosPorUno);

  return (
    <div className="lv-dot-grid lv-fondo-vivo flex min-h-screen min-h-dvh flex-col font-lv-display text-ink">
      {/* La misma relación que en la portada: La Verde es un producto de
          Kynari, y esta página es donde más importa decirlo. */}
      <JsonLd
        data={[...organizacionesJsonLd(), faqPageJsonLd(PREGUNTAS_NEGOCIOS)]}
      />
      <a href="#content" className="skip-link">
        Saltar al contenido
      </a>
      <NegociosHeader />

      <main id="content" className="flex-1">
        <NegociosHero />
        <PruebaSocial datos={pruebaSocial} />
        <ComoFunciona oferta2x1={oferta2x1} />
        <LoQueLleva />
        <Recomendador id="diagnostico" />

        <section id="precios" className="scroll-mt-24 pb-8">
          <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
            <PackMedidaCard oferta2x1={oferta2x1} />
          </div>
        </section>
        <Pricing catalogo={catalogo} mostrarPromo={false} />

        <Kynari variante="negocios" />
        <FAQNegocios />
        <CTANegocios />
      </main>

      <Footer variant="negocios" />
      {/* `negocios_viewed` es la primera etapa del embudo del admin. */}
      <RastreoLanding vista="negocios_viewed" />
    </div>
  );
}
