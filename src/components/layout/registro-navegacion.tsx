"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { registrarRuta } from "@/lib/navegacion-historial";

/**
 * Mantiene al día la pila de rutas de la pestaña (ver
 * `@/lib/navegacion-historial`). Va en el layout raíz y no pinta nada.
 */
export function RegistroNavegacion() {
  const pathname = usePathname();

  useEffect(() => {
    registrarRuta(pathname);
  }, [pathname]);

  return null;
}
