import { formatearHora } from "@/lib/estados/franjas";
import { conAlfa, textoLegible } from "../estilos";
import { partirFrase } from "../texto";
import { apoyoDe } from "../plantillas/comun";
import type { EstiloPoster } from "../tipos";
import {
  ANCHO,
  ajustar,
  caja,
  dibujarEtiqueta,
  etiquetaSobreBlanco,
  girar,
  masContraste,
  medir,
  medirEtiqueta,
  primeroVisible,
  rellenar,
  rutaCirculo,
  rutaRrect,
  sinSombra,
  sombra,
  texto,
  tintaSobreBlanco,
  trazar,
  viewBox,
  type Etiqueta,
  type Letra,
} from "./dibujo";
import { MARGEN, apilar, zonaCentral, type MarcoV2 } from "./marco";
import type { ContextoV2, PlantillaV2 } from "./tipos";

/**
 * «Turnos disponibles» (`2-turnos-disponibles.html`): el calendario con el
 * reloj arriba a la derecha y la agenda del día con una fila por hora.
 *
 * El adorno es neutro a propósito —calendario, reloj, destellos—: vale para
 * cualquier negocio que dé citas, no solo para una barbería.
 */

const MAX_HORAS = 4;
const CONTENIDO = ANCHO - MARGEN * 2;

function colores(estilo: EstiloPoster, defecto: boolean) {
  if (defecto) {
    return {
      circulo: "#FBCFE8",
      calendario: "#BE185D",
      anillas: "#831843",
      rejilla: "#FBCFE8",
      relojFondo: "#FCE7F3",
      relojBorde: "#BE185D",
      agujas: "#831843",
      destellos: ["#BE185D", "#DB2777", "#F472B6"],
      cabecera: "#831843",
      cabeceraTexto: "#FFFFFF",
      cabeceraIcono: "#FBCFE8",
      iconoHora: "#BE185D",
      hora: "#831843",
      separador: "#FBCFE8",
      sombraTarjeta: "rgba(131,24,67,.16)",
      sombraEtiqueta: "rgba(131,24,67,.3)",
      cupos: "#FBCFE8",
      cuposTexto: "#831843",
    };
  }
  /* Anillas y cabecera de la agenda van sobre blanco; las agujas, sobre el
     fondo (el reloj se rellena con él). Cada uno toma, entre el texto y el
     texto del resalte, el que más se ve donde va. */
  const sobreBlanco = masContraste("#FFFFFF", estilo.texto, estilo.textoResalte);
  const calendario = primeroVisible("#FFFFFF", [estilo.resalte, sobreBlanco], sobreBlanco);
  const cabeceraTexto = textoLegible(sobreBlanco);
  return {
    circulo: estilo.etiquetaFondo,
    calendario,
    anillas: sobreBlanco,
    rejilla: etiquetaSobreBlanco(estilo),
    relojFondo: estilo.fondo,
    relojBorde: estilo.resalte,
    agujas: masContraste(estilo.fondo, estilo.texto, estilo.textoResalte),
    destellos: [estilo.resalte, estilo.resalte, estilo.acento2],
    cabecera: sobreBlanco,
    cabeceraTexto,
    cabeceraIcono: conAlfa(cabeceraTexto, 0.75),
    iconoHora: calendario,
    hora: tintaSobreBlanco(estilo),
    separador: etiquetaSobreBlanco(estilo),
    sombraTarjeta: "rgba(0,0,0,.14)",
    sombraEtiqueta: "rgba(0,0,0,.22)",
    cupos: estilo.etiquetaFondo,
    cuposTexto: estilo.etiquetaTexto,
  };
}

function adorno(ctx: CanvasRenderingContext2D, c: ReturnType<typeof colores>): void {
  rellenar(ctx, rutaCirculo(310, 60, 130), c.circulo);

  ctx.save();
  viewBox(ctx, ANCHO - 6 - 170, 58, 170 / 140);

  ctx.save();
  girar(ctx, -8, 60, 66);
  const hoja = rutaRrect(14, 24, 84, 84, 14);
  rellenar(ctx, hoja, "#FFFFFF");
  trazar(ctx, hoja, { color: c.calendario, ancho: 2.4 });
  rellenar(ctx, "M14 38a14 14 0 0 1 14-14h56a14 14 0 0 1 14 14v8H14z", c.calendario);
  trazar(ctx, "M36 16v16M76 16v16", { color: c.anillas, ancho: 3.2, cap: "round" });
  for (const [x, y] of [
    [26, 56], [44, 56], [62, 56], [26, 74], [62, 74], [26, 92], [44, 92],
  ] as const) {
    rellenar(ctx, rutaRrect(x, y, 12, 10, 3), c.rejilla);
  }
  rellenar(ctx, rutaRrect(42, 72, 16, 14, 4), c.calendario);
  trazar(ctx, "M46 79l3 3 5-6", { color: "#FFFFFF", ancho: 2, cap: "round", join: "round" });
  ctx.restore();

  const reloj = rutaCirculo(104, 100, 24);
  rellenar(ctx, reloj, c.relojFondo);
  trazar(ctx, reloj, { color: c.relojBorde, ancho: 2.4 });
  trazar(ctx, "M104 86v14l9 6", { color: c.agujas, ancho: 2.6, cap: "round", join: "round" });

  const [d1 = "", d2 = "", d3 = ""] = c.destellos;
  rellenar(ctx, "M118 18l3 8 8 3-8 3-3 8-3-8-8-3 8-3z", d1);
  rellenar(ctx, "M16 112l2 6 6 2-6 2-2 6-2-6-6-2 6-2z", d2);
  rellenar(ctx, "M100 120l2 5 5 2-5 2-2 5-2-5-5-2 5-2z", d3);
  ctx.restore();
}

function dibujar({ ctx, contenido, estilo, defecto }: ContextoV2): MarcoV2 {
  const c = colores(estilo, defecto);
  adorno(ctx, c);

  const { principal, secundaria } = partirFrase(contenido.frase);
  const palabra = (principal || "Turnos").toUpperCase();
  const sub = (secundaria || "disponibles").toLowerCase();
  const horas = (contenido.horas ?? [])
    .slice(0, MAX_HORAS)
    .map((h) => formatearHora(h).toLowerCase())
    .filter(Boolean);
  const dia = (contenido.dia || "HOY").toUpperCase();
  const cupos = contenido.cuposLimitados ?? true;
  const linea = apoyoDe(contenido, 0, "Reserva el tuyo por WhatsApp");

  const etiqueta: Etiqueta = {
    cadena: palabra,
    letra: ajustar(ctx, palabra, { tam: 50, peso: 900, ls: -1.5 }, CONTENIDO - 32),
    lh: 1.1,
    padX: 16,
    padY: 5,
    radio: 16,
    relleno: estilo.resalte,
    color: estilo.textoResalte,
    giro: -2,
    sombra: { color: c.sombraEtiqueta, desenfoque: 24, y: 10 },
  };
  const letraSub = ajustar(ctx, sub, { tam: 30, peso: 800, ls: -0.6 }, CONTENIDO);

  /* Con 3 o 4 horas las filas se aprietan para que la columna no suba hasta
     la cabecera. */
  const apretado = horas.length >= 3;
  const padFila = apretado ? 5 : 8;
  const letraHora = { tam: apretado ? 20 : 22, peso: 900 } as const;
  const libre = { tam: 12, peso: 800 } as const;
  const altoChip = caja(12).alto + 8;
  const contenidoFila = Math.max(18, caja(letraHora.tam).alto, altoChip);
  const altoFila = contenidoFila + padFila * 2;
  const cuerpo = horas.length > 0 ? 12 + horas.length * altoFila + (horas.length - 1) : 0;
  const varios = (contenido.dias ?? []).slice(0, 3);
  const tarjetaAlto = varios.length > 1 ? altoVariosDias(varios) : 40 + cuerpo;

  const letraCupos = { tam: 13, peso: 800 } as const;
  const cuposAlto = Math.max(14, caja(13).alto) + 12;
  const letraLinea = ajustar(ctx, linea, { tam: 15, peso: 700 }, CONTENIDO);

  const [yEtiqueta = 0, ySub = 0, yTarjeta = 0, ...resto] = apilar(
    [
      { alto: medirEtiqueta(ctx, etiqueta).alto },
      { alto: caja(letraSub.tam).alto },
      { alto: tarjetaAlto, mt: 12 },
      ...(cupos ? [{ alto: cuposAlto, mt: 8 }] : []),
      ...(linea ? [{ alto: caja(letraLinea.tam).alto, mt: 4 }] : []),
    ],
    { gap: 6, zona: zonaCentral(), modo: "abajo", padAbajo: 20 },
  );
  const yCupos = cupos ? resto[0] : undefined;
  const yLinea = linea ? resto[cupos ? 1 : 0] : undefined;

  dibujarEtiqueta(ctx, etiqueta, MARGEN, yEtiqueta);
  texto(ctx, sub, MARGEN, ySub + caja(letraSub.tam).base, letraSub, estilo.texto);

  /* ── Agenda ── */
  if (varios.length > 1) {
    agendaVariosDias(ctx, c, varios, yTarjeta, tarjetaAlto);
  } else {
    agendaUnDia(ctx, c, dia, horas, yTarjeta, tarjetaAlto, letraHora, altoFila, altoChip, libre);
  }

  /* ── Cupos limitados ── */
  if (yCupos !== undefined) {
    const ancho = 12 + 14 + 6 + medir(ctx, "Cupos limitados", letraCupos) + 12;
    rellenar(ctx, rutaRrect(MARGEN, yCupos, ancho, cuposAlto, cuposAlto / 2), c.cupos);
    ctx.save();
    viewBox(ctx, MARGEN + 12, yCupos + (cuposAlto - 14) / 2, 14 / 24);
    const sol = { color: c.cuposTexto, ancho: 2.6, cap: "round", join: "round" } as const;
    trazar(ctx, "M12 3v3M12 18v3M3 12h3M18 12h3", sol);
    trazar(ctx, rutaCirculo(12, 12, 4), sol);
    ctx.restore();
    texto(
      ctx,
      "Cupos limitados",
      MARGEN + 12 + 14 + 6,
      yCupos + 6 + (cuposAlto - 12 - caja(13).alto) / 2 + caja(13).base,
      letraCupos,
      c.cuposTexto,
    );
  }

  if (yLinea !== undefined) {
    texto(ctx, linea, MARGEN, yLinea + caja(letraLinea.tam).base, letraLinea, estilo.texto);
  }

  return {};
}

type Colores = ReturnType<typeof colores>;

/** La tarjeta blanca con sombra y, recortadas por ella, las franjas de cabecera. */
function tarjeta(
  ctx: CanvasRenderingContext2D,
  c: Colores,
  yTarjeta: number,
  alto: number,
  franjas: readonly { y: number; alto: number }[],
): void {
  const marco = rutaRrect(MARGEN, yTarjeta, CONTENIDO, alto, 20);
  ctx.save();
  sombra(ctx, c.sombraTarjeta, 30, 14);
  rellenar(ctx, marco, "#FFFFFF");
  sinSombra(ctx);
  ctx.clip(marco);
  for (const f of franjas) {
    rellenar(ctx, `M${MARGEN} ${f.y}h${CONTENIDO}v${f.alto}H${MARGEN}z`, c.cabecera);
  }
  ctx.restore();
}

/** Texto del día centrado en vertical dentro de su franja, con el icono a la derecha. */
function cabeceraDia(
  ctx: CanvasRenderingContext2D,
  c: Colores,
  dia: string,
  y: number,
  alto: number,
  tam: number,
): void {
  const icono = Math.min(20, alto - 8);
  const letra = ajustar(ctx, dia, { tam, peso: 900, ls: 3 }, CONTENIDO - 32 - icono - 10);
  texto(
    ctx,
    dia,
    MARGEN + 16,
    y + (alto - caja(letra.tam).alto) / 2 + caja(letra.tam).base,
    letra,
    c.cabeceraTexto,
  );
  ctx.save();
  viewBox(ctx, MARGEN + CONTENIDO - 16 - icono, y + (alto - icono) / 2, icono / 24);
  const trazo = { color: c.cabeceraIcono, ancho: 2, cap: "round", join: "round" } as const;
  trazar(ctx, rutaRrect(3, 5, 18, 16, 3), trazo);
  trazar(ctx, "M8 3v4M16 3v4M3 10h18", trazo);
  ctx.restore();
}

/* Varios días: franja de 26 por día y sus horas en chips de 4 columnas. */
const FRANJA = 26;
const COLS = 4;
const CHIP_ALTO = 24;
const CHIP_GAP = 6;
const PAD_BLOQUE = 8;

function filasDe(horas: readonly string[]): number {
  return Math.max(1, Math.ceil(Math.min(horas.length, MAX_HORAS) / COLS));
}

function altoBloque(horas: readonly string[]): number {
  const filas = filasDe(horas);
  return FRANJA + PAD_BLOQUE + filas * CHIP_ALTO + (filas - 1) * CHIP_GAP + PAD_BLOQUE;
}

function altoVariosDias(dias: NonNullable<ContextoV2["contenido"]["dias"]>): number {
  return dias.reduce((total, d) => total + altoBloque(d.horas), 0);
}

function agendaVariosDias(
  ctx: CanvasRenderingContext2D,
  c: Colores,
  dias: NonNullable<ContextoV2["contenido"]["dias"]>,
  yTarjeta: number,
  alto: number,
): void {
  const tops: number[] = [];
  let y = yTarjeta;
  for (const d of dias) {
    tops.push(y);
    y += altoBloque(d.horas);
  }
  tarjeta(ctx, c, yTarjeta, alto, tops.map((t) => ({ y: t, alto: FRANJA })));

  const interior = CONTENIDO - 32;
  const chipAncho = (interior - CHIP_GAP * (COLS - 1)) / COLS;
  const letraChip = { tam: 12, peso: 900 } as const;

  dias.forEach((d, i) => {
    const top = tops[i] ?? yTarjeta;
    cabeceraDia(ctx, c, (d.dia || "HOY").toUpperCase(), top, FRANJA, 13);

    const horas = d.horas
      .slice(0, MAX_HORAS)
      .map((h) => formatearHora(h).toLowerCase())
      .filter(Boolean);
    horas.forEach((hora, j) => {
      const x = MARGEN + 16 + (j % COLS) * (chipAncho + CHIP_GAP);
      const yChip = top + FRANJA + PAD_BLOQUE + Math.floor(j / COLS) * (CHIP_ALTO + CHIP_GAP);
      rellenar(ctx, rutaRrect(x, yChip, chipAncho, CHIP_ALTO, CHIP_ALTO / 2), "#DCFCE7");
      const letra = ajustar(ctx, hora, letraChip, chipAncho - 8);
      texto(
        ctx,
        hora,
        x + chipAncho / 2,
        yChip + (CHIP_ALTO - caja(letra.tam).alto) / 2 + caja(letra.tam).base,
        letra,
        "#166534",
        "center",
      );
    });
  });
}

function agendaUnDia(
  ctx: CanvasRenderingContext2D,
  c: Colores,
  dia: string,
  horas: readonly string[],
  yTarjeta: number,
  tarjetaAlto: number,
  letraHora: Letra,
  altoFila: number,
  altoChip: number,
  libre: Letra,
): void {
  tarjeta(ctx, c, yTarjeta, tarjetaAlto, [{ y: yTarjeta, alto: 40 }]);
  cabeceraDia(ctx, c, dia, yTarjeta, 40, 16);

  horas.forEach((hora, i) => {
    const top = yTarjeta + 40 + 6 + i * (altoFila + 1);
    const medio = top + altoFila / 2;
    ctx.save();
    viewBox(ctx, MARGEN + 16, medio - 9, 18 / 24);
    const reloj = { color: c.iconoHora, ancho: 2.2, cap: "round" } as const;
    trazar(ctx, rutaCirculo(12, 12, 9), reloj);
    trazar(ctx, "M12 7v5l3 2", reloj);
    ctx.restore();

    const chipAncho = medir(ctx, "Libre", libre) + 20;
    const chipX = MARGEN + CONTENIDO - 16 - chipAncho;
    const maxHora = chipX - (MARGEN + 16 + 28) - 10;
    const lh = ajustar(ctx, hora, letraHora, maxHora);
    texto(ctx, hora, MARGEN + 16 + 28, medio - caja(lh.tam).alto / 2 + caja(lh.tam).base, lh, c.hora);

    rellenar(ctx, rutaRrect(chipX, medio - altoChip / 2, chipAncho, altoChip, altoChip / 2), "#DCFCE7");
    texto(ctx, "Libre", chipX + 10, medio - altoChip / 2 + 4 + caja(12).base, libre, "#166534");

    if (i < horas.length - 1) {
      const y = top + altoFila + 0.5;
      trazar(ctx, `M${MARGEN + 16} ${y}H${MARGEN + CONTENIDO - 16}`, {
        color: c.separador,
        ancho: 1,
        guion: [3, 3],
      });
    }
  });
}

export const turnosV2: PlantillaV2 = { estilo: "rosa", dibujar };
