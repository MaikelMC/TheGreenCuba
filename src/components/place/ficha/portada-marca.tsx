"use client";

import { useState } from "react";
import Image from "next/image";
import { Image as ImageIcon } from "lucide-react";
import { resolveCategoryIcon } from "@/lib/category-icons";
import { placeIcon } from "@/lib/places";
import { posicionPortada } from "@/lib/ficha/tipos";
import { COPY } from "@/config/ficha";
import { cn } from "@/lib/utils";
import type { Slide } from "../photo-carousel";

/**
 * La portada de la ficha: una franja de 210 px a sangre, como la demo de Yoyi.
 *
 * Tres estados, y ninguno inventa contenido: con fotos, un carril que se pasa
 * con el dedo (scroll-snap nativo, sin JavaScript de arrastre) y el contador
 * «N / M fotos», que abre la pestaña de fotos; sin fotos pero con
 * `color_marca`, un campo de color con el nombre como marca de agua; y sin
 * ninguna de las dos, la arena de la casa con un aviso honesto.
 */
export function PortadaMarca({
  name,
  category,
  icon,
  slides,
  colorMarca,
  portadaEncuadre,
  onVerFotos,
  className,
}: {
  name: string;
  category: string;
  icon?: string;
  slides: Slide[];
  colorMarca?: string | null;
  portadaEncuadre?: string | null;
  onVerFotos?: () => void;
  className?: string;
}) {
  const [actual, setActual] = useState(0);
  const Icono = resolveCategoryIcon(placeIcon(icon, category));
  const fotos = slides.filter((slide) => slide.url);
  const posicion = posicionPortada(
    portadaEncuadre === "arriba" || portadaEncuadre === "abajo"
      ? portadaEncuadre
      : "centro",
  );

  if (fotos.length > 0) {
    return (
      <div className={cn("relative h-[210px] w-full bg-sand-deep", className)}>
        <div
          role="group"
          aria-label={`Fotos de ${name}`}
          onScroll={(e) => {
            const ancho = e.currentTarget.clientWidth || 1;
            setActual(Math.round(e.currentTarget.scrollLeft / ancho));
          }}
          className="flex h-full w-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
        >
          {fotos.map((foto, i) => (
            <div
              key={`${foto.url}-${i}`}
              className="relative h-full min-w-0 flex-[0_0_100%] snap-start"
            >
              <Image
                src={foto.url!}
                alt={foto.alt}
                fill
                sizes="440px"
                priority={i === 0}
                loading={i === 0 ? undefined : "lazy"}
                className="object-cover"
                style={{ objectPosition: posicion }}
              />
            </div>
          ))}
        </div>
        {onVerFotos && (
          <button
            type="button"
            onClick={onVerFotos}
            className="absolute bottom-[-14px] right-gap-sm z-20 h-8 rounded-full bg-ink/55 px-gap-sm font-lv-display text-meta font-semibold text-white backdrop-blur-[8px]"
          >
            {Math.min(actual + 1, fotos.length)} / {fotos.length} fotos
          </button>
        )}
      </div>
    );
  }

  if (colorMarca) {
    return (
      <div
        className={cn(
          "relative h-[210px] w-full overflow-hidden bg-sand-deep",
          className,
        )}
        style={{ backgroundColor: colorMarca }}
      >
        {/* Una textura de puntos muy tenue: da profundidad sin pedir una foto
            ni afirmar nada del negocio. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.18] [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:16px_16px]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-black/10 via-transparent to-black/30"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-8 -right-4 select-none font-lv-display text-[clamp(84px,20vw,160px)] font-bold leading-none tracking-[-0.05em] text-white/15"
        >
          {name}
        </span>
        <div className="relative flex h-full flex-col justify-end p-gap-lg">
          <span className="inline-flex items-center gap-gap-xs font-lv-display text-meta font-semibold uppercase tracking-[0.14em] text-white/70">
            <Icono size={14} strokeWidth={1.8} />
            {category}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative grid h-[210px] w-full place-items-center overflow-hidden bg-sand-deep",
        className,
      )}
    >
      <div className="flex flex-col items-center gap-gap-xs text-ink-soft/60">
        <ImageIcon size={40} strokeWidth={1.5} className="opacity-40" />
        <span className="font-lv-display text-small">{COPY.sinFotos}</span>
      </div>
    </div>
  );
}
