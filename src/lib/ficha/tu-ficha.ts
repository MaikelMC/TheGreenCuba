/**
 * «Tu ficha»: lo que la plantilla del negocio necesita y todavía no tiene, en
 * el orden en que sale en la ficha. Puro: lo usa el panel con lo que el dueño
 * está escribiendo y lo prueban los tests.
 *
 * Complementa a `puntosFicha` (logo, descripción, horario, mapa y contacto, que
 * valen para todos) con lo propio de cada arquetipo. Cada punto apunta a la
 * `FormSection` del editor que lo resuelve.
 */

import type { PuntoFicha } from "@/lib/ficha/completitud";
import type { EntregaConfig } from "@/lib/ficha/entrega";
import type { Arquetipo, ComoAtiende, ComoComprar, DatosTipo } from "@/lib/ficha/tipos";

export interface DatosTuFicha {
  arquetipo: Arquetipo;
  fotosLocal: number;
  fotosTrabajos: number;
  datosTipo: DatosTipo | null;
  entrega: EntregaConfig | null;
  comoAtiende: ComoAtiende | null;
  comoComprar: ComoComprar | null;
  atributos: string[];
  tieneEspecial: boolean;
  /** Días que abre, para la vida nocturna. */
  tieneHorario: boolean;
}

/** `imprescindible`: sin esto la plantilla queda coja; hoy solo se avisa. */
export type PuntoTipo = PuntoFicha & { imprescindible?: boolean };

const p = (
  ok: boolean,
  seccion: string,
  nombre: string,
  falta: string,
  imprescindible = false,
): PuntoTipo => ({ ok, seccion, nombre, falta, ...(imprescindible && { imprescindible }) });

export function puntosTipo(d: DatosTuFicha): PuntoTipo[] {
  const t = d.datosTipo;
  switch (d.arquetipo) {
    case "pedir_comida":
      return [
        p(Boolean(d.entrega?.tiempo), "tipo", "Tiempo de entrega", "Falta el tiempo de entrega"),
        p(Boolean(d.entrega?.costo), "tipo", "Envío", "Falta el costo de envío"),
        p(Boolean(d.entrega?.pedidoMinimo), "tipo", "Pedido mínimo", "Falta el pedido mínimo"),
      ];
    case "comer_local":
      return [
        p(d.fotosLocal > 0, "fotos", "Fotos del lugar", "Faltan fotos del lugar", true),
        p(d.atributos.length > 0, "tipo", "Atributos", "Faltan los atributos del local"),
        p(d.tieneEspecial, "tipo", "Especial de hoy", "Falta el especial de hoy"),
      ];
    case "comprar":
      return [
        p(d.comoComprar !== null || Boolean(d.entrega?.domicilio || d.entrega?.recogida), "tipo", "Cómo comprar", "Falta decir cómo se compra"),
      ];
    case "cita":
      return [
        p(d.comoAtiende !== null, "tipo", "Cómo atiendes", "Falta decir si atiendes con cita"),
        p(d.fotosTrabajos > 0, "fotos", "Trabajos realizados", "Faltan fotos de trabajos realizados", true),
      ];
    case "presupuesto":
      return [
        p((t?.equipos?.length ?? 0) > 0, "tipo", "Qué reparas", "Falta qué reparas"),
        p(Boolean(t?.revision), "tipo", "Revisión", "Falta el precio de la revisión"),
        p(t?.garantiaDias !== undefined, "tipo", "Garantía", "Falta la garantía"),
        p(Boolean(t?.zona), "tipo", "Zona", "Falta la zona"),
        p(d.fotosTrabajos > 0 || (t?.antesDespues?.length ?? 0) > 0, "fotos", "Trabajos", "Faltan trabajos realizados", true),
      ];
    case "plan":
      return [
        p(d.fotosLocal > 0, "fotos", "Fotos del ambiente", "Faltan fotos del ambiente", true),
        p(Boolean(t?.entrada), "tipo", "Entrada", "Falta la entrada"),
        p(Boolean(t?.vestimenta), "tipo", "Vestimenta", "Falta la vestimenta"),
        p(t?.edadMinima !== undefined, "tipo", "Edad mínima", "Falta la edad mínima"),
        p(d.tieneHorario, "horario", "Días que abre", "Faltan los días que abres"),
      ];
    case "basica":
      return [];
  }
}

/** «Te falta: fotos del lugar, especial de hoy». `null` si no falta nada. */
export function teFalta(puntos: readonly PuntoFicha[]): string | null {
  const faltan = puntos.filter((x) => !x.ok).map((x) => x.nombre.toLowerCase());
  return faltan.length > 0 ? `Te falta: ${faltan.join(", ")}` : null;
}
