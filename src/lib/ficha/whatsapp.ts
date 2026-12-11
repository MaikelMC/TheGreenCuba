/**
 * Los mensajes que la ficha manda por WhatsApp, y por dónde se mandan.
 *
 * Puros y sin React: los usa la ficha en el navegador y los prueban los tests.
 * Todos llevan el nombre del negocio, lo elegido y el enlace a la ficha, para
 * que el dueño sepa de dónde viene el cliente.
 *
 * El pedido con carrito no pasa por aquí: lo arma `mensajePedido`
 * (`src/lib/pedido.ts`), que además pregunta entrega, dirección y hora.
 */

import { whatsappHref } from "@/lib/contact-links";

/** Por dónde se contacta al negocio. `null` = no hay canal y no se pinta. */
export type Canal =
  | { tipo: "whatsapp"; numero: string }
  | { tipo: "telefono"; numero: string }
  | null;

/**
 * El WhatsApp si lo tiene (vale el número o el enlace `wa.me` ya armado); si
 * no, el teléfono. Sin ninguno de los dos, `null`.
 */
export function canalDe(datos: {
  whatsapp?: string | null;
  telefono?: string | null;
}): Canal {
  const wa = whatsappHref(datos.whatsapp ?? "").replace("https://wa.me/", "");
  if (wa) return { tipo: "whatsapp", numero: wa };
  const tel = (datos.telefono ?? "").replace(/[^\d+]/g, "");
  if (tel) return { tipo: "telefono", numero: tel };
  return null;
}

/** El enlace que abre el canal: WhatsApp con el texto escrito, o la llamada. */
export function hrefCanal(canal: Canal, texto?: string): string {
  if (!canal) return "";
  if (canal.tipo === "telefono") return `tel:${canal.numero}`;
  const base = `https://wa.me/${canal.numero}`;
  return texto ? `${base}?text=${encodeURIComponent(texto)}` : base;
}

/** «Enviar por WhatsApp» o «Llamar», según el canal. */
export function textoEnviar(canal: Canal): string {
  return canal?.tipo === "telefono" ? "Llamar" : "Enviar por WhatsApp";
}

function firma(url: string): string {
  return `Lo vi en La Verde: ${url}`;
}

export function mensajeConsulta(negocio: string, url: string): string {
  return `Hola, ${negocio}. Tengo una pregunta. ${firma(url)}`;
}

export function mensajeReservaMesa(d: {
  negocio: string;
  personas: number;
  dia: string;
  hora: string;
  url: string;
}): string {
  return `Hola, ${d.negocio}. Quiero reservar mesa para ${d.personas}, ${d.dia.toLowerCase()}, ${d.hora.toLowerCase()}. ${firma(d.url)}`;
}

export function mensajeApartar(d: {
  negocio: string;
  productos: readonly string[];
  url: string;
}): string {
  return `Hola, ${d.negocio}. ¿Me apartan esto?: ${d.productos.join(", ")}. ${firma(d.url)}`;
}

export function mensajeCita(d: {
  negocio: string;
  servicios: readonly { nombre: string; duracionMin?: number | null }[];
  dia: string;
  franja: string;
  url: string;
}): string {
  const nombres = d.servicios.map((s) => s.nombre).join(" + ");
  const minutos = d.servicios.reduce((t, s) => t + (s.duracionMin ?? 0), 0);
  const duracion = minutos > 0 ? ` (${minutos} min)` : "";
  return `Hola, ${d.negocio}. Quiero cita para ${nombres}${duracion}, ${d.dia.toLowerCase()} por la ${d.franja.toLowerCase()}. ${firma(d.url)}`;
}

export function mensajePresupuesto(d: {
  negocio: string;
  equipo: string | null;
  problema: string;
  url: string;
}): string {
  const equipo = d.equipo && d.equipo.trim().toLowerCase() !== "otro" ? d.equipo : null;
  const para = equipo ? ` para ${articulo(equipo)}` : "";
  const problema = d.problema.trim();
  return `Hola, ${d.negocio}. Necesito presupuesto${para}${problema ? `: ${problema}` : ""}. ${firma(d.url)}`;
}

/** «un móvil», «una lavadora»: el equipo en minúsculas con su artículo. */
function articulo(equipo: string): string {
  const e = equipo.trim().toLowerCase();
  return /a$|^(laptop|tablet|moto)$/.test(e) ? `una ${e}` : `un ${e}`;
}
