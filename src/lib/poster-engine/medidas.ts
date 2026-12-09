import { POSTER_ALTO, POSTER_ANCHO } from "./tipos";

/**
 * La rejilla del póster, en píxeles del PNG final.
 *
 * El mockup está a 360 × 640 y todo esto es ×3. Se escribe una sola vez para
 * que las siete plantillas compartan márgenes y ninguna se salga: el error
 * clásico de un póster es que una coma de más empuje el texto fuera del borde.
 */
export const MEDIDAS = {
  ancho: POSTER_ANCHO,
  alto: POSTER_ALTO,
  /** Margen por los lados y arriba. */
  margen: 84,
  /** Margen inferior, un poco menor: el pie va pegado abajo. */
  margenInferior: 72,

  cabecera: {
    /** Lado del cuadrado del logo. */
    logo: 108,
    radioLogo: 33,
    /** Separación entre el logo y el nombre. */
    separacion: 36,
    nombre: 45,
    /** Tamaño mínimo al que se puede reducir un nombre largo. */
    nombreMin: 28,
  },

  contenido: {
    x: 84,
    y: 240,
    ancho: POSTER_ANCHO - 168,
    /** Hasta dónde puede llegar una plantilla sin pisar el pie. */
    alto: 1240,
  },

  pie: {
    /** Baseline de «Búscanos en». */
    tituloY: 1616,
    titulo: 36,
    /** Baseline de «La Verde». */
    marcaY: 1678,
    marca: 51,
    /** Cuadrado blanco del QR. */
    qr: 168,
    radioQr: 30,
    /** Separación entre el QR y el borde derecho. */
    qrMargen: 84,
    qrY: 1620,
  },

  marcaAgua: {
    y: 1560,
    tam: 21,
  },
} as const;

/** Centro horizontal del lienzo. */
export const CENTRO_X = POSTER_ANCHO / 2;
