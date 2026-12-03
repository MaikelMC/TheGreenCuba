import { OFERTA_2X1_VIGENTE, PASOS } from "@/content/landing-negocios";
import { Titulo } from "./titulo";

/**
 * Los tres pasos para llegar al pack.
 *
 * El tercero nombra el 2×1 solo mientras la oferta está vigente: es la misma
 * bandera que usan las tarjetas de precio, así que apagarla aquí la apaga en
 * todos los sitios a la vez.
 */
export function ComoFunciona({
  oferta2x1 = OFERTA_2X1_VIGENTE,
}: {
  /** Lo resuelve la página desde el catálogo: aquí no se decide la oferta. */
  oferta2x1?: boolean;
} = {}) {
  return (
    <section
      id="como-funciona-negocios"
      className="scroll-mt-24 py-16 sm:py-24"
    >
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="max-w-2xl">
          <Titulo
            as="h2"
            text="Tres pasos y estás dentro."
            accent="estás dentro"
            className="font-lv-display text-[clamp(28px,4.5vw,48px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
          />
        </div>

        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {PASOS.map((paso, i) => {
            const texto =
              i === 2 && !oferta2x1
                ? "Lo activas en minutos, pagas el primer mes y empiezas."
                : paso.texto;
            return (
              <li
                key={paso.titulo}
                className="flex flex-col rounded-2xl border border-ink/10 bg-white p-6 sm:p-7"
              >
                <span className="grid size-9 place-items-center rounded-full bg-verde-600 font-lv-display text-sm font-bold text-white">
                  {i + 1}
                </span>
                <h3 className="mt-4 font-lv-display text-lg font-bold tracking-[-0.02em] text-ink">
                  {paso.titulo}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft/75">
                  {texto}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
