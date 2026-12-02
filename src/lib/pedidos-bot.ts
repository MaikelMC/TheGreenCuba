import { nombreConAgregos } from "@/lib/agregos";
import { ICONO } from "@/lib/estilo-bot";
import { totalDePedido, type LineaPedido } from "@/lib/pedido";

/**
 * Los textos del aviso de pedido nuevo por Telegram.
 *
 * Va aparte del envío —`pedidos-bot-server.ts`— para poder probarlo sin base de
 * datos ni Telegram, igual que los textos del asistente viven en `asistente.ts`.
 *
 * **Cinco líneas antes del primer botón**, como todas las pantallas del bot: el
 * pedido completo está a un toque en el panel, así que aquí caben la cabecera,
 * hasta tres renglones de líneas y el total.
 */

/** Lo que hace falta de un pedido para armar el aviso. */
export interface PedidoParaAviso {
  codigo: string;
  lineas: readonly LineaPedido[];
  modoEntrega: "recogida" | "domicilio" | null;
  zonaNombre: string | null;
}

/** Las líneas de más que se resumen en «y N más». */
const MAX_LINEAS_DETALLE = 3;

const NUMERO = new Intl.NumberFormat("en-US");

/** «Recogida en local», «Domicilio a Vista Alegre» o vacío si el negocio no
 * tenía zonas cuando entró el pedido. */
export function modoDePedido(pedido: PedidoParaAviso): string {
  if (pedido.modoEntrega === "recogida") return "Recogida en local";
  if (pedido.modoEntrega === "domicilio") {
    return pedido.zonaNombre ? `Domicilio a ${pedido.zonaNombre}` : "Domicilio";
  }
  return "";
}

/** «450 CUP», o vacío cuando el pedido mezcla monedas o alguna línea no tiene
 * cifra: un total a medias se lee como bueno. */
function totalDe(lineas: readonly LineaPedido[]): string {
  const total = totalDePedido(lineas);
  if (!total) return "";
  return `${NUMERO.format(total.total)} ${total.currency}`;
}

/** El aviso de un pedido: cabecera con código y entrega, líneas y total. */
export function textoAvisoPedido(pedido: PedidoParaAviso): string {
  const modo = modoDePedido(pedido);
  const cabecera = `${ICONO.pedido} Pedido nuevo #${pedido.codigo}${modo ? ` · ${modo}` : ""}`;

  const lineas = pedido.lineas.map(
    (linea) => `• ${nombreConAgregos(linea)} ×${linea.qty}`,
  );
  const detalle =
    lineas.length > MAX_LINEAS_DETALLE
      ? [
          ...lineas.slice(0, MAX_LINEAS_DETALLE - 1),
          `• y ${lineas.length - MAX_LINEAS_DETALLE + 1} más`,
        ]
      : lineas;

  const total = totalDe(pedido.lineas);
  return [cabecera, ...detalle, total ? `${ICONO.total} Total: ${total}` : ""]
    .filter(Boolean)
    .join("\n");
}

/**
 * El aviso de una ráfaga: una línea por pedido en vez de un mensaje por pedido.
 *
 * No lleva botones de aceptar por pedido —no cabrían—: se abre el panel y se
 * atienden desde la lista.
 */
export function textoAvisosAgrupados(
  pedidos: readonly PedidoParaAviso[],
): string {
  const cabecera = `${ICONO.pedido} ${pedidos.length} pedidos nuevos`;
  const filas = pedidos.map((pedido) => {
    const modo = modoDePedido(pedido);
    const total = totalDe(pedido.lineas);
    return `• #${pedido.codigo}${modo ? ` · ${modo}` : ""}${total ? ` · ${total}` : ""}`;
  });

  /* Cuatro filas y la cabecera son las cinco líneas. Si hay más, la última dice
     cuántos quedan. */
  const visibles =
    filas.length > 4
      ? [...filas.slice(0, 3), `y ${filas.length - 3} más`]
      : filas;

  return [cabecera, ...visibles].join("\n");
}

/** Lo que se le escribe al cliente por WhatsApp, ya con el negocio y el pedido
 * para que no tenga que explicar de qué va el mensaje. */
export function mensajeAlCliente(negocio: string, codigo: string): string {
  return `Hola, soy de ${negocio}. Te escribo por tu pedido #${codigo}.`;
}

/** El pedido dentro del panel, que es donde se atiende de verdad. */
export function urlPedidoEnPanel(
  base: string,
  placeId: string,
  pedidoId: string,
): string {
  const params = new URLSearchParams({
    negocio: placeId,
    seccion: "pedidos",
    pedido: pedidoId,
  });
  return `${base.replace(/\/$/, "")}/business?${params.toString()}`;
}

/** La lista de pedidos del panel, para el aviso agrupado. */
export function urlPedidosEnPanel(base: string, placeId: string): string {
  const params = new URLSearchParams({ negocio: placeId, seccion: "pedidos" });
  return `${base.replace(/\/$/, "")}/business?${params.toString()}`;
}
