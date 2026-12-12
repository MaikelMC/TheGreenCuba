import { inicialesDe } from "../lienzo";
import type { PosterAssets, PosterBrand } from "../tipos";
import { familiaTitulo, type TipografiaPoster } from "../fuentes";
import { conAlfa } from "../estilos";
import { mezclar, type FranjaEstado, type MarcaEstado } from "@/lib/estados/marca";
import type { Destacado } from "@/lib/estados/destacado";
import { partesPrecio } from "@/lib/estados/destacado";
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
  type Letra,
} from "./dibujo";
import { dibujarFranja } from "./franjas";

/**
 * El producto destacado, tal como maqueta la referencia 3.
 *
 * Como el resto de la v2, dibuja en px CSS con `ctx.scale(3, 3)` y las medidas
 * se leen al lado del HTML de referencia. La imagen puede ser un sticker de la
 * biblioteca o una foto del dueño con uno de los tres marcos; en el PNG va en
 * reposo, sin las animaciones de la vista previa.
 */

const ANCHO = 360;
const ALTO = 640;
const MARGEN = 18;
const LOGO = 72;

/** Los marcos que puede llevar una foto propia. */
export type MarcoImagenDestacado =
  | "sticker"
  | "polaroid"
  | "tarjeta"
  | "circulo";

export interface ImagenDestacado {
  marco: MarcoImagenDestacado;
  imagen: CanvasImageSource;
  /** Pie de foto editable; solo en polaroid. */
  pie?: string;
  /** 1 = sin zoom; 2 = el doble dentro del marco. */
  zoom?: number;
  /** Desplazamiento del encuadre en px CSS. */
  x?: number;
  y?: number;
}

export interface DestacadoInput {
  destacado: Destacado;
  marca: MarcaEstado;
  brand: PosterBrand;
  assets: PosterAssets;
  imagen?: ImagenDestacado | null;
  /** WhatsApp del negocio, ya resuelto. */
  telefono: string;
}

export function familia(marca: MarcaEstado): string {
  return familiaTitulo(marca.tipografia as TipografiaPoster);
}

/** Pinta el destacado completo en un canvas de 1080 × 1920. */
export function renderizarDestacado(
  ctx: CanvasRenderingContext2D,
  input: DestacadoInput,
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

  halo(ctx, marca);
  logo(ctx, input, familiaT);
  if (input.imagen) dibujarImagenMarco(ctx, input.imagen, marca, familiaT);
  bloqueTexto(ctx, input, familiaT);
  pie(ctx, input, familiaT);

  ctx.restore();
}

/** El halo difuminado del color secundario detrás de la imagen. */
function halo(ctx: CanvasRenderingContext2D, marca: MarcaEstado): void {
  const gradiente = ctx.createRadialGradient(180, 240, 20, 180, 240, 165);
  gradiente.addColorStop(0, conAlfa(marca.secundario, 0.34));
  gradiente.addColorStop(1, conAlfa(marca.secundario, 0));
  ctx.fillStyle = gradiente;
  ctx.fillRect(20, 80, 320, 330);
}

function logo(
  ctx: CanvasRenderingContext2D,
  input: DestacadoInput,
  familiaT: string,
): void {
  const { marca, brand, assets } = input;
  const x = (ANCHO - LOGO) / 2;
  const y = MARGEN;

  ctx.save();
  sombra(ctx, "rgba(0,0,0,.35)", 22, 10);
  rellenar(ctx, rutaRrect(x, y, LOGO, LOGO, 16), marca.fondo);
  sinSombra(ctx);
  ctx.clip(rutaRrect(x + 4, y + 4, LOGO - 8, LOGO - 8, 12));
  if (assets.logo) {
    cover(ctx, assets.logo, x + 4, y + 4, LOGO - 8, LOGO - 8);
  } else {
    ctx.fillStyle = marca.acento;
    ctx.fillRect(x + 4, y + 4, LOGO - 8, LOGO - 8);
    ctx.font = `900 22px "${familiaT}"`;
    ctx.fillStyle = marca.texto;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(inicialesDe(brand.nombre), x + LOGO / 2, y + LOGO / 2);
  }
  ctx.restore();
}

/** Dónde cae cada marco. Cada plantilla (destacado, oferta) trae el suyo. */
export interface GeoImagen {
  polaroid: { x: number; y: number; ancho: number; alto: number; fotoAlto: number; pieBase: number; pieTam: number };
  tarjeta: { x: number; y: number; ancho: number; alto: number };
  circulo: { cx: number; cy: number; radio: number };
  sticker: readonly [number, number, number, number];
}

const GEO_DESTACADO: GeoImagen = {
  polaroid: { x: 30, y: 100, ancho: 300, alto: 200, fotoAlto: 150, pieBase: 26, pieTam: 12 },
  tarjeta: { x: 30, y: 100, ancho: 300, alto: 200 },
  circulo: { cx: 180, cy: 200, radio: 100 },
  sticker: [24, 104, 312, 300],
};

/** La imagen principal (sticker o foto con marco) en la geometría dada. */
export function dibujarImagenMarco(
  ctx: CanvasRenderingContext2D,
  imagen: ImagenDestacado,
  marca: MarcaEstado,
  familiaT: string,
  geo: GeoImagen = GEO_DESTACADO,
): void {
  const zoom = imagen.zoom ?? 1;
  const ox = imagen.x ?? 0;
  const oy = imagen.y ?? 0;

  if (imagen.marco === "sticker") {
    /* `contain` en la caja de la referencia: 312 de ancho desde 24, anclado
       arriba. El sticker ya trae su borde y su sombra. */
    contener(ctx, imagen.imagen, ...geo.sticker);
    return;
  }

  if (imagen.marco === "polaroid") {
    const { x, y, ancho, alto, fotoAlto, pieBase, pieTam } = geo.polaroid;
    ctx.save();
    girarAlrededor(ctx, -3, x + ancho / 2, y + alto / 2);
    sombra(ctx, "rgba(0,0,0,.4)", 18, 12, -3);
    rellenar(ctx, rutaRrect(x, y, ancho, alto, 2), marca.superficie);
    sinSombra(ctx);
    recortarFoto(ctx, imagen.imagen, x + 10, y + 10, ancho - 20, fotoAlto, zoom, ox, oy);
    if (imagen.pie?.trim()) {
      textoFraunces(
        ctx,
        imagen.pie.trim(),
        x + ancho / 2,
        y + 10 + fotoAlto + pieBase,
        pieTam,
        700,
        marca.texto,
        familiaT,
        "center",
      );
    }
    ctx.restore();
    return;
  }

  if (imagen.marco === "tarjeta") {
    const { x, y, ancho, alto } = geo.tarjeta;
    ctx.save();
    sombra(ctx, "rgba(0,0,0,.35)", 16, 10);
    rellenar(ctx, rutaRrect(x, y, ancho, alto, 18), "#FFFFFF");
    sinSombra(ctx);
    ctx.clip(rutaRrect(x + 6, y + 6, ancho - 12, alto - 12, 12));
    recortarFoto(
      ctx,
      imagen.imagen,
      x + 6,
      y + 6,
      ancho - 12,
      alto - 12,
      zoom,
      ox,
      oy,
    );
    ctx.restore();
    return;
  }

  /* Círculo: borde de 6 px en acento. */
  const { cx, cy, radio } = geo.circulo;
  ctx.save();
  sombra(ctx, "rgba(0,0,0,.35)", 16, 10);
  rellenar(ctx, rutaCirculo(cx, cy, radio), marca.acento);
  sinSombra(ctx);
  ctx.clip(rutaCirculo(cx, cy, radio - 6));
  recortarFoto(
    ctx,
    imagen.imagen,
    cx - radio + 6,
    cy - radio + 6,
    (radio - 6) * 2,
    (radio - 6) * 2,
    zoom,
    ox,
    oy,
  );
  ctx.restore();
}

function bloqueTexto(
  ctx: CanvasRenderingContext2D,
  input: DestacadoInput,
  familiaT: string,
): void {
  const { marca, destacado } = input;
  const cx = 180;
  /* El bloque empieza a 308 como la referencia; el canvas no aplica el eje
     `opsz` de Fraunces, así que el título se calibra a 40 px para ocupar el
     mismo ancho que los 44 px del HTML. */
  let y = 308;
  const tamTitulo = 40;

  /* La línea pequeña, en mayúsculas y espaciada. */
  texto(
    ctx,
    destacado.lineaSuperior,
    cx,
    y + caja(12).base,
    { tam: 12, peso: 800, ls: 2.5 },
    marca.acento,
    "center",
  );
  y += caja(12).alto + 6;

  /* El título: hasta dos líneas; si no cabe, se reduce. */
  const altoLinea = tamTitulo * 0.98;
  for (const linea of destacado.lineas) {
    const letra = ajustar(
      ctx,
      linea,
      { tam: tamTitulo, peso: 900 },
      312,
      24,
    );
    textoFraunces(
      ctx,
      linea,
      cx,
      y + caja(letra.tam, 0.98).base,
      letra.tam,
      900,
      marca.superficie,
      familiaT,
      "center",
    );
    y += altoLinea;
  }
  y += 6;

  if (destacado.descripcion) {
    const letra: Letra = { tam: 13, peso: 700 };
    texto(
      ctx,
      destacado.descripcion,
      cx,
      y + caja(13).base,
      letra,
      mezclar(marca.secundario, "#FFFFFF", 0.55),
      "center",
    );
    y += caja(13).alto + 6;
  }

  const { cifra, unidad } = partesPrecio(destacado.precio);
  const letraCifra = { tam: 44, peso: 900 as const };
  const letraUnidad = { tam: 14, peso: 900 as const };
  const anchoCifra = medirFraunces(ctx, cifra, 44, familiaT);
  const anchoUnidad = unidad ? medir(ctx, unidad, letraUnidad) : 0;
  const padX = 18;
  const contenido = anchoCifra + (unidad ? 6 + anchoUnidad : 0);
  const anchoPastilla = contenido + padX * 2;
  const altoPastilla = 6 + caja(44, 1.05).alto + 6;
  const pastillaX = cx - anchoPastilla / 2;
  const pastillaY = y + 10;

  ctx.save();
  sombra(ctx, "rgba(0,0,0,.3)", 26, 12);
  rellenar(
    ctx,
    rutaRrect(pastillaX, pastillaY, anchoPastilla, altoPastilla, 18),
    marca.acento,
  );
  sinSombra(ctx);
  ctx.restore();

  const base = pastillaY + 6 + caja(44, 1.05).base;
  const inicio = cx - contenido / 2;
  textoFraunces(
    ctx,
    cifra,
    inicio,
    base,
    44,
    900,
    marca.texto,
    familiaT,
    "left",
  );
  if (unidad) {
    texto(
      ctx,
      unidad,
      inicio + anchoCifra + 6,
      base,
      letraUnidad,
      marca.texto,
    );
  }
  y = pastillaY + altoPastilla;

  if (destacado.precio.secundario) {
    texto(
      ctx,
      destacado.precio.secundario,
      cx,
      y + 6 + caja(14).base,
      { tam: 14, peso: 800 },
      marca.superficie,
      "center",
    );
  }
}

function pie(
  ctx: CanvasRenderingContext2D,
  input: DestacadoInput,
  familiaT: string,
): void {
  const { marca, assets, telefono } = input;
  const x = MARGEN;
  const y = ALTO - MARGEN - 56;
  let cursor = y;

  /* El visto, en verde claro: se lee sobre el fondo y no compite con la
     paleta del negocio. */
  const verde = "#86EFAC";
  ctx.save();
  ctx.strokeStyle = verde;
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x + 1, cursor + 8);
  ctx.lineTo(x + 5.5, cursor + 12);
  ctx.lineTo(x + 14, cursor + 2);
  ctx.stroke();
  ctx.restore();
  texto(
    ctx,
    input.destacado.disponible,
    x + 20,
    cursor + caja(11).base + 1,
    { tam: 11, peso: 800 },
    verde,
  );
  cursor += caja(11).alto + 1;

  if (telefono) {
    textoFraunces(
      ctx,
      telefono,
      x,
      cursor + caja(22).base,
      22,
      900,
      marca.acento,
      familiaT,
      "left",
    );
  }
  cursor += caja(22).alto + 1;

  const linea = "Pide por WhatsApp · Búscanos en La Verde";
  texto(
    ctx,
    linea,
    x,
    cursor + caja(10).base,
    { tam: 10, peso: 700 },
    marca.superficie,
  );

  const qrLado = 56;
  const qrX = ANCHO - MARGEN - qrLado;
  if (assets.qr) {
    ctx.save();
    sombra(ctx, "rgba(0,0,0,.25)", 10, 6);
    rellenar(ctx, rutaRrect(qrX, y, qrLado, qrLado, 10), "#FFFFFF");
    sinSombra(ctx);
    ctx.restore();
    ctx.drawImage(assets.qr, qrX + 7, y + 7, qrLado - 14, qrLado - 14);
  }
}

/* ── Ayudas de dibujo ───────────────────────────────────────────────────── */

export function textoFraunces(
  ctx: CanvasRenderingContext2D,
  cadena: string,
  x: number,
  y: number,
  tam: number,
  peso: 700 | 900,
  color: string,
  familiaT: string,
  align: "left" | "center" | "right",
): number {
  ctx.save();
  ctx.font = `${peso} ${tam}px "${familiaT}"`;
  /* `texto()` deja el espaciado del último rótulo en el contexto compartido. */
  ctx.letterSpacing = "0px";
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const ancho = ctx.measureText(cadena).width;
  const izquierda =
    align === "center" ? x - ancho / 2 : align === "right" ? x - ancho : x;
  ctx.fillText(cadena, izquierda, y);
  ctx.restore();
  return ancho;
}

export function medirFraunces(
  ctx: CanvasRenderingContext2D,
  cadena: string,
  tam: number,
  familiaT: string,
): number {
  ctx.save();
  ctx.font = `900 ${tam}px "${familiaT}"`;
  ctx.letterSpacing = "0px";
  const ancho = ctx.measureText(cadena).width;
  ctx.restore();
  return ancho;
}

export function girarAlrededor(
  ctx: CanvasRenderingContext2D,
  grados: number,
  cx: number,
  cy: number,
): void {
  const a = (grados * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  ctx.transform(c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy);
}

/** `object-fit: contain` anclado arriba. */
function contener(
  ctx: CanvasRenderingContext2D,
  imagen: CanvasImageSource,
  x: number,
  y: number,
  ancho: number,
  alto: number,
): void {
  const { w, h } = dimensiones(imagen);
  if (!w || !h) {
    ctx.drawImage(imagen, x, y, ancho, alto);
    return;
  }
  const escala = Math.min(ancho / w, alto / h);
  const dw = w * escala;
  const dh = h * escala;
  ctx.drawImage(imagen, x + (ancho - dw) / 2, y, dw, dh);
}

/** `object-fit: cover` con zoom y desplazamiento dentro del marco. */
function recortarFoto(
  ctx: CanvasRenderingContext2D,
  imagen: CanvasImageSource,
  x: number,
  y: number,
  ancho: number,
  alto: number,
  zoom: number,
  ox: number,
  oy: number,
): void {
  const { w, h } = dimensiones(imagen);
  if (!w || !h) {
    ctx.drawImage(imagen, x, y, ancho, alto);
    return;
  }
  const escala = Math.max(ancho / w, alto / h) * Math.max(1, zoom);
  const dw = w * escala;
  const dh = h * escala;
  ctx.drawImage(
    imagen,
    x + (ancho - dw) / 2 - ox,
    y + (alto - dh) / 2 - oy,
    dw,
    dh,
  );
}

/** `object-fit: cover` sin zoom, para el logo. */
export function cover(
  ctx: CanvasRenderingContext2D,
  imagen: CanvasImageSource,
  x: number,
  y: number,
  ancho: number,
  alto: number,
): void {
  const { w, h } = dimensiones(imagen);
  if (!w || !h) {
    ctx.drawImage(imagen, x, y, ancho, alto);
    return;
  }
  const escala = Math.max(ancho / w, alto / h);
  const sw = ancho / escala;
  const sh = alto / escala;
  ctx.drawImage(
    imagen,
    (w - sw) / 2,
    (h - sh) / 2,
    sw,
    sh,
    x,
    y,
    ancho,
    alto,
  );
}

function dimensiones(imagen: CanvasImageSource): { w: number; h: number } {
  const fuente = imagen as {
    naturalWidth?: number;
    naturalHeight?: number;
    width?: number;
    height?: number;
  };
  return {
    w: fuente.naturalWidth || fuente.width || 0,
    h: fuente.naturalHeight || fuente.height || 0,
  };
}
