"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import QRCode from "react-qr-code";
import { toast } from "sonner";
import { ArrowLeft, Download, Loader2, Share2 } from "lucide-react";

import {
  SIN_IMAGEN,
  SelectorImagen,
  type ImagenElegida,
} from "@/components/estados/selector-imagen";
import { TEXTOS_FASE2 } from "@/config/estados-fase2";
import {
  construirDestacado,
  LARGO_MAX_LINEA_DESTACADO,
} from "@/lib/estados/destacado";
import type { ProductoMenu } from "@/lib/estados/menu";
import type { MarcaEstado } from "@/lib/estados/marca";
import {
  cargarFuentesMenu,
  cargarImagen,
  POSTER_ALTO,
  POSTER_ANCHO,
  prepararAssets,
  renderizarDestacado,
  type ImagenDestacado,
  type PosterBrand,
} from "@/lib/poster-engine";
import { idPorClave, registrarEstadoFase2 } from "@/lib/estados/registrar-cliente";
import { cn } from "@/lib/utils";

interface Catalogo {
  productos: ProductoMenu[];
  tasa: number | null;
  telefono: string;
}

const CRISTAL =
  "rounded-2xl border border-estado-borde-control bg-estado-superficie-opaca";
const FOCO =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo";

/**
 * La pantalla del producto destacado.
 *
 * El dueño elige un producto **disponible** —el servidor ya decidió cuáles lo
 * están—, escribe la línea de arriba y elige la imagen. El precio sale siempre
 * del catálogo: aquí no hay ningún campo para inventarlo.
 */
export function DestacadoCliente({
  placeId,
  brand,
  marca,
}: {
  placeId: string;
  brand: PosterBrand;
  marca: MarcaEstado;
}) {
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [productoId, setProductoId] = useState<string>("");
  const [linea, setLinea] = useState<string>(TEXTOS_FASE2.destacadoLinea);
  const [imagen, setImagen] = useState<ImagenElegida>(SIN_IMAGEN);
  const [imagenLista, setImagenLista] = useState<HTMLImageElement | null>(null);
  const [compartiendo, setCompartiendo] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const qrRef = useRef<HTMLDivElement>(null);
  const registro = useRef<{ clave: string; id: string } | null>(null);
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<{
    x: number;
    y: number;
    fotoX: number;
    fotoY: number;
    distancia: number;
    zoom: number;
  } | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/estados/catalogo?placeId=${encodeURIComponent(placeId)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) {
          const cuerpo = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(cuerpo?.error ?? "No se pudo cargar el catálogo.");
        }
        return (await res.json()) as Catalogo;
      })
      .then((datos) => {
        if (!vivo) return;
        setCatalogo(datos);
        const primero = datos.productos.find(
          (p) => p.disponible && p.especialidad,
        ) ?? datos.productos.find((p) => p.disponible);
        setProductoId(primero?.id ?? "");
      })
      .catch((e: unknown) => {
        if (vivo) {
          setError(
            e instanceof Error ? e.message : "No se pudo cargar el catálogo.",
          );
        }
      })
      .finally(() => {
        if (vivo) setCargando(false);
      });
    return () => {
      vivo = false;
    };
  }, [placeId]);

  const disponibles = useMemo(
    () => catalogo?.productos.filter((p) => p.disponible) ?? [],
    [catalogo],
  );

  const producto = useMemo(
    () => disponibles.find((p) => p.id === productoId) ?? null,
    [disponibles, productoId],
  );

  const resultado = useMemo(
    () =>
      construirDestacado(producto, {
        tasa: catalogo?.tasa ?? null,
        lineaSuperior: linea,
      }),
    [producto, catalogo, linea],
  );

  /* La imagen se carga una vez por elección: el render es síncrono. */
  /* Solo la URL decide si hay que cargar: el encuadre (arrastre, zoom) cambia
     el objeto `imagen` en cada gesto y no debe volver a descargar la foto. */
  const urlImagen =
    imagen.origen === "sticker"
      ? imagen.sticker?.url
      : imagen.origen === "foto"
        ? imagen.foto?.url
        : undefined;
  useEffect(() => {
    let vivo = true;
    const url = urlImagen;
    if (!url) {
      setImagenLista(null);
      return;
    }
    void cargarImagen(url).then((cargada) => {
      if (vivo) setImagenLista(cargada);
    });
    return () => {
      vivo = false;
    };
  }, [urlImagen]);

  useEffect(() => {
    if (!resultado.ok || !catalogo) return;
    let cancelado = false;

    async function pintar() {
      await cargarFuentesMenu();
      if (cancelado) return;
      const svg = qrRef.current?.querySelector("svg") ?? null;
      const assets = await prepararAssets({ brand, qrSvg: svg });
      const ctx = canvasRef.current?.getContext("2d");
      if (cancelado || !ctx || !resultado.ok) return;

      const foto = imagen.foto;
      const imagenCanvas: ImagenDestacado | null = imagenLista
        ? {
            marco:
              imagen.origen === "sticker" ? "sticker" : (foto?.marco ?? "tarjeta"),
            imagen: imagenLista,
            pie: foto?.pie,
            zoom: foto?.zoom,
            x: foto?.x,
            y: foto?.y,
          }
        : null;

      renderizarDestacado(ctx, {
        destacado: resultado.destacado,
        marca,
        brand,
        assets,
        imagen: imagenCanvas,
        telefono: catalogo?.telefono ?? "",
      });
    }

    void pintar().catch(() => {
      /* Sin logo, fuente o sticker el estado sigue saliendo con la reserva. */
    });
    return () => {
      cancelado = true;
    };
  }, [brand, marca, resultado, imagen, imagenLista, catalogo]);

  /* ── Encuadre de la foto: arrastrar y pellizcar sobre la vista previa ──── */

  function distanciaDePunteros(): number {
    const valores = [...punteros.current.values()];
    if (valores.length < 2) return 0;
    const [a, b] = valores;
    if (!a || !b) return 0;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function bajarPuntero(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (imagen.origen !== "foto" || !imagen.foto) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gesto.current = {
      x: e.clientX,
      y: e.clientY,
      fotoX: imagen.foto.x,
      fotoY: imagen.foto.y,
      distancia: distanciaDePunteros(),
      zoom: imagen.foto.zoom,
    };
  }

  function moverPuntero(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!punteros.current.has(e.pointerId) || !gesto.current || !imagen.foto) {
      return;
    }
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const rect = e.currentTarget.getBoundingClientRect();
    const factor = rect.width > 0 ? 360 / rect.width : 1;

    if (punteros.current.size >= 2) {
      const distancia = distanciaDePunteros();
      const inicio = gesto.current.distancia;
      if (inicio > 0 && distancia > 0) {
        const zoom = Math.min(
          2,
          Math.max(1, (gesto.current.zoom * distancia) / inicio),
        );
        setImagen((actual) =>
          actual.foto ? { ...actual, foto: { ...actual.foto, zoom } } : actual,
        );
      }
      return;
    }

    const dx = (e.clientX - gesto.current.x) * factor;
    const dy = (e.clientY - gesto.current.y) * factor;
    const limite = 120;
    setImagen((actual) =>
      actual.foto
        ? {
            ...actual,
            foto: {
              ...actual.foto,
              x: Math.max(-limite, Math.min(limite, gesto.current!.fotoX - dx)),
              y: Math.max(-limite, Math.min(limite, gesto.current!.fotoY - dy)),
            },
          }
        : actual,
    );
  }

  function soltarPuntero(e: ReactPointerEvent<HTMLCanvasElement>) {
    punteros.current.delete(e.pointerId);
    if (punteros.current.size === 0) gesto.current = null;
  }

  async function blobs(): Promise<Blob | null> {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    return new Promise<Blob | null>((resolver) =>
      canvas.toBlob(resolver, "image/png"),
    );
  }

  /** Descuenta la plaza (una vez por composición). `false` = no seguir. */
  async function registrar(): Promise<boolean> {
    const sticker = imagen.origen === "sticker" ? imagen.sticker : undefined;
    const payload = { productoId, linea };
    return registrarEstadoFase2(placeId, {
      id: idPorClave(registro, JSON.stringify([payload, imagen.origen, sticker?.id ?? null])),
      kind: "destacado",
      imageSource: imagen.origen === "sticker" || imagen.origen === "foto" ? imagen.origen : "ninguno",
      stickerId: sticker?.id ?? null,
      payload,
      frase: resultado.ok ? resultado.destacado.producto.nombre : undefined,
    });
  }

  async function compartir() {
    if (compartiendo || !resultado.ok) return;
    setCompartiendo(true);
    try {
      if (!(await registrar())) return;
      const blob = await blobs();
      if (!blob) {
        toast.error("No se pudo generar el PNG.");
        return;
      }
      const archivo = new File([blob], "producto-destacado.png", {
        type: "image/png",
      });
      const nav = navigator as Navigator & {
        canShare?: (datos?: ShareData) => boolean;
      };
      if (nav.canShare?.({ files: [archivo] }) && nav.share) {
        await nav.share({ files: [archivo], title: resultado.destacado.producto.nombre });
        return;
      }
      descargar(blob);
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      toast.error("No se pudo compartir. Se descarga la imagen.");
    } finally {
      setCompartiendo(false);
    }
  }

  function descargar(blob: Blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "producto-destacado.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function descargarPng() {
    if (!resultado.ok) return;
    if (!(await registrar())) return;
    const blob = await blobs();
    if (!blob) {
      toast.error("No se pudo generar el PNG.");
      return;
    }
    descargar(blob);
  }

  return (
    <main className="estados-flow min-h-dvh bg-estado-fondo px-4 py-6 text-estado-tinta">
      <div className="mx-auto w-full max-w-[860px]">
        <header className="flex items-center gap-3">
          <Link
            href={`/estados?negocio=${encodeURIComponent(placeId)}`}
            aria-label="Volver a Nuevo estado"
            className={cn(
              "grid size-11 shrink-0 place-items-center rounded-full text-estado-accion transition-colors hover:bg-estado-superficie-opaca",
              FOCO,
              CRISTAL,
            )}
          >
            <ArrowLeft size={18} aria-hidden />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="font-lv-display text-[11px] font-bold uppercase tracking-[0.18em] text-estado-accion">
              Estados · Fase 2
            </p>
            <h1 className="font-lv-display text-[22px] font-extrabold leading-tight tracking-[-0.03em]">
              Producto destacado
            </h1>
          </div>
        </header>

        {cargando ? (
          <div className={cn("mt-5 flex items-center gap-2 p-5 text-[14px]", CRISTAL)}>
            <Loader2 size={16} aria-hidden className="animate-spin" />
            Leyendo tu catálogo…
          </div>
        ) : error ? (
          <div role="alert" className={cn("mt-5 p-5 text-[14px]", CRISTAL)}>
            {error}
          </div>
        ) : disponibles.length === 0 ? (
          <p className={cn("mt-5 p-5 text-[13px] leading-relaxed", CRISTAL)}>
            Hoy no tienes productos disponibles. Marca alguno en tu carta para
            poder destacarlo.
          </p>
        ) : (
          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section className="order-2 space-y-4 lg:order-1">
              <div className={cn("p-4", CRISTAL)}>
                <label className="block text-[12px] font-semibold">
                  Producto
                  <select
                    value={productoId}
                    onChange={(e) => setProductoId(e.target.value)}
                    className={cn(
                      "mt-1.5 h-11 w-full rounded-xl border border-estado-borde-control bg-estado-fondo px-3 text-[14px] font-medium text-estado-tinta",
                      FOCO,
                    )}
                  >
                    {disponibles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.categoria ? `${p.categoria} · ` : ""}
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="mt-4 block text-[12px] font-semibold">
                  Línea de arriba
                  <input
                    value={linea}
                    onChange={(e) =>
                      setLinea(
                        e.target.value.slice(0, LARGO_MAX_LINEA_DESTACADO),
                      )
                    }
                    maxLength={LARGO_MAX_LINEA_DESTACADO}
                    className={cn(
                      "mt-1.5 h-11 w-full rounded-xl border border-estado-borde-control bg-estado-fondo px-3 text-[14px] font-medium text-estado-tinta",
                      FOCO,
                    )}
                  />
                </label>

                {!resultado.ok && (
                  <p role="alert" className="mt-3 text-[12.5px] leading-relaxed">
                    {resultado.error}
                  </p>
                )}
              </div>

              <SelectorImagen
                placeId={placeId}
                categoria={producto?.categoria ?? null}
                valor={imagen}
                onChange={setImagen}
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void compartir()}
                  disabled={compartiendo || !resultado.ok}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-full bg-estado-accion px-5 font-lv-display text-[14px] font-semibold text-estado-fondo disabled:opacity-50",
                    FOCO,
                  )}
                >
                  {compartiendo ? (
                    <Loader2 size={16} aria-hidden className="animate-spin" />
                  ) : (
                    <Share2 size={16} aria-hidden />
                  )}
                  Compartir
                </button>
                <button
                  type="button"
                  onClick={() => void descargarPng()}
                  disabled={!resultado.ok}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-full border border-estado-borde-control px-5 font-lv-display text-[14px] font-semibold text-estado-tinta disabled:opacity-50",
                    FOCO,
                  )}
                >
                  <Download size={16} aria-hidden />
                  Descargar
                </button>
              </div>
            </section>

            <aside className="order-1 space-y-3 lg:order-2">
              <div className={cn("mx-auto w-fit p-2", CRISTAL)}>
                <canvas
                  ref={canvasRef}
                  width={POSTER_ANCHO}
                  height={POSTER_ALTO}
                  role="img"
                  aria-label="Vista previa del producto destacado"
                  onPointerDown={bajarPuntero}
                  onPointerMove={moverPuntero}
                  onPointerUp={soltarPuntero}
                  onPointerCancel={soltarPuntero}
                  className={cn(
                    "block h-auto w-[270px] touch-none rounded-[14px] bg-estado-lienzo shadow-[0_4px_8px_rgba(20,40,25,0.12)]",
                    imagen.origen === "foto" && "cursor-grab active:cursor-grabbing",
                  )}
                />
              </div>
              <p className={cn("p-4 text-[12px] leading-relaxed", CRISTAL)}>
                El título y el precio salen de tu carta. Si un producto está
                agotado no aparece aquí, y con la imagen sin sticker de la
                biblioteca el estado sale igual, con el espacio vacío.
              </p>
            </aside>
          </div>
        )}

        <div ref={qrRef} aria-hidden className="hidden">
          <QRCode value={brand.fichaUrl} size={256} level="M" fgColor="#08130D" />
        </div>
      </div>
    </main>
  );
}
