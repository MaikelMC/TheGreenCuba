/**
 * Agregos: extras que se le añaden a un producto y suben su precio (el jamón
 * del taco de queso).
 *
 * Un agrego **no es un tipo de dato nuevo**: es un producto más de la carta
 * cuya categoría se llama «Agrego» o «Agregos». Así el dueño sigue creándolos
 * igual que cualquier otro producto, desde el panel o desde el asistente. Lo
 * que sí es nuevo es la casilla `admiteAgregos` del producto principal, que
 * dice a cuáles se les pueden ofrecer: un refresco no lleva agrego de queso.
 *
 * Módulo puro, sin base de datos ni React: lo comparten la carta, el servidor
 * del pedido y el asistente.
 */

import { estaAgotado } from "./disponibilidad";
import { convertirPrecio } from "./productos";

/** Lo mínimo de un producto para saber si es un agrego o si los admite. */
export interface ProductoAgregable {
  id?: string;
  name: string;
  price: string;
  currency: string;
  category?: string;
  tipoPrecio?: "fijo" | "desde" | "consultar";
  admiteAgregos?: boolean;
  oculto?: boolean;
  disponibilidad?: "disponible" | "agotado";
  agotadoHasta?: number | null;
  image?: string;
}

/** Un agrego tal como viaja en una línea del pedido. */
export interface AgregoPedido {
  id: string;
  name: string;
  /** Texto del precio, como en `LineaPedido.price`. */
  price: string;
  currency: string;
}

/** Cuántos agregos distintos admite una sola línea. */
export const MAX_AGREGOS_POR_LINEA = 10;

const sinAcentos = (texto: string): string =>
  texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** ¿Es un agrego? Su categoría es «Agrego» o «Agregos», sin mirar acentos ni mayúsculas. */
export function esAgrego(producto: Pick<ProductoAgregable, "category">): boolean {
  const categoria = sinAcentos(producto.category ?? "");
  return categoria === "agrego" || categoria === "agregos";
}

/** Los agregos que se pueden elegir ahora: con precio, visibles y no agotados. */
export function agregosDisponibles<T extends ProductoAgregable>(
  carta: readonly T[],
  ahora: number = Date.now(),
): T[] {
  return carta.filter(
    (producto) =>
      Boolean(producto.id) &&
      esAgrego(producto) &&
      !producto.oculto &&
      !estaAgotado(producto, ahora) &&
      precioNumerico(producto) !== null,
  );
}

/** ¿Algún producto de la carta admite agregos y hay agregos que ofrecerle? */
export function cartaConAgregos(carta: readonly ProductoAgregable[]): boolean {
  return (
    carta.some((producto) => producto.admiteAgregos && !esAgrego(producto)) &&
    agregosDisponibles(carta).length > 0
  );
}

/**
 * La cifra de un precio, o `null` si no es una cifra clara («Desde 8», «A
 * convenir»). Un agrego sin cifra no se puede sumar al total: no se ofrece.
 */
export function precioNumerico(
  producto: Pick<ProductoAgregable, "price" | "currency" | "tipoPrecio">,
): number | null {
  if (producto.tipoPrecio === "consultar" || producto.tipoPrecio === "desde") return null;
  return convertirPrecio(producto.price, producto.currency, producto.tipoPrecio).precio;
}

/**
 * Los agregos que se le ofrecen a un producto: los disponibles de su misma
 * moneda (no se mezcla CUP con USD en una línea). Vacío si el producto no los
 * admite o es, él mismo, un agrego.
 */
export function agregosDe<T extends ProductoAgregable>(
  producto: ProductoAgregable,
  carta: readonly T[],
  ahora: number = Date.now(),
): T[] {
  if (!producto.admiteAgregos || esAgrego(producto)) return [];
  return agregosDisponibles(carta, ahora).filter(
    (agrego) => agrego.currency === producto.currency,
  );
}

/**
 * La clave de una línea del carrito: el producto más los agregos elegidos, sin
 * importar el orden. «Taco» y «Taco + jamón» son líneas distintas; dos tacos
 * con el mismo jamón se juntan en una con cantidad 2. Sin agregos es el `id`,
 * como siempre.
 */
export function claveDeLinea(id: string, agregos?: readonly { id: string }[]): string {
  if (!agregos || agregos.length === 0) return id;
  return `${id}+${agregos.map((a) => a.id).sort().join("+")}`;
}

/**
 * Los agregos listos para el carrito: id, nombre y precio de los que se pueden
 * elegir hoy. Es lo que se le pasa a `PedidoProvider`.
 */
export function opcionesDeAgregos(carta: readonly ProductoAgregable[]): OpcionAgrego[] {
  return agregosDisponibles(carta).map((agrego) => ({
    id: agrego.id!,
    name: agrego.name,
    price: agrego.price,
    currency: agrego.currency,
    ...(agrego.image ? { image: agrego.image } : {}),
  }));
}

/** Un agrego tal como se ofrece en el modal: con su foto, si la tiene. */
export interface OpcionAgrego extends AgregoPedido {
  image?: string;
}

/** Lo que viaja al pedido de un agrego: sin la foto, que solo es para elegir. */
export function agregoDePedido({ id, name, price, currency }: AgregoPedido): AgregoPedido {
  return { id, name, price, currency };
}

/**
 * La carta tal como se enseña: con agregos de por medio, los agregos no salen
 * como productos sueltos. Se eligen dentro del modal del producto al que van;
 * pedir un «jamón» solo era justo el problema que esto resuelve. Sin ningún
 * producto marcado, la carta se enseña entera como siempre.
 */
export function sinAgregosSueltos<T extends ProductoAgregable>(carta: readonly T[]): T[] {
  return cartaConAgregos(carta) ? carta.filter((p) => !esAgrego(p)) : [...carta];
}

/** «Taco de queso (+ Jamón, Queso extra)»: el nombre de una línea con sus agregos, para avisos de una línea. */
export function nombreConAgregos(linea: { name: string; agregos?: readonly { name: string }[] }): string {
  return linea.agregos && linea.agregos.length > 0
    ? `${linea.name} (+ ${linea.agregos.map((a) => a.name).join(", ")})`
    : linea.name;
}
