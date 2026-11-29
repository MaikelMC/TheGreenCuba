import Link from "next/link";
import { ArrowRight, Gift } from "lucide-react";
import { OFERTA_2X1_VIGENTE } from "@/content/landing-negocios";

/**
 * La tarjeta que va antes de los planes: el pack a medida.
 *
 * Lleva el mismo 2×1 y los mismos colores que el banner de precios de la
 * portada —naranja y ámbar—, para que la oferta se reconozca de una página a
 * otra. El texto va en `orange-950`, no en `text-ink`: en modo oscuro `text-ink`
 * se vuelve blanco y sobre este fondo claro desaparecería.
 *
 * La chapita y la frase de los 60 días solo se pintan mientras la oferta esté
 * vigente, con la misma bandera que el resto de la página.
 */
export function PackMedidaCard() {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-orange-200/80 bg-gradient-to-br from-orange-50 via-amber-50 to-rose-50 px-6 py-7 shadow-soft ring-1 ring-inset ring-white/60 sm:px-9 sm:py-8">
      {/* Mismos brillos y filete que el banner de la portada, en su capa
          recortada para que el difuminado no se escape del radio. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 isolate transform-gpu overflow-hidden rounded-[inherit]"
      >
        <span className="pointer-events-none absolute -right-10 -top-12 size-32 rounded-full bg-orange-300/35 blur-2xl" />
        <span className="pointer-events-none absolute -bottom-14 -left-10 size-32 rounded-full bg-red-400/20 blur-2xl" />
        <span className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-orange-400/60 to-transparent" />
      </div>

      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-[52ch]">
          {OFERTA_2X1_VIGENTE && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-orange-700 to-red-600 px-2.5 py-1 font-lv-display text-[11px] font-bold uppercase tracking-[0.12em] text-white shadow-sm">
              <Gift size={12} strokeWidth={2.4} aria-hidden />
              2×1
            </span>
          )}
          <h3 className="mt-3 font-lv-display text-[clamp(26px,4vw,40px)] font-bold leading-[1.05] tracking-[-0.03em] text-orange-950">
            Tu pack a medida
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-orange-900/75 sm:text-base">
            Solo los servicios que vas a usar.{" "}
            {OFERTA_2X1_VIGENTE
              ? "El primer pago cubre 60 días. "
              : "Pagas el mes que empiezas. "}
            Sin permanencia.
          </p>
        </div>
        <Link
          href="#diagnostico" data-evento="negocios_pack_click" data-meta-seccion="precios"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-ink px-6 py-3.5 font-lv-display text-sm font-semibold text-white transition duration-300 ease-outquint hover:bg-ink-soft active:scale-[0.98]"
        >
          Armar mi pack
          <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
    </div>
  );
}
