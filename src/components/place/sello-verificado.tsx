"use client";

import type { KeyboardEvent, MouseEvent } from "react";
import { toast } from "sonner";
import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * El sello de negocio verificado, en sus dos formas.
 *
 * **La decisión no vive aquí.** Los componentes no comprueban nada: reciben el
 * sí o el no ya resuelto y se limitan a pintar. Quien decide es el servidor al
 * mapear la fila —la administración verificó **y** el plan incluye la función—.
 *
 * Los dos son tocables y avisan con un toast. Son `span role="button"` y no
 * `<button>` porque suelen vivir dentro de una tarjeta clicable o un enlace, y
 * un botón dentro de otro no es HTML válido. El toque no sube ni navega
 * (`stopPropagation` + `preventDefault`). El `id` del toast evita que se apilen.
 */
function avisarVerificado() {
  toast("Negocio verificado", {
    id: "sello-verificado",
    description: "La administración de La Verde comprobó este negocio.",
    duration: 2500,
  });
}

/** Props de toque comunes: ratón, teclado y accesibilidad. */
export function propsToqueVerificado() {
  return {
    role: "button" as const,
    tabIndex: 0,
    "aria-label": "Negocio verificado. Toca para más información",
    onClick: (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      avisarVerificado();
    },
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        avisarVerificado();
      }
    },
  };
}

/**
 * La insignia azul del logo, como la de Instagram: va en una esquina del logo.
 *
 * El padre pone `relative` y **no** `overflow-hidden` en el mismo nodo: el logo
 * se recorta en redondo y la insignia tiene que sobresalir. `className` da el
 * tamaño y la esquina.
 */
export function InsigniaVerificado({ className }: { className?: string }) {
  return (
    <span
      {...propsToqueVerificado()}
      className={cn(
        "absolute z-10 grid cursor-pointer place-items-center rounded-full before:absolute before:-inset-2 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400",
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

export function SelloVerificado({ className }: { className?: string }) {
  return (
    <span
      {...propsToqueVerificado()}
      className={cn(
        "inline-flex cursor-pointer items-center gap-[4px] rounded-full border border-verde-200 bg-verde-50 px-[10px] py-[3px] font-lv-display text-xs font-semibold uppercase tracking-[0.06em] text-verde-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400",
        className,
      )}
    >
      <BadgeCheck aria-hidden size={12} strokeWidth={2.4} className="shrink-0" />
      Verificado
    </span>
  );
}
