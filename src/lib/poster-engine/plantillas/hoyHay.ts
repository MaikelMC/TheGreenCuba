import { CENTRO_X, MEDIDAS } from "../medidas";
import {
  FAMILIA_TITULO,
  circulo,
  dibujarTarjeta,
  dibujarTexto,
} from "../lienzo";
import { sol } from "../decoraciones";
import { partirFrase } from "../texto";
import type { ContextoPlantilla } from "../tipos";
import { APOYO_POR_PLANTILLA } from "@/lib/estados/frases";
import { TINTA_SUAVE, TINTA_TARJETA, apoyoDe } from "./comun";

const X = MEDIDAS.contenido.x;
const ANCHO = MEDIDAS.contenido.ancho;

/**
 * «HOY» y «HAY» a 288, con la tarjeta de productos disponibles.
 *
 * Los productos salen del catálogo (`places.menu`), ya filtrados por quien
 * llama: aquí solo se pintan los cuatro primeros. Si no hay ninguno, la
 * tarjeta dice cómo se rellena en vez de quedarse vacía.
 */
export function dibujarHoyHay({
  ctx,
  contenido,
  estilo,
}: ContextoPlantilla): void {
  const { principal, secundaria } = partirFrase(contenido.frase);
  const primera = (principal || "Hoy").toUpperCase();
  const segunda = secundaria.toUpperCase();

  sol(ctx, CENTRO_X, 540, 300, estilo.resalte);

  dibujarTexto(ctx, primera, {
    x: CENTRO_X,
    y: 700,
    tam: 288,
    tamMin: 110,
    peso: 800,
    familia: FAMILIA_TITULO,
    color: estilo.resalte,
    align: "center",
    maxAncho: ANCHO,
  });

  if (segunda) {
    dibujarTexto(ctx, segunda, {
      x: CENTRO_X,
      y: 960,
      tam: 288,
      tamMin: 110,
      peso: 800,
      familia: FAMILIA_TITULO,
      color: estilo.texto,
      align: "center",
      maxAncho: ANCHO,
    });
  }

  const productos = (contenido.productos ?? []).slice(0, 4);
  const filas = Math.max(1, productos.length);
  const cardY = 990;
  const cardAlto = 80 + filas * 78 + 20;

  dibujarTarjeta(ctx, {
    x: X,
    y: cardY,
    ancho: ANCHO,
    alto: cardAlto,
  });

  if (productos.length === 0) {
    dibujarTexto(ctx, "Marca lo que hoy tienes en tu catálogo", {
      x: X + 48,
      y: cardY + cardAlto / 2 + 12,
      tam: 32,
      tamMin: 22,
      peso: 600,
      color: TINTA_SUAVE,
      maxAncho: ANCHO - 96,
    });
  } else {
    productos.forEach((producto, i) => {
      const y = cardY + 46 + i * 78;
      circulo(ctx, X + 60, y + 22, 10, estilo.resalte);
      dibujarTexto(ctx, producto, {
        x: X + 92,
        y: y + 34,
        tam: 34,
        tamMin: 22,
        peso: 700,
        color: TINTA_TARJETA,
        maxAncho: ANCHO - 140,
      });
    });
  }

  const apoyo = apoyoDe(contenido, 0, APOYO_POR_PLANTILLA.hoy_hay[0] ?? "");
  if (!apoyo) return;
  dibujarTexto(ctx, apoyo, {
    x: CENTRO_X,
    y: cardY + cardAlto + 80,
    tam: 40,
    tamMin: 26,
    peso: 700,
    color: estilo.texto,
    align: "center",
    maxAncho: ANCHO,
  });
}
