/**
 * El pedido revisado contra la carta, en el servidor (fase C).
 *
 * El carrito vive en el navegador y lo que manda al guardar el pedido —nombre,
 * precio y cantidad de cada línea— no es de fiar: puede venir de una carta
 * vieja guardada en el móvil o de una petición hecha a mano. Aquí cada línea se
 * contrasta con el producto de la tabla y el precio que queda guardado es **el
 * del servidor**: el numérico del producto o, si hay una oferta viva, el de la
 * oferta.
 *
 * **Nada se rechaza.** El POST no bloquea el WhatsApp: el pedido ya le llegó al
 * dueño por ahí, y rechazarlo aquí solo serviría para que no quedara en su panel
 * (sin registro ni sello). Lo raro se guarda igual y se marca para revisar:
 *
 * - `no_existe`: la línea apunta a un producto que ya no está en la carta;
 * - `oculto`: el producto está oculto;
 * - `agotado`: el producto está agotado ahora (el cliente pudo cargar la carta
 *   antes de que se agotara);
 * - `precio_cambio`: el precio del mensaje no es el del servidor —en `price`
 *   se guarda el del servidor y en `precioCliente` el que vio el cliente—;
 * - `sin_precio`: el producto no tiene precio numérico y el total no se puede
 *   comprobar.
 *
 * Módulo puro: sin base de datos, para poder probarlo.
 */

import { estaAgotado } from "./disponibilidad";
import { ofertaDe, parsePrecio, precioConOferta } from "./ofertas";
import { precioDeLinea, type LineaPedido } from "./pedido";
import { esAgrego, type AgregoPedido } from "./agregos";
import { convertirPrecio } from "./productos";
import type { UserPlaceMenuItem, UserPlaceOferta } from "./places-store";

export type MotivoRevision =
  | "no_existe"
  | "oculto"
  | "agotado"
  | "precio_cambio"
  | "sin_precio"
  | "agrego_invalido";

/** Sin acentos y en minúsculas: «Café» y «cafe» son el mismo producto. */
function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

/**
 * El precio de un producto según el servidor, o `null` si no es una cifra.
 *
 * Con una oferta viva manda el precio rebajado; si la rebaja no se puede
 * calcular (un porcentaje sobre un rango, por ejemplo), el del producto.
 */
export function precioDelServidor(
  producto: UserPlaceMenuItem,
  ofertas: UserPlaceOferta[],
  ahora: number,
): number | null {
  const oferta = producto.id ? ofertaDe(ofertas, producto.id, ahora) : undefined;
  if (oferta) {
    const par = precioConOferta(producto.price, oferta);
    const rebajado = par ? parsePrecio(par.por) : null;
    if (rebajado !== null) return rebajado;
  }
  return convertirPrecio(producto.price, producto.currency, producto.tipoPrecio).precio;
}

/** Dos precios iguales a efectos del pedido: al céntimo. */
function mismoPrecio(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.005;
}

/** Una cifra como texto, sin ceros de más: «250», «3.5». */
function textoPrecio(valor: number): string {
  return String(Math.round(valor * 100) / 100);
}

/**
 * Los agregos de una línea contrastados con la carta.
 *
 * Cada uno tiene que existir, ser de verdad un agrego (categoría «Agregos»),
 * estar visible y disponible, ser de la moneda del producto y colgar de un
 * producto que los admita. Lo que no cuadra no se descarta —el cliente ya
 * pidió y el dueño decide—: se deja la línea como llegó y se marca
 * `agrego_invalido`. Lo que sí cuadra se guarda con el precio del servidor, y
 * si no coincide con el que vio el cliente se marca `precio_cambio`.
 */
function revisarAgregos(
  agregos: readonly AgregoPedido[],
  producto: UserPlaceMenuItem,
  porId: Map<string, UserPlaceMenuItem>,
  ofertas: UserPlaceOferta[],
  ahora: number,
  motivos: Set<MotivoRevision>,
): AgregoPedido[] {
  return agregos.map((agrego) => {
    const real = porId.get(agrego.id);
    const valido =
      real !== undefined &&
      producto.admiteAgregos === true &&
      !esAgrego(producto) &&
      esAgrego(real) &&
      !real.oculto &&
      !estaAgotado(real, ahora) &&
      real.currency === producto.currency;
    if (!valido) {
      motivos.add("agrego_invalido");
      return agrego;
    }
    const servidor = precioDelServidor(real, ofertas, ahora);
    if (servidor === null) {
      motivos.add("agrego_invalido");
      return { ...agrego, name: real.name };
    }
    const cliente = precioDeLinea(agrego.price);
    if (cliente === null || !mismoPrecio(cliente, servidor)) motivos.add("precio_cambio");
    return {
      id: agrego.id,
      name: real.name,
      price: textoPrecio(servidor),
      currency: real.currency,
    };
  });
}

/**
 * Las líneas con el precio del servidor y los motivos para revisar el pedido.
 *
 * Cada línea se busca por id y, si no aparece, por nombre (un carrito guardado
 * antes de la migración lleva los ids viejos). La cantidad no se toca.
 */
export function revisarPedido(
  lineas: readonly LineaPedido[],
  carta: readonly UserPlaceMenuItem[],
  ofertas: UserPlaceOferta[],
  ahora: number = Date.now(),
): { lineas: LineaPedido[]; motivos: MotivoRevision[] } {
  const porId = new Map(carta.filter((p) => p.id).map((p) => [p.id!, p]));
  const porNombre = new Map(carta.map((p) => [normalizar(p.name), p]));
  const motivos = new Set<MotivoRevision>();

  const revisadas = lineas.map((linea) => {
    const producto = porId.get(linea.id) ?? porNombre.get(normalizar(linea.name));
    if (!producto) {
      motivos.add("no_existe");
      return linea;
    }
    if (producto.oculto) motivos.add("oculto");
    if (estaAgotado(producto, ahora)) motivos.add("agotado");

    const agregos = linea.agregos?.length
      ? revisarAgregos(linea.agregos, producto, porId, ofertas, ahora, motivos)
      : undefined;
    const conAgregos = agregos ? { agregos } : {};

    const servidor = precioDelServidor(producto, ofertas, ahora);
    if (servidor === null) {
      motivos.add("sin_precio");
      return { ...linea, ...conAgregos, id: producto.id ?? linea.id, currency: producto.currency };
    }

    const cliente = precioDeLinea(linea.price);
    const cambio =
      cliente === null || !mismoPrecio(cliente, servidor) || linea.currency !== producto.currency;
    if (cambio) motivos.add("precio_cambio");
    return {
      ...linea,
      ...conAgregos,
      id: producto.id ?? linea.id,
      price: textoPrecio(servidor),
      currency: producto.currency,
      /* Lo que vio el cliente se guarda junto al precio del servidor: la
         dependienta decide qué cobrar con los dos delante. */
      ...(cambio
        ? {
            precioCliente: linea.price,
            ...(linea.currency !== producto.currency ? { monedaCliente: linea.currency } : {}),
          }
        : {}),
    };
  });

  return { lineas: revisadas, motivos: [...motivos] };
}
