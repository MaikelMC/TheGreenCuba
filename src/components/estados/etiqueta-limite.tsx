"use client";

import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";

import { textoLimite } from "@/lib/estados/semana";
import { cn } from "@/lib/utils";

/**
 * La chapita del tope semanal en la cabecera: «2 de 3 libres».
 *
 * El texto sale de `textoLimite`, que es el mismo que usan las pruebas de la
 * semana: si el plan es ilimitado no hay nada que enseñar y el hueco se queda
 * vacío en vez de decir «∞».
 */
export function EtiquetaLimite({
  usadas,
  tope,
}: {
  usadas: number;
  tope: number | null;
}) {
  const texto = textoLimite(usadas, tope);
  if (!texto) return null;

  const agotado = tope !== null && usadas >= tope;

  return (
    <span
      className={cn(
        "inline-flex h-7 shrink-0 items-center rounded-full px-3 font-lv-display text-[12px] font-extrabold tabular-nums",
        agotado
          ? "bg-estado-rojo-suave text-estado-rojo-texto"
          : "bg-estado-verde-suave text-estado-verde-texto",
      )}
    >
      {texto}
    </span>
  );
}

/**
 * El aviso de la pantalla 1 cuando ya no queda plaza esta semana.
 *
 * No es un error: el estado se puede seguir viendo en la vista previa, pero el
 * alta no va a pasar hasta que se compre el complemento o se renueve la
 * semana. Por eso el botón lleva a los planes en vez de esconderse.
 */
export function AvisoLimite({
  usadas,
  tope,
}: {
  usadas: number;
  tope: number | null;
}) {
  if (tope === null || usadas < tope) return null;

  return (
    <div className="mt-4 rounded-2xl border border-estado-rojo-borde bg-estado-rojo-fondo p-4">
      <p className="flex items-center gap-2 font-lv-display text-[14px] font-bold text-estado-rojo-texto">
        <Sparkles size={16} aria-hidden />
        Has usado tus {tope} estados de esta semana
      </p>
      <p className="mt-1 text-[12px] leading-relaxed text-estado-rojo-texto">
        La vista previa sigue funcionando. Para crear más, quita el tope o
        espera al lunes.
      </p>
      <Link
        href="/business?seccion=planes"
        className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-estado-rojo-accion px-3 font-lv-display text-[13px] font-semibold text-white transition-colors hover:bg-estado-rojo-accion-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-rojo-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo"
      >
        Ver planes
        <ArrowRight size={15} aria-hidden />
      </Link>
    </div>
  );
}
