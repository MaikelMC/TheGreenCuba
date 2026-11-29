import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Reveal } from "./reveal";

/**
 * El cierre de `/negocios`: el pack a medida o el alta por cuenta propia.
 *
 * Las dos puertas existen de verdad: el diagnóstico guarda la solicitud y el
 * alta crea la ficha. No hay un tercer botón que no lleve a ninguna parte.
 */
export function CTANegocios() {
  return (
    <section className="pb-20 pt-4 sm:pb-28">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="relative overflow-hidden rounded-3xl bg-ink px-6 py-16 text-center sm:px-12 sm:py-20">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(circle_at_20%_10%,rgba(53,175,109,0.35),transparent_45%),radial-gradient(circle_at_85%_0%,rgba(15,122,65,0.35),transparent_45%)]"
          />
          <div className="relative mx-auto max-w-3xl">
            <Reveal
              as="h2"
              text="¿Listo para estar en La Verde?"
              accent="La Verde"
              className="font-lv-display text-[clamp(34px,5.5vw,60px)] font-bold leading-[1.02] tracking-[-0.04em] text-white text-balance"
            />
            <Reveal
              as="p"
              text="Te armamos tu pack en minutos."
              delay={120}
              className="mx-auto mt-5 max-w-[48ch] text-base leading-relaxed text-white/65 text-pretty"
            />

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a
                href="#diagnostico" data-evento="negocios_pack_click" data-meta-seccion="cierre"
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-verde-400 px-6 py-3.5 text-sm font-semibold leading-none text-verde-950 transition duration-300 ease-outquint hover:bg-verde-300 active:scale-[0.98] sm:w-auto"
              >
                Quiero mi pack a medida
                <ArrowRight size={16} aria-hidden />
              </a>
              <Link
                href="/register" data-evento="negocios_plan_click" data-meta-plan="gratis_cierre"
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-white/20 px-6 py-3.5 text-sm font-semibold leading-none text-white transition duration-300 ease-outquint hover:border-white/40 hover:bg-white/10 active:scale-[0.98] sm:w-auto"
              >
                Empezar gratis por mi cuenta
              </Link>
            </div>

            <p className="mt-5 text-sm text-white/55">
              Gratis para empezar. Sin tarjeta. Cambias de plan cuando quieras.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
