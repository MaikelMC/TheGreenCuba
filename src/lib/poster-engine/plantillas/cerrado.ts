import { CENTRO_X, MEDIDAS } from "../medidas";
import {
  FAMILIA_TITULO,
  circulo,
  dibujarTexto,
  rrect,
} from "../lienzo";
import { APOYO_POR_PLANTILLA } from "@/lib/estados/frases";
import type { ContextoPlantilla } from "../tipos";
import { apoyoDe } from "./comun";

const ANCHO = MEDIDAS.contenido.ancho;

/**
 * El cartel colgado: dos cuerdas, el clavo y «CERRADO».
 *
 * El cartel va en el color de resalte con borde blanco, como en el mockup. La
 * hora de vuelta es editable y, si no llega, el texto queda en «Volvemos
 * mañana», sin inventar una hora.
 */
export function dibujarCerrado({
  ctx,
  contenido,
  estilo,
}: ContextoPlantilla): void {
  const clavoX = CENTRO_X;
  const clavoY = 300;
  const cartel = { x: 190, y: 400, ancho: 700, alto: 380 };

  /* Las cuerdas, primero: quedan detrás del cartel. */
  ctx.save();
  ctx.strokeStyle = estilo.texto;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(clavoX, clavoY);
  ctx.lineTo(cartel.x + 60, cartel.y + 20);
  ctx.moveTo(clavoX, clavoY);
  ctx.lineTo(cartel.x + cartel.ancho - 60, cartel.y + 20);
  ctx.stroke();
  ctx.restore();

  circulo(ctx, clavoX, clavoY, 13, estilo.texto);

  rrect(
    ctx,
    cartel.x,
    cartel.y,
    cartel.ancho,
    cartel.alto,
    40,
  );
  ctx.fillStyle = estilo.resalte;
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();

  dibujarTexto(ctx, "CERRADO", {
    x: CENTRO_X,
    y: 610,
    tam: 150,
    tamMin: 70,
    peso: 800,
    familia: FAMILIA_TITULO,
    color: estilo.textoResalte,
    align: "center",
    maxAncho: cartel.ancho - 90,
  });

  dibujarTexto(ctx, "hoy", {
    x: CENTRO_X,
    y: 900,
    tam: 132,
    tamMin: 64,
    peso: 800,
    familia: FAMILIA_TITULO,
    color: estilo.texto,
    align: "center",
    maxAncho: ANCHO,
  });

  const [vuelta = "", cierre = ""] = APOYO_POR_PLANTILLA.cerrado;
  const linea1 = apoyoDe(
    contenido,
    0,
    contenido.horaVuelta ? `${vuelta} a las ${contenido.horaVuelta}` : vuelta,
  );
  const linea2 = apoyoDe(contenido, 1, cierre);

  if (linea1) {
    dibujarTexto(ctx, linea1, {
      x: CENTRO_X,
      y: 1040,
      tam: 48,
      tamMin: 28,
      peso: 700,
      color: estilo.texto,
      align: "center",
      maxAncho: ANCHO,
    });
  }

  if (linea2) {
    dibujarTexto(ctx, linea2, {
      /* Si la primera se quitó, la segunda sube a su sitio. */
      x: CENTRO_X,
      y: linea1 ? 1140 : 1040,
      tam: 38,
      tamMin: 24,
      peso: 600,
      color: estilo.texto,
      align: "center",
      maxAncho: ANCHO,
    });
  }
}
