import { FAMILIA_TEXTO, FAMILIA_TITULO } from "./lienzo";

/**
 * Las fuentes del póster, servidas desde una ruta estable.
 *
 * Se copian a `public/fonts/` a propósito: `next/font` las sirve desde
 * `/_next/static/media/` con un hash que cambia en cada build, y el service
 * worker no puede precachear una URL que aún no existe. Para que el PNG salga
 * idéntico sin conexión, la ruta tiene que ser fija y estar en la caché.
 *
 * `FontFace.load()` es obligatorio: `document.fonts.ready` resuelve aunque la
 * fuente del póster no se haya pedido, porque ningún nodo del DOM la usa. Sin
 * esta carga, el canvas dibujaría con la fuente de reserva y el PNG no sería el
 * mismo en la vista previa y en el archivo.
 */

export const RUTA_FUENTE_TITULO = "/fonts/space-grotesk.woff2";
export const RUTA_FUENTE_TEXTO = "/fonts/plus-jakarta-sans.woff2";

/** Una sola carga por pestaña. Si falla, se puede reintentar en la siguiente. */
let carga: Promise<void> | null = null;

export function cargarFuentesPoster(): Promise<void> {
  if (typeof document === "undefined" || typeof FontFace === "undefined") {
    return Promise.resolve();
  }
  if (carga) return carga;

  carga = Promise.all([
    new FontFace(FAMILIA_TITULO, `url(${RUTA_FUENTE_TITULO})`, {
      weight: "300 700",
      display: "block",
    }).load(),
    new FontFace(FAMILIA_TEXTO, `url(${RUTA_FUENTE_TEXTO})`, {
      weight: "200 800",
      display: "block",
    }).load(),
  ])
    .then((fuentes) => {
      for (const fuente of fuentes) document.fonts.add(fuente);
    })
    .catch(() => {
      /* Sin red o sin el archivo: se dibuja con la de reserva y se reintenta
         la próxima vez. No se deja la promesa rechazada en caché. */
      carga = null;
    });

  return carga;
}
