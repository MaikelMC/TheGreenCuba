import { conAlfa, contraste, mezclar, textoLegible } from "../estilos";
import { apoyoDe } from "../plantillas/comun";
import type { EstiloPoster } from "../tipos";
import {
  ANCHO,
  ajustar,
  caja,
  dibujarEtiqueta,
  girar,
  medirEtiqueta,
  primeroVisible,
  rellenar,
  rutaCirculo,
  rutaRrect,
  sinSombra,
  sombra,
  texto,
  trazar,
  viewBox,
  type Etiqueta,
} from "./dibujo";
import { MARGEN, apilar, zonaCentral, type MarcoV2 } from "./marco";
import type { ContextoV2, PlantillaV2 } from "./tipos";

/**
 * «Domicilio gratis hoy» (`5-domicilio-gratis-hoy.html`): el mapa con la ruta
 * de la casa al marcador, el sello «ENVÍO 0 CUP» y la moto de reparto.
 *
 * El «0» del sello es fijo porque la frase dice «gratis»; la moneda es la del
 * negocio (CUP si no tiene otra).
 */

const CONTENIDO = ANCHO - MARGEN * 2;

function colores(estilo: EstiloPoster, defecto: boolean) {
  if (defecto) {
    return {
      mapa: "rgba(255,255,255,.1)",
      mapaBorde: "rgba(255,255,255,.22)",
      calles: "rgba(255,255,255,.16)",
      casa: "#1E40AF",
      trazo: "#FFFFFF",
      centro: "#1E3A8A",
      selloTexto: "#1E3A8A",
      sombraSello: "rgba(30,58,138,.35)",
      velocidad: "#BFDBFE",
      sombraEtiqueta: "rgba(30,58,138,.4)",
      cuando: "#FDE68A",
      acento: "#FDE68A",
    };
  }
  /* Con Limón o Papel el acento 2 casi no se separa del fondo: la ruta, el
     marcador, el sello y la caja pasan al resalte. */
  const acento = primeroVisible(estilo.fondo, [estilo.acento2], estilo.resalte);
  /* El texto del sello va en el fondo, como pide el diseño, salvo que no se
     lea sobre el acento 2 (Papel: naranja claro sobre crema). */
  const selloTexto =
    contraste(acento, estilo.fondo) >= 3 ? estilo.fondo : textoLegible(acento);
  return {
    mapa: conAlfa(estilo.texto, 0.1),
    mapaBorde: conAlfa(estilo.texto, 0.22),
    calles: conAlfa(estilo.texto, 0.16),
    casa: mezclar(estilo.fondo, -0.25),
    trazo: estilo.texto,
    centro: estilo.fondo,
    selloTexto,
    sombraSello: "rgba(0,0,0,.25)",
    velocidad: conAlfa(estilo.texto, 0.7),
    sombraEtiqueta: "rgba(0,0,0,.25)",
    /* «solo hoy» es texto: en estilos claros el acento 2 no se lee. */
    cuando: contraste(acento, estilo.fondo) >= 3 ? acento : estilo.resalte,
    acento,
  };
}

function adorno(
  ctx: CanvasRenderingContext2D,
  c: ReturnType<typeof colores>,
  moneda: string,
): void {
  const acento2 = c.acento;
  /* Tarjeta del mapa: 304 × 168 con borde de 1 px; el SVG va dentro del borde
     y se recorta a la esquina interior. */
  const mapa = rutaRrect(MARGEN, 78, CONTENIDO, 168, 22);
  rellenar(ctx, mapa, c.mapa);
  ctx.save();
  ctx.clip(rutaRrect(MARGEN + 1, 79, CONTENIDO - 2, 166, 21));
  viewBox(ctx, MARGEN + 1, 79, 1);
  trazar(ctx, "M-10 40H320M-10 112H320M70 -10V180M190 -10V180M250 -10V180", {
    color: c.calles,
    ancho: 10,
    cap: "round",
  });
  trazar(ctx, "M40 140C80 110 70 70 130 70S200 40 252 34", {
    color: acento2,
    ancho: 3.5,
    cap: "round",
    guion: [8, 8],
  });
  const casa = rutaRrect(22, 124, 30, 26, 5);
  rellenar(ctx, casa, c.casa);
  trazar(ctx, casa, { color: c.trazo, ancho: 2.2 });
  trazar(ctx, "M18 128l19-16 19 16", { color: c.trazo, ancho: 2.2, join: "round" });
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = c.mapaBorde;
  ctx.lineWidth = 1;
  ctx.stroke(rutaRrect(MARGEN + 0.5, 78.5, CONTENIDO - 1, 167, 21.5));
  ctx.restore();

  /* Marcador, en su pose final (sin el salto de la animación). */
  ctx.save();
  viewBox(ctx, 260, 84, 40 / 24);
  const pin = new Path2D("M12 29s10-10 10-17A10 10 0 0 0 2 12c0 7 10 17 10 17z");
  rellenar(ctx, pin, acento2);
  trazar(ctx, pin, { color: c.trazo, ancho: 1.5 });
  rellenar(ctx, rutaCirculo(12, 12, 4), c.centro);
  ctx.restore();

  /* Sello «ENVÍO 0 CUP», girado −10°. */
  ctx.save();
  girar(ctx, -10, 46 + 32, 88 + 32);
  sombra(ctx, c.sombraSello, 18, 8, -10);
  rellenar(ctx, rutaCirculo(78, 120, 32), acento2);
  sinSombra(ctx);
  const chica = { tam: 8, peso: 900, ls: 1 } as const;
  const cero = { tam: 19, peso: 900 } as const;
  const alto = caja(8).alto * 2 + 19;
  let y = 120 - alto / 2;
  texto(ctx, "ENVÍO", 78, y + caja(8).base, chica, c.selloTexto, "center");
  y += caja(8).alto;
  texto(ctx, "0", 78, y + caja(19, 1).base, cero, c.selloTexto, "center");
  y += 19;
  const letraMoneda = ajustar(ctx, moneda, chica, 48);
  texto(ctx, moneda, 78, y + caja(8).base, letraMoneda, c.selloTexto, "center");
  ctx.restore();

  /* Moto, en reposo: sin desplazamiento y con las líneas de velocidad. */
  ctx.save();
  viewBox(ctx, ANCHO - 20 - 132, 214, 1);
  trazar(ctx, "M4 40h18M0 52h14M8 64h16", { color: c.velocidad, ancho: 3, cap: "round" });
  const cuadro = { color: c.trazo, ancho: 3, cap: "round", join: "round" } as const;
  trazar(ctx, rutaCirculo(40, 68, 13), cuadro);
  trazar(ctx, rutaCirculo(104, 68, 13), cuadro);
  trazar(ctx, "M40 68h26l14-24h16l8 24", cuadro);
  trazar(ctx, "M90 44l6-14h10", cuadro);
  const caja2 = rutaRrect(30, 26, 34, 28, 5);
  rellenar(ctx, caja2, acento2);
  trazar(ctx, caja2, { color: c.trazo, ancho: 2.5 });
  trazar(ctx, "M30 36h34", { color: c.centro, ancho: 2 });
  ctx.restore();
}

function dibujar({ ctx, contenido, estilo, defecto }: ContextoV2): MarcoV2 {
  const c = colores(estilo, defecto);
  const moneda = (contenido.moneda || "CUP").toUpperCase();
  adorno(ctx, c, moneda);

  const palabras = contenido.frase.trim().split(/\s+/);
  const primera = (palabras[0] || "Domicilio").toUpperCase();
  const segunda = (palabras[1] || "gratis").toUpperCase();
  const cuando = contenido.cuando?.trim() ?? "solo hoy";
  const linea = apoyoDe(contenido, 0, "Pide por WhatsApp y te lo llevamos");

  const letraPrimera = ajustar(ctx, primera, { tam: 46, peso: 900, ls: -2 }, CONTENIDO);
  const etiqueta: Etiqueta = {
    cadena: segunda,
    letra: ajustar(ctx, segunda, { tam: 60, peso: 900, ls: -2 }, CONTENIDO - 36),
    lh: 1.05,
    padX: 18,
    padY: 5,
    radio: 16,
    relleno: estilo.resalte,
    color: estilo.textoResalte,
    giro: -3,
    sombra: { color: c.sombraEtiqueta, desenfoque: 28, y: 12 },
  };
  const letraCuando = ajustar(ctx, cuando, { tam: 32, peso: 900, ls: -0.5 }, CONTENIDO);
  const letraLinea = ajustar(ctx, linea, { tam: 15, peso: 700 }, CONTENIDO);

  const bloques = [
    { alto: letraPrimera.tam },
    { alto: medirEtiqueta(ctx, etiqueta).alto },
    ...(cuando ? [{ alto: caja(letraCuando.tam).alto, mt: 8 }] : []),
    ...(linea ? [{ alto: caja(letraLinea.tam).alto }] : []),
  ];
  const [yPrimera = 0, yEtiqueta = 0, ...resto] = apilar(bloques, {
    gap: 8,
    zona: zonaCentral(),
    modo: "abajo",
    padAbajo: 30,
  });

  texto(ctx, primera, MARGEN, yPrimera + caja(letraPrimera.tam, 1).base, letraPrimera, estilo.texto);
  dibujarEtiqueta(ctx, etiqueta, MARGEN, yEtiqueta);
  let i = 0;
  if (cuando) {
    const y = resto[i++] ?? 0;
    texto(ctx, cuando, MARGEN, y + caja(letraCuando.tam).base, letraCuando, c.cuando);
  }
  if (linea) {
    const y = resto[i] ?? 0;
    ctx.save();
    ctx.globalAlpha = 0.92;
    texto(ctx, linea, MARGEN, y + caja(letraLinea.tam).base, letraLinea, estilo.texto);
    ctx.restore();
  }

  return { buscanos: conAlfa(estilo.texto, 0.9) };
}

export const domicilioV2: PlantillaV2 = { estilo: "cielo", dibujar };
