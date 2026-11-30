import type { Pack } from "@/lib/plans";

/**
 * Los packs estándar que se enseñan en todas las categorías.
 *
 * Vive aparte de `servicios-categorias.ts` a propósito: el catálogo completo
 * contiene servicios que no se publican, y este array lo lee un componente de
 * cliente. Al separarlo, el bundle del navegador no arrastra el catálogo
 * privado solo por conocer los nombres de los packs.
 */
export const PACKS_ESTANDAR: readonly Pack[] = [
  "esencial",
  "publicidad_max",
  "pro",
];
