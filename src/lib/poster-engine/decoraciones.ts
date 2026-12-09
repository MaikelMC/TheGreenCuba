import { conAlfa } from "./estilos";

/**
 * Los adornos del póster: círculos, sol, halo, avión, caja, casa y marcador.
 *
 * Son formas dibujadas, no imágenes: así funcionan con cualquier estilo —se
 * tiñen del color que les pasa la plantilla— y no hay que preparar un asset por
 * cada combinación de plantilla y color. Todas reciben el color ya resuelto y
 * se encargan de la transparencia.
 */

/** Dos círculos translúcidos, el adorno de «Remesas». */
export function circulosDeFondo(
  ctx: CanvasRenderingContext2D,
  color: string,
): void {
  ctx.beginPath();
  ctx.arc(980, 430, 330, 0, Math.PI * 2);
  ctx.fillStyle = conAlfa(color, 0.1);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(150, 1260, 250, 0, Math.PI * 2);
  ctx.fillStyle = conAlfa(color, 0.08);
  ctx.fill();
}

/** Un avión de papel, el adorno de «Remesas». */
export function avion(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  escala: number,
  color: string,
): void {
  const s = escala;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(150 * s, 60 * s);
  ctx.lineTo(40 * s, 95 * s);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(40 * s, 95 * s);
  ctx.lineTo(55 * s, 150 * s);
  ctx.lineTo(98 * s, 82 * s);
  ctx.closePath();
  ctx.fillStyle = conAlfa(color, 0.7);
  ctx.fill();
  ctx.restore();
}

/** El sol con rayos detrás del título de «Hoy hay». */
export function sol(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radio: number,
  color: string,
): void {
  ctx.save();
  ctx.fillStyle = conAlfa(color, 0.22);
  ctx.beginPath();
  ctx.arc(cx, cy, radio, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = conAlfa(color, 0.28);
  ctx.lineWidth = 14;
  ctx.lineCap = "round";
  for (let i = 0; i < 12; i += 1) {
    const angulo = (i * Math.PI) / 6;
    ctx.beginPath();
    ctx.moveTo(
      cx + Math.cos(angulo) * (radio + 34),
      cy + Math.sin(angulo) * (radio + 34),
    );
    ctx.lineTo(
      cx + Math.cos(angulo) * (radio + 92),
      cy + Math.sin(angulo) * (radio + 92),
    );
    ctx.stroke();
  }
  ctx.restore();
}

/** Un halo difuminado, el adorno de «Llegó mercancía». */
export function halo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radio: number,
  color: string,
): void {
  const gradiente = ctx.createRadialGradient(cx, cy, 0, cx, cy, radio);
  gradiente.addColorStop(0, conAlfa(color, 0.32));
  gradiente.addColorStop(0.6, conAlfa(color, 0.12));
  gradiente.addColorStop(1, conAlfa(color, 0));
  ctx.fillStyle = gradiente;
  ctx.beginPath();
  ctx.arc(cx, cy, radio, 0, Math.PI * 2);
  ctx.fill();
}

/** Una caja abierta con destellos, de «Llegó mercancía». */
export function cajaAbierta(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  escala: number,
  color: string,
): void {
  const s = escala;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineJoin = "round";
  ctx.lineWidth = 8 * s;
  ctx.strokeStyle = color;

  /* Cuerpo. */
  ctx.beginPath();
  ctx.moveTo(-190 * s, 0);
  ctx.lineTo(190 * s, 0);
  ctx.lineTo(160 * s, 210 * s);
  ctx.lineTo(-160 * s, 210 * s);
  ctx.closePath();
  ctx.fillStyle = conAlfa(color, 0.16);
  ctx.fill();
  ctx.stroke();

  /* Solapas abiertas. */
  ctx.beginPath();
  ctx.moveTo(-190 * s, 0);
  ctx.lineTo(-260 * s, -110 * s);
  ctx.lineTo(-80 * s, -60 * s);
  ctx.lineTo(0, 10 * s);
  ctx.closePath();
  ctx.fillStyle = conAlfa(color, 0.24);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(190 * s, 0);
  ctx.lineTo(260 * s, -110 * s);
  ctx.lineTo(80 * s, -60 * s);
  ctx.lineTo(0, 10 * s);
  ctx.closePath();
  ctx.fillStyle = conAlfa(color, 0.2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();

  destellos(ctx, cx - 150 * s, cy - 170 * s, 46 * s, color, 4);
  destellos(ctx, cx + 170 * s, cy - 140 * s, 34 * s, color, 3);
}

/** Cuatro puntas alrededor de un punto. */
export function destellos(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tamano: number,
  color: string,
  cantidad = 4,
): void {
  ctx.save();
  ctx.strokeStyle = conAlfa(color, 0.85);
  ctx.lineWidth = Math.max(4, tamano * 0.16);
  ctx.lineCap = "round";
  for (let i = 0; i < cantidad; i += 1) {
    const angulo = (i * Math.PI * 2) / cantidad - Math.PI / 2;
    const x = cx + Math.cos(angulo) * tamano;
    const y = cy + Math.sin(angulo) * tamano;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angulo) * tamano * 0.55, y + Math.sin(angulo) * tamano * 0.55);
    ctx.stroke();
  }
  ctx.restore();
}

/** Una casa sencilla, el origen de la ruta de «Domicilio gratis». */
export function casa(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  escala: number,
  color: string,
): void {
  const s = escala;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-90 * s, 0);
  ctx.lineTo(0, -95 * s);
  ctx.lineTo(90 * s, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-65 * s, 0, 130 * s, 120 * s);
  ctx.fillStyle = "rgba(255,255,255,0.82)";
  ctx.fillRect(-26 * s, 42 * s, 52 * s, 78 * s);
  ctx.restore();
}

/** El marcador de mapa del final de la ruta. */
export function marcador(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  escala: number,
  color: string,
): void {
  const s = escala;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, -40 * s, 58 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-46 * s, -6 * s);
  ctx.lineTo(46 * s, -6 * s);
  ctx.lineTo(0, 92 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath();
  ctx.arc(0, -40 * s, 22 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
