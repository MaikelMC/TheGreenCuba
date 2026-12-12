/**
 * La dinámica: sorteo, reto, encuesta o promoción con condiciones.
 *
 * Módulo **puro**. Recibe lo que escribió el dueño, lo valida con límites
 * cerrados y devuelve lo que el canvas pinta. El servidor repite
 * `validarPayloadDinamica` al registrar el estado: el cliente no manda. El
 * premio puede ser un producto del catálogo (con cantidad) o texto libre; solo
 * el primero es premium.
 */

import { hoyCuba } from "./dia";
import type { ProductoMenu } from "./menu";

export const TIPOS_DINAMICA = ["sorteo", "reto", "encuesta", "promo"] as const;
export type TipoDinamica = (typeof TIPOS_DINAMICA)[number];

export const LIMITES_DINAMICA = {
  etiqueta: 14,
  titulo: 50,
  paso: 40,
  pasos: { min: 1, max: 3 },
  opciones: { min: 2, max: 4 },
  premioTexto: 60,
  cantidad: 99,
  bases: 80,
} as const;

export type PremioDinamica =
  | { tipo: "catalogo"; productoId: string; cantidad: number }
  | { tipo: "texto"; texto: string };

export interface DatosDinamica {
  tipo: TipoDinamica;
  etiqueta: string;
  titulo: string;
  /** Pasos (1–3) o, en la encuesta, opciones (2–4). */
  pasos: string[];
  premio: PremioDinamica | null;
  /** «YYYY-MM-DD»; vacío = sin fecha. */
  fecha: string;
  /** «HH:MM»; vacío = sin hora. */
  hora: string;
  bases: string;
}

/** Textos por defecto de cada tipo; el dueño los edita. */
export const DINAMICA_POR_DEFECTO: Record<
  TipoDinamica,
  Pick<DatosDinamica, "etiqueta" | "titulo" | "pasos"> & {
    /** «Ganador», «Resultado»… delante de la fecha. */
    rotuloFecha: string;
    /** El rótulo de la tarjeta del premio; `null` = la encuesta no lleva. */
    rotuloPremio: string | null;
  }
> = {
  sorteo: {
    etiqueta: "SORTEO",
    titulo: "¡Participa y gana!",
    pasos: [
      "Comenta tu favorito",
      "Etiqueta a un amigo",
      "Comparte este estado",
    ],
    rotuloFecha: "Ganador",
    rotuloPremio: "PREMIO",
  },
  reto: {
    etiqueta: "RETO",
    titulo: "Sube una foto con tu pedido",
    pasos: ["Haz tu pedido", "Sube tu foto a tu estado", "Etiquétanos"],
    rotuloFecha: "Ganador",
    rotuloPremio: "PREMIO",
  },
  encuesta: {
    etiqueta: "ENCUESTA",
    titulo: "¿Qué quieres mañana?",
    pasos: ["Opción 1", "Opción 2"],
    rotuloFecha: "Resultado",
    rotuloPremio: null,
  },
  promo: {
    etiqueta: "2X1",
    titulo: "2x1 si vienes con un amigo",
    pasos: [
      "Ven con un amigo",
      "Muestra este estado al pedir",
      "Pagas uno, el otro va gratis",
    ],
    rotuloFecha: "Válido hasta",
    rotuloPremio: "PROMOCIÓN",
  },
};

export function esTipoDinamica(valor: unknown): valor is TipoDinamica {
  return (
    typeof valor === "string" &&
    (TIPOS_DINAMICA as readonly string[]).includes(valor)
  );
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «viernes 11 dic, 9 pm»; sin hora, «viernes 11 dic». */
export function textoFechaResultado(fecha: string, hora: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const base = `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`;
  const h = /^(\d{2}):(\d{2})$/.exec(hora);
  if (!h) return base;
  const hh = Number(h[1]);
  const mm = Number(h[2]);
  if (hh > 23 || mm > 59) return base;
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  const minutos = mm === 0 ? "" : `:${h[2]}`;
  return `${base}, ${h12}${minutos} ${hh < 12 ? "am" : "pm"}`;
}

/** El texto del premio: «2 Burrito Yoyi'Sabor» o el texto libre. */
export function textoPremio(
  premio: PremioDinamica,
  productos: readonly Pick<ProductoMenu, "id" | "nombre">[],
): string | null {
  if (premio.tipo === "texto") return premio.texto.trim() || null;
  const producto = productos.find((p) => p.id === premio.productoId);
  return producto ? `${premio.cantidad} ${producto.nombre.trim()}` : null;
}

function texto(valor: unknown, max: number): string {
  return typeof valor === "string"
    ? valor.trim().replace(/\s+/g, " ").slice(0, max)
    : "";
}

/**
 * Comprueba y normaliza lo que llega de fuera. Devuelve los datos limpios o el
 * error en una frase. `productos` son los del catálogo del negocio.
 */
export function leerDatosDinamica(
  entrada: unknown,
  productos: readonly Pick<ProductoMenu, "id">[],
  hoy: string = hoyCuba(),
): { ok: true; datos: DatosDinamica } | { ok: false; error: string } {
  if (!entrada || typeof entrada !== "object") {
    return { ok: false, error: "Faltan los datos de la dinámica." };
  }
  const e = entrada as Record<string, unknown>;
  if (!esTipoDinamica(e.tipo)) return { ok: false, error: "Tipo de dinámica no válido." };
  const tipo = e.tipo;

  const etiqueta = texto(e.etiqueta, LIMITES_DINAMICA.etiqueta).toUpperCase();
  const titulo = texto(e.titulo, LIMITES_DINAMICA.titulo);
  if (!etiqueta) return { ok: false, error: "Escribe la etiqueta (por ejemplo, SORTEO)." };
  if (!titulo) return { ok: false, error: "Escribe la pregunta o el título." };

  const pasos = (Array.isArray(e.pasos) ? e.pasos : [])
    .map((p) => texto(p, LIMITES_DINAMICA.paso))
    .filter(Boolean);
  const rango = tipo === "encuesta" ? LIMITES_DINAMICA.opciones : LIMITES_DINAMICA.pasos;
  if (pasos.length < rango.min || pasos.length > rango.max) {
    return {
      ok: false,
      error:
        tipo === "encuesta"
          ? `La encuesta lleva de ${rango.min} a ${rango.max} opciones.`
          : `Pon de ${rango.min} a ${rango.max} pasos.`,
    };
  }

  let premio: PremioDinamica | null = null;
  if (e.premio && typeof e.premio === "object") {
    const p = e.premio as Record<string, unknown>;
    if (p.tipo === "catalogo") {
      const cantidad = Number(p.cantidad);
      const productoId = typeof p.productoId === "string" ? p.productoId : "";
      if (!productos.some((x) => x.id === productoId)) {
        return { ok: false, error: "El producto del premio ya no está en tu carta." };
      }
      if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > LIMITES_DINAMICA.cantidad) {
        return { ok: false, error: "La cantidad del premio no es válida." };
      }
      premio = { tipo: "catalogo", productoId, cantidad };
    } else if (p.tipo === "texto") {
      const t = texto(p.texto, LIMITES_DINAMICA.premioTexto);
      if (t) premio = { tipo: "texto", texto: t };
    }
  }
  if (!premio && (tipo === "sorteo" || tipo === "reto")) {
    return { ok: false, error: "Elige o escribe el premio." };
  }
  if (tipo === "encuesta") premio = null;

  const fecha = typeof e.fecha === "string" ? e.fecha : "";
  if (fecha && (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha < hoy)) {
    return { ok: false, error: "La fecha del resultado ya pasó." };
  }
  if ((tipo === "sorteo" || tipo === "reto") && !fecha) {
    return { ok: false, error: "Pon la fecha del resultado." };
  }
  const hora = typeof e.hora === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(e.hora) ? e.hora : "";

  return {
    ok: true,
    datos: {
      tipo,
      etiqueta,
      titulo,
      pasos,
      premio,
      fecha,
      hora,
      bases: texto(e.bases, LIMITES_DINAMICA.bases),
    },
  };
}

export interface Dinamica {
  tipo: TipoDinamica;
  etiqueta: string;
  titulo: string;
  /** Lo que va en los círculos: números, o letras en la encuesta. */
  pasos: { marca: string; texto: string }[];
  premio: { rotulo: string; texto: string } | null;
  /** «Ganador: viernes 11 dic, 9 pm»; `null` sin fecha. */
  resultado: string | null;
  bases: string | null;
}

export type ResultadoDinamica =
  | { ok: true; dinamica: Dinamica }
  | { ok: false; error: string };

export function construirDinamica(
  entrada: unknown,
  productos: readonly Pick<ProductoMenu, "id" | "nombre">[],
  hoy: string = hoyCuba(),
): ResultadoDinamica {
  const leido = leerDatosDinamica(entrada, productos, hoy);
  if (!leido.ok) return leido;
  const { datos } = leido;
  const base = DINAMICA_POR_DEFECTO[datos.tipo];

  const premioTexto = datos.premio ? textoPremio(datos.premio, productos) : null;
  const fecha = textoFechaResultado(datos.fecha, datos.hora);

  return {
    ok: true,
    dinamica: {
      tipo: datos.tipo,
      etiqueta: datos.etiqueta,
      titulo: datos.titulo,
      pasos: datos.pasos.map((texto, i) => ({
        marca: datos.tipo === "encuesta" ? "ABCD"[i] ?? String(i + 1) : String(i + 1),
        texto,
      })),
      premio:
        premioTexto && base.rotuloPremio
          ? { rotulo: base.rotuloPremio, texto: premioTexto }
          : null,
      resultado: fecha ? `${base.rotuloFecha}: ${fecha}` : null,
      bases: datos.bases || null,
    },
  };
}

/**
 * Lo que repite el servidor al registrar el estado. Devuelve el error o `null`.
 * Con `premio.tipo === "catalogo"` el producto tiene que ser del negocio.
 */
export function validarPayloadDinamica(
  payload: Record<string, unknown> | null,
  productos: readonly Pick<ProductoMenu, "id">[],
  hoy: string = hoyCuba(),
): string | null {
  const r = leerDatosDinamica(payload, productos, hoy);
  return r.ok ? null : r.error;
}
