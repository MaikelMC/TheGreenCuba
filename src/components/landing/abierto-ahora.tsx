import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import type { LugarPortada } from "@/lib/portada-server";
import { Reveal } from "./reveal";

/**
 * «Abierto ahora en [ciudad]»: tres fichas de verdad, con su estado.
 *
 * El estado se resuelve en el servidor con la misma utilidad que el mapa
 * (`estadoAhora`, horario estructurado primero y texto libre después), así que
 * la portada y el pin no pueden contradecirse. Si no hay ninguno abierto, la
 * sección sigue existiendo pero enseña los que están cerrados y lo dice: un
 * hueco vacío a media portada se lee como que la app no sirve.
 */
function Tarjeta({ lugar }: { lugar: LugarPortada }) {
  const tipo = [lugar.category, lugar.barrio || lugar.city].filter(Boolean).join(" · ");

  return (
    <Link
      href={lugar.href} data-evento="landing_place_click" data-negocio={lugar.id} data-meta-seccion="abierto"
      className="group flex items-center gap-3 rounded-2xl border border-ink/10 bg-white p-3.5 shadow-soft transition duration-300 ease-outquint hover:-translate-y-0.5 hover:border-verde-300 hover:shadow-card"
    >
      <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-verde-50 text-verde-600">
        {lugar.logoUrl ? (
          <Image src={lugar.logoUrl} alt={`Logo de ${lugar.name}`} fill sizes="44px" className="object-cover" />
        ) : (
          <MapPin size={18} strokeWidth={1.8} aria-hidden />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-lv-display text-sm font-semibold text-ink group-hover:text-verde-700">
            {lugar.name}
          </span>
          <span
            className={
              lugar.abierto
                ? "shrink-0 rounded-full bg-verde-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-verde-800"
                : "shrink-0 rounded-full bg-ink/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-ink-soft/75"
            }
          >
            {lugar.abierto ? "Abierto" : "Cerrado"}
          </span>
        </span>
        <span className="mt-0.5 block truncate text-xs text-ink-soft/70">{tipo}</span>
        <span className="mt-0.5 block truncate text-xs text-ink-soft/75">
          {lugar.horarioTexto}
        </span>
      </span>
    </Link>
  );
}

export function AbiertoAhora({
  ciudad,
  abiertos,
  cerrados,
}: {
  ciudad: string;
  abiertos: LugarPortada[];
  cerrados: LugarPortada[];
}) {
  const lista = abiertos.length > 0 ? abiertos : cerrados;
  if (lista.length === 0) return null;

  return (
    <section className="py-14 sm:py-20">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
              {abiertos.length > 0 ? "Abierto ahora" : "Lo primero que abre"}
            </p>
            <Reveal
              as="h2"
              text={`Abierto ahora en ${ciudad}.`}
              accent={ciudad}
              className="mt-3 font-lv-display text-[clamp(26px,4vw,42px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
            />
          </div>
          <Link
            href="/lugares"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-5 font-lv-display text-sm font-semibold text-ink transition duration-300 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-700"
          >
            Ver todo
            <ArrowRight size={15} aria-hidden />
          </Link>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {lista.map((lugar) => (
            <Tarjeta key={lugar.id} lugar={lugar} />
          ))}
        </div>

        {abiertos.length === 0 && (
          <p className="mt-3 text-sm text-ink-soft/75">
            A esta hora no hay ninguno abierto. Estos abren pronto; toca uno para
            ver su horario.
          </p>
        )}
      </div>
    </section>
  );
}
