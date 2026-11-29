import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { guiaPath, guiasDeCiudad } from "@/content/guias";
import { Reveal } from "./reveal";

/**
 * «Guías de [ciudad]»: las guías publicadas de la ciudad de la portada.
 *
 * Si no hay ninguna, la sección no existe. Las guías se escriben a mano en
 * `src/content/guias.ts`; aquí no se rellena nada.
 */
export function GuiasCiudad({ ciudad }: { ciudad: string }) {
  const guias = guiasDeCiudad(ciudad).slice(0, 3);
  if (guias.length === 0) return null;

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
              Guías
            </p>
            <Reveal
              as="h2"
              text={`Guías de ${ciudad}.`}
              accent={ciudad}
              className="mt-3 font-lv-display text-[clamp(26px,4vw,42px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
            />
          </div>
          <Link
            href="/guias"
            className="inline-flex min-h-11 shrink-0 items-center gap-1 font-lv-display text-sm font-semibold text-verde-700 underline-offset-4 hover:underline"
          >
            Ver todas
            <ArrowRight size={14} aria-hidden />
          </Link>
        </div>

        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {guias.map((guia) => (
            <li key={guia.slug}>
              <Link
                href={guiaPath(guia.slug)}
                className="group flex h-full flex-col rounded-2xl border border-ink/10 bg-white p-4 shadow-soft transition duration-300 ease-outquint hover:-translate-y-0.5 hover:border-verde-300 hover:shadow-card"
              >
                <span className="font-lv-display text-base font-semibold leading-snug text-ink group-hover:text-verde-700">
                  {guia.titulo}
                </span>
                <span className="mt-2 text-sm leading-relaxed text-ink-soft/75">
                  {guia.resumen}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
