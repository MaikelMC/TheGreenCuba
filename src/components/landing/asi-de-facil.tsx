import { MessageSquareQuote, Store, Footprints } from "lucide-react";
import { Reveal } from "./reveal";

/**
 * «Así de fácil»: los tres pasos de quien busca, con el ejemplo que ya usa la
 * búsqueda del mapa. Nada de funciones futuras: preguntar, ver el estado y
 * pedir o ir son las tres cosas que la app hace hoy.
 */
const PASOS = [
  {
    icono: MessageSquareQuote,
    titulo: "Pregunta como hablas",
    texto: "«¿Dónde hay pan ahora en Vista Alegre?»",
  },
  {
    icono: Store,
    titulo: "Mira quién está abierto",
    texto: "Con horario, monedas y si tiene planta.",
  },
  {
    icono: Footprints,
    titulo: "Pide o ve",
    texto: "Su carta, su WhatsApp o la ruta, en un toque.",
  },
] as const;

export function AsiDeFacil() {
  return (
    <section className="py-14 sm:py-20">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="max-w-2xl">
          <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
            Cómo funciona
          </p>
          <Reveal
            as="h2"
            text="Así de fácil."
            accent="fácil"
            className="mt-3 font-lv-display text-[clamp(26px,4vw,42px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
          />
        </div>

        <ol className="mt-8 grid gap-4 sm:grid-cols-3">
          {PASOS.map((paso, i) => (
            <li
              key={paso.titulo}
              className="rounded-3xl border border-ink/10 bg-white p-6 shadow-soft"
            >
              <span className="grid size-10 place-items-center rounded-full bg-verde-600 text-white">
                <paso.icono size={18} strokeWidth={1.9} aria-hidden />
              </span>
              <p className="mt-4 lv-mono text-[11px] uppercase tracking-[0.14em] text-ink-soft/75">
                Paso {i + 1}
              </p>
              <h3 className="mt-1 font-lv-display text-lg font-bold tracking-[-0.02em] text-ink">
                {paso.titulo}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft/75">
                {paso.texto}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
