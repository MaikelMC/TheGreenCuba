import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Bike, Crown, Sparkles } from "lucide-react";
import type { LugarTop } from "@/lib/portada-server";
import { Reveal } from "./reveal";

/**
 * «A domicilio»: los negocios que reparten, con el primero en grande.
 *
 * El primero es el destacado de `src/content/portada.ts` si reparte. Su
 * etiqueta sale del dato: «Top a domicilio» si de verdad es el que más
 * interacciones tiene entre los que reparten; si no, «Recomendado por La
 * Verde». El resto va detrás, de más a menos interacciones.
 */
export function ADomicilio({
  lugares,
  primeroEsTop,
}: {
  lugares: LugarTop[];
  primeroEsTop: boolean;
}) {
  const [primero, ...resto] = lugares;
  if (!primero) return null;

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
              A domicilio
            </p>
            <Reveal
              as="h2"
              text="Que te lo lleven a casa."
              accent="a casa"
              className="mt-3 font-lv-display text-[clamp(26px,4vw,42px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
            />
          </div>
          <Link
            href="/home?filtro=domicilio"
            data-evento="landing_search"
            data-meta-chip="A domicilio"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-5 font-lv-display text-sm font-semibold text-ink transition duration-300 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-700"
          >
            Ver todos en el mapa
            <ArrowRight size={15} aria-hidden />
          </Link>
        </div>

        <div className="mt-6 grid gap-3 lg:grid-cols-[1.2fr_1fr]">
          {/* El destacado, compacto: logo, chapita, nombre y tipo en una fila,
              y la flecha a la derecha. Destaca por el borde y el fondo verde,
              no por el tamaño. */}
          <Link
            href={primero.href}
            data-evento="landing_place_click"
            data-negocio={primero.id}
            data-meta-seccion="domicilio_destacado"
            className="group flex items-center gap-3.5 self-start rounded-2xl border-2 border-verde-300 bg-verde-50 p-3.5 shadow-soft transition duration-300 ease-outquint hover:-translate-y-0.5 hover:shadow-card sm:gap-4 sm:p-4"
          >
            <span className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-white text-verde-600 shadow-soft">
              {primero.logoUrl ? (
                <Image
                  src={primero.logoUrl}
                  alt={`Logo de ${primero.name}`}
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              ) : (
                <Bike size={24} strokeWidth={1.6} aria-hidden />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-verde-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-white">
                {primeroEsTop ? (
                  <Crown size={10} aria-hidden />
                ) : (
                  <Sparkles size={10} aria-hidden />
                )}
                {primeroEsTop ? "Top a domicilio" : "Recomendado por La Verde"}
              </span>
              <span className="mt-1 block truncate font-lv-display text-lg font-bold leading-tight tracking-[-0.02em] text-ink group-hover:text-verde-700">
                {primero.name}
              </span>
              <span className="block truncate text-xs text-ink-soft/75">
                {[primero.category, primero.barrio || primero.city].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-verde-700 shadow-soft transition-transform duration-300 group-hover:translate-x-0.5"
            >
              <ArrowRight size={16} />
            </span>
          </Link>

          {resto.length > 0 && (
            <ul className="grid content-start gap-3">
              {resto.slice(0, 4).map((lugar) => (
                <li key={lugar.id}>
                  <Link
                    href={lugar.href}
                    data-evento="landing_place_click"
                    data-negocio={lugar.id}
                    data-meta-seccion="domicilio"
                    className="group flex min-h-11 items-center gap-3 rounded-2xl border border-ink/10 bg-white p-3.5 shadow-soft transition duration-300 ease-outquint hover:border-verde-300 hover:shadow-card"
                  >
                    <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-verde-50 text-verde-600">
                      {lugar.logoUrl ? (
                        <Image src={lugar.logoUrl} alt={`Logo de ${lugar.name}`} fill sizes="44px" className="object-cover" />
                      ) : (
                        <Bike size={18} strokeWidth={1.8} aria-hidden />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-lv-display text-sm font-semibold text-ink group-hover:text-verde-700">
                        {lugar.name}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-ink-soft/75">
                        {[lugar.category, lugar.barrio || lugar.city].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
