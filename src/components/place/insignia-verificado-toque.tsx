"use client";

import { toast } from "sonner";
import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * La insignia azul en línea, al final del nombre, y tocable: avisa con un toast
 * discreto de que el negocio está verificado.
 *
 * Es un `span role="button"` y no un `<button>` porque vive dentro de la fila
 * clicable de la tarjeta, y un botón dentro de otro no es HTML válido. El toque
 * no sube (`stopPropagation`): no debe centrar el mapa. El `id` del toast evita
 * que se apilen si se toca varias veces seguidas.
 */
export function InsigniaVerificadoToque({ className }: { className?: string }) {
  function avisar() {
    toast("Negocio verificado", {
      id: "sello-verificado",
      description: "La administración de La Verde comprobó este negocio.",
      duration: 2500,
    });
  }

  return (
    <span
      role="button"
      tabIndex={0}
      aria-label="Negocio verificado. Toca para más información"
      onClick={(e) => {
        e.stopPropagation();
        avisar();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          avisar();
        }
      }}
      className={cn(
        "relative inline-grid size-4 shrink-0 cursor-pointer place-items-center before:absolute before:-inset-3 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400 rounded-full",
        className,
      )}
    >
      <BadgeCheck
        aria-hidden
        strokeWidth={2.2}
        className="size-full fill-lv-blue text-white"
      />
    </span>
  );
}
