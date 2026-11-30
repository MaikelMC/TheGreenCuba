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
      {/* Una carta, no un catálogo de tarjetas: la intro y el botón a la
          izquierda, y las seis piezas como filas separadas por una línea a la
          derecha. Cada fila se lee de un vistazo: icono, nombre y lo que
          resuelve, sin caja alrededor. */}
      <div className="mx-auto grid w-full max-w-container gap-10 px-gutter md:px-gutter-lg lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="font-lv-display text-[clamp(28px,4.5vw,48px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance">
            Lo que puede llevar tu pack.
          </h2>
          <p className="mt-4 max-w-[46ch] text-base leading-relaxed text-ink-soft/75 text-pretty">
            Coges lo que te sirve y dejas lo que no. Sin paquetes que no vas a
            usar.
          </p>
          <Link
            href="/servicios"
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/15 bg-white px-5 font-lv-display text-sm font-semibold text-ink transition duration-300 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-700 active:scale-[0.98]"
          >
            Ver todos los servicios
            <ArrowRight size={16} aria-hidden />
          </Link>
        </div>

        <ul className="divide-y divide-ink/10 border-y border-ink/10">
          {BLOQUES_PACK.map((bloque, i) => {
            const Icono = ICONOS[i] ?? MapPin;
            return (
              <li key={bloque.titulo} className="flex gap-4 py-5 sm:gap-5 sm:py-6">
                <Icono
                  size={22}
                  strokeWidth={1.8}
                  aria-hidden
                  className="mt-0.5 shrink-0 text-verde-600"
                />
                <div className="min-w-0">
                  <h3 className="font-lv-display text-lg font-bold tracking-[-0.02em] text-ink">
                    {bloque.titulo}
                  </h3>
                  <p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-ink-soft/75 sm:text-base">
                    {bloque.texto}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
