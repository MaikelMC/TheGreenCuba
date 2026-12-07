"use client";

import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { propsToqueVerificado } from "./sello-verificado";

/**
 * La insignia azul en línea, al final del nombre, y tocable: avisa con un toast
 * discreto de que el negocio está verificado. El aviso y los props de toque
 * viven en `sello-verificado.tsx`, compartidos con el resto de sitios.
 */
export function InsigniaVerificadoToque({ className }: { className?: string }) {
  return (
    <span
      {...propsToqueVerificado()}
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
