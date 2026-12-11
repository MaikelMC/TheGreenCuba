import { PutObjectCommand } from "@aws-sdk/client-s3";
import { and, asc, eq, isNotNull, or, sql } from "drizzle-orm";

import { db, lote } from "@/lib/db";
import {
  estadosPublicados,
  stickerCategories,
  stickers,
  type StickerCategoryRow,
  type StickerRow,
} from "@/lib/db/schema";
import { S3_BUCKET, S3_PUBLIC_URL, s3Client, s3ConfigProblem } from "@/lib/storage/s3";
import { publicUrl } from "@/lib/storage/upload";
import {
  STICKER_MAX_BYTES,
  etiquetasDeTexto,
  procesarSticker,
  slugDeSticker,
  validarSticker,
} from "@/lib/stickers";
import { generateId } from "@/lib/utils";

/**
 * La biblioteca de stickers, del lado del servidor.
 *
 * Separa la validación (pura, `src/lib/stickers.ts`) del guardado: aquí se
 * escribe en el bucket y en la base. Las categorías se ordenan con un `orden`
 * explícito, igual que la carta, para que el administrador decida qué sale
 * primero sin depender del alfabeto.
 */

/** Cuántos archivos se procesan en una sola subida. */
export const MAX_STICKERS_POR_SUBIDA = 20;

export interface BibliotecaAdmin {
  categorias: (StickerCategoryRow & { total: number })[];
  stickers: StickerRow[];
  /** `stickerId` → estados que lo usan. */
  uso: Record<string, number>;
}

const maxOrden = (filas: readonly { orden: number }[]) =>
  filas.reduce((max, fila) => Math.max(max, fila.orden), -1) + 1;

/** Todo lo que necesita la pantalla de administración. */
export async function listarBibliotecaAdmin(): Promise<BibliotecaAdmin> {
  const [categorias, filas, uso] = await Promise.all([
    db.select().from(stickerCategories).orderBy(asc(stickerCategories.orden), asc(stickerCategories.nombre)),
    db.select().from(stickers).orderBy(asc(stickers.categoriaId), asc(stickers.orden)),
    db
      .select({
        stickerId: estadosPublicados.stickerId,
        total: sql<number>`count(*)::int`,
      })
      .from(estadosPublicados)
      .where(isNotNull(estadosPublicados.stickerId))
      .groupBy(estadosPublicados.stickerId),
  ]);

  const conteo = new Map<string, number>();
  for (const fila of uso) {
    if (fila.stickerId) conteo.set(fila.stickerId, fila.total);
  }

  return {
    categorias: categorias.map((categoria) => ({
      ...categoria,
      total: filas.filter((fila) => fila.categoriaId === categoria.id).length,
    })),
    stickers: filas,
    uso: Object.fromEntries(conteo),
  };
}

/* ── Categorías ─────────────────────────────────────────────────────── */

export type ResultadoCategoria =
  | { ok: true; categoria: StickerCategoryRow }
  | { ok: false; error: string; status: number };

function limpiarCategoriasCatalogo(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  const vistas = new Set<string>();
  for (const item of valor) {
    if (typeof item !== "string") continue;
    const limpia = item.trim().slice(0, 60);
    if (limpia) vistas.add(limpia);
  }
  return [...vistas].slice(0, 40);
}

export async function crearCategoriaSticker(
  entrada: unknown,
): Promise<ResultadoCategoria> {
  const datos = (entrada ?? {}) as Record<string, unknown>;
  const nombre =
    typeof datos.nombre === "string" ? datos.nombre.trim().slice(0, 60) : "";
  if (!nombre) return { ok: false, error: "Escribe el nombre de la categoría.", status: 400 };

  const slug =
    (typeof datos.slug === "string" ? slugDeSticker(datos.slug) : "") ||
    slugDeSticker(nombre);
  if (!slug) return { ok: false, error: "El nombre no genera un slug válido.", status: 400 };

  const [existente] = await db
    .select({ id: stickerCategories.id })
    .from(stickerCategories)
    .where(eq(stickerCategories.slug, slug))
    .limit(1);
  if (existente) {
    return { ok: false, error: "Ya hay una categoría con ese slug.", status: 409 };
  }

  const filas = await db
    .select({ orden: stickerCategories.orden })
    .from(stickerCategories);
  const [categoria] = await db
    .insert(stickerCategories)
    .values({
      id: generateId(),
      nombre,
      slug,
      orden: maxOrden(filas),
      categoriasCatalogo: limpiarCategoriasCatalogo(datos.categoriasCatalogo),
    })
    .returning();

  return { ok: true, categoria: categoria! };
}

export async function actualizarCategoriaSticker(
  entrada: unknown,
): Promise<ResultadoCategoria> {
  const datos = (entrada ?? {}) as Record<string, unknown>;
  const id = typeof datos.id === "string" ? datos.id.trim() : "";
  if (!id) return { ok: false, error: "Falta la categoría.", status: 400 };

  const cambios: Partial<typeof stickerCategories.$inferInsert> = {};
  if (typeof datos.nombre === "string") {
    const nombre = datos.nombre.trim().slice(0, 60);
    if (!nombre) return { ok: false, error: "El nombre no puede quedar vacío.", status: 400 };
    cambios.nombre = nombre;
  }
  if (typeof datos.slug === "string") {
    const slug = slugDeSticker(datos.slug);
    if (!slug) return { ok: false, error: "El slug no es válido.", status: 400 };
    const [choque] = await db
      .select({ id: stickerCategories.id })
      .from(stickerCategories)
      .where(eq(stickerCategories.slug, slug))
      .limit(1);
    if (choque && choque.id !== id) {
      return { ok: false, error: "Ese slug ya lo usa otra categoría.", status: 409 };
    }
    cambios.slug = slug;
  }
  if ("categoriasCatalogo" in datos) {
    cambios.categoriasCatalogo = limpiarCategoriasCatalogo(datos.categoriasCatalogo);
  }
  if (typeof datos.orden === "number" && Number.isFinite(datos.orden)) {
    cambios.orden = Math.max(0, Math.round(datos.orden));
  }

  if (Object.keys(cambios).length === 0) {
    const [categoria] = await db
      .select()
      .from(stickerCategories)
      .where(eq(stickerCategories.id, id))
      .limit(1);
    return categoria
      ? { ok: true, categoria }
      : { ok: false, error: "Categoría no encontrada.", status: 404 };
  }

  const [categoria] = await db
    .update(stickerCategories)
    .set(cambios)
    .where(eq(stickerCategories.id, id))
    .returning();
  return categoria
    ? { ok: true, categoria }
    : { ok: false, error: "Categoría no encontrada.", status: 404 };
}

export async function reordenarCategoriasSticker(
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return;
  await lote((q) =>
    ids.map((id, orden) =>
      q.update(stickerCategories).set({ orden }).where(eq(stickerCategories.id, id)),
    ),
  );
}

/* ── Stickers ───────────────────────────────────────────────────────── */

export interface StickerCreado {
  id: string;
  nombre: string;
  archivo: string;
  miniatura: string;
}

export interface ResultadoSubida {
  creados: StickerCreado[];
  errores: { archivo: string; error: string }[];
}

async function subirObjeto(
  clave: string,
  bytes: Uint8Array,
  contentType: string,
): Promise<string> {
  const problema = s3ConfigProblem();
  if (problema) throw new Error(problema);
  await s3Client.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: clave,
      Body: bytes,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  return publicUrl(clave);
}

/**
 * Procesa y guarda los archivos de un `FormData`.
 *
 * Un archivo malo no tumba la subida entera: se apunta su error y los demás se
 * guardan. El administrador ve exactamente cuál falló y por qué.
 */
export async function subirStickers(form: FormData): Promise<ResultadoSubida> {
  const categoriaId = String(form.get("categoriaId") ?? "").trim();
  if (!categoriaId) {
    throw new Error("Elige la categoría de los stickers.");
  }
  const [categoria] = await db
    .select({ id: stickerCategories.id })
    .from(stickerCategories)
    .where(eq(stickerCategories.id, categoriaId))
    .limit(1);
  if (!categoria) throw new Error("La categoría no existe.");

  const archivos = form
    .getAll("files")
    .filter((entrada): entrada is File => entrada instanceof File);
  if (archivos.length === 0) throw new Error("No hay archivos que subir.");
  if (archivos.length > MAX_STICKERS_POR_SUBIDA) {
    throw new Error(`Sube como mucho ${MAX_STICKERS_POR_SUBIDA} stickers a la vez.`);
  }

  const etiquetasBase = etiquetasDeTexto(String(form.get("etiquetas") ?? ""));
  const filas = await db
    .select({ orden: stickers.orden })
    .from(stickers)
    .where(eq(stickers.categoriaId, categoriaId));
  let siguiente = maxOrden(filas);

  const creados: StickerCreado[] = [];
  const errores: { archivo: string; error: string }[] = [];

  for (const archivo of archivos) {
    const nombreOriginal = archivo.name || "sticker";
    if (archivo.size === 0) {
      errores.push({ archivo: nombreOriginal, error: "El archivo está vacío." });
      continue;
    }
    if (archivo.size > STICKER_MAX_BYTES) {
      errores.push({ archivo: nombreOriginal, error: "Pesa más de 3 MB." });
      continue;
    }

    const bytes = new Uint8Array(await archivo.arrayBuffer());
    const validacion = await validarSticker(bytes);
    if (!validacion.ok) {
      errores.push({ archivo: nombreOriginal, error: validacion.error });
      continue;
    }

    try {
      const procesado = await procesarSticker(bytes);
      const id = generateId();
      const clave = `stickers/${id}.webp`;
      const claveMini = `stickers/${id}-256.webp`;
      const archivoUrl = await subirObjeto(clave, procesado.grande, "image/webp");
      const miniUrl = await subirObjeto(claveMini, procesado.mini, "image/webp");

      const nombre =
        nombreOriginal.replace(/\.[^.]+$/, "").trim().slice(0, 80) || "Sticker";
      const [fila] = await db
        .insert(stickers)
        .values({
          id,
          categoriaId,
          nombre,
          etiquetas: [...new Set([...etiquetasBase, ...etiquetasDeTexto(nombre)])],
          archivo: archivoUrl,
          miniatura: miniUrl,
          ancho: procesado.ancho,
          alto: procesado.alto,
          orden: siguiente++,
          activo: true,
        })
        .returning();

      if (fila) {
        creados.push({
          id: fila.id,
          nombre: fila.nombre,
          archivo: fila.archivo,
          miniatura: fila.miniatura,
        });
      }
    } catch (error) {
      errores.push({
        archivo: nombreOriginal,
        error:
          error instanceof Error
            ? error.message
            : "No se pudo procesar el sticker.",
      });
    }
  }

  return { creados, errores };
}

export type ResultadoSticker =
  | { ok: true; sticker: StickerRow }
  | { ok: false; error: string; status: number };

export async function actualizarSticker(
  entrada: unknown,
): Promise<ResultadoSticker> {
  const datos = (entrada ?? {}) as Record<string, unknown>;
  const id = typeof datos.id === "string" ? datos.id.trim() : "";
  if (!id) return { ok: false, error: "Falta el sticker.", status: 400 };

  const cambios: Partial<typeof stickers.$inferInsert> = {};
  if (typeof datos.nombre === "string") {
    const nombre = datos.nombre.trim().slice(0, 80);
    if (!nombre) return { ok: false, error: "El nombre no puede quedar vacío.", status: 400 };
    cambios.nombre = nombre;
  }
  if (typeof datos.etiquetas === "string") {
    cambios.etiquetas = etiquetasDeTexto(datos.etiquetas);
  } else if (Array.isArray(datos.etiquetas)) {
    cambios.etiquetas = etiquetasDeTexto(datos.etiquetas.join(","));
  }
  if (typeof datos.activo === "boolean") cambios.activo = datos.activo;
  if (typeof datos.categoriaId === "string" && datos.categoriaId.trim()) {
    cambios.categoriaId = datos.categoriaId.trim();
  }
  if (typeof datos.orden === "number" && Number.isFinite(datos.orden)) {
    cambios.orden = Math.max(0, Math.round(datos.orden));
  }

  if (Object.keys(cambios).length === 0) {
    const [sticker] = await db.select().from(stickers).where(eq(stickers.id, id)).limit(1);
    return sticker
      ? { ok: true, sticker }
      : { ok: false, error: "Sticker no encontrado.", status: 404 };
  }

  const [sticker] = await db
    .update(stickers)
    .set(cambios)
    .where(eq(stickers.id, id))
    .returning();
  return sticker
    ? { ok: true, sticker }
    : { ok: false, error: "Sticker no encontrado.", status: 404 };
}

export async function reordenarStickers(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await lote((q) =>
    ids.map((id, orden) =>
      q.update(stickers).set({ orden }).where(eq(stickers.id, id)),
    ),
  );
}

/* ── Lectura pública (para el selector de imagen) ────────────────────── */

export interface StickerPublico {
  id: string;
  nombre: string;
  etiquetas: string[];
  archivo: string;
  miniatura: string;
  ancho: number;
  alto: number;
  categoriaId: string;
  categoriaSlug: string;
  categoriaNombre: string;
}

export interface BibliotecaPublica {
  categorias: StickerCategoryRow[];
  stickers: StickerPublico[];
}

/**
 * Los stickers activos, filtrados por categoría (slug o id) y por texto.
 *
 * La búsqueda mira el nombre y las etiquetas; el dueño escribe «burrito» o
 * «picante» y encuentra el mismo dibujo. Todo lo que no esté activo queda
 * fuera, aunque se pida por id.
 */
export async function listarStickersPublicos({
  categoria,
  q,
}: {
  categoria?: string;
  q?: string;
} = {}): Promise<BibliotecaPublica> {
  const categorias = await db
    .select()
    .from(stickerCategories)
    .orderBy(asc(stickerCategories.orden), asc(stickerCategories.nombre));

  const filtros = [eq(stickers.activo, true)];
  if (categoria) {
    filtros.push(
      or(
        eq(stickerCategories.slug, categoria),
        eq(stickerCategories.id, categoria),
      )!,
    );
  }
  const texto = q?.trim().slice(0, 60);
  if (texto) {
    filtros.push(
      or(
        sql`${stickers.nombre} ilike ${`%${texto}%`}`,
        sql`array_to_string(${stickers.etiquetas}, ' ') ilike ${`%${texto}%`}`,
      )!,
    );
  }

  const filas = await db
    .select({
      sticker: stickers,
      categoriaSlug: stickerCategories.slug,
      categoriaNombre: stickerCategories.nombre,
    })
    .from(stickers)
    .innerJoin(stickerCategories, eq(stickerCategories.id, stickers.categoriaId))
    .where(and(...filtros))
    .orderBy(asc(stickerCategories.orden), asc(stickers.orden));

  return {
    categorias,
    stickers: filas.map(({ sticker, categoriaSlug, categoriaNombre }) => ({
      id: sticker.id,
      nombre: sticker.nombre,
      etiquetas: sticker.etiquetas,
      archivo: sticker.archivo,
      miniatura: sticker.miniatura,
      ancho: sticker.ancho,
      alto: sticker.alto,
      categoriaId: sticker.categoriaId,
      categoriaSlug,
      categoriaNombre,
    })),
  };
}

/** La URL pública sirve para comprobar que el bucket está configurado. */
export function bucketListo(): boolean {
  return Boolean(S3_PUBLIC_URL) && s3ConfigProblem() === null;
}
