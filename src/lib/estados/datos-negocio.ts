/**
 * Lo que el estado puede tomar prestado del negocio, en solo lectura.
 *
 * Es la parte pura: recibe lo que el servidor ya leyó (la ocupación de
 * Reservas y la carta) y decide qué se propone. Nada de aquí escribe ni
 * consulta la base, así que lo pueden usar la página y el navegador.
 *
 * Reservas aporta fechas y cupo, **nunca horas**: las horas de «Turnos» las
 * escribe siempre el dueño en el editor de franjas.
 */

import { estaAgotado, type EstadoDisponibilidad } from "@/lib/disponibilidad";
import type { EntregaConfig } from "@/lib/ficha/entrega";
import { DIAS_SEMANA, type Horario } from "@/lib/ficha/horario";
import { horaAmPmDeTexto } from "@/lib/hora-ampm";

/** El cupo diario del negocio y lo ya comprometido por fecha. */
export interface CupoReservas {
  /** `places.aforo_diario_personas`. */
  capacidad: number;
  /** «YYYY-MM-DD» → personas comprometidas. Una fecha sin entrada está libre. */
  ocupacion: Record<string, number>;
}

/** Fechas reservables hacia delante: las mismas 30 del formulario de reservas. */
const VENTANA_DIAS = 30;

/** Plazas libres ese día. Nunca negativo. */
export function quedanEnDia(cupo: CupoReservas, dia: string): number {
  return Math.max(0, cupo.capacidad - (cupo.ocupacion[dia] ?? 0));
}

/** «YYYY-MM-DD» + n días, contado en UTC para que no se corra la fecha. */
function sumarDias(iso: string, n: number): string {
  const [anio, mes, dia] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(anio, mes - 1, dia + n)).toISOString().slice(0, 10);
}

/**
 * El primer día desde `hoy` que todavía tiene cupo, o `null` si los 30 están
 * llenos. Es la propuesta del chip del día; el dueño puede cambiarla.
 */
export function proximoDiaConCupo(
  cupo: CupoReservas,
  hoy: string,
): string | null {
  for (let i = 0; i < VENTANA_DIAS; i++) {
    const dia = sumarDias(hoy, i);
    if (quedanEnDia(cupo, dia) > 0) return dia;
  }
  return null;
}

/** El póster «Hoy hay» tiene sitio para cuatro productos. */
const MAX_PRODUCTOS = 4;

/**
 * Los nombres que «Hoy hay» propone: visibles en la carta y no agotados ahora,
 * con los destacados primero. Pasa por `estaAgotado`, así que un agotado cuya
 * fecha de vuelta ya pasó cuenta como disponible, igual que en la carta.
 */
export function productosDisponibles(
  menu: readonly ProductoCatalogo[],
  ahora: number = Date.now(),
): string[] {
  return productosConCategoria(menu, ahora).map((p) => p.nombre);
}

type ProductoCatalogo = EstadoDisponibilidad & {
  name: string;
  oculto?: boolean;
  destacado?: boolean;
  category?: string;
};

/** Los mismos productos que `productosDisponibles`, con su categoría (v2). */
export function productosConCategoria(
  menu: readonly ProductoCatalogo[],
  ahora: number = Date.now(),
): { nombre: string; categoria: string | null }[] {
  return menu
    .filter((p) => !p.oculto && p.name.trim() && !estaAgotado(p, ahora))
    .sort((a, b) => Number(Boolean(b.destacado)) - Number(Boolean(a.destacado)))
    .slice(0, MAX_PRODUCTOS)
    .map((p) => ({ nombre: p.name.trim(), categoria: p.category?.trim() || null }));
}

/**
 * Las categorías que «Llegó mercancía» propone: las de los productos más
 * recientes del catálogo. La carta no guarda fechas por producto; los nuevos
 * se añaden al final, así que se lee de atrás hacia delante.
 */
export function categoriasRecientes(
  menu: readonly ProductoCatalogo[],
  cuantas = 3,
): string[] {
  const vistas: string[] = [];
  for (let i = menu.length - 1; i >= 0 && vistas.length < cuantas; i -= 1) {
    const p = menu[i]!;
    const categoria = p.category?.trim();
    if (p.oculto || !categoria) continue;
    if (!vistas.some((v) => v.toLowerCase() === categoria.toLowerCase())) vistas.push(categoria);
  }
  return vistas;
}

/**
 * «Cerrado»: la hora a la que vuelve a abrir, del horario de la ficha. Es la
 * primera franja del siguiente día abierto (mañana, si abre), en «9:00 am».
 * `null` si la ficha no tiene horario: la plantilla pone la suya.
 */
export function horaDeApertura(
  horario: Horario | null | undefined,
  hoy: string,
): string | null {
  if (!horario?.semana) return null;
  for (let d = 1; d <= 7; d += 1) {
    const fecha = sumarDias(hoy, d);
    const [y, m, dd] = fecha.split("-").map(Number);
    const dia = DIAS_SEMANA[new Date(Date.UTC(y!, m! - 1, dd!)).getUTCDay()]!;
    const excepcion = horario.excepciones?.find((e) => e.fecha === fecha);
    if (excepcion?.cerrado) continue;
    const abre = (excepcion?.franjas ?? horario.semana[dia] ?? [])[0]?.abre;
    const texto = abre ? horaAmPmDeTexto(abre).toLowerCase() : "";
    if (texto) return texto;
  }
  return null;
}

/**
 * «Domicilio»: la moneda del sello «ENVÍO 0 …». La del costo de entrega si la
 * tiene, si no la primera que acepta el negocio, y CUP por defecto.
 */
export function monedaDelNegocio(
  entrega: EntregaConfig | null | undefined,
  monedas: readonly string[] | null | undefined,
): string {
  const costo = entrega?.costo;
  const deEntrega = costo && "moneda" in costo ? costo.moneda : null;
  const moneda = (deEntrega || monedas?.[0] || "CUP").trim().toUpperCase();
  return /^[A-Z]{3,4}$/.test(moneda) ? moneda : "CUP";
}

/** Lo que la página resuelve para las plantillas v2. */
export interface DatosV2 {
  categoriasProductos: (string | null)[];
  categoriasRecientes: string[];
  moneda: string;
  horaApertura: string | null;
  /** Motivo de la pausa de cocina, si está cerrada con uno. */
  motivoCierre: string | null;
}
