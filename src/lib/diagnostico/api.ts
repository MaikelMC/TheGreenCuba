/**
 * Qué respuestas fallidas de la API se registran como incidente.
 *
 * No todo 4xx es un fallo del producto: un 404 de una ficha borrada o un 403 de
 * una ruta de administración son respuestas esperadas y llenarían la bandeja de
 * ruido. Se guardan los 5xx (algo se rompió), los 429 (el usuario se quedó sin
 * servicio) y los 4xx de `/api/auth/*`, que es donde caen los fallos de acceso y
 * registro.
 *
 * Es lógica pura para poder probarla sin navegador.
 */

export interface FalloApi {
  /** El mensaje que se guarda y con el que se agrupa. */
  mensaje: string;
  endpoint: string;
  metodo: string;
  estado: number;
}

/**
 * La ruta con los identificadores cambiados por `[id]`.
 *
 * Sin esto, un fallo en `/api/places/<uuid>` crearía un grupo por negocio y la
 * pantalla de diagnóstico se llenaría de entradas que son el mismo fallo.
 */
export function rutaAgrupada(pathname: string): string {
  return pathname
    .replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,}(?=\/|$)/gi, "/[id]")
    .replace(/\/\d+(?=\/|$)/g, "/[id]");
}

export function falloApi(
  endpoint: string,
  metodo: string,
  estado: number,
): FalloApi | null {
  if (!endpoint.startsWith("/api/")) return null;
  /* Reportar el propio reporte sería un bucle. */
  if (endpoint === "/api/diagnostico") return null;

  const esFallo =
    estado >= 500 ||
    estado === 429 ||
    (estado >= 400 && endpoint.startsWith("/api/auth/"));
  if (!esFallo) return null;

  const metodoFinal = metodo.toUpperCase();
  const ruta = rutaAgrupada(endpoint);
  return {
    mensaje: `API ${estado} ${metodoFinal} ${ruta}`,
    endpoint: ruta,
    metodo: metodoFinal,
    estado,
  };
}
