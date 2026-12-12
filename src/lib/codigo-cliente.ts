/**
 * El código corto del cliente: lo que enseña en el local para que le pongan
 * el sello o le entreguen el premio.
 *
 * Se guarda solo la parte numérica (`clientes_frecuentes.codigo`, única por
 * negocio); las dos letras salen del nombre del negocio al pintarlo:
 * «PQ · 4838». El QR lleva lo mismo, «PQ4838», y nada más: ni teléfono ni
 * token. Fuera del panel del negocio el código no abre nada, porque solo se
 * resuelve con sesión y permiso de ese negocio.
 */

export const LARGO_CODIGO = 4;

/**
 * Cuatro cifras al azar, con el generador criptográfico. Se reintenta en el
 * servidor si choca con otro cliente del mismo negocio.
 */
export function generarCodigo(
  azar: (destino: Uint32Array) => Uint32Array = (d) => crypto.getRandomValues(d),
): string {
  const [n] = azar(new Uint32Array(1));
  return String(n! % 10 ** LARGO_CODIGO).padStart(LARGO_CODIGO, "0");
}

/** Las dos primeras letras o cifras del nombre, sin tildes: «PQTT? Pizzería» → «PQ». */
export function prefijoNegocio(nombre: string): string {
  const letras = nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase();
  return (letras.slice(0, 2) || "LV").padEnd(2, "X");
}

/** «PQ · 4838», como se enseña en la tarjeta. */
export function formatearCodigo(nombreNegocio: string, codigo: string): string {
  return `${prefijoNegocio(nombreNegocio)} · ${codigo}`;
}

/** «PQ4838»: lo que va dentro del QR. */
export function contenidoQr(nombreNegocio: string, codigo: string): string {
  return `${prefijoNegocio(nombreNegocio)}${codigo}`;
}

/**
 * Lee lo que escribe o escanea el negocio: «PQ · 4838», «pq4838», «4838» o el
 * contenido del QR. Devuelve las cuatro cifras, o `null` si no hay un código.
 */
export function leerCodigo(entrada: string): string | null {
  const m = /^(?:[a-z0-9]{2})?\s*[·.\-]?\s*(\d{4})$/i.exec(entrada.trim());
  return m ? m[1]! : null;
}
