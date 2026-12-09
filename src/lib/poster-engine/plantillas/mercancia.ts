import { CENTRO_X, MEDIDAS } from "../medidas";
import {
  FAMILIA_TITULO,
  dibujarChips,
  dibujarEtiqueta,
  dibujarTexto,
} from "../lienzo";
import { cajaAbierta, halo } from "../decoraciones";
import { partirFrase } from "../texto";
import type { ContextoPlantilla } from "../tipos";
import { APOYO_POR_PLANTILLA } from "@/lib/estados/frases";
import { apoyoDe, etiquetasDe } from "./comun";

const ANCHO = MEDIDAS.contenido.ancho;

/**
 * La caja ilustrada, «LLEGÓ» en la etiqueta y la mercancía nueva debajo.
 *
 * El brillo y los destellos se tiñen del resalte del estilo, así que la
 * plantilla funciona igual en Noche que en Rosa sin preparar dos versiones.
 */
export function dibujarMercancia({
  ctx,
  contenido,
  estilo,
}: ContextoPlantilla): void {
  const { principal, secundaria } = partirFrase(contenido.frase);
  const etiqueta = (principal || "Llegó").toUpperCase();
  const grande = contenido.subtitulo ?? `${secundaria || "mercancía"} nueva`;

  halo(ctx, CENTRO_X, 610, 520, estilo.resalte);
  cajaAbierta(ctx, CENTRO_X, 520, 1.15, estilo.texto);

  dibujarEtiqueta(ctx, {
    texto: etiqueta,
    x: CENTRO_X,
    y: 900,
    tam: 72,
    relleno: estilo.resalte,
    color: estilo.textoResalte,
    rotacion: -2.5,
    maxAncho: ANCHO - 80,
  });

  dibujarTexto(ctx, grande.toLowerCase(), {
    x: CENTRO_X,
    y: 1040,
    tam: 96,
    tamMin: 46,
    peso: 800,
    familia: FAMILIA_TITULO,
    color: estilo.texto,
    align: "center",
    maxAncho: ANCHO,
  });

  dibujarChips(ctx, {
    chips: etiquetasDe(contenido, []),
    x: MEDIDAS.contenido.x,
    y: 1130,
    maxAncho: ANCHO,
    tam: 30,
    relleno: estilo.etiquetaFondo,
    color: estilo.etiquetaTexto,
    centrado: true,
  });

  const apoyo = apoyoDe(contenido, 0, APOYO_POR_PLANTILLA.mercancia[0] ?? "");
  if (!apoyo) return;
  dibujarTexto(ctx, apoyo, {
    x: CENTRO_X,
    y: 1400,
    tam: 40,
    tamMin: 26,
    peso: 700,
    color: estilo.texto,
    align: "center",
    maxAncho: ANCHO,
  });
}
