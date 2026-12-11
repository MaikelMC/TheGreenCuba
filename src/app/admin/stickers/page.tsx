"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  Loader2,
  Plus,
  Sticker as StickerIcon,
  Upload,
} from "lucide-react";

import type {
  StickerCategoryRow,
  StickerRow,
} from "@/lib/db/schema";
import { cn } from "@/lib/utils";

interface Biblioteca {
  categorias: (StickerCategoryRow & { total: number })[];
  stickers: StickerRow[];
  uso: Record<string, number>;
}

const CARD =
  "rounded-2xl border border-ink/10 bg-white shadow-[0_10px_30px_rgba(16,24,20,0.06)]";
const INPUT =
  "h-11 w-full rounded-xl border border-ink/10 bg-white px-3 text-small text-ink placeholder:text-ink-soft/50 outline-none transition-colors focus:border-verde-400 focus:ring-2 focus:ring-verde-400/20";
const BTN =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 font-lv-display text-[13px] font-semibold transition-colors disabled:opacity-50";

/**
 * Administración de la biblioteca de stickers.
 *
 * Arriba, las categorías y su orden; debajo, los stickers de la categoría
 * elegida. La subida es múltiple y comparte las etiquetas: el administrador
 * escribe «burrito, picante» una vez y sube los que quiera. Un archivo malo no
 * tumba el resto; su error se queda al lado del selector.
 */
export default function StickersPage() {
  const [biblioteca, setBiblioteca] = useState<Biblioteca | null>(null);
  const [cargando, setCargando] = useState(true);
  const [subiendo, setSubiendo] = useState(false);
  const [creando, setCreando] = useState(false);
  const [categoriaActiva, setCategoriaActiva] = useState<string>("");
  const [etiquetas, setEtiquetas] = useState("");
  const [archivos, setArchivos] = useState<File[]>([]);
  const [errores, setErrores] = useState<{ archivo: string; error: string }[]>([]);
  const [nuevaCategoria, setNuevaCategoria] = useState("");
  const [catalogoCategorias, setCatalogoCategorias] = useState("");
  const inputArchivos = useRef<HTMLInputElement | null>(null);

  const cargar = useCallback(async () => {
    try {
      const respuesta = await fetch("/api/admin/stickers");
      if (!respuesta.ok) throw new Error();
      const datos = (await respuesta.json()) as Biblioteca;
      setBiblioteca(datos);
      setCategoriaActiva((actual) =>
        actual && datos.categorias.some((c) => c.id === actual)
          ? actual
          : (datos.categorias[0]?.id ?? ""),
      );
    } catch {
      toast.error("No se pudo cargar la biblioteca de stickers.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const stickersDeCategoria = useMemo(
    () =>
      biblioteca?.stickers.filter(
        (sticker) => sticker.categoriaId === categoriaActiva,
      ) ?? [],
    [biblioteca, categoriaActiva],
  );

  const activos = biblioteca?.stickers.filter((s) => s.activo).length ?? 0;

  async function crearCategoria() {
    const nombre = nuevaCategoria.trim();
    if (!nombre || creando) return;
    setCreando(true);
    try {
      const respuesta = await fetch("/api/admin/stickers/categorias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre,
          categoriasCatalogo: catalogoCategorias
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean),
        }),
      });
      const datos = (await respuesta.json().catch(() => null)) as {
        biblioteca?: Biblioteca;
        categoria?: { id: string };
        error?: string;
      } | null;
      if (!respuesta.ok || !datos?.biblioteca) {
        toast.error(datos?.error ?? "No se pudo crear la categoría.");
        return;
      }
      setBiblioteca(datos.biblioteca);
      if (datos.categoria) setCategoriaActiva(datos.categoria.id);
      setNuevaCategoria("");
      setCatalogoCategorias("");
      toast.success("Categoría creada.");
    } catch {
      toast.error("No hubo respuesta del servidor.");
    } finally {
      setCreando(false);
    }
  }

  async function subir() {
    if (!categoriaActiva || archivos.length === 0 || subiendo) return;
    setSubiendo(true);
    setErrores([]);
    try {
      const form = new FormData();
      form.set("categoriaId", categoriaActiva);
      form.set("etiquetas", etiquetas);
      for (const archivo of archivos) form.append("files", archivo);

      const respuesta = await fetch("/api/admin/stickers", {
        method: "POST",
        body: form,
      });
      const datos = (await respuesta.json().catch(() => null)) as {
        biblioteca?: Biblioteca;
        creados?: { nombre: string }[];
        errores?: { archivo: string; error: string }[];
        error?: string;
      } | null;

      if (!respuesta.ok || !datos?.biblioteca) {
        toast.error(datos?.error ?? "No se pudieron subir los stickers.");
        return;
      }
      setBiblioteca(datos.biblioteca);
      setArchivos([]);
      setEtiquetas("");
      if (inputArchivos.current) inputArchivos.current.value = "";
      setErrores(datos.errores ?? []);
      toast.success(
        `${datos.creados?.length ?? 0} sticker(s) subido(s).`,
      );
    } catch {
      toast.error("No hubo respuesta del servidor.");
    } finally {
      setSubiendo(false);
    }
  }

  async function alternarSticker(sticker: StickerRow) {
    const respuesta = await fetch("/api/admin/stickers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: sticker.id, activo: !sticker.activo }),
    });
    const datos = (await respuesta.json().catch(() => null)) as {
      biblioteca?: Biblioteca;
    } | null;
    if (!respuesta.ok || !datos?.biblioteca) {
      toast.error("No se pudo cambiar el sticker.");
      return;
    }
    setBiblioteca(datos.biblioteca);
  }

  async function moverSticker(sticker: StickerRow, direccion: -1 | 1) {
    const ids = stickersDeCategoria.map((s) => s.id);
    const i = ids.indexOf(sticker.id);
    const j = i + direccion;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    const respuesta = await fetch("/api/admin/stickers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orden: ids }),
    });
    const datos = (await respuesta.json().catch(() => null)) as {
      biblioteca?: Biblioteca;
    } | null;
    if (datos?.biblioteca) setBiblioteca(datos.biblioteca);
  }

  async function moverCategoria(categoria: StickerCategoryRow, direccion: -1 | 1) {
    if (!biblioteca) return;
    const ids = biblioteca.categorias.map((c) => c.id);
    const i = ids.indexOf(categoria.id);
    const j = i + direccion;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    const respuesta = await fetch("/api/admin/stickers/categorias", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orden: ids }),
    });
    const datos = (await respuesta.json().catch(() => null)) as {
      biblioteca?: Biblioteca;
    } | null;
    if (datos?.biblioteca) setBiblioteca(datos.biblioteca);
  }

  return (
    <div className="pb-16">
      <header className="mb-gap-lg">
        <p className="font-lv-display text-[11px] font-semibold uppercase tracking-[0.16em] text-verde-600">
          Estados de WhatsApp
        </p>
        <div className="mt-gap-2xs flex flex-wrap items-end justify-between gap-gap-sm">
          <div className="max-w-[60ch]">
            <h1 className="font-lv-display text-[26px] font-bold leading-tight tracking-[-0.02em] text-ink">
              Biblioteca de stickers
            </h1>
            <p className="mt-gap-2xs text-small text-ink-soft/70">
              PNG o WebP con transparencia real, lado mayor de 1024 px como
              mínimo y hasta 3 MB. El servidor recorta los márgenes, quita los
              metadatos y guarda una versión de 1024 px y una miniatura de 256.
            </p>
          </div>
          {biblioteca && (
            <span className="inline-flex items-center gap-gap-2xs rounded-full border border-verde-200 bg-verde-50 px-3 py-1 font-lv-display text-[11px] font-semibold text-verde-700">
              <StickerIcon size={13} aria-hidden />
              {activos} de {biblioteca.stickers.length} activos
            </span>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-gap-md lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section className={cn(CARD, "p-4")}>
          <h2 className="font-lv-display text-[16px] font-bold text-ink">
            Categorías
          </h2>
          <p className="mt-1 text-[12px] text-ink-soft/70">
            Se relacionan con las categorías de la carta por su nombre: los
            stickers de «Tacos» salen primero al elegir un producto de tacos.
          </p>

          {cargando ? (
            <div className="mt-4 flex items-center gap-2 text-[13px] text-ink-soft/70">
              <Loader2 size={15} aria-hidden className="animate-spin" />
              Cargando…
            </div>
          ) : (
            <ul className="mt-3 space-y-2">
              {biblioteca?.categorias.map((categoria, i) => (
                <li
                  key={categoria.id}
                  className={cn(
                    "flex items-center gap-2 rounded-xl border p-2",
                    categoria.id === categoriaActiva
                      ? "border-verde-300 bg-verde-50"
                      : "border-ink/10",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setCategoriaActiva(categoria.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate font-lv-display text-[13px] font-semibold text-ink">
                      {categoria.nombre}
                    </span>
                    <span className="block truncate text-[11px] text-ink-soft/60">
                      {categoria.total} sticker(s)
                      {categoria.categoriasCatalogo.length > 0
                        ? ` · ${categoria.categoriasCatalogo.join(", ")}`
                        : " · sin categoría de carta"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void moverCategoria(categoria, -1)}
                    disabled={i === 0}
                    aria-label={`Subir ${categoria.nombre}`}
                    className="grid size-9 place-items-center rounded-full text-ink-soft transition-colors hover:bg-white disabled:opacity-30"
                  >
                    <ArrowUp size={15} aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => void moverCategoria(categoria, 1)}
                    disabled={i === (biblioteca?.categorias.length ?? 0) - 1}
                    aria-label={`Bajar ${categoria.nombre}`}
                    className="grid size-9 place-items-center rounded-full text-ink-soft transition-colors hover:bg-white disabled:opacity-30"
                  >
                    <ArrowDown size={15} aria-hidden />
                  </button>
                </li>
              ))}
              {biblioteca?.categorias.length === 0 && (
                <li className="rounded-xl border border-dashed border-ink/15 p-4 text-[12px] text-ink-soft/70">
                  Todavía no hay categorías. Crea la primera debajo.
                </li>
              )}
            </ul>
          )}

          <div className="mt-4 rounded-xl border border-ink/10 bg-ink/[0.02] p-3">
            <h3 className="font-lv-display text-[13px] font-semibold text-ink">
              Nueva categoría
            </h3>
            <div className="mt-2 space-y-2">
              <input
                className={INPUT}
                value={nuevaCategoria}
                onChange={(e) => setNuevaCategoria(e.target.value)}
                placeholder="Nombre: Burritos"
                maxLength={60}
              />
              <input
                className={INPUT}
                value={catalogoCategorias}
                onChange={(e) => setCatalogoCategorias(e.target.value)}
                placeholder="Categorías de la carta: Burritos, Tacos"
              />
              <button
                type="button"
                onClick={() => void crearCategoria()}
                disabled={creando || !nuevaCategoria.trim()}
                className={cn(BTN, "bg-verde-600 text-white hover:bg-verde-700")}
              >
                {creando ? (
                  <Loader2 size={15} aria-hidden className="animate-spin" />
                ) : (
                  <Plus size={15} aria-hidden />
                )}
                Crear categoría
              </button>
            </div>
          </div>
        </section>

        <section className={cn(CARD, "p-4")}>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-lv-display text-[16px] font-bold text-ink">
                Subir stickers
              </h2>
              <p className="mt-1 text-[12px] text-ink-soft/70">
                {biblioteca?.categorias.find((c) => c.id === categoriaActiva)
                  ?.nombre ?? "Elige una categoría"}
              </p>
            </div>
            <span className="rounded-full bg-ink/5 px-2.5 py-1 text-[11px] font-semibold text-ink-soft">
              {archivos.length} archivo(s)
            </span>
          </div>

          <div className="mt-3 space-y-2">
            <select
              className={INPUT}
              value={categoriaActiva}
              onChange={(e) => setCategoriaActiva(e.target.value)}
              aria-label="Categoría de los stickers"
            >
              <option value="">Elige una categoría…</option>
              {biblioteca?.categorias.map((categoria) => (
                <option key={categoria.id} value={categoria.id}>
                  {categoria.nombre}
                </option>
              ))}
            </select>

            <input
              className={INPUT}
              value={etiquetas}
              onChange={(e) => setEtiquetas(e.target.value)}
              placeholder="Etiquetas: burrito, picante, comida"
            />

            <label
              className={cn(
                "flex min-h-[92px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-ink/20 bg-ink/[0.02] px-3 text-center",
                archivos.length > 0 && "border-verde-300 bg-verde-50/60",
              )}
            >
              <Upload size={18} aria-hidden className="text-verde-600" />
              <span className="text-[13px] font-semibold text-ink">
                {archivos.length > 0
                  ? archivos.map((a) => a.name).join(", ")
                  : "Toca para elegir PNG o WebP"}
              </span>
              <span className="text-[11px] text-ink-soft/60">
                Varios a la vez · máx. 20
              </span>
              <input
                ref={inputArchivos}
                type="file"
                multiple
                accept="image/png,image/webp"
                className="sr-only"
                onChange={(e) =>
                  setArchivos(Array.from(e.target.files ?? []).slice(0, 20))
                }
              />
            </label>

            <button
              type="button"
              onClick={() => void subir()}
              disabled={subiendo || archivos.length === 0 || !categoriaActiva}
              className={cn(BTN, "w-full bg-ink text-white hover:bg-ink/90")}
            >
              {subiendo ? (
                <Loader2 size={15} aria-hidden className="animate-spin" />
              ) : (
                <ImageIcon size={15} aria-hidden />
              )}
              Subir {archivos.length > 0 ? `${archivos.length} sticker(s)` : "stickers"}
            </button>
          </div>

          {errores.length > 0 && (
            <ul className="mt-3 space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3">
              {errores.map((error) => (
                <li
                  key={`${error.archivo}-${error.error}`}
                  className="flex gap-1.5 text-[11.5px] leading-relaxed text-amber-900"
                >
                  <AlertTriangle size={13} aria-hidden className="mt-0.5 shrink-0" />
                  <span>
                    <b>{error.archivo}</b>: {error.error}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 border-t border-ink/10 pt-4">
            <div className="flex items-center justify-between">
              <h3 className="font-lv-display text-[14px] font-bold text-ink">
                {biblioteca?.categorias.find((c) => c.id === categoriaActiva)
                  ?.nombre ?? "Stickers"}
              </h3>
              <span className="text-[11px] text-ink-soft/60">
                {stickersDeCategoria.length} en esta categoría
              </span>
            </div>

            {stickersDeCategoria.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-ink/15 p-4 text-[12px] text-ink-soft/70">
                Esta categoría no tiene stickers todavía.
              </p>
            ) : (
              <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {stickersDeCategoria.map((sticker, i) => (
                  <li
                    key={sticker.id}
                    className="overflow-hidden rounded-xl border border-ink/10 bg-white"
                  >
                    <div
                      className="grid aspect-square place-items-center p-2"
                      style={{
                        backgroundImage:
                          "repeating-conic-gradient(#e9ede9 0% 25%, #ffffff 0% 50%)",
                        backgroundSize: "16px 16px",
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sticker.miniatura}
                        alt={sticker.nombre}
                        width={256}
                        height={256}
                        loading="lazy"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="p-2">
                      <p className="truncate text-[12px] font-semibold text-ink">
                        {sticker.nombre}
                      </p>
                      <p className="truncate text-[10.5px] text-ink-soft/60">
                        {sticker.etiquetas.join(", ") || "sin etiquetas"}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between gap-1">
                        <label className="flex items-center gap-1 text-[10.5px] font-semibold text-ink-soft">
                          <input
                            type="checkbox"
                            checked={sticker.activo}
                            onChange={() => void alternarSticker(sticker)}
                            className="size-4 accent-[var(--verde-600)]"
                          />
                          Activo
                        </label>
                        <span className="text-[10px] text-ink-soft/50">
                          {biblioteca?.uso[sticker.id] ?? 0} usos
                        </span>
                      </div>
                      <div className="mt-1 flex gap-1">
                        <button
                          type="button"
                          onClick={() => void moverSticker(sticker, -1)}
                          disabled={i === 0}
                          aria-label={`Mover ${sticker.nombre} atrás`}
                          className="grid size-8 place-items-center rounded-full text-ink-soft hover:bg-ink/5 disabled:opacity-30"
                        >
                          <ArrowUp size={14} aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => void moverSticker(sticker, 1)}
                          disabled={i === stickersDeCategoria.length - 1}
                          aria-label={`Mover ${sticker.nombre} delante`}
                          className="grid size-8 place-items-center rounded-full text-ink-soft hover:bg-ink/5 disabled:opacity-30"
                        >
                          <ArrowDown size={14} aria-hidden />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
