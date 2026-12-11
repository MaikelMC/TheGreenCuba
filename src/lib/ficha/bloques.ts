/**
 * Los datos de cada bloque de la ficha, ya calculados.
 *
 * Una función por bloque: recibe lo que tiene el negocio y devuelve lo que se
 * pinta, o `null` si no hay nada que pintar. La regla «un bloque sin datos no
 * se pinta» vive aquí, en un sitio que se prueba, y no repartida en `if` por
 * los componentes.
 */

import { estaAgotado } from "@/lib/disponibilidad";
import { etiquetaAtributo, iconoAtributo } from "@/lib/ficha/atributos";
import type { Capacidades } from "@/lib/ficha/clasificacion";
import type { EntregaConfig } from "@/lib/ficha/entrega";
import { etiquetaPago } from "@/lib/ficha/pagos";
import type { PlaceMenu, PlacePhoto } from "@/lib/ficha/place-data";
import { formatMenuPrice } from "@/lib/utils";
import type { Arquetipo, DatosTipo, EspecialDelDia } from "@/lib/ficha/tipos";

/* ── Comunes ────────────────────────────────────────────────────────────── */

export interface DatoTira {
  icono: string;
  etiqueta: string;
  valor: string;
}

/** Lo que el negocio cobra por llevar, en palabras. */
export function textoEnvio(costo: EntregaConfig["costo"]): string {
  switch (costo.modo) {
    case "gratis":
      return "Gratis";
    case "fijo":
      return `${costo.monto} ${costo.moneda}`;
    case "gratis_desde":
      return `Gratis desde ${costo.desde} ${costo.moneda}`;
    default:
      return "A consultar";
  }
}

/**
 * La tira de tres datos. Solo los que existen; con menos de dos no se pinta:
 * un dato suelto en una tira de columnas parece un hueco.
 */
export function tiraClave(
  arquetipo: Arquetipo,
  d: {
    entrega: EntregaConfig | null;
    capacidades: Capacidades | null;
    datosTipo: DatosTipo | null;
  },
): DatoTira[] | null {
  const datos: DatoTira[] = [];
  const cap = d.capacidades;
  if (arquetipo === "pedir_comida" && d.entrega && cap?.aDomicilio) {
    const t = d.entrega.tiempo;
    datos.push({ icono: "Clock", etiqueta: "Llega en", valor: `${t.min}–${t.max} min` });
    datos.push({ icono: "Truck", etiqueta: "Envío", valor: textoEnvio(d.entrega.costo) });
    const min = d.entrega.pedidoMinimo;
    if (min) datos.push({ icono: "Wallet", etiqueta: "Pedido mínimo", valor: `${min.monto} ${min.moneda}` });
  }
  if (arquetipo === "cita" && cap) {
    if (cap.conCita) datos.push({ icono: "CalendarCheck", etiqueta: "Con cita", valor: "Sí" });
    if (cap.sinCita) datos.push({ icono: "CalendarClock", etiqueta: "Sin cita", valor: "Si hay hueco" });
    if (cap.vaADomicilio) datos.push({ icono: "House", etiqueta: "A domicilio", valor: "Sí" });
  }
  if (arquetipo === "presupuesto") {
    const t = d.datosTipo;
    if (t?.revision) datos.push({ icono: "Search", etiqueta: "Revisión", valor: t.revision });
    if (t?.garantiaDias) datos.push({ icono: "ShieldCheck", etiqueta: "Garantía", valor: `${t.garantiaDias} días` });
    if (cap?.vaADomicilio || t?.zona) {
      datos.push({ icono: "House", etiqueta: "A domicilio", valor: t?.zona || "Sí" });
    }
  }
  return datos.length >= 2 ? datos : null;
}

/** El especial de hoy, si está publicado y no ha caducado. `hoy` en «YYYY-MM-DD». */
export function especialDeHoy(
  especial: EspecialDelDia | null,
  hoy: string,
): EspecialDelDia | null {
  if (!especial?.titulo.trim()) return null;
  return especial.hasta >= hoy ? especial : null;
}

export function listaY(partes: readonly string[]): string {
  if (partes.length <= 1) return partes[0] ?? "";
  return `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}

/** Una foto grande y dos pequeñas, con el total para «Ver las N». */
export function mosaicoDe(
  fotos: readonly PlacePhoto[],
): { fotos: PlacePhoto[]; total: number } | null {
  const con = fotos.filter((f) => f.url);
  return con.length > 0 ? { fotos: con.slice(0, 3), total: con.length } : null;
}

/* ── Carta y productos ──────────────────────────────────────────────────── */

const disponibles = (menu: readonly PlaceMenu[], ahora: number) =>
  menu.filter((m) => !estaAgotado(m, ahora));

/** Los primeros productos con foto que hay hoy: los marcados como destacados primero. */
export function destacadosDe(
  menu: readonly PlaceMenu[],
  ahora: number,
  max = 6,
): PlaceMenu[] | null {
  const hay = disponibles(menu, ahora);
  const orden = [...hay.filter((m) => m.destacado), ...hay.filter((m) => !m.destacado)];
  const lista = orden.slice(0, max);
  return lista.length > 0 ? lista : null;
}

export interface GrupoCarta {
  categoria: string | null;
  items: PlaceMenu[];
}

/** La carta en texto, por categorías, en el orden del dueño. `max` corta el total. */
export function cartaPorCategorias(
  menu: readonly PlaceMenu[],
  max?: number,
): GrupoCarta[] | null {
  const lista = max ? menu.slice(0, max) : menu;
  if (lista.length === 0) return null;
  const grupos: GrupoCarta[] = [];
  for (const item of lista) {
    const cat = item.category?.trim() || null;
    const g = grupos.find((x) => x.categoria === cat);
    if (g) g.items.push(item);
    else grupos.push({ categoria: cat, items: [item] });
  }
  return grupos;
}

/** «desde 1,500 CUP», «a consultar» o el precio tal cual. */
export function precioOrientativo(item: PlaceMenu): string {
  if (item.tipoPrecio === "consultar" || !item.price.trim()) return "a consultar";
  const precio = formatMenuPrice(item.price, item.currency);
  return item.tipoPrecio === "desde" ? `desde ${precio}` : precio;
}

/* ── Datos del tipo ─────────────────────────────────────────────────────── */

/** Los equipos que se reparan, con su icono. */
export const EQUIPOS: Readonly<Record<string, { label: string; uno: string; icono: string }>> = {
  movil: { label: "Móviles", uno: "móvil", icono: "Smartphone" },
  laptop: { label: "Laptops", uno: "laptop", icono: "Laptop" },
  computadora: { label: "Computadoras", uno: "computadora", icono: "Monitor" },
  tablet: { label: "Tablets", uno: "tablet", icono: "Tablet" },
  televisor: { label: "Televisores", uno: "televisor", icono: "Tv" },
  lavadora: { label: "Lavadoras", uno: "lavadora", icono: "WashingMachine" },
  refrigerador: { label: "Refrigeradores", uno: "refrigerador", icono: "Refrigerator" },
  aire: { label: "Aires acondicionados", uno: "aire acondicionado", icono: "AirVent" },
  ventilador: { label: "Ventiladores", uno: "ventilador", icono: "Fan" },
  olla: { label: "Ollas y cocinas", uno: "olla", icono: "CookingPot" },
  moto: { label: "Motos", uno: "moto", icono: "Bike" },
  carro: { label: "Carros", uno: "carro", icono: "Car" },
};

export function queReparamos(datosTipo: DatosTipo | null): { clave: string; label: string; uno: string; icono: string }[] | null {
  const lista = (datosTipo?.equipos ?? [])
    .filter((e) => e in EQUIPOS)
    .map((clave) => ({ clave, ...EQUIPOS[clave]! }));
  return lista.length > 0 ? lista : null;
}

export function antesDespuesDe(datosTipo: DatosTipo | null) {
  const pares = (datosTipo?.antesDespues ?? []).filter((p) => p.antes && p.despues);
  return pares.length > 0 ? pares : null;
}

export function antesDeIr(
  datosTipo: DatosTipo | null,
  payments: readonly string[],
): DatoTira[] | null {
  const t = datosTipo;
  const datos: DatoTira[] = [];
  if (t?.entrada) datos.push({ icono: "Ticket", etiqueta: "Entrada", valor: t.entrada });
  if (t?.vestimenta) datos.push({ icono: "Shirt", etiqueta: "Vestimenta", valor: t.vestimenta });
  if (t?.edadMinima) datos.push({ icono: "IdCard", etiqueta: "Edad mínima", valor: `${t.edadMinima}+` });
  if (datos.length === 0) return null;
  if (payments.length > 0) {
    datos.push({ icono: "CreditCard", etiqueta: "Aceptan", valor: listaY(payments.map(etiquetaPago)) });
  }
  return datos;
}

/** Los atributos del local con su icono, solo los del catálogo. */
export function atributosDe(
  atributos: readonly string[],
  tienePlanta: boolean,
): { label: string; icono: string }[] | null {
  const lista = atributos
    .map((a) => ({ label: etiquetaAtributo(a), icono: iconoAtributo(a) }))
    .filter((a): a is { label: string; icono: string } => Boolean(a.label && a.icono));
  if (tienePlanta) lista.push({ label: "Tiene planta", icono: "Zap" });
  return lista.length > 0 ? lista : null;
}

export function comoComprarDe(d: {
  capacidades: Capacidades | null;
  entrega: EntregaConfig | null;
  apartar: boolean;
}): { icono: string; titulo: string; detalle: string }[] | null {
  const opciones: { icono: string; titulo: string; detalle: string }[] = [];
  if (d.capacidades?.recogerEnTienda) {
    opciones.push({
      icono: "Store",
      titulo: "Recoger en tienda",
      detalle: d.apartar ? "Apartas por WhatsApp y pasas a buscarlo" : "Pasas por la tienda y te lo llevas",
    });
  }
  if (d.capacidades?.aDomicilio && d.entrega) {
    opciones.push({
      icono: "Truck",
      titulo: "A domicilio",
      detalle: `Envío ${textoEnvio(d.entrega.costo).toLowerCase()}`,
    });
  }
  return opciones.length > 0 ? opciones : null;
}

/* ── Existencias ────────────────────────────────────────────────────────── */

/**
 * «Disponible», «Quedan N» o nada. Sin dato de existencias no hay etiqueta:
 * no se promete stock que nadie contó.
 */
export function etiquetaExistencias(
  item: PlaceMenu,
  umbral = 3,
): { texto: string; aviso: boolean } | null {
  if (item.stock == null) return null;
  if (item.stock <= 0) return null;
  return item.stock <= umbral
    ? { texto: `Quedan ${item.stock}`, aviso: true }
    : { texto: "Disponible", aviso: false };
}

/* ── Fase 4: novedades y cita ───────────────────────────────────────────── */

/**
 * «Novedades» de una tienda: 4 productos (o 2 si no hay más), 0 si hay menos.
 * No hay fecha de alta en la carta: van primero los marcados «Nuevo» y después
 * los del final de la lista, que es donde el dueño añade lo último que entra.
 */
export function novedadesDe<T extends { tag?: string }>(
  items: readonly T[],
): T[] {
  const nuevos = items.filter((i) => /nuevo/i.test(i.tag ?? ""));
  const resto = items.filter((i) => !nuevos.includes(i)).reverse();
  const lista = [...nuevos, ...resto];
  const n = lista.length >= 4 ? 4 : lista.length >= 2 ? 2 : 0;
  return lista.slice(0, n);
}

export const DIAS_CITA = ["Hoy", "Mañana", "Esta semana"] as const;
export const FRANJAS_CITA = ["Mañana", "Tarde", "Noche"] as const;

/** «Hoy por la tarde»; `undefined` mientras falte el día o la hora. */
export function cuandoCita(
  dia: string | null,
  franja: string | null,
): string | undefined {
  return dia && franja ? `${dia} por la ${franja.toLowerCase()}` : undefined;
}
