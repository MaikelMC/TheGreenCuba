import sharp, { type Metadata } from "sharp";

/**
 * Las reglas de la biblioteca de stickers.
 *
 * Un sticker sirve para dibujarlo encima de un fondo de color, así que **tiene
 * que tener transparencia de verdad**: un PNG con canal alfa pero todos los
 * píxeles opacos se ve igual que un recorte con marco blanco, y el dueño no
 * entiende por qué. Aquí se comprueba el canal y los píxeles.
 *
 * Módulo de servidor: usa `sharp`, que no existe en el navegador. La validación
 * se hizo aparte del guardado para poder probarla con imágenes de verdad.
 */

/** Tope del archivo original. */
export const STICKER_MAX_BYTES = 3 * 1024 * 1024;
/** Lado mayor mínimo que debe traer el original. */
export const STICKER_MIN_SIDE = 1024;
/** Lado mayor de la versión que se guarda y se dibuja. */
export const STICKER_MAX_SIDE = 1024;
/** Lado mayor de la miniatura del selector. */
export const STICKER_THUMB_SIDE = 256;
/** Un píxel con alfa por debajo de esto cuenta como transparente. */
const ALFA_TRANSPARENTE = 250;

export type ResultadoValidacionSticker =
  | {
      ok: true;
      formato: "png" | "webp";
      ancho: number;
      alto: number;
    }
  | { ok: false; error: string };

/**
 * Comprueba que el archivo es un PNG/WebP con transparencia real y el tamaño
 * mínimo. No escribe nada: devuelve el error en texto para contestar un 400.
 */
export async function validarSticker(
  bytes: Uint8Array,
): Promise<ResultadoValidacionSticker> {
  if (bytes.length === 0) {
    return { ok: false, error: "El archivo está vacío." };
  }
  if (bytes.length > STICKER_MAX_BYTES) {
    return { ok: false, error: "El sticker pesa más de 3 MB." };
  }

  let meta: Metadata;
  try {
    meta = await sharp(bytes).metadata();
  } catch {
    return { ok: false, error: "El archivo no es una imagen que se pueda leer." };
  }

  if (meta.format !== "png" && meta.format !== "webp") {
    return {
      ok: false,
      error: "Solo se aceptan PNG o WebP. El JPEG no guarda transparencia.",
    };
  }
  if (!meta.hasAlpha) {
    return {
      ok: false,
      error: "El sticker no tiene canal alfa: el fondo no es transparente.",
    };
  }

  const ancho = meta.width ?? 0;
  const alto = meta.height ?? 0;
  if (Math.max(ancho, alto) < STICKER_MIN_SIDE) {
    return {
      ok: false,
      error: `El lado mayor tiene que ser de al menos ${STICKER_MIN_SIDE} px.`,
    };
  }

  /* `hasAlpha` solo dice que el formato lleva el canal; un PNG exportado sin
     transparencia lo lleva con todos los píxeles a 255. Se mira una muestra de
     los píxeles reales. */
  if (!(await tienePixelesTransparentes(bytes))) {
    return {
      ok: false,
      error:
        "El sticker no tiene ningún píxel transparente: quita el fondo antes de subirlo.",
    };
  }

  return { ok: true, formato: meta.format, ancho, alto };
}

async function tienePixelesTransparentes(bytes: Uint8Array): Promise<boolean> {
  try {
    const { data, info } = await sharp(bytes)
      .resize({
        width: 512,
        height: 512,
        fit: "inside",
        withoutEnlargement: true,
      })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const canales = info.channels;
    for (let i = canales - 1; i < data.length; i += canales) {
      if ((data[i] ?? 255) < ALFA_TRANSPARENTE) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export interface StickerProcesado {
  /** WebP recortado al contenido, con el lado mayor a 1024 como mucho. */
  grande: Buffer;
  /** WebP de 256 px para el selector. */
  mini: Buffer;
  ancho: number;
  alto: number;
}

/**
 * Recorta los márgenes transparentes y guarda las dos versiones.
 *
 * El recorte va antes de medir: un sticker con 200 px de aire alrededor
 * ocuparía menos en el póster y el dueño no sabría por qué. Se conserva la
 * proporción y nunca se amplía por encima de lo que traía el original.
 */
export async function procesarSticker(
  bytes: Uint8Array,
): Promise<StickerProcesado> {
  const recortado = await sharp(bytes)
    .trim({ threshold: 10 })
    .toBuffer({ resolveWithObject: true });

  const anchoOriginal = recortado.info.width;
  const altoOriginal = recortado.info.height;
  const escala = Math.min(
    1,
    STICKER_MAX_SIDE / Math.max(anchoOriginal, altoOriginal),
  );
  const ancho = Math.max(1, Math.round(anchoOriginal * escala));
  const alto = Math.max(1, Math.round(altoOriginal * escala));

  const grande = await sharp(recortado.data)
    .resize({ width: ancho, height: alto, fit: "inside" })
    .webp({ quality: 90, alphaQuality: 100, effort: 4 })
    .toBuffer();

  const mini = await sharp(recortado.data)
    .resize({
      width: STICKER_THUMB_SIDE,
      height: STICKER_THUMB_SIDE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 82, alphaQuality: 100, effort: 4 })
    .toBuffer();

  return { grande, mini, ancho, alto };
}

/** El slug de una categoría de stickers: sin tildes, en minúsculas y con guiones. */
export function slugDeSticker(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}

/** Las etiquetas de un texto separado por comas, sin repetir y en minúsculas. */
export function etiquetasDeTexto(texto: string): string[] {
  const vistas = new Set<string>();
  for (const parte of texto.split(/[,;\n]+/)) {
    const limpia = parte.trim().toLowerCase().slice(0, 30);
    if (limpia) vistas.add(limpia);
  }
  return [...vistas].slice(0, 20);
}
