import { rateLimitKey } from "@/lib/rate-limit";

/**
 * La cuota de búsquedas con IA de quien no tiene cuenta.
 *
 * Se cuenta **por dispositivo** (una cookie anónima) y no por IP: en Cuba
 * muchos móviles salen a internet por la misma dirección (CGNAT de ETECSA), y
 * un límite por IP lo gastarían entre desconocidos. La IP solo pone un techo
 * de coste por si alguien borra la cookie para seguir.
 *
 * ponytail: contadores en memoria del proceso; un reinicio los pone a cero y
 * con varias instancias cada una cuenta aparte. Pasar a la base si el coste lo
 * pide.
 */
export const BUSQUEDAS_INVITADO_DIA = 2;
export const TECHO_IA_INVITADO_POR_IP_DIA = 30;
export const COOKIE_INVITADO = "lv_invitado";
export const DIA_MS = 24 * 60 * 60 * 1000;

/** Un id de dispositivo válido: el que generamos nosotros, sin nada más. */
export function idInvitadoValido(valor: string | undefined): valor is string {
  return typeof valor === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(valor);
}

/**
 * Gasta una búsqueda del invitado. `false` = ya usó las de hoy (o la IP llegó
 * a su techo) y tiene que registrarse para seguir.
 */
export function consumirBusquedaInvitado(dispositivo: string, ip: string): boolean {
  const porDispositivo = rateLimitKey(
    `ia-invitado:dispositivo:${dispositivo}`,
    BUSQUEDAS_INVITADO_DIA,
    DIA_MS,
  );
  if (!porDispositivo.ok) return false;
  return rateLimitKey(
    `ia-invitado:ip:${ip}`,
    TECHO_IA_INVITADO_POR_IP_DIA,
    DIA_MS,
  ).ok;
}
