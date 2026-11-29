"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { puedeVolverAtras } from "@/lib/navegacion-historial";
import { cn } from "@/lib/utils";

/**
 * La flecha de retroceder de las secciones.
 *
 * Vuelve a la página anterior **de La Verde** cuando la hay; si el usuario
 * entró directo (un enlace compartido, un marcador, la PWA recién abierta),
 * no hay historial propio y se va al inicio. Nunca deja al usuario fuera del
 * sitio por un `router.back()` sin destino.
 */
export function BotonVolver({
  className,
  size = 18,
  label = "Volver atrás",
  inicio = "/home",
}: {
  className?: string;
  size?: number;
  label?: string;
  /** Adónde ir cuando no hay una página anterior de La Verde. */
  inicio?: string;
}) {
  const router = useRouter();

  function volver() {
    if (puedeVolverAtras()) router.back();
    else router.push(inicio);
  }

  return (
    <button
      type="button"
      onClick={volver}
      aria-label={label}
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full text-ink-soft/75 transition-colors duration-500 ease-outquint hover:bg-verde-50 hover:text-verde-600",
        className,
      )}
    >
      <ArrowLeft size={size} strokeWidth={1.8} />
    </button>
  );
}
