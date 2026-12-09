import { formatearHora } from "@/lib/estados/franjas";
import { CENTRO_X, MEDIDAS } from "../medidas";
import {
  FAMILIA_TEXTO,
  FAMILIA_TITULO,
  circulo,
  dibujarEtiqueta,
  dibujarTarjeta,
  dibujarTexto,
  fuente,
  rrect,
} from "../lienzo";
import { partirFrase } from "../texto";
import type { ContextoPlantilla } from "../tipos";
import { APOYO_POR_PLANTILLA } from "@/lib/estados/frases";
import { TINTA_SUAVE, TINTA_TARJETA, apoyoDe } from "./comun";

const X = MEDIDAS.contenido.x;
const ANCHO = MEDIDAS.contenido.ancho;

/**
 * La agenda del día: una fila por hora con la etiqueta «Libre».
 *
 * Las horas son las que capturó el dueño (máximo 6, ya ordenadas). No vienen de
 * Reservas: allí solo hay cupo por fecha. La tarjeta blanca lleva texto oscuro
 * propio porque el estilo puede ser claro y el bloque blanco no cambia.
 */
export function dibujarTurnos({
  ctx,
  contenido,
  estilo,
}: ContextoPlantilla): void {
  const { principal, secundaria } = partirFrase(contenido.frase);
  const etiqueta = (principal || "Turnos").toUpperCase();
  const subtitulo = (secundaria || "disponibles").toLowerCase();

  dibujarEtiqueta(ctx, {
    texto: etiqueta,
    x: CENTRO_X,
    y: 330,
    tam: 64,
    relleno: estilo.resalte,
    color: estilo.textoResalte,
    rotacion: -2,
    maxAncho: ANCHO - 80,
  });

  dibujarTexto(ctx, subtitulo, {
    x: CENTRO_X,
    y: 500,
    tam: 90,
    tamMin: 46,
    peso: 800,
    familia: FAMILIA_TITULO,
    color: estilo.texto,
    align: "center",
    maxAncho: ANCHO,
  });

  const horas = (contenido.horas ?? []).slice(0, 6);
  const filas = Math.max(1, horas.length);
  const filaAlto = 78;
  const cardY = 590;
  const cardAlto = 116 + filas * filaAlto;

  dibujarTarjeta(ctx, {
    x: X,
    y: cardY,
    ancho: ANCHO,
    alto: cardAlto,
  });

  dibujarTexto(ctx, contenido.dia?.toUpperCase() ?? "PRÓXIMO DÍA", {
    x: X + 40,
    y: cardY + 62,
    tam: 36,
    tamMin: 22,
    peso: 700,
    color: TINTA_TARJETA,
    maxAncho: ANCHO - 80,
  });

  ctx.fillStyle = "rgba(19, 32, 26, 0.10)";
  ctx.fillRect(X + 40, cardY + 88, ANCHO - 80, 2);

  if (horas.length === 0) {
    dibujarTexto(ctx, "Añade las horas en el panel", {
      x: X + 40,
      y: cardY + 156,
      tam: 34,
      peso: 600,
      color: TINTA_SUAVE,
    });
  } else {
    horas.forEach((hora, i) => {
      const y = cardY + 116 + i * filaAlto;
      circulo(ctx, X + 58, y + 28, 9, "#15803D");
      dibujarTexto(ctx, formatearHora(hora), {
        x: X + 86,
        y: y + 42,
        tam: 38,
        peso: 700,
        color: TINTA_TARJETA,
      });

      const anchoPildora = 132;
      const pildoraX = X + ANCHO - anchoPildora - 40;
      rrect(ctx, pildoraX, y + 10, anchoPildora, 52, 26);
      ctx.fillStyle = "#DCFCE7";
      ctx.fill();
      ctx.font = fuente(26, 700, FAMILIA_TEXTO);
      ctx.fillStyle = "#166534";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Libre", pildoraX + anchoPildora / 2, y + 37);
    });
  }

  const apoyo = apoyoDe(contenido, 0, APOYO_POR_PLANTILLA.turnos[0] ?? "");
  if (!apoyo) return;
  dibujarTexto(ctx, apoyo, {
    x: CENTRO_X,
    y: cardY + cardAlto + 90,
    tam: 40,
    tamMin: 26,
    peso: 700,
    color: estilo.texto,
    align: "center",
    maxAncho: ANCHO,
  });
}
