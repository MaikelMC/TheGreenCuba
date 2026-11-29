import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Trophy } from "lucide-react";
import type { PuestoPublico } from "@/lib/ranking-server";
import { Reveal } from "./reveal";

/**
 * El «Top del mes» con los ganadores reales del último mes cerrado.
 *
 * En móvil es un carril horizontal sin barra visible: se desliza con el dedo y
 * las tarjetas son enlaces normales, así que funciona sin JavaScript. Desde
 * `lg` pasa a una rejilla de tres, que es como el mockup lo enseña en
 * escritorio; el resto del podio sigue en `/ranking`, que es adonde lleva el
 * botón.
 *
 * Si el job mensual no ha corrido nunca, la sección no se pinta: no hay podio
 * que enseñar.
 */
function TarjetaPuesto({ puesto }: { puesto: PuestoPublico }) {
  return (
    <Link
      href={puesto.href} data-evento="landing_place_click" data-negocio={puesto.negocioId} data-meta-seccion="top"
      className="group flex w-[240px] shrink-0 flex-col gap-3 rounded-2xl border border-ink/10 bg-white p-4 shadow-soft transition duration-300 ease-outquint hover:-translate-y-0.5 hover:border-verde-300 hover:shadow-card lg:w-auto"
    >
      <div className="flex items-center gap-3">
        <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-verde-50 text-verde-600">
          {puesto.logoUrl ? (
            <Image src={puesto.logoUrl} alt={`Logo de ${puesto.nombre}`} fill sizes="44px" className="object-cover" />
          ) : (
            <Trophy size={18} strokeWidth={1.8} aria-hidden />
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-lv-display text-sm font-semibold text-ink group-hover:text-verde-700">
            {puesto.nombre}
          </span>
          <span className="mt-0.5 block truncate text-xs text-ink-soft/70">
            {puesto.categoriaNombre} · {puesto.municipio}
          </span>
        </span>
      </div>
      <span className="inline-flex w-fit items-center gap-1 rounded-full bg-verde-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-verde-800">
        <Trophy size={10} aria-hidden />
        Top del mes · {puesto.posicion}º
      </span>
    </Link>
  );
}

export function TopMensual({ puestos }: { puestos: PuestoPublico[] }) {
  if (puestos.length === 0) return null;

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
              Top del mes
            </p>
            <Reveal
              as="h2"
              text="Los más visitados de su categoría."
              accent="más visitados"
              className="mt-3 font-lv-display text-[clamp(26px,4vw,42px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
            />
          </div>
          <Link
            href="/ranking"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-5 font-lv-display text-sm font-semibold text-ink transition duration-300 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-700"
          >
            Ver ranking
            <ArrowRight size={15} aria-hidden />
          </Link>
        </div>

        <ul className="mt-6 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden">
          {puestos.map((puesto) => (
            <li
              key={`${puesto.negocioId}-${puesto.categoria}-${puesto.municipio}`}
              className="snap-start"
            >
              <TarjetaPuesto puesto={puesto} />
            </li>
          ))}
        </ul>

        <ul className="mt-6 hidden gap-3 lg:grid lg:grid-cols-3">
          {puestos.slice(0, 3).map((puesto) => (
            <li key={`${puesto.negocioId}-${puesto.categoria}-${puesto.municipio}`}>
              <TarjetaPuesto puesto={puesto} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
