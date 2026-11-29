import Link from "next/link";
import { ArrowDown, MessageCircle } from "lucide-react";
import { CHAPITA_HERO, WHATSAPP_MENSAJE } from "@/content/landing-negocios";
import { SUPPORT_WHATSAPP } from "@/lib/legal";
import { whatsappHref } from "@/lib/contact-links";
import { Reveal } from "./reveal";

/**
 * El hero de `/negocios`: el mismo mensaje de siempre, ahora con el pack a
 * medida como acción principal.
 *
 * El botón de WhatsApp lleva el mensaje escrito para que la conversación
 * empiece por lo que importa y no por un «hola». La letra pequeña solo promete
 * lo que es cierto hoy: gratis para empezar, sin permanencia y visitas en
 * persona únicamente en Santiago.
 */
export function NegociosHero() {
  const whatsapp = `${whatsappHref(SUPPORT_WHATSAPP)}?text=${encodeURIComponent(
    WHATSAPP_MENSAJE,
  )}`;

  return (
    <section className="relative overflow-hidden pt-28 sm:pt-36">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="mx-auto max-w-4xl text-center">
          {CHAPITA_HERO.vigente && (
            <span className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white px-3.5 py-1.5 text-xs font-medium text-ink-soft shadow-lv-xs">
              <span className="relative flex size-2" aria-hidden>
                <span className="absolute inline-flex h-full w-full rounded-full bg-verde-400 opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-verde-600" />
              </span>
              {CHAPITA_HERO.texto}
            </span>
          )}

          <Reveal
            as="h1"
            text="Tu negocio, justo en La Verde."
            accent="La Verde"
            className="mx-auto mt-6 max-w-[15ch] font-lv-display text-[clamp(44px,8vw,86px)] font-bold leading-[0.96] tracking-[-0.04em] text-ink text-balance"
          />

          <Reveal
            as="p"
            text="Que te encuentren, te pidan y vuelvan. Tu carta, tus pedidos y tu lugar en el mapa de Cuba, en una app ligera que funciona con pocos datos."
            delay={240}
            className="mx-auto mt-6 max-w-[48ch] text-base leading-relaxed text-ink-soft/75 text-pretty sm:text-lg"
          />

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href="#diagnostico" data-evento="negocios_pack_click" data-meta-seccion="hero"
              className="landing-cta-solid inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-ink px-6 py-3.5 font-lv-display text-sm font-semibold leading-none text-white transition duration-300 ease-outquint hover:bg-ink-soft active:scale-[0.98] sm:w-auto"
            >
              Quiero mi pack a medida
              <ArrowDown size={16} aria-hidden />
            </a>
            <a
              href={whatsapp} data-evento="negocios_whatsapp_click" data-meta-seccion="hero"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-ink/15 bg-white/70 px-6 py-3.5 font-lv-display text-sm font-semibold leading-none text-ink transition duration-300 ease-outquint hover:border-ink/30 hover:bg-white active:scale-[0.98] sm:w-auto"
            >
              <MessageCircle size={16} aria-hidden />
              Hablar por WhatsApp
            </a>
          </div>

          <p className="mt-4 text-sm text-ink-soft/75">
            Empiezas gratis · pagas solo lo que uses · en Santiago de Cuba vamos
            a tu negocio
          </p>

          <p className="mx-auto mt-8 max-w-[46ch] text-sm text-ink-soft/75">
            ¿Buscas un sitio?{" "}
            <Link
              href="/"
              className="inline-flex min-h-11 items-center font-medium text-verde-700 underline-offset-2 hover:underline"
            >
              La portada de La Verde es para ti
            </Link>
            .
          </p>
        </div>
      </div>
    </section>
  );
}
