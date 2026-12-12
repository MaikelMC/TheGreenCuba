import { inicialesDe } from "../lienzo";
import type { PosterAssets, PosterBrand } from "../tipos";
import { conAlfa } from "../estilos";
import { mezclar, type FranjaEstado, type MarcaEstado } from "@/lib/estados/marca";
import type { Oferta } from "@/lib/estados/oferta";
import {
  caja,
  medir,
  rellenar,
  rutaCirculo,
  rutaRrect,
  sinSombra,
  sombra,
  texto,
} from "./dibujo";
import {
  cover,
  dibujarImagenMarco,
  familia,
  girarAlrededor,
  textoFraunces,
  type GeoImagen,
  type ImagenDestacado,
} from "./destacado";
import { dibujarFranja } from "./franjas";

/**
 * La oferta, tal como maqueta la referencia 5.
 *
 * Mismo criterio que el destacado: px CSS con `ctx.scale(3, 3)`, imagen en
 * reposo (polaroid a −3°, sello a 8°). El título y el precio en Fraunces van
 * al 91 % del tamaño del HTML, la misma calibración del destacado: el canvas no
 * aplica el eje `opsz` y pinta más ancho.
 */

const ANCHO = 360;
const ALTO = 640;
const MARGEN = 18;
const CAL = 0.91;

const GEO_OFERTA: GeoImagen = {
  polaroid: { x: 30, y: 104, ancho: 300, alto: 224, fotoAlto: 184, pieBase: 21, pieTam: 13 },
  tarjeta: { x: 30, y: 104, ancho: 300, alto: 220 },
  circulo: { cx: 180, cy: 214, radio: 100 },
  sticker: [30, 100, 300, 250],
};

export interface OfertaInput {
  oferta: Oferta;
  marca: MarcaEstado;
  brand: PosterBrand;
  assets: PosterAssets;
  imagen?: ImagenDestacado | null;
  telefono: string;
  horario: string;
}

export function renderizarOferta(
  ctx: CanvasRenderingContext2D,
  input: OfertaInput,
): void {
  const { marca } = input;
  const familiaT = familia(marca);

  ctx.save();
  ctx.setTransform(3, 0, 0, 3, 0, 0);
  ctx.clearRect(0, 0, ANCHO, ALTO);
  ctx.fillStyle = marca.fondo;
  ctx.fillRect(0, 0, ANCHO, ALTO);

  dibujarFranja(ctx, marca.franja as FranjaEstado, ANCHO, 56, {
    fondo: marca.secundario,
    trazo: marca.precio,
    detalle: marca.franja === "geometrico" ? "#2F7D3A" : marca.acento,
  });

  /* Halo detrás de la imagen, como en el destacado. */
  const halo = ctx.createRadialGradient(180, 220, 20, 180, 220, 165);
  halo.addColorStop(0, conAlfa(marca.secundario, 0.3));
  halo.addColorStop(1, conAlfa(marca.secundario, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(20, 80, 320, 300);

  cabecera(ctx, input, familiaT);
  if (input.imagen) {
    dibujarImagenMarco(ctx, input.imagen, marca, familiaT, GEO_OFERTA);
  }
  sello(ctx, input, familiaT);
  bloqueTexto(ctx, input, familiaT);
  pie(ctx, input, familiaT);

  ctx.restore();
}

/** Logo a la izquierda (64) y la etiqueta «OFERTA DE HOY» a la derecha. */
function cabecera(
  ctx: CanvasRenderingContext2D,
  input: OfertaInput,
  familiaT: string,
): void {
  const { marca, brand, assets, oferta } = input;
  const lado = 64;
  const x = MARGEN;
  const y = 20;

  ctx.save();
  sombra(ctx, "rgba(0,0,0,.3)", 18, 8);
  rellenar(ctx, rutaRrect(x, y, lado, lado, 14), marca.fondo);
  sinSombra(ctx);
  ctx.clip(rutaRrect(x + 4, y + 4, lado - 8, lado - 8, 10));
  if (assets.logo) {
    cover(ctx, assets.logo, x + 4, y + 4, lado - 8, lado - 8);
  } else {
    ctx.fillStyle = marca.acento;
    ctx.fillRect(x + 4, y + 4, lado - 8, lado - 8);
    ctx.font = `900 20px "${familiaT}"`;
    ctx.fillStyle = marca.texto;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(inicialesDe(brand.nombre), x + lado / 2, y + lado / 2);
  }
  ctx.restore();

  const letra = { tam: 13, peso: 900 as const, ls: 1.5 };
  const ancho = medir(ctx, oferta.etiqueta, letra) + 28;
  const alto = caja(13).alto + 14;
  const ex = ANCHO - MARGEN - ancho;
  const ey = y + lado / 2 - alto / 2;
  ctx.save();
  sombra(ctx, "rgba(0,0,0,.3)", 18, 8);
  rellenar(ctx, rutaRrect(ex, ey, ancho, alto, 12), marca.precio);
  sinSombra(ctx);
  ctx.restore();
  texto(ctx, oferta.etiqueta, ex + 14, ey + 7 + caja(13).base, letra, "#FFFFFF");
}

/** El sello circular del ahorro, girado 8°. */
function sello(
  ctx: CanvasRenderingContext2D,
  input: OfertaInput,
  familiaT: string,
): void {
  const { marca, oferta } = input;
  const cx = ANCHO - 16 - 39;
  const cy = 286 + 39;
  ctx.save();
  girarAlrededor(ctx, 8, cx, cy);
  sombra(ctx, "rgba(0,0,0,.35)", 14, 8);
  rellenar(ctx, rutaCirculo(cx, cy, 39), marca.acento);
  sinSombra(ctx);

  const a = caja(10);
  const b = caja(24 * CAL, 1);
  const alto = a.alto + b.alto + a.alto;
  let y = cy - alto / 2;
  texto(ctx, oferta.ahorro.rotulo, cx, y + a.base, { tam: 10, peso: 900, ls: 0.5 }, marca.texto, "center");
  y += a.alto;
  textoFraunces(ctx, oferta.ahorro.cifra, cx, y + b.base, 24 * CAL, 900, marca.texto, familiaT, "center");
  y += b.alto;
  texto(ctx, oferta.ahorro.unidad, cx, y + a.base, { tam: 10, peso: 900 }, marca.texto, "center");
  ctx.restore();
}

function bloqueTexto(
  ctx: CanvasRenderingContext2D,
  input: OfertaInput,
  familiaT: string,
): void {
  const { marca, oferta } = input;
  const x = 24;
  const apagado = mezclar(marca.secundario, "#FFFFFF", 0.55);
  let y = 362;

  const tamTitulo = 34 * CAL;
  for (const linea of oferta.lineas) {
    textoFraunces(ctx, linea, x, y + caja(tamTitulo, 1).base, tamTitulo, 900, marca.superficie, familiaT, "left");
    y += tamTitulo;
  }
  y += 4;

  if (oferta.detalle) {
    texto(ctx, oferta.detalle, x, y + caja(13).base, { tam: 13, peso: 700 }, apagado);
    y += caja(13).alto + 4;
  }

  /* Precio de oferta, moneda y precio normal tachado, sobre la misma base. */
  y += 8;
  const tamPrecio = 42 * CAL;
  const base = y + caja(tamPrecio, 1).base;
  const ancho = textoFraunces(ctx, oferta.precio.cifra, x, base, tamPrecio, 900, marca.acento, familiaT, "left");
  let cursor = x + ancho + 10;
  cursor += texto(ctx, oferta.precio.unidad, cursor, base, { tam: 13, peso: 900 }, marca.acento) + 10;
  const letraAntes = { tam: 15, peso: 700 as const };
  const anchoAntes = texto(ctx, oferta.precioAntes, cursor, base, letraAntes, apagado);
  ctx.save();
  ctx.strokeStyle = apagado;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cursor, base - 15 * 0.3);
  ctx.lineTo(cursor + anchoAntes, base - 15 * 0.3);
  ctx.stroke();
  ctx.restore();
  y += tamPrecio + 4;

  if (oferta.linea) {
    texto(ctx, oferta.linea, x, y + caja(12.5).base, { tam: 12.5, peso: 700 }, marca.superficie);
  }
}

function pie(
  ctx: CanvasRenderingContext2D,
  input: OfertaInput,
  familiaT: string,
): void {
  const { marca, assets, telefono, horario } = input;
  const x = MARGEN;
  const alto = 56;
  const y = ALTO - MARGEN - alto;
  const apagado = mezclar(marca.secundario, "#FFFFFF", 0.55);
  let cursor = y;

  const lineaWa = horario ? `Pide por WhatsApp · ${horario}` : "Pide por WhatsApp";
  texto(ctx, lineaWa, x, cursor + caja(10.5).base, { tam: 10.5, peso: 700 }, apagado);
  cursor += caja(10.5).alto + 1;
  if (telefono) {
    textoFraunces(ctx, telefono, x, cursor + caja(22).base, 22, 900, marca.acento, familiaT, "left");
  }
  cursor += caja(22).alto + 1;
  texto(ctx, "Búscanos en La Verde", x, cursor + caja(10).base, { tam: 10, peso: 700 }, marca.superficie);

  const qrX = ANCHO - MARGEN - alto;
  if (assets.qr) {
    ctx.save();
    sombra(ctx, "rgba(0,0,0,.25)", 10, 6);
    rellenar(ctx, rutaRrect(qrX, y, alto, alto, 10), "#FFFFFF");
    sinSombra(ctx);
    ctx.restore();
    ctx.drawImage(assets.qr, qrX + 7, y + 7, alto - 14, alto - 14);
  }
}
