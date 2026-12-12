/**
 * Lo que la tarjeta de cliente frecuente toma del tipo de negocio: el icono
 * del sello, las reglas con las que arranca y cómo se gana un sello.
 *
 * Los 16 tipos de `ficha/tipos.ts` se agrupan en seis grupos de tarjeta.
 * Servicio técnico no ofrece tarjeta: nadie repara el móvil diez veces para
 * ganarse un premio. Sin tipo, o con uno sin grupo propio, la tarjeta es la
 * genérica de la estrella.
 */

import type { FidelidadConfig } from "./fidelidad";
import type { TipoNegocio } from "./ficha/tipos";

/** Los iconos de sello. Cada uno se pinta con su icono de `lucide-react`. */
export const SELLOS_TARJETA = [
  "pizza",
  "plato",
  "pastel",
  "helado",
  "taza",
  "copa",
  "tijeras",
  "brillo",
  "bolsa",
  "ticket",
  "estrella",
] as const;

export type SelloTarjeta = (typeof SELLOS_TARJETA)[number];

export const SELLO_LABEL: Record<SelloTarjeta, string> = {
  pizza: "Porción de pizza",
  plato: "Plato",
  pastel: "Pastel",
  helado: "Helado",
  taza: "Taza",
  copa: "Copa",
  tijeras: "Tijeras",
  brillo: "Brillo",
  bolsa: "Bolsa",
  ticket: "Ticket",
  estrella: "Estrella",
};

export type GrupoTarjeta =
  | "comida"
  | "cafeteria"
  | "belleza"
  | "tienda"
  | "nocturna"
  | "general";

/** Cómo se gana un sello, para las frases de la tarjeta. */
export type UnidadSello = "pedido" | "visita" | "cita" | "compra" | "noche";

interface Grupo {
  /** El primero es el de por defecto; la estrella va siempre al final. */
  sellos: SelloTarjeta[];
  unidad: UnidadSello;
  /** Sellos de la tarjeta nueva. */
  total: number;
  /** El premio de ejemplo. Sigue una plantilla (`sigueUnaPlantilla`). */
  premio: string;
}

const GRUPOS: Record<GrupoTarjeta, Grupo> = {
  comida: {
    sellos: ["pizza", "plato", "pastel", "helado", "estrella"],
    unidad: "pedido",
    total: 8,
    premio: "Un plato gratis",
  },
  cafeteria: {
    sellos: ["taza", "plato", "copa", "pastel", "estrella"],
    unidad: "visita",
    total: 8,
    premio: "Un café gratis",
  },
  belleza: {
    sellos: ["tijeras", "brillo", "estrella"],
    unidad: "cita",
    total: 6,
    premio: "Tu corte gratis",
  },
  tienda: {
    sellos: ["bolsa", "estrella"],
    unidad: "compra",
    total: 10,
    premio: "10 % de descuento en tu compra",
  },
  nocturna: {
    sellos: ["ticket", "copa", "estrella"],
    unidad: "noche",
    total: 5,
    premio: "Tu entrada gratis",
  },
  general: {
    sellos: ["estrella"],
    unidad: "visita",
    total: 8,
    premio: "Tu próxima visita gratis",
  },
};

/** `null` = este tipo no ofrece tarjeta. */
const GRUPO_DE: Record<TipoNegocio, GrupoTarjeta | null> = {
  comida_domicilio: "comida",
  dulceria: "comida",
  cafeteria: "cafeteria",
  restaurante: "cafeteria",
  bar: "cafeteria",
  belleza: "belleza",
  mipyme: "tienda",
  ropa: "tienda",
  ferreteria: "tienda",
  eventos: "nocturna",
  hospedaje: "general",
  taller: "general",
  clases: "general",
  transporte: "general",
  otro: "general",
  servicio_tecnico: null,
};

/** El grupo de un tipo. Sin tipo, el genérico. `null` si no hay tarjeta. */
export function grupoTarjeta(tipo: TipoNegocio | null | undefined): GrupoTarjeta | null {
  return tipo ? GRUPO_DE[tipo] : "general";
}

export function ofreceTarjeta(tipo: TipoNegocio | null | undefined): boolean {
  return grupoTarjeta(tipo) !== null;
}

function grupo(tipo: TipoNegocio | null | undefined): Grupo {
  return GRUPOS[grupoTarjeta(tipo) ?? "general"];
}

/** Los sellos que puede elegir el dueño. El primero es el de por defecto. */
export function sellosDelTipo(tipo: TipoNegocio | null | undefined): SelloTarjeta[] {
  return grupo(tipo).sellos;
}

export function esSelloTarjeta(valor: unknown): valor is SelloTarjeta {
  return typeof valor === "string" && (SELLOS_TARJETA as readonly string[]).includes(valor);
}

/**
 * El sello que se pinta: el elegido si sigue siendo de su tipo, y si no el de
 * por defecto. Un negocio que cambia de tipo no se queda con tijeras en una
 * pizzería.
 */
export function selloDe(
  tipo: TipoNegocio | null | undefined,
  elegido: string | null | undefined,
): SelloTarjeta {
  const permitidos = sellosDelTipo(tipo);
  return esSelloTarjeta(elegido) && permitidos.includes(elegido) ? elegido : permitidos[0]!;
}

export function unidadSello(tipo: TipoNegocio | null | undefined): UnidadSello {
  return grupo(tipo).unidad;
}

/** La tarjeta con la que arranca un negocio de este tipo. El dueño la cambia. */
export function reglasPorDefecto(tipo: TipoNegocio | null | undefined): FidelidadConfig {
  const g = grupo(tipo);
  return {
    activo: true,
    nombre: "Tarjeta de cliente frecuente",
    metas: [{ sellos: g.total, premio: g.premio }],
    compraMinima: null,
  };
}
