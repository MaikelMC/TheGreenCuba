import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Search, Sparkles } from "lucide-react";
import type { LugarTop } from "@/lib/portada-server";
import { Reveal } from "./reveal";

/**
 * El hero de la portada para quien busca.
 *
 * En móvil va en una columna centrada, como el mockup: antetítulo, titular,
 * texto, buscador y chips. Desde `lg` se abre en dos columnas —el texto a la
 * izquierda, el buscador como pieza destacada a la derecha— y el conjunto queda
 * alineado a la izquierda, que es lo que evita una columna de texto de 900 px
 * con renglones imposibles de seguir.
 *
 * El buscador es un formulario GET que abre el mapa con la pregunta
 * (`/home?q=…`) y lanza la búsqueda con IA. Sin cuenta se puede: dos
 * búsquedas al día por dispositivo; luego el mapa pide crear cuenta
 * (ver `src/lib/ia-invitado.ts`).
 *
 * Los chips llevan los filtros que el mapa ya sabe leer por la URL
 * (`/home?filtro=abierto`), no una copia de esa lógica.
 */
const CHIPS = [
  { label: "Abierto ahora", href: "/home?filtro=abierto" },
  { label: "Acepta CUP", href: "/home?filtro=cup" },
  { label: "Tiene planta", href: "/home?filtro=planta" },
  { label: "A domicilio", href: "/home?filtro=domicilio" },
] as const;

/** La ciudad que la portada usa por defecto, escrita una sola vez. */
const CIUDAD = "Santiago de Cuba";

export function Hero({ fotos = [] }: { fotos?: LugarTop[] }) {
  return (
    <section className="relative overflow-hidden pt-28 sm:pt-36 lg:pt-40">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16">
          <div className="mx-auto max-w-3xl text-center lg:col-start-1 lg:row-start-1 lg:mx-0 lg:max-w-none lg:text-left">
            <p className="lv-mono text-xs uppercase tracking-[0.2em] text-verde-700">
              En toda Cuba
            </p>

            <Reveal
              as="h1"
              text="Encuentra dónde comer, comprar y resolver en Cuba."
              accent="Cuba"
              className="mx-auto mt-5 max-w-[18ch] font-lv-display text-[clamp(40px,6.5vw,76px)] font-bold leading-[0.98] tracking-[-0.04em] text-ink text-balance lg:mx-0 lg:max-w-[17ch]"
            />

            <Reveal
              as="p"
              text="Pregúntale a la IA como le preguntarías a un vecino. Te dice qué está abierto, qué moneda aceptan y quién tiene corriente."
              delay={200}
              className="mx-auto mt-5 max-w-[50ch] text-base leading-relaxed text-ink-soft/75 text-pretty sm:text-lg lg:mx-0"
            />
          </div>

          {/* El buscador: a la derecha y centrado verticalmente en escritorio;
              en móvil cae justo debajo del texto, en el mismo orden de lectura. */}
          <div className="mx-auto w-full min-w-0 max-w-xl lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mx-0 lg:max-w-none">
            <form
              action="/home"
              data-evento="landing_search"
              method="get"
              role="search"
              className="flex items-center gap-2 rounded-full border border-ink/10 bg-white p-1.5 pl-4 transition focus-within:border-verde-400 focus-within:ring-2 focus-within:ring-verde-400/25 lg:p-2 lg:pl-5"
            >
              <label htmlFor="portada-q" className="sr-only">
                Qué buscas
              </label>
              <Search
                size={17}
                className="shrink-0 text-ink-soft/75 lg:size-[19px]"
                aria-hidden
              />
              <input
                id="portada-q"
                name="q"
                type="search"
                autoComplete="off"
                enterKeyHint="search"
                placeholder="pizza a domicilio que acepte CUP"
                className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-ink outline-none placeholder:text-ink-soft/75 sm:text-base"
              />
              <button
                type="submit"
                className="landing-cta-solid inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-ink px-4 py-2.5 font-lv-display text-sm font-semibold text-white transition duration-300 ease-outquint hover:bg-ink-soft active:scale-[0.98] lg:px-5"
              >
                <Sparkles size={15} aria-hidden />
                <span className="hidden sm:inline">Buscar</span>
              </button>
            </form>

            <div className="mt-4 flex flex-wrap justify-center gap-2 lg:justify-start">
              {CHIPS.map((chip) => (
                <Link
                  key={chip.label}
                  href={chip.href}
                  data-evento="landing_search"
                  data-meta-chip={chip.label}
                  className="inline-flex min-h-11 items-center rounded-full border border-ink/15 bg-white px-4 font-lv-display text-sm text-ink transition duration-300 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-700"
                >
                  {chip.label}
                </Link>
              ))}
            </div>

            <p className="mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-ink-soft/75 lg:justify-start">
              <span>
                Buscando en:{" "}
                <span className="font-medium text-ink">{CIUDAD}</span>
              </span>
              <Link
                href="/home?ubicacion=1"
                className="inline-flex min-h-11 items-center gap-1 font-medium text-verde-700 underline-offset-2 hover:underline"
              >
                cambiar
                <ArrowRight size={12} aria-hidden />
              </Link>
            </p>

            {/* Sitios de verdad, no una ilustración: todos los negocios con
                foto, los más vistos primero, en un carrusel que corre solo
                (`.lv-carrusel` de globals.css, el mismo de /negocios). La lista
                va dos veces para que el bucle no se note; la copia no la lee el
                lector de pantalla ni entra en el tabulador. No se para al tocarlo;
                con movimiento reducido, queda como fila que se desliza a mano.
                Si ninguno tiene foto, la tira no existe. */}
            {fotos.length > 0 && (
              <div
                className="lv-carrusel mx-auto mt-5 max-w-md lg:mx-0 lg:max-w-none"
                aria-label="Negocios con más visitas"
                style={
                  {
                    "--lv-carrusel-duracion": `${Math.max(20, fotos.length * 4)}s`,
                  } as CSSProperties
                }
              >
                {/* En línea para ganar a la pausa de `.lv-carrusel:hover`:
                    en el hero el carrusel no se detiene al tocarlo. */}
                <ul
                  className="lv-carrusel-pista"
                  style={{ animationPlayState: "running" }}
                >
                  {[...fotos, ...fotos].map((lugar, i) => {
                    const copia = i >= fotos.length;
                    return (
                      <li
                        key={`${lugar.id}-${i}`}
                        className="w-24 shrink-0 pr-2 lg:w-[140px]"
                        {...(copia ? { "aria-hidden": true } : {})}
                      >
                        <Link
                          href={lugar.href}
                          tabIndex={copia ? -1 : undefined}
                          data-evento="landing_place_click"
                          data-negocio={lugar.id}
                          data-meta-seccion="hero"
                          className="group block"
                        >
                          <span className="relative block aspect-square overflow-hidden rounded-xl bg-verde-50">
                            <Image
                              src={lugar.foto!}
                              alt={`Foto de ${lugar.name}`}
                              fill
                              sizes="(min-width: 1024px) 140px, 96px"
                              className="object-cover transition-transform duration-500 ease-outquint group-hover:scale-[1.04]"
                            />
                          </span>
                          <span className="mt-1.5 block truncate text-xs font-medium text-ink-soft/75 group-hover:text-verde-700">
                            {lugar.name}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          <p className="mx-auto -mt-4 text-center text-sm text-ink-soft/75 lg:col-start-1 lg:row-start-2 lg:mx-0 lg:mt-0 lg:text-left">
            Sin registrarte · gasta muy pocos datos ·{" "}
            <Link
              href="/home"
              className="inline-flex min-h-11 items-center underline-offset-2 hover:underline"
            >
              ver el mapa
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
