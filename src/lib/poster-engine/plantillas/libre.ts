import { CENTRO_X, MEDIDAS } from "../medidas";
import {
  FAMILIA_TITULO,
  dibujarEtiqueta,
  dibujarParrafo,
} from "../lienzo";
import { quitarPalabra } from "../texto";
import type { ContextoPlantilla } from "../tipos";
import { claveDe } from "./comun";

const ANCHO = MEDIDAS.contenido.ancho;

/**
 * La frase escrita a mano: dos líneas como mucho y la palabra clave aparte.
 *
 * Si la palabra clave está dentro de la frase, se quita del texto grande para
 * no repetirla —quedaría «Hoy hay» y debajo «HOY»—. Si la frase es solo esa
 * palabra, no hay etiqueta y se pinta entera.
 */
export function dibujarLibre({
  ctx,
  contenido,
  estilo,
}: ContextoPlantilla): void {
  const clave = claveDe(contenido);
  const sinClave = quitarPalabra(contenido.frase, clave);
  const texto = sinClave || contenido.frase;

  const { finY } = dibujarParrafo(ctx, texto, {
    x: CENTRO_X,
    y: 700,
    tam: 150,
    tamMin: 56,
    peso: 800,
    familia: FAMILIA_TITULO,
    color: estilo.texto,
    align: "center",
    maxAncho: ANCHO,
    maxLineas: 2,
    interlineado: 1.02,
  });

  if (!clave || !sinClave) return;

  dibujarEtiqueta(ctx, {
    texto: clave,
    x: CENTRO_X,
    y: Math.min(finY + 180, 1400),
    tam: 76,
    relleno: estilo.resalte,
    color: estilo.textoResalte,
    rotacion: -2.5,
    maxAncho: ANCHO - 40,
  });
}
