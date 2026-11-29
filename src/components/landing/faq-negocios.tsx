import { AcordeonPreguntas, PREGUNTAS, type Pregunta } from "./faq";

/**
 * «Lo que todo dueño pregunta» en `/negocios`.
 *
 * Son las preguntas de siempre más la que más frena fuera de Santiago: si vamos
 * al negocio. La respuesta dice la verdad del alcance —visitas en persona solo
 * en Santiago de Cuba, el resto por WhatsApp— sin rodearla.
 */
export const PREGUNTAS_NEGOCIOS: Pregunta[] = [
  {
    pregunta: "¿Venís a mi negocio?",
    respuesta:
      "En Santiago de Cuba, sí. En el resto del país te atendemos por WhatsApp.",
  },
  ...PREGUNTAS,
];

export function FAQNegocios() {
  return (
    <section id="preguntas" className="scroll-mt-24 py-20 sm:py-28">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="mx-auto max-w-2xl text-center">
          <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
            Preguntas frecuentes
          </p>
          <h2 className="mt-3 font-lv-display text-[clamp(30px,4.5vw,48px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance">
            Lo que todo dueño pregunta.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-ink-soft/75 text-pretty">
            Si te queda otra, te respondemos por WhatsApp.
          </p>
        </div>

        <AcordeonPreguntas preguntas={PREGUNTAS_NEGOCIOS} abrirPrimera />
      </div>
    </section>
  );
}
