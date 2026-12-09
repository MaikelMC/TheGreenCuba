"use client";

import { motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";

import { EASE } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * La confirmación de «Estado listo»: anillo que se dibuja, círculo con el visto
 * que entra y una onda que se abre.
 *
 * Todo es decorativo —`aria-hidden`— porque el título de la pantalla ya dice
 * que está listo; el lector no necesita oír una animación. Con
 * `prefers-reduced-motion` no se arma ninguna: el anillo y el visto aparecen en
 * su sitio final, sin rebote ni onda.
 *
 * El anillo es un SVG con `strokeDasharray`: se dibuja animando el desfase,
 * que es más barato y más fiel que escalar un borde.
 */
export function AnimacionVisto({ className }: { className?: string }) {
  const quieta = useReducedMotion();

  return (
    <div
      aria-hidden
      className={cn(
        "relative grid size-[132px] place-items-center text-estado-accion",
        className,
      )}
    >
      <svg viewBox="0 0 132 132" className="absolute inset-0 size-full -rotate-90">
        <circle
          cx="66"
          cy="66"
          r="60"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.16"
          strokeWidth="3"
        />
        <motion.circle
          cx="66"
          cy="66"
          r="60"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="377"
          initial={quieta ? false : { strokeDashoffset: 377 }}
          animate={{ strokeDashoffset: 0 }}
          transition={{ duration: 0.9, ease: EASE }}
        />
      </svg>

      {!quieta && (
        <motion.span
          aria-hidden
          className="absolute size-24 rounded-full border-2 border-estado-accion-borde"
          initial={{ scale: 0.8, opacity: 0.65 }}
          animate={{ scale: 1.9, opacity: 0 }}
          transition={{ duration: 1.2, delay: 0.3, ease: EASE }}
        />
      )}

      <motion.span
        className="relative grid size-24 place-items-center rounded-full bg-estado-accion text-estado-accion-texto shadow-primary-halo"
        initial={quieta ? false : { scale: 0.86, rotate: -12 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ duration: 0.55, delay: 0.15, ease: EASE }}
      >
        <Check size={52} strokeWidth={3.2} />
      </motion.span>
    </div>
  );
}
