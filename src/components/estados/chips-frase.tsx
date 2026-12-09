"use client";

import { FRASES_ESTADO, type FraseEstado } from "@/lib/estados/frases";
import { cn } from "@/lib/utils";

/**
 * Los chips de las frases de siempre.
 *
 * Elegir uno rellena la tarjeta de «Tu frase» y fija la composición del póster.
 * El chip activo se marca con `aria-pressed`, no con una clase: quien navega con
 * lector oye qué frase está elegida sin depender del color.
 */
export function ChipsFrase({
  elegida,
  onElegir,
}: {
  /** Id de la frase elegida, o `null` si la frase se escribió a mano. */
  elegida: string | null;
  onElegir: (frase: FraseEstado) => void;
}) {
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {FRASES_ESTADO.map((frase) => {
        const activa = frase.id === elegida;
        return (
          <li key={frase.id}>
            <button
              type="button"
              aria-pressed={activa}
              onClick={() => onElegir(frase)}
              className={cn(
                "min-h-11 rounded-full px-3.5 font-lv-display text-[13px] font-semibold transition duration-200 ease-outquint",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo",
                activa
                  ? "bg-estado-fuerte text-estado-accion-texto"
                  : "border border-estado-borde-control bg-estado-superficie-opaca text-estado-tinta hover:bg-estado-fondo active:scale-[0.98]",
              )}
            >
              {frase.texto}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
