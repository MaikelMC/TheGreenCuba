import { conAlfa, contraste, mezclar, textoLegible } from "../estilos";
import { partirFrase } from "../texto";
import { apoyoDe, etiquetasDe } from "../plantillas/comun";
import type { EstiloPoster } from "../tipos";
import {
  ANCHO,
  ajustar,
  caja,
  dibujarEtiqueta,
  girar,
  medir,
  medirEtiqueta,
  primeroVisible,
  rellenar,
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
 * «Llegó mercancía» (`4-llego-mercancia.html`): el halo de color, las dos
 * bolsas con la etiqueta de precio colgada y la estrella «NUEVO».
 */

const CONTENIDO = ANCHO - MARGEN * 2;

function colores(estilo: EstiloPoster, defecto: boolean) {
  if (defecto) {
    return {
      halo: "#0E7490",
      bolsa: "#1E293B",
      traseraBorde: "#64748B",
      hilo: "#CBD5E1",
      etiqueta: "#F8FAFC",
      estrella: "#FACC15",
      nuevo: "#0F172A",
      destellos: ["#22D3EE", "#F472B6", "#FACC15"],
      chip: "rgba(255,255,255,.1)",
      chipBorde: "rgba(255,255,255,.18)",
      suave: "#CBD5E1",
    };
  }
  const estrella = primeroVisible(estilo.fondo, [estilo.acento2], estilo.resalte);
  return {
    halo: estilo.resalte,
    bolsa: mezclar(estilo.fondo, 0.08),
    traseraBorde: conAlfa(estilo.texto, 0.4),
    hilo: conAlfa(estilo.texto, 0.8),
    etiqueta: primeroVisible(estilo.fondo, ["#F8FAFC"], conAlfa(estilo.texto, 0.25)),
    estrella,
    nuevo: contraste(estrella, estilo.fondo) >= 3 ? estilo.fondo : textoLegible(estrella),
    destellos: [estilo.resalte, estilo.acento2, estilo.resalte],
    chip: conAlfa(estilo.texto, 0.1),
    chipBorde: conAlfa(estilo.texto, 0.18),
    suave: conAlfa(estilo.texto, 0.8),
  };
}

/* ── Halo: `filter: blur(60px)` sobre un círculo de 300 px ────────────────
   Canvas no tiene `filter` en todos los navegadores. Un disco de radio R
   desenfocado con una gaussiana de σ = 60 tiene un perfil radial exacto:

     I(r) = ∫₀ᴿ ρ/σ² · e^(−(r² + ρ²) / 2σ²) · I₀(rρ/σ²) dρ

   Se calcula una vez y se pinta como un degradado radial con esos valores. */

const HALO_R = 150;
const HALO_SIGMA = 60;
const HALO_ALCANCE = HALO_R + HALO_SIGMA * 3;
const HALO_PASOS = 32;
let perfilHalo: number[] | null = null;

function besselI0(x: number): number {
  let suma = 1;
  let termino = 1;
  for (let k = 1; k < 60; k += 1) {
    termino *= (x / (2 * k)) ** 2;
    suma += termino;
    if (termino < suma * 1e-12) break;
  }
  return suma;
}

function perfil(): number[] {
  if (perfilHalo) return perfilHalo;
  const s2 = HALO_SIGMA * HALO_SIGMA;
  perfilHalo = Array.from({ length: HALO_PASOS + 1 }, (_, k) => {
    const r = (HALO_ALCANCE * k) / HALO_PASOS;
    let total = 0;
    const d = 0.5;
    for (let rho = d / 2; rho < HALO_R; rho += d) {
      total += (rho / s2) * Math.exp(-(r * r + rho * rho) / (2 * s2)) * besselI0((r * rho) / s2) * d;
    }
    return total;
  });
  return perfilHalo;
}

function halo(ctx: CanvasRenderingContext2D, color: string): void {
  const cx = 30 + HALO_R;
  const cy = 80 + HALO_R;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, HALO_ALCANCE);
  perfil().forEach((v, k) => grad.addColorStop(k / HALO_PASOS, conAlfa(color, 0.35 * v)));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, ANCHO, 640);
}

function ilustracion(
  ctx: CanvasRenderingContext2D,
  estilo: EstiloPoster,
  c: ReturnType<typeof colores>,
): void {
  ctx.save();
  girar(ctx, -10, 50, 105);
  const trasera = rutaRrect(22, 70, 56, 70, 8);
  rellenar(ctx, trasera, c.bolsa);
  trazar(ctx, trasera, { color: c.traseraBorde, ancho: 2 });
  trazar(ctx, "M38 72c0-14 8-22 16-22s14 8 14 20", { color: c.traseraBorde, ancho: 2.4 });
  ctx.restore();

  const bolsa = rutaRrect(66, 52, 84, 104, 10);
  rellenar(ctx, bolsa, c.bolsa);
  trazar(ctx, bolsa, { color: estilo.resalte, ancho: 2.6 });
  trazar(ctx, "M88 54c0-22 10-34 20-34s20 12 20 34", {
    color: estilo.resalte,
    ancho: 2.6,
    cap: "round",
  });

  /* Etiqueta colgante en reposo (0°). */
  trazar(ctx, "M118 52l26 26", { color: c.hilo, ancho: 1.6 });
  ctx.save();
  girar(ctx, 10, 164, 96);
  rellenar(ctx, "M140 74l26-6 22 22-6 26-26 6-22-22z", c.etiqueta);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(152, 80, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = estilo.fondo;
  ctx.fill();
  ctx.save();
  girar(ctx, 55, 165, 96);
  rellenar(ctx, rutaRrect(148, 94, 34, 5, 2.5), estilo.resalte);
  ctx.restore();

  /* Estrella «NUEVO»: escala 1 y giro final de 12° sobre su centro. */
  ctx.save();
  girar(ctx, 12, 46, 45);
  rellenar(
    ctx,
    "M46 14l7 9 11-3 1 11 11 4-6 10 6 10-11 4-1 11-11-3-7 9-7-9-11 3-1-11-11-4 6-10-6-10 11-4 1-11 11 3z",
    c.estrella,
  );
  texto(ctx, "NUEVO", 46, 48, { tam: 11, peso: 900, ls: 0.5 }, c.nuevo, "center");
  ctx.restore();

  const [d1 = "", d2 = "", d3 = ""] = c.destellos;
  rellenar(ctx, "M196 18l3 8 8 3-8 3-3 8-3-8-8-3 8-3z", d1);
  rellenar(ctx, "M14 150l2 6 6 2-6 2-2 6-2-6-6-2 6-2z", d2);
  rellenar(ctx, "M214 150l2 5 5 2-5 2-2 5-2-5-5-2 5-2z", d3);
}

function dibujar({ ctx, contenido, estilo, defecto }: ContextoV2): MarcoV2 {
  const c = colores(estilo, defecto);
  halo(ctx, c.halo);

  const { principal, secundaria } = partirFrase(contenido.frase);
  const palabra = (principal || "Llegó").toUpperCase();
  const sub = contenido.subtitulo ?? `${secundaria || "mercancía"} nueva`;
  const categorias = etiquetasDe(contenido, []).slice(0, 3);
  const linea = apoyoDe(contenido, 0, "Ven antes de que se acabe");

  const etiqueta: Etiqueta = {
    cadena: palabra,
    letra: ajustar(ctx, palabra, { tam: 54, peso: 900, ls: -1.5 }, CONTENIDO - 36),
    lh: 1.1,
    padX: 18,
    padY: 5,
    radio: 16,
    relleno: estilo.resalte,
    color: estilo.textoResalte,
    giro: -2,
  };
  const letraSub = ajustar(ctx, sub, { tam: 30, peso: 800, ls: -0.6 }, CONTENIDO);

  /* Las etiquetas encogen juntas hasta caber en una fila. */
  let letraChip: Letra = { tam: 14, peso: 800 };
  const anchoFila = (l: Letra) =>
    categorias.reduce((s, t) => s + medir(ctx, t, l) + 30, 0) + 8 * Math.max(0, categorias.length - 1);
  while (letraChip.tam > 9 && anchoFila(letraChip) > CONTENIDO) {
    letraChip = { ...letraChip, tam: letraChip.tam - 0.5 };
  }
  const altoChip = caja(letraChip.tam).alto + 18;
  const letraLinea = ajustar(ctx, linea, { tam: 15, peso: 700 }, CONTENIDO);

  const [yIlustracion = 0, yEtiqueta = 0, ySub = 0, ...resto] = apilar(
    [
      { alto: 180 },
      { alto: medirEtiqueta(ctx, etiqueta).alto, mt: 6 },
      { alto: caja(letraSub.tam).alto },
      ...(categorias.length ? [{ alto: altoChip, mt: 10 }] : []),
      ...(linea ? [{ alto: caja(letraLinea.tam).alto, mt: 8 }] : []),
    ],
    { gap: 6, zona: zonaCentral(), modo: "centro" },
  );

  ctx.save();
  viewBox(ctx, ANCHO / 2 - 115, yIlustracion, 1);
  ilustracion(ctx, estilo, c);
  ctx.restore();

  dibujarEtiqueta(ctx, etiqueta, ANCHO / 2 - medirEtiqueta(ctx, etiqueta).ancho / 2, yEtiqueta);
  texto(ctx, sub, ANCHO / 2, ySub + caja(letraSub.tam).base, letraSub, estilo.texto, "center");

  let i = 0;
  if (categorias.length) {
    const y = resto[i++] ?? 0;
    let x = ANCHO / 2 - anchoFila(letraChip) / 2;
    for (const cat of categorias) {
      const ancho = medir(ctx, cat, letraChip) + 30;
      rellenar(ctx, rutaRrect(x, y, ancho, altoChip, 12), c.chip);
      ctx.save();
      ctx.strokeStyle = c.chipBorde;
      ctx.lineWidth = 1;
      ctx.stroke(rutaRrect(x + 0.5, y + 0.5, ancho - 1, altoChip - 1, 11.5));
      ctx.restore();
      texto(ctx, cat, x + 15, y + 9 + caja(letraChip.tam).base, letraChip, estilo.texto);
      x += ancho + 8;
    }
  }
  if (linea) {
    const y = resto[i] ?? 0;
    texto(ctx, linea, ANCHO / 2, y + caja(letraLinea.tam).base, letraLinea, c.suave, "center");
  }

  return { buscanos: c.suave };
}

export const mercanciaV2: PlantillaV2 = { estilo: "noche", dibujar };
