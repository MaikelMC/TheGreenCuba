import { inicialesDe } from "../lienzo";
import { conAlfa } from "../estilos";
import type { EstiloPoster, PosterAssets, PosterBrand } from "../tipos";
import {
  ANCHO,
  ALTO,
  caja,
  ajustar,
  rellenar,
  rutaRrect,
  sinSombra,
  sombra,
  texto,
} from "./dibujo";

/**
 * Cabecera, pie y marca de agua de la v2, en px CSS (360 × 640).
 *
 * Pintan lo mismo que la v1 —logo o iniciales, nombre, «Búscanos en / La
 * Verde», el QR real y la marca de agua— con la geometría de las referencias:
 * el contenedor tiene `padding: 28px 28px 24px` y el pie va pegado abajo.
 */

export const MARGEN = 28;
export const MARGEN_INFERIOR = 24;
export const LOGO = 36;
export const ALTO_PIE = 56;
/** Arriba del pie: donde terminan las zonas centrales. */
export const PIE_Y = ALTO - MARGEN_INFERIOR - ALTO_PIE;

/** Lo que cada plantilla decide del marco. */
export interface MarcoV2 {
  /** Arriba de la cabecera. «Cerrado» la baja a 92 por el toldo. */
  cabeceraY?: number;
  /** Color de «Búscanos en». */
  buscanos?: string;
  /** Borde de 2 px del cuadro del QR («Hoy hay»). */
  qrBorde?: string;
}

/** La zona flexible entre cabecera y pie. */
export function zonaCentral(cabeceraY = MARGEN): { top: number; bottom: number } {
  return { top: cabeceraY + LOGO, bottom: PIE_Y };
}

export interface Bloque {
  alto: number;
  /** `margin-top` del bloque. */
  mt?: number;
}

/**
 * La columna `flex` de la zona central: devuelve el `top` de cada bloque.
 * `abajo` es `justify-content: flex-end` y `centro`, `center`, que reparte por
 * igual lo que sobra (o lo que falta) arriba y abajo.
 */
export function apilar(
  bloques: readonly Bloque[],
  {
    gap,
    zona,
    modo,
    padAbajo = 0,
  }: {
    gap: number;
    zona: { top: number; bottom: number };
    modo: "centro" | "abajo";
    padAbajo?: number;
  },
): number[] {
  const total =
    bloques.reduce((s, b) => s + (b.mt ?? 0) + b.alto, 0) +
    gap * Math.max(0, bloques.length - 1);
  const fondo = zona.bottom - padAbajo;
  let y = modo === "abajo" ? fondo - total : zona.top + (fondo - zona.top - total) / 2;
  return bloques.map((b) => {
    y += b.mt ?? 0;
    const top = y;
    y += b.alto + gap;
    return top;
  });
}

export function dibujarCabeceraV2(
  ctx: CanvasRenderingContext2D,
  {
    brand,
    assets,
    estilo,
    y = MARGEN,
  }: {
    brand: PosterBrand;
    assets: PosterAssets;
    estilo: EstiloPoster;
    y?: number;
  },
): void {
  const x = MARGEN;
  const marco = rutaRrect(x, y, LOGO, LOGO, 11);

  ctx.save();
  ctx.clip(marco);
  if (assets.logo) {
    ctx.drawImage(assets.logo, x, y, LOGO, LOGO);
  } else {
    rellenar(ctx, marco, estilo.resalte);
    const letra = { tam: 14, peso: 900 as const };
    texto(
      ctx,
      inicialesDe(brand.nombre),
      x + LOGO / 2,
      y + (LOGO - caja(14).alto) / 2 + caja(14).base,
      letra,
      estilo.textoResalte,
      "center",
    );
  }
  ctx.restore();

  /* El filo del logo es el de producción: separa un logo claro de un fondo
     claro. */
  ctx.save();
  ctx.strokeStyle = conAlfa(estilo.texto, 0.35);
  ctx.lineWidth = 1;
  ctx.stroke(marco);
  ctx.restore();

  const nombreX = x + LOGO + 10;
  const letra = ajustar(
    ctx,
    brand.nombre.toUpperCase(),
    { tam: 15, peso: 800, ls: 0.6 },
    ANCHO - MARGEN - nombreX,
    28 / 3,
  );
  const { alto, base } = caja(letra.tam);
  texto(
    ctx,
    brand.nombre.toUpperCase(),
    nombreX,
    y + (LOGO - alto) / 2 + base,
    letra,
    estilo.texto,
  );
}

export function dibujarPieV2(
  ctx: CanvasRenderingContext2D,
  {
    estilo,
    qr,
    buscanos,
    qrBorde,
  }: {
    estilo: EstiloPoster;
    qr?: CanvasImageSource | null;
    buscanos?: string;
    qrBorde?: string;
  },
): void {
  /* Las dos líneas, centradas en el alto del QR como en el `flex` del pie. */
  const titulo = caja(12);
  const marca = caja(17);
  const arriba = PIE_Y + (ALTO_PIE - titulo.alto - marca.alto) / 2;
  texto(
    ctx,
    "Búscanos en",
    MARGEN,
    arriba + titulo.base,
    { tam: 12, peso: 700 },
    buscanos ?? estilo.texto,
  );
  texto(
    ctx,
    "La Verde",
    MARGEN,
    arriba + titulo.alto + marca.base,
    { tam: 17, peso: 900 },
    estilo.texto,
  );

  if (!qr) return;

  const x = ANCHO - MARGEN - ALTO_PIE;
  const panel = rutaRrect(x, PIE_Y, ALTO_PIE, ALTO_PIE, 10);
  ctx.save();
  /* La sombra y el respiro blanco son los de producción (24 y 14 px del
     PNG): sin respiro, los módulos del borde se leen mal al escanear. */
  sombra(ctx, "rgba(15, 23, 42, 0.18)", 8, 8 / 3);
  rellenar(ctx, panel, "#FFFFFF");
  sinSombra(ctx);
  if (qrBorde) {
    ctx.strokeStyle = qrBorde;
    ctx.lineWidth = 2;
    ctx.stroke(rutaRrect(x + 1, PIE_Y + 1, ALTO_PIE - 2, ALTO_PIE - 2, 9));
  }
  ctx.restore();

  const pad = 14 / 3;
  ctx.drawImage(qr, x + pad, PIE_Y + pad, ALTO_PIE - pad * 2, ALTO_PIE - pad * 2);
}

/**
 * «Hecho con La Verde», en el margen de abajo: en la v2 la zona central llega
 * hasta el pie y la marca de agua de la v1 caería encima del contenido.
 */
export function dibujarMarcaAguaV2(
  ctx: CanvasRenderingContext2D,
  estilo: EstiloPoster,
): void {
  ctx.save();
  ctx.globalAlpha = 0.85;
  texto(ctx, "Hecho con La Verde", ANCHO / 2, ALTO - 9, { tam: 7, peso: 700 }, estilo.texto, "center");
  ctx.restore();
}
