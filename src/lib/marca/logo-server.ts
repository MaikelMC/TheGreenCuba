import sharp from "sharp";
import { leerLogoDelBucket } from "@/lib/icono-pwa";
import { coloresDominantes } from "./color";

/**
 * Los colores del logo de un negocio, de más a menos presencia.
 *
 * Se reduce a 64 px antes de contar: sobran píxeles para saber qué color
 * domina y el cálculo queda en milisegundos. Sin logo, o si el bucket no
 * responde, devuelve una lista vacía y quien llama cae al verde de La Verde.
 */
export async function coloresDelLogo(logoUrl: string | null): Promise<string[]> {
  if (!logoUrl) return [];
  const bytes = await leerLogoDelBucket(logoUrl);
  if (!bytes) return [];
  try {
    const crudo = await sharp(bytes)
      .resize(64, 64, { fit: "inside" })
      .ensureAlpha()
      .raw()
      .toBuffer();
    return coloresDominantes(new Uint8Array(crudo));
  } catch {
    return [];
  }
}
