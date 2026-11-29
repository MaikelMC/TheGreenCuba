import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Trophy } from "lucide-react";
import type { LugarTop } from "@/lib/portada-server";
import { Reveal } from "./reveal";

function TarjetaTop({ lugar }: { lugar: LugarTop }) {
  return (
    <Link
      href={lugar.href}
      data-evento="landing_place_click"
      data-negocio={lugar.id}
      data-meta-seccion="top"
      className="group flex h-full w-[240px] shrink-0 flex-col gap-3 rounded-2xl border border-ink/10 bg-white p-4 shadow-soft transition duration-300 ease-outquint hover:-translate-y-0.5 hover:border-verde-300 hover:shadow-card lg:w-auto"
    >
      <div className="flex items-center gap-3">
        <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-verde-50 text-verde-600">
          {lugar.logoUrl ? (
            <Image src={lugar.logoUrl} alt={`Logo de ${lugar.name}`} fill sizes="44px" className="object-cover" />
          ) : (
            <Trophy size={18} strokeWidth={1.8} aria-hidden />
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
      </div>
      <span className="inline-flex w-fit items-center gap-1 rounded-full bg-verde-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-verde-800">
        <Trophy size={10} aria-hidden />
        Top del mes · {lugar.posicion}º
      </span>
    </Link>
  );
}

/**
 * «Top del mes»: todos los negocios con interacciones en los últimos 30 días,
 * en orden, del que más al que menos. Cuenta aperturas de ficha y de carta y
 * toques en WhatsApp, llamar y cómo llegar (ver `cargarPortada`). Carrusel
 * en el teléfono y rejilla de tres columnas en escritorio, con todos.
 */
export function TopMensual({ lugares }: { lugares: LugarTop[] }) {
  if (lugares.length === 0) return null;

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
              text="Los que más visitas y clics tienen."
              accent="más visitas"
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

        <ol className="mt-6 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:grid-cols-3 lg:overflow-visible">
          {lugares.map((lugar) => (
            <li key={lugar.id} className="snap-start">
              <TarjetaTop lugar={lugar} />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
