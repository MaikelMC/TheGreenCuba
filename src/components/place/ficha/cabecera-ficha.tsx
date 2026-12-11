import Image from "next/image";
import { Star } from "lucide-react";
import { COPY, MIN_RESENAS_PARA_NOTA } from "@/config/ficha";
import { categoriaConSecundaria } from "@/lib/ficha/estructura";
import type { PlaceData } from "@/lib/ficha/place-data";
import { cn } from "@/lib/utils";
import { InsigniaVerificado } from "../sello-verificado";
import { Monograma } from "./monograma";

/**
 * La cabecera, como la demo de Yoyi: logo redondo montado sobre la portada,
 * nombre y una línea «categoría · ciudad». Es el único `h1` de la ficha.
 *
 * La valoración se suma a esa línea solo cuando hay suficientes reseñas para
 * que la media signifique algo; por debajo del mínimo se dice cuántas hay.
 */
export function CabeceraFicha({
  place,
  className,
}: {
  place: PlaceData;
  className?: string;
}) {
  const stats = place.reviewsStats;
  const tieneNota = Boolean(stats && stats.total >= MIN_RESENAS_PARA_NOTA);
  /* «Categoría · barrio»; sin barrio, la ciudad. */
  const lugar = place.barrio || place.city;

  return (
    <div className={cn("flex flex-col items-center text-center", className)}>
      <span className="relative z-10 -mt-14 block size-28 shrink-0">
        <span className="ficha-logo relative block size-full overflow-hidden rounded-full border-4 border-sand-warm bg-white shadow-card">
          {place.logoUrl ? (
            <Image
              src={place.logoUrl}
              alt=""
              fill
              sizes="112px"
              className="object-cover"
              priority
            />
          ) : (
            <Monograma
              nombre={place.name}
              colorMarca={place.colorMarca}
              className="size-full text-h2"
            />
          )}
        </span>
        {place.selloVerificado && (
          <InsigniaVerificado className="bottom-[4px] right-[4px] size-8" />
        )}
      </span>

      <h1 className="mt-gap-sm text-balance font-lv-display text-[28px] font-semibold leading-tight tracking-[-0.4px] text-ink">
        {place.name}
      </h1>

      <p className="mt-[2px] text-small text-ink-soft/75">
        {[
          categoriaConSecundaria(
            place.category,
            place.categoria,
            place.categoriaSecundaria,
          ),
          lugar,
        ]
          .filter(Boolean)
          .join(" · ")}
        {tieneNota && stats ? (
          <span
            className="ml-[6px] inline-flex items-center gap-[4px] font-semibold text-ink"
            aria-label={`${stats.promedio.toFixed(1)} de 5 con ${stats.total} reseñas`}
          >
            ·
            <Star
              size={13}
              strokeWidth={1.8}
              fill="currentColor"
              className="text-verde-500"
            />
            {stats.promedio.toFixed(1)}
          </span>
        ) : stats && stats.total > 0 ? (
          <span>
            {" "}
            · {stats.total} {stats.total === 1 ? COPY.resena : COPY.resenas}
          </span>
        ) : null}
      </p>
    </div>
  );
}
