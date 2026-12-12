import type { PlantillaEstado } from "@/lib/estados/frases";
import { estiloPoster } from "./estilos";
import { dibujarCabecera, dibujarMarcaAgua, dibujarPie } from "./layout";
import { POSTER_ALTO, POSTER_ANCHO } from "./tipos";
import { cargarLogo } from "./logo";
import { qrDesdeSvg } from "./qr";
import type {
  DibujarPlantilla,
  PosterAssets,
  PosterBrand,
  PosterInput,
} from "./tipos";
import { dibujarCerrado } from "./plantillas/cerrado";
import { dibujarDomicilio } from "./plantillas/domicilio";
import { dibujarHoyHay } from "./plantillas/hoyHay";
import { dibujarLibre } from "./plantillas/libre";
import { dibujarMercancia } from "./plantillas/mercancia";
import { dibujarRemesas } from "./plantillas/remesas";
import { dibujarTurnos } from "./plantillas/turnos";
import { PLANTILLAS_V2, renderizarV2 } from "./v2";

export { cargarFuentesMenu, cargarFuentesPoster } from "./fuentes";
export { cargarImagen } from "./imagen";
export { renderizarMenuPagina } from "./v2/menu";
export type { MenuPaginaInput } from "./v2/menu";
export { renderizarDestacado } from "./v2/destacado";
export { renderizarOferta } from "./v2/oferta";
export type { OfertaInput } from "./v2/oferta";
export { renderizarDinamica } from "./v2/dinamica";
export type { DinamicaInput } from "./v2/dinamica";
export type {
  DestacadoInput,
  ImagenDestacado,
  MarcoImagenDestacado,
} from "./v2/destacado";
export { estiloPoster } from "./estilos";
export { MEDIDAS } from "./medidas";
export { POSTER_ALTO, POSTER_ANCHO } from "./tipos";
export type {
  PosterAssets,
  PosterBrand,
  PosterContenido,
  PosterInput,
  PosterOpciones,
} from "./tipos";

/**
 * Las siete composiciones, por la clave que se guarda en la base.
 *
 * El tipo obliga a que no falte ninguna: el día que se añada una plantilla en
 * `estados/frases.ts`, TypeScript señala aquí hasta que tenga su dibujo.
 */
const PLANTILLAS: Record<PlantillaEstado, DibujarPlantilla> = {
  remesas: dibujarRemesas,
  turnos: dibujarTurnos,
  hoy_hay: dibujarHoyHay,
  mercancia: dibujarMercancia,
  domicilio: dibujarDomicilio,
  cerrado: dibujarCerrado,
  libre: dibujarLibre,
};

/**
 * Pinta el estado completo en un canvas de 1080 × 1920.
 *
 * Es síncrono a propósito: las imágenes y las fuentes se cargan antes, en
 * `prepararAssets` y `cargarFuentesPoster`. Así la vista previa y la descarga
 * pasan por la misma función y no hay dos renders que puedan separarse.
 *
 * El orden importa: fondo → plantilla → cabecera → pie → marca de agua. La
 * cabecera y el pie van al final para que ningún adorno los tape.
 */
export function renderizarPoster(
  ctx: CanvasRenderingContext2D,
  input: PosterInput,
): void {
  const estilo = estiloPoster(input.estilo, input.brand.colorMarca);
  const opciones = {
    qr: input.opciones?.qr ?? true,
    marcaAgua: input.opciones?.marcaAgua ?? true,
  };
  const assets: PosterAssets = input.assets ?? {};

  /* La v2 es un camino aparte: con el interruptor apagado no se toca ni una
     línea de lo que sigue, y el PNG sale igual que siempre. */
  const v2 = input.v2 ? PLANTILLAS_V2[input.plantilla] : undefined;
  if (v2) {
    ctx.clearRect(0, 0, POSTER_ANCHO, POSTER_ALTO);
    renderizarV2(ctx, input, v2, estilo, opciones, assets);
    return;
  }

  ctx.save();
  ctx.clearRect(0, 0, POSTER_ANCHO, POSTER_ALTO);
  ctx.fillStyle = estilo.fondo;
  ctx.fillRect(0, 0, POSTER_ANCHO, POSTER_ALTO);
  ctx.restore();

  const dibujar = PLANTILLAS[input.plantilla] ?? PLANTILLAS.libre;
  dibujar({
    ctx,
    brand: input.brand,
    contenido: input.contenido,
    estilo,
    assets,
  });

  dibujarCabecera({
    ctx,
    brand: input.brand,
    assets,
    estilo,
  });

  dibujarPie({
    ctx,
    estilo,
    qr: opciones.qr ? assets.qr : null,
  });

  if (opciones.marcaAgua) {
    dibujarMarcaAgua({ ctx, estilo });
  }
}

/**
 * Carga lo que el render necesita: el logo y el QR.
 *
 * El logo se pide al endpoint propio en PNG cuadrado; si falla, el póster usa
 * las iniciales. El QR se rasteriza del SVG de `react-qr-code` que monta la
 * pantalla. No se lanza si algo falla: un estado sin QR sigue sirviendo.
 */
export async function prepararAssets({
  brand,
  qrSvg,
  conQr = true,
}: {
  brand: PosterBrand;
  qrSvg?: SVGSVGElement | null;
  conQr?: boolean;
}): Promise<PosterAssets> {
  const [logo, qr] = await Promise.all([
    cargarLogo(brand.logoUrl),
    conQr && qrSvg ? qrDesdeSvg(qrSvg) : Promise.resolve(null),
  ]);
  return { logo, qr };
}
