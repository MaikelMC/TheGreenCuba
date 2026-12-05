import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Trophy } from "lucide-react";
import type { LugarTop } from "@/lib/portada-server";
import { Titulo } from "./titulo";

function TarjetaTop({ lugar }: { lugar: LugarTop }) {
  return (
    <Link
      href={lugar.href}
      data-evento="landing_place_click"
      data-negocio={lugar.id}
      data-meta-seccion="top"
      className="group flex h-full w-[240px] shrink-0 flex-col overflow-hidden rounded-2xl border border-ink/10 bg-white transition duration-300 ease-outquint hover:-translate-y-0.5 hover:border-verde-300 lg:w-auto"
    >
      {/* La foto del negocio manda: es lo que hace que la portada enseñe
          sitios y no fichas. Sin foto, una franja de su color de marca o del
          verde de La Verde, con el mismo alto para que la fila no salte. */}
      <span
        className="relative block aspect-[16/9] w-full bg-verde-50"
        style={!lugar.foto && lugar.colorMarca ? { backgroundColor: lugar.colorMarca } : undefined}
      >
        {lugar.foto && (
          <Image
            src={lugar.foto}
            alt={`Foto de ${lugar.name}`}
            fill
            sizes="(min-width: 1024px) 380px, 240px"
            className="object-cover transition-transform duration-500 ease-outquint group-hover:scale-[1.03]"
          />
        )}
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-verde-600 px-2 py-0.5 text-xs font-bold text-white">
          <Trophy size={12} aria-hidden />
          {lugar.posicion}º
        </span>
      </span>
      <div className="flex items-center gap-3 p-4">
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
    </Link>
  );
}

/**
 * «Top del mes»: todos los negocios con interacciones en los últimos 30 días,
 * en orden, del que más al que menos. Cuenta aperturas de ficha y de carta y
 * toques en WhatsApp, llamar, cómo llegar, reservar y seguir (ver
 * `cargarPortada`). Carrusel en el teléfono y rejilla de tres columnas en
 * escritorio, con todos.
 */
export function TopMensual({ lugares }: { lugares: LugarTop[] }) {
  if (lugares.length === 0) return null;

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Titulo
              as="h2"
              text="Top del mes."
              accent="Top"
              className="font-lv-display text-[clamp(26px,4vw,42px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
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
