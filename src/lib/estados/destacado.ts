/**
 * El producto destacado: qué producto, con qué textos y con qué precio.
 *
 * Módulo **puro**, igual que el menú: recibe el producto ya resuelto por el
 * endpoint (con su disponibilidad decidida en el servidor) y devuelve lo que el
 * canvas pinta. Aquí no se inventa ningún precio ni se decide si algo está
 * agotado; solo se compone el texto y se parte el título.
 */

import { TEXTOS_FASE2 } from "@/config/estados-fase2";

import { precioDeFila, type PrecioMenu, type ProductoMenu } from "./menu";

/** Lo que cabe en la línea pequeña de arriba. */
export const LARGO_MAX_LINEA_DESTACADO = 28;
/** Lo que cabe en la descripción de debajo del título. */
export const LARGO_MAX_DESCRIPCION_DESTACADO = 60;
/** A partir de aquí el nombre se parte en dos líneas. */
export const LARGO_PARA_DOS_LINEAS = 14;

export interface Destacado {
  producto: ProductoMenu;
  /** «EL FAVORITO DE LA CASA». */
  lineaSuperior: string;
  /** El nombre partido en una o dos líneas, por palabras. */
  lineas: readonly string[];
  /** «Ración de 2 · queso blanco»; `null` si el producto no tiene descripción. */
  descripcion: string | null;
  precio: PrecioMenu;
  /** «Disponible hoy». */
  disponible: string;
}

export type ResultadoDestacado =
  | { ok: true; destacado: Destacado }
  | { ok: false; error: string };

/**
 * Parte el nombre en dos líneas equilibradas por palabras.
 *
 * Con nombres de dos palabras devuelve una por línea; con uno solo, una. Si no
 * cabe ni en dos, el canvas reduce el tamaño y, en último caso, recorta.
 */
export function partirTitulo(
  nombre: string,
  maxDosLineas = LARGO_PARA_DOS_LINEAS,
): string[] {
  const limpio = nombre.trim().replace(/\s+/g, " ");
  if (!limpio) return [];
  const palabras = limpio.split(" ");
  if (limpio.length <= maxDosLineas || palabras.length < 2) return [limpio];

  let mejor: [string, string] = [limpio, ""];
  let diferencia = Infinity;
  for (let i = 1; i < palabras.length; i += 1) {
    const a = palabras.slice(0, i).join(" ");
    const b = palabras.slice(i).join(" ");
    const d = Math.abs(a.length - b.length);
    if (d < diferencia) {
      diferencia = d;
      mejor = [a, b];
    }
  }
  return [mejor[0], mejor[1]];
}

/** Recorta un texto a `max` caracteres sin cortar una palabra por la mitad. */
export function recortarTexto(texto: string, max: number): string {
  const limpio = texto.trim().replace(/\s+/g, " ");
  if (limpio.length <= max) return limpio;
  const corte = limpio.slice(0, max - 1);
  const espacio = corte.lastIndexOf(" ");
  return `${(espacio > max * 0.6 ? corte.slice(0, espacio) : corte).trimEnd()}…`;
}

/**
 * Los dos trozos del precio para la pastilla: la cifra grande y la moneda
 * pequeña. La moneda va siempre en la pastilla —«3 800 CUP», «4.00 USD»—,
 * aunque el principal ya la traiga; en ese caso se separa para no repetirla.
 */
export function partesPrecio(precio: PrecioMenu): {
  cifra: string;
  unidad: string;
} {
  const sufijo = ` ${precio.moneda}`;
  if (precio.principal.endsWith(sufijo)) {
    return {
      cifra: precio.principal.slice(0, -sufijo.length).trim(),
      unidad: precio.moneda,
    };
  }
  return { cifra: precio.principal, unidad: precio.moneda };
}

/**
 * Construye el destacado. El producto tiene que venir del catálogo y estar
 * disponible: el mismo «no» que da el servidor al pintar el menú.
 */
export function construirDestacado(
  producto: ProductoMenu | null | undefined,
  opciones: { tasa?: number | null; lineaSuperior?: string } = {},
): ResultadoDestacado {
  if (!producto) {
    return { ok: false, error: "Elige un producto de tu catálogo." };
  }
  if (!producto.disponible) {
    return {
      ok: false,
      error: "Ese producto está agotado hoy. Elige uno disponible.",
    };
  }
  const nombre = producto.nombre.trim();
  if (!nombre) {
    return { ok: false, error: "Ese producto no tiene nombre en tu carta." };
  }

  const linea = recortarTexto(
    opciones.lineaSuperior?.trim() || TEXTOS_FASE2.destacadoLinea,
    LARGO_MAX_LINEA_DESTACADO,
  );

  const descripcion = recortarTexto(
    producto.descripcion || producto.variante || "",
    LARGO_MAX_DESCRIPCION_DESTACADO,
  );

  return {
    ok: true,
    destacado: {
      producto,
      lineaSuperior: linea.toUpperCase(),
      lineas: partirTitulo(nombre),
      descripcion: descripcion || null,
      precio: precioDeFila(producto, opciones.tasa ?? null),
      disponible: TEXTOS_FASE2.destacadoDisponible,
    },
  };
}
