/**
 * La configuración de la fase 2 de los estados, en un solo sitio.
 *
 * Lo que se puede cambiar sin desplegar —cuántas filas caben por página, los
 * textos fijos, los topes de la IA y qué bloquea el plan gratis— vive aquí. La
 * paleta y las franjas están en `src/lib/estados/marca.ts` porque las usan el
 * servidor y el canvas.
 */

export const ESTADOS_FASE2 = {
  /** Filas por página del menú de hoy. */
  filasPorPagina: 14,
  /** Una cabecera de categoría ocupa esto en el presupuesto de filas. */
  cabeceraEquivale: 1.5,
  /** A partir de aquí se avisa al dueño de que su menú es demasiado largo. */
  maxPaginasSinAviso: 4,
  /** Peticiones de «Otra versión» por negocio y día de Cuba. */
  disenosPorDia: 20,
  /** Espera máxima a la IA antes de caer a las combinaciones del móvil. */
  esperaIaMs: 8_000,
  /** Caracteres del titular que propone la IA. */
  maxTitularIa: 40,
  /** Caracteres de la línea superior que propone la IA. */
  maxLineaSuperiorIa: 28,
} as const;

/** Los textos fijos de los cuatro tipos. Editables aquí, no en el canvas. */
export const TEXTOS_FASE2 = {
  menuTitulo: "Menú de hoy",
  menuSubtitulo: "solo lo que hay",
  destacadoLinea: "EL FAVORITO DE LA CASA",
  destacadoDisponible: "Disponible hoy",
  ofertaEtiqueta: "OFERTA DE HOY",
  ofertaAhorra: "AHORRA",
  dinamicaEtiqueta: "SORTEO",
  premioTitulo: "PREMIO",
  pieWhatsapp: "Pide por WhatsApp",
  pieBuscanos: "Búscanos en La Verde",
  sinConexion: "Datos de",
} as const;

/**
 * Qué bloques son premium y qué piezas los desbloquean.
 *
 * Se usa desde `getEstadosEntitlements` (paso de permisos de la fase 2). Tener
 * cualquiera de `unlockWith` activo desbloquea **todos** los bloques.
 */
export const PREMIUM_ESTADOS = {
  premiumBlocks: [
    "menu_estados",
    "producto_destacado_catalogo",
    "oferta_catalogo",
    "dinamica_premio_catalogo",
  ],
  unlockWith: [
    "menu_pro",
    "reservas",
    "pedidos",
    "esencial",
    "publicidad_max",
    "pro",
    "pack_a_medida",
  ],
  recommendedUnlock: {
    menu_estados: "menu_pro",
    producto_destacado_catalogo: "menu_pro",
    oferta_catalogo: "menu_pro",
    dinamica_premio_catalogo: "menu_pro",
  },
} as const;

/** Qué bloque premium usa cada tipo de estado de la fase 2. */
export const BLOQUE_DE_USO = {
  menu: "menu_estados",
  destacado: "producto_destacado_catalogo",
  oferta: "oferta_catalogo",
  dinamica: "dinamica_premio_catalogo",
} as const;

export type BloquePremiumEstados =
  (typeof PREMIUM_ESTADOS.premiumBlocks)[number];
