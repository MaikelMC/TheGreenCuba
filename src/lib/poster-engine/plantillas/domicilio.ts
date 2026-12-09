import { CENTRO_X, MEDIDAS } from "../medidas";
import {
  FAMILIA_TITULO,
  dibujarEtiqueta,
  dibujarTexto,
  lineaDiscontinua,
} from "../lienzo";
import { casa, marcador } from "../decoraciones";
import { conAlfa } from "../estilos";
import { APOYO_POR_PLANTILLA } from "@/lib/estados/frases";
import type { ContextoPlantilla } from "../tipos";
import { apoyoDe } from "./comun";

const ANCHO = MEDIDAS.contenido.ancho;

/**
 * La ruta de la casa al marcador y el «GRATIS» en la etiqueta.
 *
 * El «solo hoy» va en un amarillo casi blanco (`#FEF9C3`) y no en el
 * `#FDE68A` del mockup: sobre el azul de Cielo, aquel se quedaba en 3,9:1.
 */
export function dibujarDomicilio({
  ctx,
  contenido,
  estilo,
}: ContextoPlantilla): void {
  const palabras = contenido.frase.trim().split(/\s+/);
  const primera = (palabras[0] || "Domicilio").toUpperCase();
  const segunda = (palabras[1] || "gratis").toUpperCase();
  const resto = palabras.slice(2).join(" ") || "solo hoy";

  lineaDiscontinua(
    ctx,
    { x: 300, y: 640 },
    { x: 720, y: 600 },
    conAlfa(estilo.texto, 0.45),
    9,
  );
  casa(ctx, 260, 610, 1.05, estilo.texto);
  marcador(ctx, 770, 560, 1.05, estilo.resalte);

  dibujarTexto(ctx, primera, {
    x: CENTRO_X,
    y: 990,
    tam: 144,
    tamMin: 64,
    peso: 800,
    familia: FAMILIA_TITULO,
    color: estilo.texto,
    align: "center",
    maxAncho: ANCHO,
  });

  dibujarEtiqueta(ctx, {
    texto: segunda,
    x: CENTRO_X,
    y: 1110,
    tam: 96,
    relleno: estilo.resalte,
    color: estilo.textoResalte,
    rotacion: -2,
    maxAncho: ANCHO - 40,
  });

  dibujarTexto(ctx, resto.toLowerCase(), {
    x: CENTRO_X,
    y: 1290,
    tam: 72,
    tamMin: 40,
    peso: 800,
    familia: FAMILIA_TITULO,
    color: "#FEF9C3",
    align: "center",
    maxAncho: ANCHO,
  });

  const apoyo = apoyoDe(contenido, 0, APOYO_POR_PLANTILLA.domicilio[0] ?? "");
  if (!apoyo) return;
  dibujarTexto(ctx, apoyo, {
    x: CENTRO_X,
    y: 1410,
    tam: 40,
    tamMin: 24,
    peso: 700,
    color: estilo.texto,
    align: "center",
    maxAncho: ANCHO,
  });
}
