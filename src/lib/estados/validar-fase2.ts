import {
  IMAGE_SOURCES,
  KINDS_ESTADO,
  type ImageSourceEstado,
  type KindEstado,
} from "@/lib/db/schema/estados";

/**
 * Valida lo que el cliente manda al registrar un estado de la fase 2
 * (menú, destacado, oferta, dinámica). Puro: sin base de datos.
 *
 * El servidor no confía en el cliente: tipo e imagen salen de listas cerradas,
 * las páginas tienen tope y el payload no puede llevar una foto (ni `data:` ni
 * `blob:`) porque la foto del dueño nunca sale del móvil.
 */

export type KindFase2 = Exclude<KindEstado, "frase">;

export const KINDS_FASE2 = KINDS_ESTADO.filter(
  (k): k is KindFase2 => k !== "frase",
);

export const MAX_PAGINAS = 12;
const MAX_PAYLOAD = 4000;

/** Texto que ocupa la columna `frase` (obligatoria) cuando no hay una. */
const FRASE_POR_DEFECTO: Record<KindFase2, string> = {
  menu: "Menú de hoy",
  destacado: "Producto destacado",
  oferta: "Oferta de hoy",
  dinamica: "Dinámica",
};

export interface EntradaFase2 {
  kind: unknown;
  pages?: unknown;
  imageSource?: unknown;
  stickerId?: unknown;
  payload?: unknown;
  frase?: unknown;
}

export type ResultadoFase2 =
  | {
      ok: true;
      kind: KindFase2;
      pages: number;
      imageSource: ImageSourceEstado;
      stickerId: string | null;
      payload: Record<string, unknown> | null;
      frase: string;
    }
  | { ok: false; error: string };

export function esKindFase2(valor: unknown): valor is KindFase2 {
  return (
    typeof valor === "string" && (KINDS_FASE2 as readonly string[]).includes(valor)
  );
}

export function validarFase2(entrada: EntradaFase2): ResultadoFase2 {
  if (!esKindFase2(entrada.kind)) return { ok: false, error: "Tipo de estado no válido" };
  const kind = entrada.kind;

  const pages = entrada.pages === undefined ? 1 : entrada.pages;
  if (!Number.isInteger(pages) || (pages as number) < 1 || (pages as number) > MAX_PAGINAS) {
    return { ok: false, error: "Número de páginas no válido" };
  }
  if (kind !== "menu" && pages !== 1) {
    return { ok: false, error: "Solo el menú puede tener varias páginas" };
  }

  const fuente = entrada.imageSource === undefined ? "ninguno" : entrada.imageSource;
  if (
    typeof fuente !== "string" ||
    !(IMAGE_SOURCES as readonly string[]).includes(fuente)
  ) {
    return { ok: false, error: "Origen de imagen no válido" };
  }
  const imageSource = fuente as ImageSourceEstado;
  if (kind === "menu" && imageSource !== "ninguno") {
    return { ok: false, error: "El menú no lleva imagen" };
  }

  let stickerId: string | null = null;
  if (imageSource === "sticker") {
    if (typeof entrada.stickerId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(entrada.stickerId)) {
      return { ok: false, error: "Falta el sticker" };
    }
    stickerId = entrada.stickerId;
  }

  let payload: Record<string, unknown> | null = null;
  if (entrada.payload !== undefined && entrada.payload !== null) {
    if (typeof entrada.payload !== "object" || Array.isArray(entrada.payload)) {
      return { ok: false, error: "Datos del estado no válidos" };
    }
    const texto = JSON.stringify(entrada.payload);
    if (texto.length > MAX_PAYLOAD) {
      return { ok: false, error: "Datos del estado demasiado grandes" };
    }
    if (/data:image|blob:/i.test(texto)) {
      return { ok: false, error: "La foto no se guarda en el servidor" };
    }
    payload = entrada.payload as Record<string, unknown>;
  }

  const frase =
    typeof entrada.frase === "string" && entrada.frase.trim()
      ? entrada.frase.trim().slice(0, 40)
      : FRASE_POR_DEFECTO[kind];

  return { ok: true, kind, pages: pages as number, imageSource, stickerId, payload, frase };
}
