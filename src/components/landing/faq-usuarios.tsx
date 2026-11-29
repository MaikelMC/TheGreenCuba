import { AcordeonPreguntas, type Pregunta } from "./faq";

/**
 * Las dudas de quien busca, distintas de las del dueño.
 *
 * Cuatro preguntas que se hacen de verdad antes de abrir la app: si hay que
 * instalar algo, si gasta datos, cómo se sabe si un sitio está abierto y si
 * cuesta. Las respuestas dicen lo que el producto hace hoy.
 */
export const PREGUNTAS_USUARIOS: Pregunta[] = [
  {
    pregunta: "¿Tengo que instalar algo?",
    respuesta:
      "No. La Verde se abre en el navegador. Si quieres tenerla a mano, la guardas en la pantalla de inicio y entra como una app.",
  },
  {
    pregunta: "¿Gasta muchos datos?",
    respuesta:
      "No. Las páginas son ligeras a propósito, las fichas cargan poco y las cartas se guardan para verlas después. Está pensada para datos móviles caros.",
  },
  {
    pregunta: "¿Cómo sé si un sitio está abierto?",
    respuesta:
      "La ficha lo dice con el horario del negocio, y si está cerrado te dice a qué hora abre. Cuando el dueño cambia el estado ese día, la ficha lo refleja.",
  },
  {
    pregunta: "¿Cuesta algo usarla?",
    respuesta:
      "Nada. Buscar, mirar fichas y ver cartas es gratis.",
  },
];

export function FAQUsuarios() {
  return (
    <section id="preguntas" className="scroll-mt-24 py-14 sm:py-20">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="mx-auto max-w-2xl text-center">
          <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
            Preguntas frecuentes
          </p>
          <h2 className="mt-3 font-lv-display text-[clamp(26px,4vw,42px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance">
            Antes de buscar.
          </h2>
        </div>
        <AcordeonPreguntas preguntas={PREGUNTAS_USUARIOS} abrirPrimera />
      </div>
    </section>
  );
}
