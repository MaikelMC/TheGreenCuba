import { MEDIDAS } from "../medidas";
import {
  FAMILIA_TITULO,
  dibujarChips,
  dibujarEtiqueta,
  dibujarTexto,
} from "../lienzo";
import { circulosDeFondo, avion } from "../decoraciones";
import { conAlfa } from "../estilos";
import { partirFrase } from "../texto";
import type { ContextoPlantilla } from "../tipos";
import {
  APOYO_POR_PLANTILLA,
  CHIPS_POR_PLANTILLA,
} from "@/lib/estados/frases";
import { apoyoDe, etiquetasDe } from "./comun";

const X = MEDIDAS.contenido.x;
const ANCHO = MEDIDAS.contenido.ancho;

/**
 * «REMESAS» grande, «ACTIVAS» en la etiqueta girada y el avión de papel.
 *
 * La frase editada manda: la primera palabra va en grande y el resto en la
 * etiqueta. Si solo hay una, la etiqueta queda con la palabra clave.
 */
export function dibujarRemesas({
  ctx,
  contenido,
  estilo,
}: ContextoPlantilla): void {
  const { principal, secundaria } = partirFrase(contenido.frase);
  const palabra = (principal || "Remesas").toUpperCase();
  const resto = (secundaria || "activas").toUpperCase();

  circulosDeFondo(ctx, estilo.texto);
  avion(ctx, 800, 610, 1.15, conAlfa(estilo.texto, 0.18));

  dibujarTexto(ctx, palabra, {
    x: X,
    y: 760,
    tam: 174,
    tamMin: 78,
    peso: 800,
    familia: FAMILIA_TITULO,
    color: estilo.texto,
    maxAncho: ANCHO,
  });

  dibujarEtiqueta(ctx, {
    texto: resto,
    x: X + 190,
    y: 840,
    tam: 64,
    relleno: estilo.resalte,
    color: estilo.textoResalte,
    rotacion: -2.5,
    maxAncho: ANCHO - 20,
  });

  const apoyo = apoyoDe(
    contenido,
    0,
    contenido.subtitulo ?? APOYO_POR_PLANTILLA.remesas[0] ?? "",
  );
  if (apoyo) {
    dibujarTexto(ctx, apoyo, {
      x: X,
      y: 980,
      tam: 52,
      tamMin: 34,
      peso: 700,
      color: estilo.texto,
      maxAncho: ANCHO,
    });
  }

  dibujarChips(ctx, {
    chips: etiquetasDe(contenido, CHIPS_POR_PLANTILLA.remesas ?? []),
    x: X,
    y: 1060,
    maxAncho: ANCHO,
    tam: 30,
    relleno: estilo.etiquetaFondo,
    color: estilo.etiquetaTexto,
  });
}
