import Link from "next/link";
import {
  ArrowRight,
  HeartHandshake,
  MapPin,
  Megaphone,
  QrCode,
  Send,
  ShoppingBag,
} from "lucide-react";
import { BLOQUES_PACK } from "@/content/landing-negocios";

/** Un icono por bloque, en el mismo orden que `BLOQUES_PACK`. */
const ICONOS = [MapPin, QrCode, ShoppingBag, HeartHandshake, Megaphone, Send];

/**
 * «Lo que puede llevar tu pack»: seis piezas, cada una con lo que resuelve.
 *
 * Solo se nombran funciones en producción. El enlace a un ejemplo real no se
 * pinta mientras no haya un negocio con permiso registrado que use esa pieza:
 * mandar a una ficha que no la tenga sería prometer de más.
 */
export function LoQueLleva() {
  return (
    <section id="ejemplos" className="scroll-mt-24 py-16 sm:py-24">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="max-w-2xl">
          <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
            A tu medida
          </p>
          <h2 className="mt-3 font-lv-display text-[clamp(28px,4.5vw,48px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance">
            Lo que puede llevar tu pack.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-ink-soft/75 text-pretty">
            Coges lo que te sirve y dejas lo que no. Sin paquetes que no vas a
            usar.
          </p>
        </div>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {BLOQUES_PACK.map((bloque, i) => {
            const Icono = ICONOS[i] ?? MapPin;
            return (
              <li
                key={bloque.titulo}
                className="flex gap-4 rounded-3xl border border-ink/10 bg-white p-6 shadow-soft"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-verde-600 text-white">
                  <Icono size={19} strokeWidth={1.9} aria-hidden />
                </span>
                <div className="min-w-0">
                  <h3 className="font-lv-display text-base font-bold tracking-[-0.02em] text-ink">
                    {bloque.titulo}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-soft/75">
                    {bloque.texto}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-8">
          <Link
            href="/servicios"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/15 bg-white px-5 font-lv-display text-sm font-semibold text-ink transition duration-300 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-700 active:scale-[0.98]"
          >
            Ver todos los servicios
            <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
