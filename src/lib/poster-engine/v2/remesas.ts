import { conAlfa, contraste, mezclar } from "../estilos";
import { partirFrase } from "../texto";
import type { EstiloPoster } from "../tipos";
import {
  ANCHO,
  ajustar,
  caja,
  dibujarEtiqueta,
  medir,
  medirEtiqueta,
  primeroVisible,
  rellenar,
  rutaCirculo,
  rutaRrect,
  texto,
  trazar,
  viewBox,
  type Etiqueta,
  type Letra,
} from "./dibujo";
import { MARGEN, apilar, zonaCentral, type MarcoV2 } from "./marco";
import type { ContextoV2, PlantillaV2 } from "./tipos";

/**
 * «Remesas activas» (`1-remesas-activas.html`): el globo con tres rutas que
 * llegan a Cuba, la línea de países de origen y la fila de monedas.
 */

const CONTENIDO = ANCHO - MARGEN * 2;

export const MONEDAS_REMESAS = ["USD", "EUR", "USDT", "CUP", "MLC"] as const;
export type MonedaRemesa = (typeof MONEDAS_REMESAS)[number];
export const PAISES_POR_DEFECTO = ["EE. UU.", "España", "México"] as const;
export const MONEDAS_POR_DEFECTO: readonly MonedaRemesa[] = ["USD", "EUR", "USDT", "CUP"];

interface Moneda {
  simbolo: string;
  tam: number;
  /** USDT y CUP llevan sus colores en todos los estilos. */
  fijo?: { relleno: string; aro: string; borde: string; texto: string };
}

const MONEDAS: Record<MonedaRemesa, Moneda> = {
  USD: { simbolo: "$", tam: 20 },
  EUR: { simbolo: "€", tam: 20 },
  USDT: {
    simbolo: "₮",
    tam: 20,
    fijo: { relleno: "#2DD4BF", aro: "#99F6E4", borde: "#0F766E", texto: "#134E4A" },
  },
  CUP: {
    simbolo: "CUP",
    tam: 14,
    fijo: { relleno: "#FFFFFF", aro: "#DCFCE7", borde: "#15803D", texto: "#14532D" },
  },
  MLC: { simbolo: "MLC", tam: 14 },
};

function esMoneda(valor: string): valor is MonedaRemesa {
  return (MONEDAS_REMESAS as readonly string[]).includes(valor);
}

function colores(estilo: EstiloPoster, defecto: boolean) {
  if (defecto) {
    return {
      claro: "#FDE68A",
      acento: "#86EFAC",
      recibe: "#BBF7D0",
      aro: "#FDE68A",
      borde: "#CA8A04",
    };
  }
  const recibe = mezclar(estilo.acento2, 0.3);
  return {
    claro: mezclar(estilo.resalte, 0.35),
    acento: primeroVisible(estilo.fondo, [estilo.acento2], conAlfa(estilo.texto, 0.25)),
    /* Es texto: si el acento aclarado no se lee sobre el fondo, el texto. */
    recibe: contraste(recibe, estilo.fondo) >= 3 ? recibe : conAlfa(estilo.texto, 0.8),
    aro: mezclar(estilo.resalte, 0.35),
    borde: mezclar(estilo.resalte, -0.25),
  };
}

function adorno(
  ctx: CanvasRenderingContext2D,
  estilo: EstiloPoster,
  c: ReturnType<typeof colores>,
): void {
  ctx.save();
  viewBox(ctx, 0, 56, 1);

  const globo = rutaCirculo(262, 120, 88);
  rellenar(ctx, globo, conAlfa(estilo.texto, 0.04));
  trazar(ctx, globo, { color: conAlfa(estilo.texto, 0.28), ancho: 1.2 });

  /* Meridianos y paralelos recortados al globo, en reposo (sin girar). */
  ctx.save();
  ctx.clip(globo);
  const fina = { color: conAlfa(estilo.texto, 0.16), ancho: 1 };
  const meridianos = new Path2D();
  meridianos.ellipse(262, 120, 30, 88, 0, 0, Math.PI * 2);
  meridianos.moveTo(262 + 62, 120);
  meridianos.ellipse(262, 120, 62, 88, 0, 0, Math.PI * 2);
  trazar(ctx, meridianos, fina);
  trazar(ctx, "M262 32V208M170 76H354M170 120H354M170 164H354", fina);
  ctx.restore();

  /* Rutas discontinuas, con el trazo en su desplazamiento 0. */
  trazar(ctx, "M226 78Q150 40 64 142", { color: estilo.resalte, ancho: 2, cap: "round", guion: [6, 6] });
  trazar(ctx, "M300 100Q170 30 64 142", { color: c.claro, ancho: 1.6, cap: "round", guion: [6, 6] });
  trazar(ctx, "M238 176Q150 190 64 142", { color: c.acento, ancho: 1.8, cap: "round", guion: [6, 6] });
  rellenar(ctx, rutaCirculo(226, 78, 4.5), estilo.resalte);
  rellenar(ctx, rutaCirculo(300, 100, 4.5), c.claro);
  rellenar(ctx, rutaCirculo(238, 176, 4.5), c.acento);

  rellenar(ctx, "M64 156s-14-14-14-24a14 14 0 0 1 28 0c0 10-14 24-14 24z", estilo.resalte);
  rellenar(ctx, rutaCirculo(64, 132, 5), estilo.fondo);
  texto(ctx, "CUBA", 84, 168, { tam: 11, peso: 800, ls: 1.5 }, estilo.texto);
  ctx.restore();
}

/**
 * «₮» no está en el subconjunto latino de Inter. Se dibuja como la letra «T»
 * con las dos barras inclinadas que la cruzan, que es como lo trae la fuente.
 */
function tether(ctx: CanvasRenderingContext2D, cx: number, base: number, letra: Letra, color: string): void {
  texto(ctx, "T", cx, base, letra, color, "center");
  const alto = letra.tam * 0.727;
  const medio = base - alto * 0.5;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = letra.tam * 0.12;
  ctx.beginPath();
  for (const d of [-0.11, 0.11]) {
    const y = medio + d * letra.tam;
    ctx.moveTo(cx - letra.tam * 0.24, y + letra.tam * 0.07);
    ctx.lineTo(cx + letra.tam * 0.24, y - letra.tam * 0.07);
  }
  ctx.stroke();
  ctx.restore();
}

function moneda(
  ctx: CanvasRenderingContext2D,
  codigo: MonedaRemesa,
  x: number,
  y: number,
  estilo: EstiloPoster,
  c: ReturnType<typeof colores>,
): void {
  const m = MONEDAS[codigo];
  const p = m.fijo ?? {
    relleno: estilo.resalte,
    aro: c.aro,
    borde: c.borde,
    texto: estilo.textoResalte,
  };
  const cx = x + 23;
  const cy = y + 23;
  rellenar(ctx, rutaCirculo(cx, cy, 23), p.relleno);
  /* `inset 0 0 0 3px aro, inset 0 0 0 5px borde`: el aro tapa los 3 px de
     fuera del borde, que queda visible de 3 a 5 px. */
  const borde = rutaCirculo(cx, cy, 23);
  borde.addPath(rutaCirculo(cx, cy, 18));
  ctx.fillStyle = p.borde;
  ctx.fill(borde, "evenodd");
  const aro = rutaCirculo(cx, cy, 23);
  aro.addPath(rutaCirculo(cx, cy, 20));
  ctx.fillStyle = p.aro;
  ctx.fill(aro, "evenodd");

  const letra: Letra = { tam: m.tam, peso: 900 };
  const base = cy - caja(m.tam).alto / 2 + caja(m.tam).base;
  if (codigo === "USDT") tether(ctx, cx, base, letra, p.texto);
  else texto(ctx, m.simbolo, cx, base, letra, p.texto, "center");

  texto(ctx, codigo, cx, y + 46 + 4 + caja(10).base, { tam: 10, peso: 800, ls: 0.5 }, estilo.texto, "center");
}

interface Pieza {
  texto: string;
  chip: boolean;
  ancho: number;
}

/** La línea «Desde [EE. UU.] [España] [México] y más», con `flex-wrap`. */
function filasPaises(ctx: CanvasRenderingContext2D, paises: readonly string[], letra: Letra): Pieza[][] {
  const piezas: Pieza[] = [
    { texto: "Desde", chip: false, ancho: medir(ctx, "Desde", letra) },
    ...paises.map((p) => ({ texto: p, chip: true, ancho: medir(ctx, p, letra) + 22 })),
    { texto: "y más", chip: false, ancho: medir(ctx, "y más", letra) },
  ];
  const filas: Pieza[][] = [[]];
  let usado = 0;
  for (const pieza of piezas) {
    const fila = filas[filas.length - 1]!;
    const siguiente = fila.length ? usado + 6 + pieza.ancho : pieza.ancho;
    if (fila.length && siguiente > CONTENIDO) {
      filas.push([pieza]);
      usado = pieza.ancho;
    } else {
      fila.push(pieza);
      usado = siguiente;
    }
  }
  return filas;
}

function dibujar({ ctx, contenido, estilo, defecto }: ContextoV2): MarcoV2 {
  const c = colores(estilo, defecto);
  adorno(ctx, estilo, c);

  const { principal, secundaria } = partirFrase(contenido.frase);
  const palabra = (principal || "Remesas").toUpperCase();
  const clave = (secundaria || "activas").toUpperCase();
  const paises = (contenido.paises ?? PAISES_POR_DEFECTO)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 3);
  const monedas = (contenido.monedas ?? MONEDAS_POR_DEFECTO).filter(esMoneda).slice(0, 4);

  const letraPalabra = ajustar(ctx, palabra, { tam: 54, peso: 900, ls: -2 }, CONTENIDO);
  const etiqueta: Etiqueta = {
    cadena: clave,
    letra: ajustar(ctx, clave, { tam: 46, peso: 900, ls: -1.5 }, CONTENIDO - 32),
    lh: 1.1,
    padX: 16,
    padY: 5,
    radio: 16,
    relleno: estilo.resalte,
    color: estilo.textoResalte,
    giro: -3,
    sombra: { color: "rgba(0,0,0,.25)", desenfoque: 24, y: 10 },
  };

  const letraPais: Letra = { tam: 13, peso: 800 };
  const filas = paises.length ? filasPaises(ctx, paises, letraPais) : [];
  const altoChip = caja(13).alto + 12;
  const altoPaises = filas.length * altoChip + Math.max(0, filas.length - 1) * 6;

  const [yPalabra = 0, yEtiqueta = 0, ...resto] = apilar(
    [
      { alto: letraPalabra.tam },
      { alto: medirEtiqueta(ctx, etiqueta).alto },
      ...(filas.length ? [{ alto: altoPaises, mt: 10 }] : []),
      ...(monedas.length ? [{ alto: caja(12).alto, mt: 6 }, { alto: 46 + 4 + caja(10).alto }] : []),
    ],
    { gap: 8, zona: zonaCentral(), modo: "abajo", padAbajo: 22 },
  );

  texto(ctx, palabra, MARGEN, yPalabra + caja(letraPalabra.tam, 1).base, letraPalabra, estilo.texto);
  dibujarEtiqueta(ctx, etiqueta, MARGEN, yEtiqueta);

  let i = 0;
  if (filas.length) {
    let y = resto[i++] ?? 0;
    for (const fila of filas) {
      let x = MARGEN;
      const base = y + altoChip / 2 - caja(13).alto / 2 + caja(13).base;
      for (const pieza of fila) {
        if (pieza.chip) {
          ctx.save();
          ctx.strokeStyle = estilo.etiquetaFondo;
          ctx.lineWidth = 1;
          ctx.stroke(rutaRrect(x + 0.5, y + 0.5, pieza.ancho - 1, altoChip - 1, altoChip / 2));
          ctx.restore();
          texto(ctx, pieza.texto, x + 11, base, letraPais, estilo.texto);
        } else {
          ctx.save();
          ctx.globalAlpha = 0.85;
          texto(ctx, pieza.texto, x, base, letraPais, estilo.texto);
          ctx.restore();
        }
        x += pieza.ancho + 6;
      }
      y += altoChip + 6;
    }
  }

  if (monedas.length) {
    const yRotulo = resto[i++] ?? 0;
    const yMonedas = resto[i] ?? 0;
    texto(ctx, "RECIBE EN", MARGEN, yRotulo + caja(12).base, { tam: 12, peso: 700, ls: 1.5 }, c.recibe);
    monedas.forEach((codigo, k) => {
      /* Cada columna mide lo que su código (más ancho que la moneda solo si
         el código es largo); con 4 monedas y códigos de 3–4 letras es 46. */
      moneda(ctx, codigo, MARGEN + k * (46 + 12), yMonedas, estilo, c);
    });
  }

  return { buscanos: conAlfa(estilo.texto, 0.9) };
}

export const remesasV2: PlantillaV2 = { estilo: "bosque", dibujar };
