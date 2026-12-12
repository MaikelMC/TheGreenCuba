import { inicialesDe } from "../lienzo";
import type { PosterAssets, PosterBrand } from "../tipos";
import { familiaTitulo, type TipografiaPoster } from "../fuentes";
import {
  fondoParaTextoBlanco,
  mezclar,
  type FranjaEstado,
  type MarcaEstado,
} from "@/lib/estados/marca";
import type { Dinamica } from "@/lib/estados/dinamica";
import {
  ajustar,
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
  girarAlrededor,
  textoFraunces,
  type GeoImagen,
  type ImagenDestacado,
} from "./destacado";
import { dibujarFranja } from "./franjas";

/**
 * La dinámica (sorteo, reto, encuesta, 2x1), tal como maqueta la referencia 4.
 *
 * Fondo `secundario` oscurecido hasta tener 4,5:1 con texto blanco y la franja
 * al 18 % como textura de todo el lienzo. De arriba abajo: logo y etiqueta
 * girada −3°, la tarjeta central (título, imagen, pasos, premio) y el pie con
 * la fecha del resultado y el QR. Lo que no hay (premio, fecha, bases) no deja
 * hueco: la imagen ocupa el espacio que sobra.
 */

const ANCHO = 360;
const ALTO = 640;
const MARGEN = 18;
const CAL = 0.91;

const CARD = { x: 14, y: 100, ancho: 332, alto: 444, radio: 24, pad: 18, padBajo: 16 };
const INTERIOR_X = CARD.x + CARD.pad;
const INTERIOR_ANCHO = CARD.ancho - CARD.pad * 2;

export interface DinamicaInput {
  dinamica: Dinamica;
  marca: MarcaEstado;
  brand: PosterBrand;
  assets: PosterAssets;
  imagen?: ImagenDestacado | null;
}

export function renderizarDinamica(
  ctx: CanvasRenderingContext2D,
  input: DinamicaInput,
): void {
  const { marca, dinamica } = input;
  const familiaT = familiaTitulo(marca.tipografia as TipografiaPoster);
  const fondo = fondoParaTextoBlanco(marca.secundario).color;

  ctx.save();
  ctx.setTransform(3, 0, 0, 3, 0, 0);
  ctx.clearRect(0, 0, ANCHO, ALTO);
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, ANCHO, ALTO);

  /* La franja como textura de todo el lienzo, al 18 %. */
  ctx.save();
  ctx.globalAlpha = 0.18;
  dibujarFranja(ctx, marca.franja as FranjaEstado, ANCHO, ALTO, {
    fondo,
    trazo: marca.fondo,
    detalle: marca.superficie,
  });
  ctx.restore();

  cabecera(ctx, input, familiaT);

  ctx.save();
  sombra(ctx, "rgba(0,0,0,.3)", 40, 18);
  rellenar(ctx, rutaRrect(CARD.x, CARD.y, CARD.ancho, CARD.alto, CARD.radio), marca.fondo);
  sinSombra(ctx);
  ctx.restore();

  /* Título arriba. */
  const tam = 32 * CAL;
  const lineas = envolver(ctx, dinamica.titulo, tam, familiaT, INTERIOR_ANCHO, 3);
  let y = CARD.y + CARD.pad;
  for (const linea of lineas.textos) {
    textoFraunces(ctx, linea, INTERIOR_X, y + caja(lineas.tam, 1.02).base, lineas.tam, 900, marca.acento, familiaT, "left");
    y += lineas.tam * 1.02;
  }
  const bajoTitulo = y;

  /* Premio y pasos se anclan abajo; la imagen toma lo que queda en medio. */
  let suelo = CARD.y + CARD.alto - CARD.padBajo;
  if (dinamica.premio) {
    suelo -= premio(ctx, input, suelo);
    suelo -= 12;
  }
  const altoPasos = dinamica.pasos.length * 26 + (dinamica.pasos.length - 1) * 9;
  pasos(ctx, input, suelo - altoPasos);
  const techoImagen = bajoTitulo + 12;
  const altoImagen = suelo - altoPasos - 12 - techoImagen;

  if (input.imagen && altoImagen > 40) {
    dibujarImagenMarco(ctx, input.imagen, marca, familiaT, geoImagen(techoImagen, altoImagen));
  }

  pie(ctx, input);
  ctx.restore();
}

/** La caja de la imagen, centrada en la tarjeta y de 236 de ancho como la referencia. */
function geoImagen(y: number, alto: number): GeoImagen {
  const ancho = 236;
  const x = ANCHO / 2 - ancho / 2;
  return {
    polaroid: { x: x + 8, y, ancho: ancho - 16, alto, fotoAlto: Math.max(40, alto - 50), pieBase: 26, pieTam: 12 },
    tarjeta: { x, y, ancho, alto },
    circulo: { cx: ANCHO / 2, cy: y + alto / 2, radio: Math.min(ancho, alto) / 2 },
    sticker: [x, y, ancho, alto],
  };
}

/** Parte `cadena` por palabras en hasta `maxLineas`; si no cabe, reduce el tamaño. */
function envolver(
  ctx: CanvasRenderingContext2D,
  cadena: string,
  tamInicial: number,
  familiaT: string,
  ancho: number,
  maxLineas: number,
): { textos: string[]; tam: number } {
  const palabras = cadena.split(" ");
  for (let tam = tamInicial; tam >= tamInicial * 0.7; tam -= 0.5) {
    ctx.font = `900 ${tam}px "${familiaT}"`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    const lineas: string[] = [];
    let actual = "";
    for (const palabra of palabras) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (ctx.measureText(prueba).width <= ancho || !actual) actual = prueba;
      else {
        lineas.push(actual);
        actual = palabra;
      }
    }
    if (actual) lineas.push(actual);
    if (lineas.length <= maxLineas) return { textos: lineas, tam };
  }
  return { textos: [cadena], tam: tamInicial * 0.7 };
}

function cabecera(
  ctx: CanvasRenderingContext2D,
  input: DinamicaInput,
  familiaT: string,
): void {
  const { marca, brand, assets, dinamica } = input;
  const lado = 60;
  const x = MARGEN;
  const y = 20;

  ctx.save();
  rellenar(ctx, rutaRrect(x, y, lado, lado, 14), marca.fondo);
  ctx.clip(rutaRrect(x + 3, y + 3, lado - 6, lado - 6, 11));
  if (assets.logo) {
    cover(ctx, assets.logo, x + 3, y + 3, lado - 6, lado - 6);
  } else {
    ctx.fillStyle = marca.acento;
    ctx.fillRect(x + 3, y + 3, lado - 6, lado - 6);
    ctx.font = `900 20px "${familiaT}"`;
    ctx.fillStyle = marca.texto;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(inicialesDe(brand.nombre), x + lado / 2, y + lado / 2);
  }
  ctx.restore();

  /* La etiqueta del tipo, girada −3°. */
  const tam = 26 * CAL;
  ctx.save();
  ctx.font = `900 ${tam}px "${familiaT}"`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = "1px";
  const ancho = ctx.measureText(dinamica.etiqueta).width + 32;
  const alto = tam * 1.15 + 16;
  const ex = ANCHO - MARGEN - ancho;
  const ey = y + lado / 2 - alto / 2;
  girarAlrededor(ctx, -3, ex + ancho / 2, ey + alto / 2);
  sombra(ctx, "rgba(0,0,0,.3)", 22, 10);
  rellenar(ctx, rutaRrect(ex, ey, ancho, alto, 14), marca.precio);
  sinSombra(ctx);
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(dinamica.etiqueta, ex + 16, ey + 8 + caja(tam, 1.15).base);
  ctx.restore();
}

function pasos(ctx: CanvasRenderingContext2D, input: DinamicaInput, arriba: number): void {
  const { marca, dinamica } = input;
  dinamica.pasos.forEach((paso, i) => {
    const y = arriba + i * 35;
    const cx = INTERIOR_X + 13;
    rellenar(ctx, rutaCirculo(cx, y + 13, 13), marca.acento);
    texto(ctx, paso.marca, cx, y + 13 + caja(13).alto / 2 - (caja(13).alto - caja(13).base) + 0.5, { tam: 13, peso: 900 }, marca.fondo, "center");
    const letra = ajustar(ctx, paso.texto, { tam: 13.5, peso: 700 }, INTERIOR_ANCHO - 36, 10);
    texto(ctx, paso.texto, INTERIOR_X + 36, y + 13 + caja(letra.tam).alto / 2 - (caja(letra.tam).alto - caja(letra.tam).base), letra, marca.superficie);
  });
}

/** La tarjeta del premio, pegada a `suelo`. Devuelve su alto. */
function premio(ctx: CanvasRenderingContext2D, input: DinamicaInput, suelo: number): number {
  const { marca, dinamica } = input;
  if (!dinamica.premio) return 0;
  const ancho = INTERIOR_ANCHO;
  const anchoTexto = ancho - 28 - 34 - 12;

  /* Hasta dos líneas de 14/900. */
  const palabras = dinamica.premio.texto.split(" ");
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of palabras) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (medir(ctx, prueba, { tam: 14, peso: 900 }) <= anchoTexto || !actual) actual = prueba;
    else {
      lineas.push(actual);
      actual = palabra;
    }
  }
  if (actual) lineas.push(actual);
  const visibles = lineas.slice(0, 2);
  if (lineas.length > 2) visibles[1] = `${(visibles[1] ?? "").replace(/\s+\S*$/, "")}…`;

  const alto = 20 + Math.max(34, caja(10.5).alto + visibles.length * 16.8);
  const y = suelo - alto;
  rellenar(ctx, rutaRrect(INTERIOR_X, y, ancho, alto, 16), marca.superficie);

  /* Regalo (icono de trazo de 24 → 34). */
  ctx.save();
  ctx.translate(INTERIOR_X + 14, y + alto / 2 - 17);
  ctx.scale(34 / 24, 34 / 24);
  ctx.strokeStyle = marca.precio;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(new Path2D("M3 8h18v4H3z M12 8v13 M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7 M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"));
  ctx.restore();

  const x = INTERIOR_X + 14 + 34 + 12;
  const bloque = caja(10.5).alto + visibles.length * 16.8;
  let cursor = y + alto / 2 - bloque / 2;
  texto(ctx, dinamica.premio.rotulo, x, cursor + caja(10.5).base, { tam: 10.5, peso: 800, ls: 1 }, marca.precio);
  cursor += caja(10.5).alto;
  for (const linea of visibles) {
    texto(ctx, linea, x, cursor + caja(14, 1.2).base, { tam: 14, peso: 900 }, marca.texto);
    cursor += 16.8;
  }
  return alto;
}

function pie(ctx: CanvasRenderingContext2D, input: DinamicaInput): void {
  const { dinamica, assets, marca } = input;
  const alto = 56;
  const y = ALTO - MARGEN - alto;
  const claro = mezclar(marca.superficie, "#FFFFFF", 0.6);

  const alt1 = dinamica.resultado ? caja(12).alto + 2 : 0;
  const alt2 = caja(10.5).alto;
  const alt3 = dinamica.bases ? caja(9).alto + 2 : 0;
  let cursor = y + alto / 2 - (alt1 + alt2 + alt3) / 2;

  if (dinamica.resultado) {
    texto(ctx, dinamica.resultado, MARGEN, cursor + caja(12).base, { tam: 12, peso: 800 }, "#FFFFFF");
    cursor += alt1;
  }
  const lead = texto(ctx, "Aquí, en nuestros estados · ", MARGEN, cursor + caja(10.5).base, { tam: 10.5, peso: 700 }, claro);
  texto(ctx, "La Verde", MARGEN + lead, cursor + caja(10.5).base, { tam: 10.5, peso: 900 }, claro);
  cursor += alt2;
  if (dinamica.bases) {
    cursor += 2;
    texto(ctx, dinamica.bases, MARGEN, cursor + caja(9).base, { tam: 9, peso: 600 }, claro);
  }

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
