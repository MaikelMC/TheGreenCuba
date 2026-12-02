/**
 * El CUP de un precio en dólares: **una sola regla de redondeo para todo el
 * sitio**, a pesos enteros.
 *
 * Antes cada sitio redondeaba a su manera —el editor de planes a la decena, las
 * facturas, los ingresos y los afiliados a pesos—, y el mismo precio salía con
 * dos cifras según la pantalla. Puro y sin dependencias: lo leen el navegador y
 * el servidor.
 */

/** `3,5 USD` a `1165` CUP/USD → `4078` CUP. */
export function cupDeUsd(usd: number, tasa: number): number {
  return Math.round(usd * tasa);
}

/** Lo mismo desde centavos de dólar, que es como se guardan los pagos. */
export function cupDeCentavos(centavos: number, tasa: number): number {
  return Math.round((centavos / 100) * tasa);
}
