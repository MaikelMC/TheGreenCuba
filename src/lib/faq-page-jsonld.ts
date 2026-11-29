import type { Pregunta } from "@/components/landing/faq";

/**
 * El `FAQPage` que Google puede usar para mostrar las preguntas enriquecidas en
 * las búsquedas: aparece cuando coincide lo que la gente pregunta con lo que
 * la página responde. El marcado es el mismo acordeón que se ve en la página, no
 * una lista inventada: quitar una pregunta de aquí para que no aparezca es más
 * trabajo que aprovechable.
 */
export function faqPageJsonLd(preguntas: readonly Pregunta[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: preguntas.map((pregunta) => ({
      "@type": "Question",
      name: pregunta.pregunta,
      acceptedAnswer: {
        "@type": "Answer",
        text: pregunta.respuesta,
      },
    })),
  };
}
