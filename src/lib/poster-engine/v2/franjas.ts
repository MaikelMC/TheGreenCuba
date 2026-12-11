import type { FranjaEstado } from "@/lib/estados/marca";
import { rellenar } from "./dibujo";

/**
 * Las franjas decorativas de la fase 2, en px CSS.
 *
 * Se dibujan con bucles de teselas en vez de `createPattern` para que el PNG de
 * 1080 px salga nítido: el patrón de canvas se rasteriza a la resolución de la
 * tesela y al escalar ×3 se ve borroso.
 *
 * `alto` puede ser la franja de 56 px de la cabecera o los 640 del fondo de una
 * dinámica. Quien la use como textura baja la opacidad antes de llamar.
 */

export interface ColoresFranja {
  /** El color de fondo de la tesela. */
  fondo: string;
  /** El trazo principal (en la referencia, el rojo). */
  trazo: string;
  /** El segundo trazo o los puntos. */
  detalle: string;
}

export function dibujarFranja(
  ctx: CanvasRenderingContext2D,
  tipo: FranjaEstado,
  ancho: number,
  alto: number,
  colores: ColoresFranja,
): void {
  if (tipo === "ninguna" || alto <= 0) return;

  ctx.save();
  switch (tipo) {
    case "geometrico":
      geometrico(ctx, ancho, alto, colores);
      break;
    case "puntos":
      puntos(ctx, ancho, alto, colores);
      break;
    case "ondas":
      ondas(ctx, ancho, alto, colores);
      break;
    case "hojas":
      hojas(ctx, ancho, alto, colores);
      break;
  }
  ctx.restore();
}

/* La tesela de la referencia: 56 × 28, dos grecas alternas. */
function geometrico(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  c: ColoresFranja,
): void {
  const TW = 56;
  const TH = 28;
  for (let y = 0; y < alto; y += TH) {
    for (let x = 0; x < ancho; x += TW) {
      rellenar(ctx, `M${x} ${y}h${TW}v${TH}H${x}z`, c.fondo);
      const d1 = `M${x + 3} ${y + 25}V${y + 3}h22v22H${x + 9}V${y + 9}h10v10h-4`;
      const d2 = `M${x + 31} ${y + 25}V${y + 3}h22v22H${x + 37}V${y + 9}h10v10h-4`;
      ctx.save();
      ctx.strokeStyle = c.trazo;
      ctx.lineWidth = 4;
      ctx.lineJoin = "miter";
      ctx.stroke(new Path2D(d1));
      ctx.strokeStyle = c.detalle;
      ctx.stroke(new Path2D(d2));
      ctx.restore();
    }
  }
}

function puntos(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  c: ColoresFranja,
): void {
  ctx.fillStyle = c.fondo;
  ctx.fillRect(0, 0, ancho, alto);
  const paso = 20;
  for (let y = 10; y < alto; y += paso) {
    for (let x = 10; x < ancho; x += paso) {
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = (Math.round(x / paso) + Math.round(y / paso)) % 2
        ? c.trazo
        : c.detalle;
      ctx.fill();
    }
  }
}

function ondas(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  c: ColoresFranja,
): void {
  ctx.fillStyle = c.fondo;
  ctx.fillRect(0, 0, ancho, alto);
  const paso = 32;
  ctx.lineWidth = 3;
  for (let fila = 0, y = 8; y < alto + paso; fila += 1, y += 18) {
    ctx.beginPath();
    for (let x = -paso; x <= ancho + paso; x += 4) {
      const yy = y + Math.sin((x / paso) * Math.PI * 2) * 5;
      if (x === -paso) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.strokeStyle = fila % 2 ? c.detalle : c.trazo;
    ctx.stroke();
  }
}

function hojas(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  c: ColoresFranja,
): void {
  ctx.fillStyle = c.fondo;
  ctx.fillRect(0, 0, ancho, alto);
  const paso = 34;
  for (let y = 14, fila = 0; y < alto + paso; y += paso, fila += 1) {
    for (let x = 14 + (fila % 2) * (paso / 2); x < ancho + paso; x += paso) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.6);
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.quadraticCurveTo(11, 0, 0, -10);
      ctx.quadraticCurveTo(-11, 0, 0, 10);
      ctx.fillStyle = (Math.round(x / paso) + fila) % 2 ? c.trazo : c.detalle;
      ctx.fill();
      ctx.strokeStyle = c.fondo;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(0, -6);
      ctx.stroke();
      ctx.restore();
    }
  }
}
