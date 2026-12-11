/**
 * Paletas sugeridas a partir del logo, en el móvil.
 *
 * Reduce el logo a 48 × 48, agrupa sus colores con k-means y propone tres
 * combinaciones. No sube la imagen a ningún sitio: el canvas vive solo en esta
 * pestaña. Si el logo no carga —sin red, sin foto—, devuelve combinaciones de
 * respaldo para que la pantalla nunca se quede sin opciones.
 */

import {
  PALETA_POR_DEFECTO,
  mezclar,
  normalizarMarca,
  rgbHex,
  type PaletaEstado,
} from "./marca";

type RGB = [number, number, number];

interface Grupo {
  color: RGB;
  peso: number;
}

/** El logo ya cargado, o `null` si no se pudo dibujar. */
async function cargarLogo(url: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  return new Promise((resolver) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolver(img);
    img.onerror = () => resolver(null);
    img.src = url;
  });
}

function pixelesDe(img: HTMLImageElement): RGB[] {
  const lienzo = document.createElement("canvas");
  lienzo.width = 48;
  lienzo.height = 48;
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, 48, 48);
  const datos = ctx.getImageData(0, 0, 48, 48).data;
  const pixeles: RGB[] = [];
  for (let i = 0; i < datos.length; i += 4) {
    const alfa = datos[i + 3] ?? 0;
    if (alfa < 180) continue;
    pixeles.push([datos[i] ?? 0, datos[i + 1] ?? 0, datos[i + 2] ?? 0]);
  }
  return pixeles;
}

const distancia = (a: RGB, b: RGB) =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

function luminanciaRgb([r, g, b]: RGB): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function saturacionRgb([r, g, b]: RGB): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

/** k-means con centros sembrados por luminancia. Ocho pasadas bastan. */
function agrupar(pixeles: RGB[], k: number): Grupo[] {
  if (pixeles.length === 0) return [];
  const ordenados = [...pixeles].sort(
    (a, b) => luminanciaRgb(a) - luminanciaRgb(b),
  );
  const centros: RGB[] = Array.from({ length: k }, (_, i) => {
    const pos = Math.min(
      ordenados.length - 1,
      Math.floor(((i + 0.5) / k) * ordenados.length),
    );
    return [...ordenados[pos]!] as RGB;
  });

  let asignados: RGB[][] = [];

  for (let pasada = 0; pasada < 8; pasada += 1) {
    asignados = centros.map(() => []);
    for (const pixel of pixeles) {
      let mejor = 0;
      let mejorDistancia = Number.POSITIVE_INFINITY;
      centros.forEach((centro, i) => {
        const d = distancia(pixel, centro);
        if (d < mejorDistancia) {
          mejorDistancia = d;
          mejor = i;
        }
      });
      asignados[mejor]!.push(pixel);
    }
    asignados.forEach((grupo, i) => {
      if (grupo.length === 0) return;
      const suma = grupo.reduce<RGB>(
        (acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]],
        [0, 0, 0],
      );
      centros[i] = [
        suma[0] / grupo.length,
        suma[1] / grupo.length,
        suma[2] / grupo.length,
      ];
    });
  }

  return centros
    .map((color, i) => ({ color, peso: asignados[i]?.length ?? 0 }))
    .filter((grupo) => grupo.peso > 0)
    .sort((a, b) => b.peso - a.peso);
}

function hexDe(color: RGB): string {
  return rgbHex(color[0], color[1], color[2]);
}

/** Las tres combinaciones, ya corregidas de contraste. */
function combinar(grupos: Grupo[]): PaletaEstado[] {
  const colores = grupos.map((g) => g.color);
  if (colores.length === 0) return [];

  const porLuz = [...colores].sort(
    (a, b) => luminanciaRgb(a) - luminanciaRgb(b),
  );
  const porSaturacion = [...colores].sort(
    (a, b) => saturacionRgb(b) - saturacionRgb(a),
  );

  const oscuro = hexDe(porLuz[0]!);
  const claro = hexDe(porLuz[porLuz.length - 1]!);
  const acento = hexDe(porSaturacion[0]!);
  const segundo = hexDe(
    porSaturacion.find((c) => hexDe(c) !== acento) ?? porLuz[porLuz.length - 1]!,
  );

  const base: PaletaEstado = {
    fondo: oscuro,
    superficie: claro,
    acento,
    precio: mezclar(acento, "#000000", 0.35),
    secundario: segundo,
    texto: luminanciaRgb(porLuz[porLuz.length - 1]!) > 140 ? "#13262F" : "#F4E6C8",
  };

  const invertida: PaletaEstado = {
    ...base,
    fondo: claro,
    superficie: oscuro,
    texto: "#F4E6C8",
  };

  const fuerte: PaletaEstado = {
    ...base,
    acento: mezclar(acento, "#FFFFFF", 0.12),
    precio: mezclar(base.precio, "#000000", 0.15),
    secundario: mezclar(segundo, "#000000", 0.12),
  };

  const salida: PaletaEstado[] = [];
  const vistos = new Set<string>();
  for (const paleta of [base, invertida, fuerte]) {
    const ajustada = normalizarMarca(paleta, {
      ...paleta,
      franja: "geometrico",
      tipografia: "fraunces",
      whatsapp: "",
      horario: "",
      categorias: {},
    }).marca;
    const limpia: PaletaEstado = {
      fondo: ajustada.fondo,
      superficie: ajustada.superficie,
      acento: ajustada.acento,
      precio: ajustada.precio,
      secundario: ajustada.secundario,
      texto: ajustada.texto,
    };
    const clave = Object.values(limpia).join("|");
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    salida.push(limpia);
  }
  return salida;
}

/** Las tres paletas de respaldo, para cuando no hay logo que leer. */
export function paletasDeRespaldo(): PaletaEstado[] {
  const base = { ...PALETA_POR_DEFECTO };
  const noche: PaletaEstado = {
    fondo: "#0F2A1D",
    superficie: "#F3EBDD",
    acento: "#E9B949",
    precio: "#B23A22",
    secundario: "#3E7C59",
    texto: "#0F2A1D",
  };
  const papel: PaletaEstado = {
    fondo: "#F4E6C8",
    superficie: "#FFFFFF",
    acento: "#B23A22",
    precio: "#7A2E1A",
    secundario: "#2A9D8F",
    texto: "#13262F",
  };
  return [base, noche, papel];
}

/** Las tres propuestas para el logo del negocio. */
export async function paletasDesdeLogo(url: string): Promise<PaletaEstado[]> {
  const img = await cargarLogo(url);
  if (!img) return paletasDeRespaldo();
  try {
    const grupos = agrupar(pixelesDe(img), 5);
    const paletas = combinar(grupos);
    return paletas.length > 0 ? paletas.slice(0, 3) : paletasDeRespaldo();
  } catch {
    /* Un canvas contaminado o un formato raro no puede tumbar la pantalla. */
    return paletasDeRespaldo();
  }
}
