"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Image as ImageIcon, Loader2, Search, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { cargarImagen } from "@/lib/poster-engine";

export type MarcoFoto = "polaroid" | "tarjeta" | "circulo";

export interface StickerElegido {
  id: string;
  nombre: string;
  /** La URL del proxy del mismo origen, la que el canvas puede exportar. */
  url: string;
}

export interface FotoElegida {
  /** `blob:` del móvil; nunca se sube al servidor. */
  url: string;
  ancho: number;
  alto: number;
  marco: MarcoFoto;
  /** Pie de foto, solo en el marco polaroid. */
  pie: string;
  zoom: number;
  /** Encuadre dentro del marco, en px CSS. */
  x: number;
  y: number;
  avisos: string[];
}

export interface ImagenElegida {
  origen: "sticker" | "foto" | "ninguno";
  sticker: StickerElegido | null;
  foto: FotoElegida | null;
}

export const SIN_IMAGEN: ImagenElegida = {
  origen: "ninguno",
  sticker: null,
  foto: null,
};

interface StickerPublico {
  id: string;
  nombre: string;
  etiquetas: string[];
  miniatura: string;
  categoriaNombre: string;
}

const LADO_MAX_FOTO = 1600;
const LADO_MINIMO_CALIDAD = 800;
const CRISTAL =
  "rounded-2xl border border-estado-borde-control bg-estado-superficie-opaca";
const FOCO =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo";

const MARCOS: { id: MarcoFoto; nombre: string }[] = [
  { id: "polaroid", nombre: "Polaroid" },
  { id: "tarjeta", nombre: "Tarjeta" },
  { id: "circulo", nombre: "Círculo" },
];

/**
 * El selector de imagen del producto destacado, la oferta y la dinámica.
 *
 * Dos pestañas: **Stickers** (la biblioteca, filtrada por la categoría del
 * producto) y **Mi foto** (galería o cámara, con los tres marcos). La foto se
 * corrige, se reduce y se comprime en el móvil; nunca sale de él. El encuadre
 * se ajusta arrastrando sobre la vista previa del estado, y aquí queda el zoom.
 */
export function SelectorImagen({
  placeId,
  categoria,
  valor,
  onChange,
}: {
  placeId: string;
  /** Categoría del producto elegido; los stickers de esa categoría salen primero. */
  categoria?: string | null;
  valor: ImagenElegida;
  onChange: (valor: ImagenElegida) => void;
}) {
  const [pestana, setPestana] = useState<"stickers" | "foto">("stickers");
  const [biblioteca, setBiblioteca] = useState<StickerPublico[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [procesando, setProcesando] = useState(false);

  const galeriaRef = useRef<HTMLInputElement>(null);
  const camaraRef = useRef<HTMLInputElement>(null);
  const fotoAnterior = useRef<string | null>(null);

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    fetch(
      `/api/estados/stickers?placeId=${encodeURIComponent(placeId)}`,
      { cache: "no-store" },
    )
      .then(async (res) => {
        if (!res.ok) {
          const cuerpo = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(cuerpo?.error ?? "No se pudo cargar la biblioteca.");
        }
        return (await res.json()) as { stickers: StickerPublico[] };
      })
      .then((datos) => {
        if (vivo) setBiblioteca(datos.stickers);
      })
      .catch((e: unknown) => {
        if (vivo) {
          setError(e instanceof Error ? e.message : "No se pudo cargar la biblioteca.");
        }
      })
      .finally(() => {
        if (vivo) setCargando(false);
      });
    return () => {
      vivo = false;
    };
  }, [placeId]);

  /* La foto vive como `blob:` y se libera al reemplazarla o al salir. */
  useEffect(() => {
    return () => {
      if (fotoAnterior.current) URL.revokeObjectURL(fotoAnterior.current);
    };
  }, []);

  const elegirSticker = useCallback(
    (sticker: StickerPublico) => {
      onChange({
        origen: "sticker",
        sticker: {
          id: sticker.id,
          nombre: sticker.nombre,
          url: `/api/estados/stickers/${encodeURIComponent(sticker.id)}/imagen?placeId=${encodeURIComponent(placeId)}`,
        },
        foto: null,
      });
    },
    [onChange, placeId],
  );

  const quitar = useCallback(() => {
    if (fotoAnterior.current) {
      URL.revokeObjectURL(fotoAnterior.current);
      fotoAnterior.current = null;
    }
    onChange(SIN_IMAGEN);
  }, [onChange]);

  async function cargarFoto(archivo: File | undefined) {
    if (!archivo || procesando) return;
    setProcesando(true);
    try {
      const resultado = await procesarFoto(archivo);
      if (!resultado) {
        setError("No se pudo leer la foto. Prueba con otra imagen.");
        return;
      }
      if (fotoAnterior.current) URL.revokeObjectURL(fotoAnterior.current);
      fotoAnterior.current = resultado.url;
      onChange({
        origen: "foto",
        sticker: null,
        foto: {
          url: resultado.url,
          ancho: resultado.ancho,
          alto: resultado.alto,
          marco: "polaroid",
          pie: "",
          zoom: 1,
          x: 0,
          y: 0,
          avisos: resultado.avisos,
        },
      });
    } finally {
      setProcesando(false);
    }
  }

  function cambiarFoto(cambios: Partial<FotoElegida>) {
    if (!valor.foto) return;
    onChange({ ...valor, foto: { ...valor.foto, ...cambios } });
  }

  const texto = busqueda.trim().toLowerCase();
  const stickers = texto
    ? biblioteca.filter(
        (s) =>
          s.nombre.toLowerCase().includes(texto) ||
          s.etiquetas.some((e) => e.toLowerCase().includes(texto)),
      )
    : biblioteca;

  /* Los de la categoría del producto delante, sin perder el resto. */
  const normal = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const stickersOrdenados = categoria?.trim()
    ? [...stickers].sort((a, b) => {
        const ca = normal(a.categoriaNombre) === normal(categoria) ? 0 : 1;
        const cb = normal(b.categoriaNombre) === normal(categoria) ? 0 : 1;
        return ca - cb;
      })
    : stickers;

  return (
    <div className={cn("p-4", CRISTAL)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-lv-display text-[13px] font-bold">Imagen</h2>
        <div
          role="tablist"
          aria-label="Origen de la imagen"
          className="flex rounded-full border border-estado-borde-control p-0.5"
        >
          {(
            [
              ["stickers", "Stickers"],
              ["foto", "Mi foto"],
            ] as const
          ).map(([id, nombre]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={pestana === id}
              onClick={() => setPestana(id)}
              className={cn(
                "min-h-9 rounded-full px-3 text-[12px] font-semibold transition-colors",
                pestana === id
                  ? "bg-estado-accion text-estado-fondo"
                  : "text-estado-tinta",
                FOCO,
              )}
            >
              {nombre}
            </button>
          ))}
        </div>
      </div>

      {pestana === "stickers" ? (
        <div className="mt-3">
          <label className="relative block">
            <span className="sr-only">Buscar un sticker</span>
            <Search
              size={15}
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-estado-tinta-suave"
            />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value.slice(0, 60))}
              placeholder="Buscar por nombre o etiqueta"
              className={cn(
                "h-11 w-full rounded-xl border border-estado-borde-control bg-estado-fondo pl-9 pr-3 text-[13px] text-estado-tinta",
                FOCO,
              )}
            />
          </label>

          {cargando ? (
            <p className="mt-3 flex items-center gap-2 text-[12.5px] text-estado-tinta-suave">
              <Loader2 size={14} aria-hidden className="animate-spin" />
              Cargando stickers…
            </p>
          ) : error ? (
            <p role="alert" className="mt-3 text-[12.5px] leading-relaxed">
              {error}
            </p>
          ) : stickersOrdenados.length === 0 ? (
            <p className="mt-3 text-[12.5px] leading-relaxed text-estado-tinta-suave">
              {biblioteca.length === 0
                ? "Todavía no hay stickers en la biblioteca. Sube algunos desde administración o usa una foto tuya."
                : "Ningún sticker coincide con esa búsqueda."}
            </p>
          ) : (
            <ul className="mt-3 grid max-h-[260px] grid-cols-4 gap-2 overflow-y-auto pr-1">
              {stickersOrdenados.map((sticker) => {
                const activo = valor.sticker?.id === sticker.id;
                return (
                  <li key={sticker.id}>
                    <button
                      type="button"
                      onClick={() => elegirSticker(sticker)}
                      aria-pressed={activo}
                      aria-label={sticker.nombre}
                      className={cn(
                        "grid aspect-square w-full place-items-center rounded-xl border p-1.5 transition-colors",
                        activo
                          ? "border-estado-accion bg-estado-verde-suave"
                          : "border-estado-borde-control bg-estado-fondo",
                        FOCO,
                      )}
                    >
                      {/* La miniatura puede ser del bucket: solo se muestra. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sticker.miniatura}
                        alt=""
                        loading="lazy"
                        className="max-h-full max-w-full object-contain"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        <div className="mt-3">
          <input
            ref={galeriaRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => void cargarFoto(e.target.files?.[0])}
          />
          <input
            ref={camaraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => void cargarFoto(e.target.files?.[0])}
          />

          {!valor.foto ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => galeriaRef.current?.click()}
                disabled={procesando}
                className={cn(
                  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-estado-borde-control px-4 text-[13px] font-semibold text-estado-tinta disabled:opacity-60",
                  FOCO,
                )}
              >
                {procesando ? (
                  <Loader2 size={16} aria-hidden className="animate-spin" />
                ) : (
                  <ImageIcon size={16} aria-hidden />
                )}
                Galería
              </button>
              <button
                type="button"
                onClick={() => camaraRef.current?.click()}
                disabled={procesando}
                className={cn(
                  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-estado-borde-control px-4 text-[13px] font-semibold text-estado-tinta disabled:opacity-60",
                  FOCO,
                )}
              >
                <Camera size={16} aria-hidden />
                Cámara
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={valor.foto.url}
                  alt="Tu foto"
                  className="size-16 rounded-xl border border-estado-borde-control object-cover"
                />
                <div className="min-w-0 flex-1 text-[12px] leading-snug text-estado-tinta-suave">
                  <p>
                    {valor.foto.ancho} × {valor.foto.alto} px · se queda en tu
                    móvil
                  </p>
                  <p>Arrastra sobre la vista previa para encuadrar.</p>
                </div>
                <button
                  type="button"
                  onClick={quitar}
                  aria-label="Quitar la foto"
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-full text-estado-tinta transition-colors hover:bg-estado-verde-suave",
                    FOCO,
                  )}
                >
                  <X size={16} aria-hidden />
                </button>
              </div>

              <div>
                <p className="text-[12px] font-semibold">Marco</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {MARCOS.map((marco) => (
                    <button
                      key={marco.id}
                      type="button"
                      aria-pressed={valor.foto?.marco === marco.id}
                      onClick={() => cambiarFoto({ marco: marco.id })}
                      className={cn(
                        "min-h-9 rounded-full border px-3 text-[12px] font-semibold transition-colors",
                        valor.foto?.marco === marco.id
                          ? "border-estado-accion bg-estado-accion text-estado-fondo"
                          : "border-estado-borde-control text-estado-tinta",
                        FOCO,
                      )}
                    >
                      {marco.nombre}
                    </button>
                  ))}
                </div>
              </div>

              {valor.foto.marco === "polaroid" && (
                <label className="block text-[12px] font-semibold">
                  Pie de foto
                  <input
                    value={valor.foto.pie}
                    onChange={(e) =>
                      cambiarFoto({ pie: e.target.value.slice(0, 40) })
                    }
                    maxLength={40}
                    placeholder="Recién hecha en tu negocio"
                    className={cn(
                      "mt-1.5 h-11 w-full rounded-xl border border-estado-borde-control bg-estado-fondo px-3 text-[13px] font-medium text-estado-tinta",
                      FOCO,
                    )}
                  />
                </label>
              )}

              <label className="block text-[12px] font-semibold">
                Zoom
                <input
                  type="range"
                  min={1}
                  max={2}
                  step={0.05}
                  value={valor.foto.zoom}
                  onChange={(e) =>
                    cambiarFoto({ zoom: Number(e.target.value) || 1 })
                  }
                  className="mt-2 w-full accent-[var(--estado-accion)]"
                />
              </label>

              {valor.foto.avisos.length > 0 && (
                <ul className="space-y-1 text-[12px] leading-snug text-estado-tinta-suave">
                  {valor.foto.avisos.map((aviso) => (
                    <li key={aviso}>{aviso}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {valor.origen !== "ninguno" && (
        <p className="mt-3 text-[11.5px] text-estado-tinta-suave">
          {valor.origen === "sticker"
            ? `Sticker: ${valor.sticker?.nombre ?? ""}`
            : "Foto propia: no se sube al servidor."}
        </p>
      )}
    </div>
  );
}

/**
 * Deja la foto lista para el canvas: corrige la orientación EXIF, la reduce a
 * 1600 px y la comprime en JPEG al 85 %. Los avisos de calidad no bloquean.
 */
async function procesarFoto(archivo: File): Promise<{
  url: string;
  ancho: number;
  alto: number;
  avisos: string[];
} | null> {
  if (!archivo.type.startsWith("image/")) return null;

  const fuente = await decodificar(archivo);
  if (!fuente) return null;

  const anchoOriginal =
    "naturalWidth" in fuente ? fuente.naturalWidth : fuente.width;
  const altoOriginal =
    "naturalHeight" in fuente ? fuente.naturalHeight : fuente.height;
  if (!anchoOriginal || !altoOriginal) return null;

  const escala = Math.min(1, LADO_MAX_FOTO / Math.max(anchoOriginal, altoOriginal));
  const ancho = Math.max(1, Math.round(anchoOriginal * escala));
  const alto = Math.max(1, Math.round(altoOriginal * escala));

  const lienzo = document.createElement("canvas");
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(fuente, 0, 0, ancho, alto);
  if ("close" in fuente && typeof fuente.close === "function") fuente.close();

  const avisos = avisosDeCalidad(ctx, ancho, alto);

  const blob = await new Promise<Blob | null>((resolver) =>
    lienzo.toBlob(resolver, "image/jpeg", 0.85),
  );
  if (!blob) return null;

  return { url: URL.createObjectURL(blob), ancho, alto, avisos };
}

async function decodificar(
  archivo: File,
): Promise<ImageBitmap | HTMLImageElement | null> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(archivo, { imageOrientation: "from-image" });
    } catch {
      /* Safari antiguo: se prueba con `<img>`, que ya aplica el EXIF. */
    }
  }
  const url = URL.createObjectURL(archivo);
  const imagen = await cargarImagen(url);
  /* El `img` conserva la URL lo justo para dibujarlo; el canvas copia los
     píxeles y la foto final tiene su propio blob. */
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return imagen;
}

/** Avisos de calidad, medidos sobre una copia de 64 × 64 px. */
function avisosDeCalidad(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
): string[] {
  const avisos: string[] = [];
  if (Math.min(ancho, alto) < LADO_MINIMO_CALIDAD) {
    avisos.push("Tu foto es pequeña y puede verse borrosa.");
  }

  const muestra = document.createElement("canvas");
  muestra.width = 64;
  muestra.height = 64;
  const mctx = muestra.getContext("2d", { willReadFrequently: true });
  if (!mctx) return avisos;
  mctx.drawImage(ctx.canvas, 0, 0, 64, 64);
  const { data } = mctx.getImageData(0, 0, 64, 64);

  const luma = new Float32Array(64 * 64);
  let suma = 0;
  for (let i = 0; i < luma.length; i += 1) {
    const r = data[i * 4] ?? 0;
    const g = data[i * 4 + 1] ?? 0;
    const b = data[i * 4 + 2] ?? 0;
    const v = 0.299 * r + 0.587 * g + 0.114 * b;
    luma[i] = v;
    suma += v;
  }
  if (suma / luma.length < 55) avisos.push("Tu foto está oscura.");

  /* Varianza del laplaciano: poca textura de bordes = foto movida. */
  let varianza = 0;
  let n = 0;
  for (let y = 1; y < 63; y += 1) {
    for (let x = 1; x < 63; x += 1) {
      const i = y * 64 + x;
      const v =
        4 * luma[i]! -
        luma[i - 1]! -
        luma[i + 1]! -
        luma[i - 64]! -
        luma[i + 64]!;
      varianza += v * v;
      n += 1;
    }
  }
  if (n > 0 && varianza / n < 40) avisos.push("Tu foto parece movida.");

  return avisos;
}
