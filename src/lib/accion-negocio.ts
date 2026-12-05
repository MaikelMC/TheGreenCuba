/**
 * Qué botón principal lleva la tarjeta de un negocio.
 *
 * Módulo puro: la misma regla la usan la etiqueta y el clic, y las pruebas.
 * Primero los turnos (cita), después pedir (carrito o WhatsApp), y si no hay
 * nada de eso, cómo llegar.
 */

export type AccionPrincipalNegocio = "pedir" | "pedir-cita" | "como-llegar";

export interface DatosAccionNegocio {
  pedidosHabilitado: boolean;
  domicilio: boolean;
  whatsapp: string | null;
  reservaHabilitada: boolean;
  tipoReserva: "mesa" | "apartado" | "cita" | null;
}

export function accionPrincipalNegocio(
  negocio: DatosAccionNegocio,
): AccionPrincipalNegocio {
  /* Los turnos mandan sobre el pedido: una barbería o un salón con citas
     reservables no debe abrir el carrito aunque tenga pedidos activos. */
  if (negocio.reservaHabilitada && negocio.tipoReserva === "cita") {
    return "pedir-cita";
  }
  if (
    negocio.pedidosHabilitado ||
    (negocio.domicilio && Boolean(negocio.whatsapp))
  ) {
    return "pedir";
  }
  return "como-llegar";
}

export function etiquetaAccionPrincipal(
  accion: AccionPrincipalNegocio,
): string {
  if (accion === "pedir") return "Pedir";
  if (accion === "pedir-cita") return "Pedir turno";
  return "Cómo llegar";
}
