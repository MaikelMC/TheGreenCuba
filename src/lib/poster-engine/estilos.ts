import type { EstiloEstado } from "@/lib/estados/frases";
import type { EstiloPoster } from "./tipos";
import {
  contraste,
  fondoLegible,
  hexARgb,
  luminancia,
  mezclar,
  textoLegible,
} from "@/lib/marca/color";

/**
 * La paleta de cada estilo del póster.
 *
 * Son los colores del diseño y no tokens de la app: el póster se comparte fuera
 * de La Verde y tiene que aguantar solo, sin el fondo claro del panel. Los
 * contrastes de cada pareja (texto sobre fondo, texto sobre resalte) están
 * comprobados en `estilos.test.ts` a 4,5:1, que es el mínimo que se pidió.
 *
 * `marca` no está aquí: se calcula desde el color del negocio con
 * `estiloDeMarca`, porque un hex libre puede ser ilegible y hay que corregirlo.
 */
export const ESTILOS_POSTER: Record<
  Exclude<EstiloEstado, "marca">,
  EstiloPoster
> = {
  /* El verde del diseño era `#16A34A`, pero el blanco encima se queda en 3,3:1
     y la regla del póster es 4,5:1. Se usa el verde de acción de la app
     (`#15803D`), que es el mismo tono un paso más oscuro y sí pasa. */
  verde: {
    fondo: "#15803D",
    texto: "#FFFFFF",
    resalte: "#FACC15",
    textoResalte: "#14532D",
    etiquetaFondo: "rgba(255,255,255,0.22)",
    etiquetaTexto: "#FFFFFF",
    acento2: "#BBF7D0",
  },
  /* «Bosque»: el estilo por defecto de «Remesas» en la v2. Solo se ofrece con
     las plantillas v2 encendidas. Su etiqueta es un borde, no un relleno. */
  bosque: {
    fondo: "#14532D",
    texto: "#FFFFFF",
    resalte: "#FACC15",
    textoResalte: "#14532D",
    etiquetaFondo: "rgba(255,255,255,0.35)",
    etiquetaTexto: "#FFFFFF",
    acento2: "#86EFAC",
  },
  papel: {
    fondo: "#FFF7ED",
    texto: "#7C2D12",
    resalte: "#C2410C",
    textoResalte: "#FFFFFF",
    etiquetaFondo: "#FED7AA",
    etiquetaTexto: "#7C2D12",
    acento2: "#FDBA74",
  },
  noche: {
    fondo: "#0F172A",
    texto: "#FFFFFF",
    resalte: "#22D3EE",
    textoResalte: "#0F172A",
    etiquetaFondo: "rgba(255,255,255,0.14)",
    etiquetaTexto: "#FFFFFF",
    acento2: "#F472B6",
  },
  rosa: {
    fondo: "#FCE7F3",
    texto: "#831843",
    resalte: "#BE185D",
    textoResalte: "#FFFFFF",
    etiquetaFondo: "#FBCFE8",
    etiquetaTexto: "#831843",
    acento2: "#F472B6",
  },
  limon: {
    fondo: "#ECFCCB",
    texto: "#365314",
    resalte: "#4D7C0F",
    textoResalte: "#FFFFFF",
    etiquetaFondo: "#D9F99D",
    etiquetaTexto: "#365314",
    acento2: "#A3E635",
  },
  cielo: {
    fondo: "#2563EB",
    texto: "#FFFFFF",
    resalte: "#FFFFFF",
    textoResalte: "#1E3A8A",
    etiquetaFondo: "rgba(255,255,255,0.20)",
    etiquetaTexto: "#FFFFFF",
    acento2: "#FDE68A",
  },
  aviso: {
    fondo: "#F5F5F4",
    texto: "#292524",
    resalte: "#DC2626",
    textoResalte: "#FFFFFF",
    etiquetaFondo: "#E7E5E4",
    etiquetaTexto: "#292524",
    acento2: "#F59E0B",
  },
};

/* ── Color y contraste ──────────────────────────────────────────────────── */

/* Vive en `src/lib/marca/color.ts`, que es del negocio y no solo del póster.
   Se reexporta para que los importadores de aquí no cambien. */
export {
  conAlfa,
  contraste,
  fondoLegible,
  hexARgb,
  luminancia,
  mezclar,
  rgbAHex,
  textoLegible,
} from "@/lib/marca/color";

/**
 * El color de resalte de la marca: el candidato que mejor contrasta con el
 * fondo y que además deja leer su propio texto. Si ninguno llega a 4,5, se
 * fuerza con `fondoLegible` sobre el mejor candidato.
 */
function resalteDeMarca(fondo: string): {
  resalte: string;
  textoResalte: string;
} {
  const candidatos = ["#FACC15", "#FFFFFF", "#13201A", "#22D3EE"];
  let mejor = candidatos[0]!;
  let mejorPuntuacion = -1;
  for (const candidato of candidatos) {
    const texto = textoLegible(candidato);
    const puntuacion = Math.min(
      contraste(fondo, candidato),
      contraste(candidato, texto),
    );
    if (puntuacion > mejorPuntuacion) {
      mejor = candidato;
      mejorPuntuacion = puntuacion;
    }
  }
  const texto = textoLegible(mejor);
  return { resalte: fondoLegible(mejor, texto), textoResalte: texto };
}

/**
 * La paleta de un estilo. Para `marca`, se deriva del color del negocio y, si
 * no hay color o no es un hex válido, cae al verde de siempre.
 */
export function estiloPoster(
  clave: EstiloEstado,
  colorMarca?: string | null,
): EstiloPoster {
  if (clave !== "marca") return ESTILOS_POSTER[clave];
  /* Sin un color válido no hay marca que derivar: el verde de siempre, tal
     cual, para que el estilo no cambie de tono por la puerta de atrás. */
  if (!colorMarca || !hexARgb(colorMarca)) return ESTILOS_POSTER.verde;

  const base = colorMarca;
  const texto = textoLegible(base);
  const fondo = fondoLegible(base, texto);
  const { resalte, textoResalte } = resalteDeMarca(fondo);
  const claro = luminancia(fondo) > 0.45;

  return {
    fondo,
    texto,
    resalte,
    textoResalte,
    etiquetaFondo: claro ? "rgba(19,32,26,0.10)" : "rgba(255,255,255,0.16)",
    etiquetaTexto: claro ? "#13201A" : "#FFFFFF",
    acento2: mezclar(resalte, 0.35),
  };
}
