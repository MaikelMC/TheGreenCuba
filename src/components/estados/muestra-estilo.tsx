"use client";

import { estiloPoster } from "@/lib/poster-engine/estilos";
import { cn } from "@/lib/utils";
import type { EstiloEstado } from "@/lib/estados/frases";

/** El nombre que se lee encima de la fila de muestras. */
export const ETIQUETA_ESTILO: Record<EstiloEstado, string> = {
  verde: "Verde",
  papel: "Papel",
  noche: "Noche",
  rosa: "Rosa",
  limon: "Limón",
  cielo: "Cielo",
  aviso: "Aviso",
  marca: "Tu marca",
};

/**
 * Una muestra de 48 px: el fondo del estilo y un cuadradito del resalte.
 *
 * El color sale de `estiloPoster`, la misma función que pinta el póster, así
 * que la muestra no puede desincronizarse del estado. «Tu marca» se resuelve
 * desde `colorMarca`; si no hay color, la pantalla no la ofrece.
 */
export function MuestraEstilo({
  clave,
  colorMarca,
  elegida,
  onElegir,
}: {
  clave: EstiloEstado;
  colorMarca: string | null;
  elegida: boolean;
  onElegir: () => void;
}) {
  const paleta = estiloPoster(clave, colorMarca);
  const etiqueta = ETIQUETA_ESTILO[clave];

  return (
    <button
      type="button"
      onClick={onElegir}
      aria-label={`Estilo ${etiqueta}`}
      aria-pressed={elegida}
      title={etiqueta}
      className={cn(
        "grid size-12 shrink-0 snap-start place-items-center rounded-[16px] border-[3px] transition-transform duration-300 ease-outquint active:scale-95",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo",
        elegida
          ? "border-estado-tinta"
          : "border-estado-superficie-opaca hover:scale-105 hover:border-estado-borde-control",
      )}
      style={{ backgroundColor: paleta.fondo }}
    >
      <span
        aria-hidden
        className="size-3.5 rounded-[4px]"
        style={{ backgroundColor: paleta.resalte }}
      />
    </button>
  );
}
