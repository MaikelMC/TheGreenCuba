"use client";

import { estiloPoster } from "@/lib/poster-engine/estilos";
import { cn } from "@/lib/utils";
import type { EstiloEstado } from "@/lib/estados/frases";

/** El nombre que se lee encima de la fila de muestras. */
export const ETIQUETA_ESTILO: Record<EstiloEstado, string> = {
  verde: "Verde",
  bosque: "Bosque",
  papel: "Papel",
  noche: "Noche",
  rosa: "Rosa",
  limon: "Limón",
  cielo: "Cielo",
  aviso: "Aviso",
  marca: "Tu marca",
};

/**
 * Una muestra de 48 px con su nombre debajo.
 *
 * El nombre visible no es decoración: sin él, las opciones solo se distinguen
 * por color, y en el móvil el `title` no existe. El color sale de
 * `estiloPoster`, la misma función que pinta el póster, así que la muestra no
 * puede desincronizarse del estado. «Tu marca» se resuelve desde `colorMarca`;
 * si no hay color, la pantalla no la ofrece.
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
      aria-pressed={elegida}
      className={cn(
        "group flex w-16 shrink-0 snap-start flex-col items-center gap-1.5 rounded-2xl p-0.5 transition-transform duration-300 ease-outquint active:scale-95 motion-reduce:transition-none",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-12 place-items-center rounded-[14px] border-[3px] transition-transform duration-300 ease-outquint group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100",
          elegida
            ? "border-estado-tinta"
            : "border-estado-superficie-opaca group-hover:border-estado-borde-control",
        )}
        style={{ backgroundColor: paleta.fondo }}
      >
        <span
          className="size-3.5 rounded-[4px]"
          style={{ backgroundColor: paleta.resalte }}
        />
      </span>
      <span
        className={cn(
          "max-w-full truncate font-lv-display text-[11px] font-semibold leading-none",
          elegida ? "text-estado-tinta" : "text-estado-tinta-suave",
        )}
      >
        {etiqueta}
      </span>
    </button>
  );
}
