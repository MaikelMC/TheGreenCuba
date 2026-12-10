import type { EstiloEstado } from "@/lib/estados/frases";
import type { EstiloPoster } from "./tipos";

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

const HEX = /^#?([0-9a-f]{6})$/i;

/** `#16A34A` → `[22, 163, 74]`. `null` si no es un hex de seis dígitos. */
export function hexARgb(hex: string): [number, number, number] | null {
  const m = HEX.exec(hex.trim());
  if (!m) return null;
  const n = Number.parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `[22,163,74]` → `#16A34A`. */
export function rgbAHex([r, g, b]: [number, number, number]): string {
  const par = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${par(r)}${par(g)}${par(b)}`.toUpperCase();
}

/** Luminancia relativa según WCAG. */
export function luminancia(hex: string): number {
  const rgb = hexARgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Ratio de contraste entre dos colores, de 1 a 21. */
export function contraste(a: string, b: string): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  const claro = Math.max(la, lb);
  const oscuro = Math.min(la, lb);
  return (claro + 0.05) / (oscuro + 0.05);
}

/** `#16A34A` + 0.2 → `rgba(22,163,74,0.2)`. Si no es hex, lo devuelve tal cual. */
export function conAlfa(hex: string, alfa: number): string {
  const rgb = hexARgb(hex);
  return rgb ? `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alfa})` : hex;
}

/** Mezcla `hex` con blanco (factor > 0) o con negro (factor < 0). */
export function mezclar(hex: string, factor: number): string {
  const rgb = hexARgb(hex);
  if (!rgb) return hex;
  const destino = factor >= 0 ? 255 : 0;
  const t = Math.min(1, Math.abs(factor));
  return rgbAHex(
    rgb.map((c) => c + (destino - c) * t) as [number, number, number],
  );
}

/** El blanco o el negro que mejor se lee sobre `fondo`. */
export function textoLegible(fondo: string): string {
  return contraste(fondo, "#FFFFFF") >= contraste(fondo, "#13201A")
    ? "#FFFFFF"
    : "#13201A";
}

/**
 * Oscurece o aclara `fondo` hasta que `texto` se lea a 4,5:1.
 *
 * Se usa para el estilo «Tu marca»: el color es libre y puede ser un amarillo
 * pálido que deja el blanco ilegible. En vez de rechazarlo, se mueve el fondo
 * lo justo —hacia el negro si el texto es claro, hacia el blanco si es oscuro—
 * y se conserva el tono.
 */
export function fondoLegible(fondo: string, texto: string): string {
  if (contraste(fondo, texto) >= 4.5) return fondo;
  const haciaBlanco = luminancia(texto) < 0.5;
  let actual = fondo;
  for (let paso = 1; paso <= 20; paso += 1) {
    actual = mezclar(fondo, haciaBlanco ? paso / 20 : -paso / 20);
    if (contraste(actual, texto) >= 4.5) return actual;
  }
  return haciaBlanco ? "#FFFFFF" : "#000000";
}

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
