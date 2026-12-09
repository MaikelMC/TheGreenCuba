"use client";

import { X } from "lucide-react";

import { formatearHora } from "@/lib/estados/franjas";

/**
 * Una hora elegida, en chip que se quita con un toque.
 *
 * Todo el chip es el botón —44 px de alto, como el «+»— para que la diana no
 * dependa de acertar la «×»: el aspa es la pista visual, y `aria-label` dice
 * exactamente qué hora se quita sin que el lector tenga que adivinar.
 */
export function ChipHora({
  hora,
  onQuitar,
}: {
  /** `HH:MM` de 24 horas; se pinta en 12. */
  hora: string;
  onQuitar: () => void;
}) {
  const texto = formatearHora(hora);

  return (
    <li>
      <button
        type="button"
        onClick={onQuitar}
        aria-label={`Quitar la hora ${texto}`}
        className="inline-flex h-11 items-center gap-1.5 rounded-full bg-estado-verde-suave pl-3 pr-2 font-lv-display text-[13px] font-bold text-estado-verde-texto transition-colors duration-200 hover:bg-estado-verde-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo"
      >
        <span aria-hidden className="size-1.5 rounded-full bg-estado-accion" />
        {texto}
        <X size={14} aria-hidden className="ml-0.5" />
      </button>
    </li>
  );
}
