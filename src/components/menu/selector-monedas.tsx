"use client";

import { useEffect, useState } from "react";
import type { MonedaVista } from "@/lib/precios";
import { etiquetaPago } from "@/lib/ficha/pagos";
import { cn } from "@/lib/utils";

/**
 * El selector «Precios en» de la carta online, con el mismo dibujo que el de la
 * ficha: una pastilla con la moneda de la carta y las que tienen tasa. Elegir
 * una escribe `data-moneda` en `<html>` y el CSS enseña los precios que
 * `PrecioMonedas` dejó pintados para esa moneda; volver a la primera la quita.
 * Sin monedas con tasa no pinta nada.
 *
 * El atributo se borra al desmontar: si no, al volver a la carta desde otra
 * página los precios saldrían convertidos con el selector en la moneda base.
 */
export function SelectorMonedas({
  convertibles,
  base,
}: {
  convertibles: MonedaVista[];
  /** La moneda en que está escrita la carta: la primera opción del selector. */
  base: string;
}) {
  const [moneda, setMoneda] = useState<MonedaVista | null>(null);
  const opciones = convertibles.filter((m) => m !== base);

  useEffect(() => {
    const html = document.documentElement;
    if (moneda) html.dataset.moneda = moneda;
    else delete html.dataset.moneda;
    return () => {
      delete html.dataset.moneda;
    };
  }, [moneda]);

  if (opciones.length === 0) return null;

  return (
    /* En una sola línea también en el móvil: el rótulo no baja bajo los
       botones; si las monedas no caben, la pastilla se desliza de lado. */
    <div className="mt-gap-sm flex items-center gap-gap-xs">
      <span className="shrink-0 text-meta text-ink-soft/75">Precios en</span>
      <div className="flex min-w-0 gap-[2px] overflow-x-auto rounded-full border border-ink/5 bg-sand-deep p-[3px] [scrollbar-width:none]">
        {[null, ...opciones].map((m) => {
          const activa = moneda === m;
          return (
            <button
              key={m ?? "base"}
              type="button"
              onClick={() => setMoneda(m)}
              aria-pressed={activa}
              className={cn(
                "h-7 shrink-0 cursor-pointer rounded-full px-gap-sm font-lv-display text-meta font-semibold transition-colors duration-300",
                activa ? "bg-verde-50 text-verde-700" : "text-ink-soft/75 hover:text-ink",
              )}
            >
              {etiquetaPago(m ?? base)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
