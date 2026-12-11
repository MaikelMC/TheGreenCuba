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
/** Inter, solo para las plantillas v2: la v1 no la descarga. */
export const RUTA_FUENTE_INTER = "/fonts/inter.woff2";
export const FAMILIA_INTER = "LV Poster Inter";
/** La tipografía de títulos de la fase 2 (referencias del menú). */
export const RUTA_FUENTE_FRAUNCES = "/fonts/fraunces.woff2";
export const FAMILIA_FRAUNCES = "LV Poster Fraunces";

export type TipografiaPoster = "fraunces" | "inter" | "serif";

/** La familia real de cada opción; «serif» cae a Fraunces, que es la única con remates. */
export function familiaTitulo(tipografia: TipografiaPoster): string {
  return tipografia === "inter" ? FAMILIA_INTER : FAMILIA_FRAUNCES;
}

/** Una sola carga por pestaña. Si falla, se puede reintentar en la siguiente. */
let carga: Promise<void> | null = null;
let cargaInter: Promise<void> | null = null;
let cargaFraunces: Promise<void> | null = null;

export function cargarFuentesPoster(v2 = false): Promise<void> {
  if (typeof document === "undefined" || typeof FontFace === "undefined") {
    return Promise.resolve();
  }
  /* La v2 pinta sus seis plantillas con Inter; la frase libre sigue siendo
     la de la v1 y necesita las de siempre. */
  if (v2) return Promise.all([cargarBase(), cargarInter()]).then(() => {});
  return cargarBase();
}

/**
 * Las fuentes del menú: Inter para el cuerpo y Fraunces para los títulos. Se
 * piden juntas antes de dibujar; si Fraunces falla, los títulos caen a Inter y
 * el PNG sigue saliendo.
 */
export function cargarFuentesMenu(): Promise<void> {
  if (typeof document === "undefined" || typeof FontFace === "undefined") {
    return Promise.resolve();
  }
  return Promise.all([cargarBase(), cargarInter(), cargarFraunces()]).then(
    () => {},
  );
}

function cargarFraunces(): Promise<void> {
  if (cargaFraunces) return cargaFraunces;
  cargaFraunces = new FontFace(
    FAMILIA_FRAUNCES,
    `url(${RUTA_FUENTE_FRAUNCES})`,
    { weight: "700 900", display: "block" },
  )
    .load()
    .then((f) => {
      document.fonts.add(f);
    })
    .catch(() => {
      cargaFraunces = null;
    });
  return cargaFraunces;
}

/**
 * Inter va aparte para que quien no tiene la v2 no pague sus 48 KB. Se pide a
 * `/fonts/`, que el service worker guarda en caché la primera vez: después el
 * PNG sale igual sin red.
 */
function cargarInter(): Promise<void> {
  if (cargaInter) return cargaInter;
  cargaInter = new FontFace(FAMILIA_INTER, `url(${RUTA_FUENTE_INTER})`, {
    weight: "400 900",
    display: "block",
  })
    .load()
    .then((f) => {
      document.fonts.add(f);
    })
    .catch(() => {
      cargaInter = null;
    });
  return cargaInter;
}

function cargarBase(): Promise<void> {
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
