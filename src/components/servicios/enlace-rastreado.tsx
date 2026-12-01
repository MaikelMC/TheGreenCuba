"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { trackServicios, type EventoServicios } from "@/lib/analytics";

/**
 * Un `Link` que avisa a la analítica al pulsarlo. Existe para que la página de
 * servicios siga siendo de servidor: solo este enlace baja al navegador.
 */
export function EnlaceRastreado({
  evento,
  datos,
  onClick,
  ...props
}: ComponentProps<typeof Link> & {
  evento: EventoServicios;
  datos?: Record<string, string | number>;
}) {
  return (
    <Link
      {...props}
      onClick={(e) => {
        trackServicios(evento, datos);
        onClick?.(e);
      }}
    />
  );
}
