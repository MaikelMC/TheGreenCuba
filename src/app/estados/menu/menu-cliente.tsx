"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "react-qr-code";
import { toast } from "sonner";
import { ArrowLeft, Download, Loader2, Share2, Shuffle } from "lucide-react";

import { ESTADOS_FASE2, TEXTOS_FASE2 } from "@/config/estados-fase2";
import { agruparCategorias, construirMenu, type ProductoMenu } from "@/lib/estados/menu";
import {
  aplicarDiseno,
  variacionLocal,
  type Diseno,
  type VariantePaleta,
} from "@/lib/estados/diseno";
import type { FranjaEstado, MarcaEstado } from "@/lib/estados/marca";
import {
  cargarFuentesMenu,
  POSTER_ALTO,
  POSTER_ANCHO,
  prepararAssets,
  renderizarMenuPagina,
  type PosterBrand,
} from "@/lib/poster-engine";
import { idPorClave, registrarEstadoFase2 } from "@/lib/estados/registrar-cliente";
import { TEXTO_DESBLOQUEO } from "@/lib/estados/entitlements";
import { cn } from "@/lib/utils";

interface Catalogo {
  productos: ProductoMenu[];
  descripciones: Record<string, string>;
  tasa: number | null;
  telefono: string;
  horario: string;
  negocio: string;
}

const CRISTAL =
  "rounded-2xl border border-estado-borde-control bg-estado-superficie-opaca";
const FOCO =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo";

/**
 * La pantalla del menú de hoy.
 *
 * Pide el catálogo (el servidor ya decidió qué está disponible), deja elegir
 * categorías y textos, y pinta una página por cada trozo con el mismo motor del
 * póster. Compartir manda todas las páginas a la vez si el móvil lo permite; si
 * no, las descarga una a una.
 */
export function MenuCliente({
  placeId,
  brand,
  marca,
  fecha,
}: {
  placeId: string;
  brand: PosterBrand;
  marca: MarcaEstado;
  fecha: string;
}) {
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [titulo, setTitulo] = useState<string>(TEXTOS_FASE2.menuTitulo);
  const [variante, setVariante] = useState<{
    franja?: FranjaEstado | null;
    variantePaleta?: VariantePaleta | null;
  }>({});
  const [versionN, setVersionN] = useState(0);
  const [pidiendoVersion, setPidiendoVersion] = useState(false);
  /* «Otra versión» solo cambia franja y fondo; los datos no se tocan. */
  const marcaFinal = useMemo(() => aplicarDiseno(marca, variante), [marca, variante]);
  const [subtitulo, setSubtitulo] = useState<string>(
    TEXTOS_FASE2.menuSubtitulo,
  );
  const [mostrarAgotados, setMostrarAgotados] = useState(true);
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [compartiendo, setCompartiendo] = useState(false);

  const canvasRefs = useRef(new Map<number, HTMLCanvasElement>());
  const qrRef = useRef<HTMLDivElement>(null);
  const registro = useRef<{ clave: string; id: string } | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/estados/catalogo?placeId=${encodeURIComponent(placeId)}&uso=menu`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) {
          const cuerpo = (await res.json().catch(() => null)) as {
            error?: string | { message?: string };
          } | null;
          const e = cuerpo?.error;
          throw new Error(
            (typeof e === "string" ? e : e?.message) ??
              "No se pudo cargar el catálogo.",
          );
        }
        return (await res.json()) as Catalogo;
      })
      .then((datos) => {
        if (!vivo) return;
        setCatalogo(datos);
        const disponibles = datos.productos.filter((p) => p.disponible);
        setSeleccion(
          agruparCategorias(disponibles).map((g) => g.nombre),
        );
      })
      .catch((e: unknown) => {
        if (vivo) setError(e instanceof Error ? e.message : "No se pudo cargar el catálogo.");
      })
      .finally(() => {
        if (vivo) setCargando(false);
      });
    return () => {
      vivo = false;
    };
  }, [placeId]);

  const categoriasDisponibles = useMemo(
    () =>
      catalogo
        ? agruparCategorias(
            catalogo.productos.filter((p) => p.disponible),
          ).map((g) => g.nombre)
        : [],
    [catalogo],
  );

  const resultado = useMemo(() => {
    if (!catalogo) return null;
    return construirMenu(catalogo.productos, {
      filasPorPagina: ESTADOS_FASE2.filasPorPagina,
      cabeceraEquivale: ESTADOS_FASE2.cabeceraEquivale,
      maxPaginasSinAviso: ESTADOS_FASE2.maxPaginasSinAviso,
      categorias: seleccion,
      mostrarAgotados,
      tasa: catalogo.tasa,
      descripciones: catalogo.descripciones,
    });
  }, [catalogo, seleccion, mostrarAgotados]);

  useEffect(() => {
    if (!catalogo || !resultado || resultado.paginas.length === 0) return;
    let cancelado = false;

    async function pintar() {
      await cargarFuentesMenu();
      if (cancelado) return;
      const svg = qrRef.current?.querySelector("svg") ?? null;
      const assets = await prepararAssets({ brand, qrSvg: svg });
      if (cancelado || !resultado) return;

      resultado.paginas.forEach((pagina, i) => {
        const canvas = canvasRefs.current.get(i);
        const ctx = canvas?.getContext("2d");
        if (!ctx) return;
        renderizarMenuPagina(ctx, {
          pagina,
          totalPaginas: resultado.paginas.length,
          marca: marcaFinal,
          brand,
          assets,
          fecha,
          titulo: titulo.trim() || TEXTOS_FASE2.menuTitulo,
          subtitulo: subtitulo.trim() || TEXTOS_FASE2.menuSubtitulo,
          telefono: catalogo?.telefono ?? "",
          horario: catalogo?.horario ?? "",
        });
      });
    }

    void pintar().catch(() => {
      /* Sin logo o sin fuente el menú sigue saliendo con la reserva. */
    });
    return () => {
      cancelado = true;
    };
  }, [brand, marcaFinal, fecha, titulo, subtitulo, catalogo, resultado]);

  const alternarCategoria = useCallback((nombre: string) => {
    setSeleccion((actual) =>
      actual.includes(nombre)
        ? actual.filter((c) => c !== nombre)
        : [...actual, nombre],
    );
  }, []);

  const blobs = useCallback(async (): Promise<Blob[]> => {
    const paginas = resultado?.paginas.length ?? 0;
    const salida: Blob[] = [];
    for (let i = 0; i < paginas; i += 1) {
      const canvas = canvasRefs.current.get(i);
      if (!canvas) continue;
      const blob = await new Promise<Blob | null>((resolver) =>
        canvas.toBlob(resolver, "image/png"),
      );
      if (blob) salida.push(blob);
    }
    return salida;
  }, [resultado]);

  /** Descuenta la plaza (una vez por composición). `false` = no seguir. */
  async function registrar(): Promise<boolean> {
    if (!resultado) return false;
    const payload = { categorias: seleccion, titulo, agotados: mostrarAgotados };
    return registrarEstadoFase2(placeId, {
      id: idPorClave(registro, JSON.stringify(payload)),
      kind: "menu",
      pages: resultado.paginas.length,
      payload,
      frase: titulo,
    });
  }

  async function compartir() {
    if (compartiendo || !resultado || resultado.paginas.length === 0) return;
    setCompartiendo(true);
    try {
      if (!(await registrar())) return;
      const partes = await blobs();
      if (partes.length === 0) {
        toast.error("Todavía no hay páginas para compartir.");
        return;
      }
      const archivos = partes.map(
        (blob, i) =>
          new File([blob], `menu-${i + 1}.png`, { type: "image/png" }),
      );
      const nav = navigator as Navigator & {
        canShare?: (datos?: ShareData) => boolean;
      };
      if (nav.canShare?.({ files: archivos }) && nav.share) {
        await nav.share({ files: archivos, title: titulo });
        return;
      }
      descargar(partes);
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      toast.error("No se pudo compartir. Se descargan las páginas.");
    } finally {
      setCompartiendo(false);
    }
  }

  function descargar(partes: Blob[]) {
    for (const [i, blob] of partes.entries()) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `menu-${i + 1}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  async function otraVersion() {
    if (pidiendoVersion) return;
    setPidiendoVersion(true);
    const n = versionN + 1;
    setVersionN(n);
    let aplicado = false;
    try {
      if (navigator.onLine) {
        const res = await fetch("/api/business/estados/diseno", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ placeId, kind: "menu" }),
        });
        if (res.ok) {
          const datos = (await res.json()) as {
            fuente: "ia" | "local";
            diseno: Diseno | null;
            tope?: boolean;
          };
          if (datos.fuente === "ia" && datos.diseno) {
            setVariante({
              franja: datos.diseno.franja,
              variantePaleta: datos.diseno.variantePaleta,
            });
            aplicado = true;
          } else if (datos.tope) {
            toast("Ya usaste las versiones con IA de hoy. Te mezclo combinaciones.");
          }
        }
      }
    } catch {
      /* Sin red o con la IA caída se cae a las combinaciones del móvil. */
    }
    if (!aplicado) setVariante(variacionLocal(n));
    setPidiendoVersion(false);
  }

  async function descargarTodas() {
    if (!(await registrar())) return;
    const partes = await blobs();
    if (partes.length === 0) {
      toast.error("Todavía no hay páginas.");
      return;
    }
    descargar(partes);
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
              Menú de hoy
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
            {error === TEXTO_DESBLOQUEO && (
              <Link href="/servicios" className="mt-3 block font-semibold text-estado-accion underline">
                Ver cómo desbloquear
              </Link>
            )}
          </div>
        ) : !resultado ? null : (
          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section className="order-2 space-y-4 lg:order-1">
              <div className={cn("p-4", CRISTAL)}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-[12px] font-semibold">
                    Título
                    <input
                      value={titulo}
                      onChange={(e) => setTitulo(e.target.value.slice(0, 40))}
                      maxLength={40}
                      className={cn(
                        "mt-1.5 h-11 w-full rounded-xl border border-estado-borde-control bg-estado-fondo px-3 text-[14px] font-medium text-estado-tinta",
                        FOCO,
                      )}
                    />
                  </label>
                  <label className="block text-[12px] font-semibold">
                    Línea de debajo
                    <input
                      value={subtitulo}
                      onChange={(e) => setSubtitulo(e.target.value.slice(0, 40))}
                      maxLength={40}
                      className={cn(
                        "mt-1.5 h-11 w-full rounded-xl border border-estado-borde-control bg-estado-fondo px-3 text-[14px] font-medium text-estado-tinta",
                        FOCO,
                      )}
                    />
                  </label>
                </div>

                <div className="mt-4">
                  <p className="text-[12px] font-semibold">
                    Categorías ({seleccion.length} de {categoriasDisponibles.length})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {categoriasDisponibles.map((nombre) => {
                      const activa = seleccion.includes(nombre);
                      return (
                        <button
                          key={nombre}
                          type="button"
                          aria-pressed={activa}
                          onClick={() => alternarCategoria(nombre)}
                          className={cn(
                            "min-h-9 rounded-full border px-3 text-[12.5px] font-semibold transition-colors",
                            activa
                              ? "border-estado-accion bg-estado-accion text-estado-fondo"
                              : "border-estado-borde-control text-estado-tinta",
                            FOCO,
                          )}
                        >
                          {nombre}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="mt-4 flex items-center gap-2 text-[12.5px] font-semibold">
                  <input
                    type="checkbox"
                    checked={mostrarAgotados}
                    onChange={(e) => setMostrarAgotados(e.target.checked)}
                    className="size-4 accent-[var(--estado-accion)]"
                  />
                  Mostrar el aviso de lo que hoy no hay
                </label>
              </div>

              {resultado.demasiadoLargo && (
                <p
                  role="status"
                  className={cn(
                    "p-4 text-[13px] leading-relaxed",
                    CRISTAL,
                  )}
                >
                  El menú ocupa {resultado.paginas.length} páginas. Para que se
                  lea de un vistazo, quita alguna categoría.
                </p>
              )}

              {resultado.paginas.length === 0 ? (
                <p className={cn("p-4 text-[13px] leading-relaxed", CRISTAL)}>
                  No hay productos disponibles con las categorías elegidas. El
                  estado no se puede generar así: activa alguna categoría o
                  marca productos como disponibles en tu carta.
                </p>
              ) : (
                <div className="flex gap-3 overflow-x-auto pb-2">
                  {resultado.paginas.map((pagina, i) => (
                    <div key={pagina.numero} className="shrink-0">
                      <canvas
                        ref={(el) => {
                          if (el) canvasRefs.current.set(i, el);
                          else canvasRefs.current.delete(i);
                        }}
                        width={POSTER_ANCHO}
                        height={POSTER_ALTO}
                        role="img"
                        aria-label={`Menú de hoy, página ${pagina.numero} de ${resultado.paginas.length}`}
                        className="block h-auto w-[270px] rounded-[14px] bg-estado-lienzo shadow-[0_4px_8px_rgba(20,40,25,0.12)]"
                      />
                      <p className="mt-1.5 text-center text-[11px] font-semibold text-estado-tinta-suave">
                        Página {pagina.numero} de {resultado.paginas.length}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void compartir()}
                  disabled={compartiendo || resultado.paginas.length === 0}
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
                  Compartir todas
                </button>
                <button
                  type="button"
                  onClick={() => void otraVersion()}
                  disabled={pidiendoVersion || resultado.paginas.length === 0}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-full border border-estado-borde-control px-5 font-lv-display text-[14px] font-semibold text-estado-tinta disabled:opacity-50",
                    FOCO,
                  )}
                >
                  {pidiendoVersion ? (
                    <Loader2 size={16} aria-hidden className="animate-spin" />
                  ) : (
                    <Shuffle size={16} aria-hidden />
                  )}
                  Otra versión
                </button>
                <button
                  type="button"
                  onClick={() => void descargarTodas()}
                  disabled={resultado.paginas.length === 0}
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

            <aside className={cn("order-1 h-fit p-4 text-[12.5px] leading-relaxed lg:order-2", CRISTAL)}>
              <p className="font-lv-display text-[13px] font-bold">
                {resultado.total} producto(s) disponible(s)
              </p>
              <p className="mt-1 text-estado-tinta-suave">
                {resultado.paginas.length} página(s) · {fecha}
              </p>
              <p className="mt-3 text-estado-tinta-suave">
                Solo salen los productos disponibles y los precios salen de tu
                carta. Si cambias un precio o marcas algo agotado, vuelve a
                abrir esta pantalla para refrescar.
              </p>
              {resultado.paginas.length > 0 && (
                <p className="mt-3 font-semibold text-estado-accion">
                  La última página lleva «1/{resultado.paginas.length}» en el
                  pie.
                </p>
              )}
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
