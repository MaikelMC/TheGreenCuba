import Link from "next/link";
import { ArrowRight, Gift } from "lucide-react";
import { OFERTA_2X1_VIGENTE } from "@/content/landing-negocios";

/**
 * La tarjeta que va antes de los planes: el pack a medida.
 *
 * Dentro del sistema verde, sin degradados ni brillos: destaca por el borde y
 * el fondo de acento, igual que el destacado de «A domicilio» en la portada.
 * Los colores son tokens con su versión de modo oscuro en `globals.css`.
 *
 * La chapita y la frase de los 60 días solo se pintan mientras la oferta esté
 * vigente, con la misma bandera que el resto de la página.
 */
export function PackMedidaCard({
  oferta2x1 = OFERTA_2X1_VIGENTE,
}: {
  /** Lo resuelve la página desde el catálogo; esto solo pinta. */
  oferta2x1?: boolean;
} = {}) {
  return (
    <div className="rounded-2xl border-2 border-verde-300 bg-verde-50 px-6 py-7 sm:px-9 sm:py-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-[52ch]">
          {oferta2x1 && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-verde-600 px-2.5 py-1 font-lv-display text-xs font-bold uppercase tracking-[0.08em] text-white">
              <Gift size={12} strokeWidth={2.4} aria-hidden />
              2×1
            </span>
          )}
          <h2 className="mt-3 font-lv-display text-[clamp(26px,4vw,40px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance">
            Tu pack a medida
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft/75 sm:text-base">
            Solo los servicios que vas a usar.{" "}
            {oferta2x1
              ? "El primer pago cubre 60 días. "
              : "Pagas el mes que empiezas. "}
            Sin permanencia.
          </p>
        </div>
        <Link
          href="#diagnostico"
          data-evento="negocios_pack_click"
          data-meta-seccion="precios"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-ink px-6 py-3.5 font-lv-display text-sm font-semibold text-white transition duration-300 ease-outquint hover:bg-ink-soft active:scale-[0.98]"
        >
          Armar mi pack
          <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
    </div>
  );
}
