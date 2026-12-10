import type { PlantillaEstado } from "@/lib/estados/frases";
import type { EstiloPoster, PosterAssets, PosterInput } from "../tipos";
import { ESCALA } from "./dibujo";
import {
  dibujarCabeceraV2,
  dibujarMarcaAguaV2,
  dibujarPieV2,
} from "./marco";
import type { PlantillaV2 } from "./tipos";
import { cerradoV2 } from "./cerrado";
import { domicilioV2 } from "./domicilio";
import { hoyHayV2 } from "./hoyHay";
import { mercanciaV2 } from "./mercancia";
import { remesasV2 } from "./remesas";
import { turnosV2 } from "./turnos";

/**
 * Las seis plantillas v2. La frase libre no tiene v2: se queda como está.
 */
export const PLANTILLAS_V2: Partial<Record<PlantillaEstado, PlantillaV2>> = {
  remesas: remesasV2,
  turnos: turnosV2,
  hoy_hay: hoyHayV2,
  mercancia: mercanciaV2,
  domicilio: domicilioV2,
  cerrado: cerradoV2,
};

/**
 * Pinta una plantilla v2 completa. Lo llama `renderizarPoster` cuando el
 * negocio tiene `estados_plantillas_v2` y la plantilla tiene versión 2.
 *
 * Mismo orden que la v1: fondo → plantilla → cabecera → pie → marca de agua.
 */
export function renderizarV2(
  ctx: CanvasRenderingContext2D,
  input: PosterInput,
  plantilla: PlantillaV2,
  estilo: EstiloPoster,
  opciones: { qr: boolean; marcaAgua: boolean },
  assets: PosterAssets,
): void {
  ctx.save();
  ctx.setTransform(ESCALA, 0, 0, ESCALA, 0, 0);
  ctx.fillStyle = estilo.fondo;
  ctx.fillRect(0, 0, 360, 640);

  ctx.save();
  const marco = plantilla.dibujar({
    ctx,
    brand: input.brand,
    contenido: input.contenido,
    estilo,
    assets,
    defecto: input.estilo === plantilla.estilo,
  });
  ctx.restore();

  dibujarCabeceraV2(ctx, {
    brand: input.brand,
    assets,
    estilo,
    y: marco.cabeceraY,
  });
  dibujarPieV2(ctx, {
    estilo,
    qr: opciones.qr ? assets.qr : null,
    buscanos: marco.buscanos,
    qrBorde: marco.qrBorde,
  });
  if (opciones.marcaAgua) dibujarMarcaAguaV2(ctx, estilo);
  ctx.restore();
}
