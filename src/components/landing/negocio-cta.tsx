import Link from "next/link";
import { ArrowRight, MessageCircle } from "lucide-react";
import { SUPPORT_WHATSAPP } from "@/lib/legal";
import { whatsappHref } from "@/lib/contact-links";
import { Reveal } from "./reveal";

/**
 * La puerta para dueños dentro de la portada.
 *
 * No es el cierre de la página: quien busca no tiene un negocio que publicar.
 * Va como una tarjeta a mitad de camino, con los dos enlaces que existen —la
 * página de negocios y WhatsApp— y una frase que dice lo que se lleva sin
 * prometer nada más.
 */
export function NegocioCTA() {
  const whatsapp = `${whatsappHref(SUPPORT_WHATSAPP)}?text=${encodeURIComponent(
    "Hola, quiero información sobre La Verde para mi negocio",
  )}`;

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="relative overflow-hidden rounded-3xl border border-verde-300/60 bg-verde-50 p-6 sm:p-9">
          <div className="max-w-2xl">
            <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
              ¿Tienes un negocio?
            </p>
            <Reveal
              as="h2"
              text="Que te encuentren, te pidan y vuelvan."
              accent="vuelvan"
              className="mt-3 font-lv-display text-[clamp(24px,3.5vw,36px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
            />
            <p className="mt-3 text-sm leading-relaxed text-ink-soft/80 sm:text-base">
              Tu ficha en el mapa, tu carta con QR y los pedidos por WhatsApp.
              Empiezas gratis.
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/negocios" data-evento="landing_negocios_click" data-meta-origen="bloque"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 font-lv-display text-sm font-semibold text-white transition duration-300 ease-outquint hover:bg-ink-soft"
              >
                Ver cómo funciona para negocios
                <ArrowRight size={15} aria-hidden />
              </Link>
              <a
                href={whatsapp} data-evento="negocios_whatsapp_click" data-meta-seccion="portada"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-5 font-lv-display text-sm font-semibold text-ink transition duration-300 ease-outquint hover:border-ink/30"
              >
                <MessageCircle size={15} aria-hidden />
                Hablar por WhatsApp
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
