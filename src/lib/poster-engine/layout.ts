import type { EstiloPoster, PosterAssets, PosterBrand } from "./tipos";
import { CENTRO_X, MEDIDAS } from "./medidas";
import {
  FAMILIA_TITULO,
  dibujarTexto,
  fuente,
  inicialesDe,
  rrect,
} from "./lienzo";
import { conAlfa } from "./estilos";

/**
 * Lo que comparten las siete plantillas: la cabecera con el logo y el nombre,
 * el pie con el QR de la ficha y la marca de agua del plan gratis.
 *
 * Se pinta **después** de la plantilla. Así los adornos de una plantilla no
 * pueden tapar el nombre del negocio ni el QR, que son lo que viaja en la
 * imagen cuando se comparte.
 */

export function dibujarCabecera({
  ctx,
  brand,
  assets,
  estilo,
}: {
  ctx: CanvasRenderingContext2D;
  brand: PosterBrand;
  assets: PosterAssets;
  estilo: EstiloPoster;
}): void {
  const { logo, radioLogo, separacion, nombre, nombreMin } = MEDIDAS.cabecera;
  const x = MEDIDAS.margen;
  const y = MEDIDAS.margen;

  ctx.save();
  rrect(ctx, x, y, logo, logo, radioLogo);
  ctx.clip();

  if (assets.logo) {
    /* El endpoint devuelve un PNG cuadrado; el `drawImage` de cuatro puntos lo
       estira al marco, que es lo que se quiere para un logo ya recortado. */
    ctx.drawImage(assets.logo, x, y, logo, logo);
  } else {
    ctx.fillStyle = estilo.resalte;
    ctx.fillRect(x, y, logo, logo);
    ctx.font = fuente(44, 800, FAMILIA_TITULO);
    ctx.fillStyle = estilo.textoResalte;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(inicialesDe(brand.nombre), x + logo / 2, y + logo / 2 + 2);
  }
  ctx.restore();

  rrect(ctx, x, y, logo, logo, radioLogo);
  ctx.strokeStyle = conAlfa(estilo.texto, 0.35);
  ctx.lineWidth = 3;
  ctx.stroke();

  dibujarTexto(ctx, brand.nombre.toUpperCase(), {
    x: x + logo + separacion,
    y: y + logo / 2 + 16,
    tam: nombre,
    tamMin: nombreMin,
    peso: 800,
    familia: FAMILIA_TITULO,
    color: estilo.texto,
    maxAncho: MEDIDAS.ancho - (x + logo + separacion) - MEDIDAS.margen,
  });
}

export function dibujarPie({
  ctx,
  estilo,
  qr,
}: {
  ctx: CanvasRenderingContext2D;
  estilo: EstiloPoster;
  qr?: CanvasImageSource | null;
}): void {
  const { tituloY, titulo, marcaY, marca, qr: ladoQr, radioQr, qrMargen, qrY } =
    MEDIDAS.pie;
  const x = MEDIDAS.margen;

  dibujarTexto(ctx, "Búscanos en", {
    x,
    y: tituloY,
    tam: titulo,
    peso: 700,
    color: estilo.texto,
  });
  dibujarTexto(ctx, "La Verde", {
    x,
    y: marcaY,
    tam: marca,
    peso: 800,
    familia: FAMILIA_TITULO,
    color: estilo.texto,
  });

  if (!qr) return;

  const panelX = MEDIDAS.ancho - qrMargen - ladoQr;
  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.18)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  rrect(ctx, panelX, qrY, ladoQr, ladoQr, radioQr);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.restore();

  /* Un respiro blanco alrededor del código: sin él, los módulos del borde se
     leen mal al escanear desde otro teléfono. */
  const pad = 14;
  ctx.drawImage(qr, panelX + pad, qrY + pad, ladoQr - pad * 2, ladoQr - pad * 2);
}

export function dibujarMarcaAgua({
  ctx,
  estilo,
}: {
  ctx: CanvasRenderingContext2D;
  estilo: EstiloPoster;
}): void {
  ctx.save();
  ctx.globalAlpha = 0.85;
  dibujarTexto(ctx, "Hecho con La Verde", {
    x: CENTRO_X,
    y: MEDIDAS.marcaAgua.y,
    tam: MEDIDAS.marcaAgua.tam,
    peso: 700,
    color: estilo.texto,
    align: "center",
  });
  ctx.restore();
}
