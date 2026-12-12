"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import QRCode from "react-qr-code";
import { toast } from "sonner";
import { ArrowLeft, Download, Loader2, Share2, Shuffle } from "lucide-react";

import {
  SIN_IMAGEN,
  SelectorImagen,
  type ImagenElegida,
} from "@/components/estados/selector-imagen";
import { TEXTOS_FASE2 } from "@/config/estados-fase2";
import {
  construirDestacado,
  LARGO_MAX_LINEA_DESTACADO,
  type Destacado,
} from "@/lib/estados/destacado";
import {
  construirOferta,
  textoVigencia,
  vigenciaDeTermina,
  type Oferta,
  type Vigencia,
} from "@/lib/estados/oferta";
import { hoyCuba } from "@/lib/estados/dia";
import {
  aplicarDiseno,
  variacionLocal,
  type Diseno,
  type VariantePaleta,
} from "@/lib/estados/diseno";
import type { FranjaEstado } from "@/lib/estados/marca";
import { construirDinamica, type Dinamica } from "@/lib/estados/dinamica";
import {
  aDatos,
  FormularioDinamica,
  formInicial,
  type FormDinamica,
} from "./formulario-dinamica";
import type { ProductoMenu } from "@/lib/estados/menu";
import type { MarcaEstado } from "@/lib/estados/marca";
import {
  cargarFuentesMenu,
  cargarImagen,
  POSTER_ALTO,
  POSTER_ANCHO,
  prepararAssets,
  renderizarDestacado,
  renderizarDinamica,
  renderizarOferta,
  type ImagenDestacado,
  type PosterBrand,
} from "@/lib/poster-engine";
import { idPorClave, registrarEstadoFase2 } from "@/lib/estados/registrar-cliente";
import { TEXTO_DESBLOQUEO } from "@/lib/estados/entitlements";
import { cn } from "@/lib/utils";

interface Catalogo {
  productos: ProductoMenu[];
  /** Ofertas vivas del catálogo, con el precio ya resuelto. */
  ofertas?: { productoId: string; precio: string; termina: number }[];
  tasa: number | null;
  telefono: string;
  horario?: string;
}

type Compuesto =
  | {
      ok: true;
      nombre: string;
      destacado?: Destacado;
      oferta?: Oferta;
      dinamica?: Dinamica;
    }
  | { ok: false; error: string };

type TipoVigencia = "hoy" | "finde" | "hasta";

/** El error del servidor: texto, o el objeto del 403 premium. */
function textoDeError(error: string | { message?: string } | undefined): string {
  if (typeof error === "string") return error;
  return error?.message ?? "No se pudo cargar el catálogo.";
}

const NOMBRE_ARCHIVO = {
  destacado: "producto-destacado",
  oferta: "oferta",
  dinamica: "dinamica",
} as const;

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
  modo = "destacado",
}: {
  placeId: string;
  brand: PosterBrand;
  marca: MarcaEstado;
  /** «oferta» reutiliza la pantalla: mismo catálogo, imagen y compartir. */
  modo?: "destacado" | "oferta" | "dinamica";
}) {
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [productoId, setProductoId] = useState<string>("");
  const [linea, setLinea] = useState<string>(TEXTOS_FASE2.destacadoLinea);
  const [precioOferta, setPrecioOferta] = useState("");
  const [vigTipo, setVigTipo] = useState<TipoVigencia>("hoy");
  const [vigFecha, setVigFecha] = useState(() => hoyCuba());
  const [publicar, setPublicar] = useState(false);
  const [variante, setVariante] = useState<{
    franja?: FranjaEstado | null;
    variantePaleta?: VariantePaleta | null;
  }>({});
  const [versionN, setVersionN] = useState(0);
  const [pidiendoVersion, setPidiendoVersion] = useState(false);
  const [din, setDin] = useState<FormDinamica>(() => formInicial("sorteo"));
  const [imagen, setImagen] = useState<ImagenElegida>(SIN_IMAGEN);
  const [imagenLista, setImagenLista] = useState<HTMLImageElement | null>(null);
  const [compartiendo, setCompartiendo] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const qrRef = useRef<HTMLDivElement>(null);
  const registro = useRef<{ clave: string; id: string } | null>(null);
  const publicadas = useRef(new Set<string>());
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
    fetch(`/api/estados/catalogo?placeId=${encodeURIComponent(placeId)}&uso=${modo}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) {
          const cuerpo = (await res.json().catch(() => null)) as {
            error?: string | { message?: string };
          } | null;
          throw new Error(textoDeError(cuerpo?.error));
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
        if (!vivo) return;
        if (modo === "dinamica") {
          /* Sin catálogo (plan, red) la dinámica sigue con premio de texto. */
          setCatalogo({ productos: [], tasa: null, telefono: "" });
          return;
        }
        setError(
          e instanceof Error ? e.message : "No se pudo cargar el catálogo.",
        );
      })
      .finally(() => {
        if (vivo) setCargando(false);
      });
    return () => {
      vivo = false;
    };
  }, [placeId, modo]);

  const disponibles = useMemo(
    () => catalogo?.productos.filter((p) => p.disponible) ?? [],
    [catalogo],
  );

  const producto = useMemo(
    () => disponibles.find((p) => p.id === productoId) ?? null,
    [disponibles, productoId],
  );

  const ofertaCatalogo = useMemo(
    () => catalogo?.ofertas?.find((o) => o.productoId === productoId) ?? null,
    [catalogo, productoId],
  );

  /* Con una oferta viva en el catálogo se parte de su precio y su fecha. */
  useEffect(() => {
    if (modo !== "oferta") return;
    if (!ofertaCatalogo) {
      setPrecioOferta("");
      return;
    }
    setPrecioOferta(ofertaCatalogo.precio);
    const v = vigenciaDeTermina(ofertaCatalogo.termina);
    setVigTipo(v.tipo === "hasta" ? "hasta" : "hoy");
    if (v.tipo === "hasta") setVigFecha(v.fecha);
  }, [modo, ofertaCatalogo]);

  /* «Otra versión» solo cambia franja y fondo: la marca base no se toca. */
  const marcaFinal = useMemo(() => aplicarDiseno(marca, variante), [marca, variante]);

  const vigencia: Vigencia =
    vigTipo === "hasta" ? { tipo: "hasta", fecha: vigFecha } : { tipo: vigTipo };

  const resultado = useMemo((): Compuesto => {
    if (modo === "dinamica") {
      const d = construirDinamica(aDatos(din), catalogo?.productos ?? []);
      return d.ok
        ? { ok: true, nombre: d.dinamica.titulo, dinamica: d.dinamica }
        : d;
    }
    if (modo === "oferta") {
      const o = construirOferta(producto, {
        precioOferta,
        vigencia: vigTipo === "hasta" ? { tipo: "hasta", fecha: vigFecha } : { tipo: vigTipo },
        tasa: catalogo?.tasa ?? null,
      });
      return o.ok
        ? { ok: true, nombre: o.oferta.producto.nombre, oferta: o.oferta }
        : o;
    }
    const d = construirDestacado(producto, {
      tasa: catalogo?.tasa ?? null,
      lineaSuperior: linea,
    });
    return d.ok
      ? { ok: true, nombre: d.destacado.producto.nombre, destacado: d.destacado }
      : d;
  }, [modo, producto, catalogo, linea, precioOferta, vigTipo, vigFecha, din]);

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

      if (resultado.dinamica) {
        renderizarDinamica(ctx, {
          dinamica: resultado.dinamica,
          marca: marcaFinal,
          brand,
          assets,
          imagen: imagenCanvas,
        });
      } else if (resultado.oferta) {
        renderizarOferta(ctx, {
          oferta: resultado.oferta,
          marca: marcaFinal,
          brand,
          assets,
          imagen: imagenCanvas,
          telefono: catalogo?.telefono ?? "",
          horario: catalogo?.horario ?? "",
        });
      } else if (resultado.destacado) {
        renderizarDestacado(ctx, {
          destacado: resultado.destacado,
          marca: marcaFinal,
          brand,
          assets,
          imagen: imagenCanvas,
          telefono: catalogo?.telefono ?? "",
        });
      }
    }

    void pintar().catch(() => {
      /* Sin logo, fuente o sticker el estado sigue saliendo con la reserva. */
    });
    return () => {
      cancelado = true;
    };
  }, [brand, marcaFinal, resultado, imagen, imagenLista, catalogo]);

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

  /** Aplica una propuesta ya validada por el servidor. Solo diseño. */
  function aplicarPropuesta(d: Diseno, stickerNombre: string | null) {
    setVariante({ franja: d.franja, variantePaleta: d.variantePaleta });
    if (modo === "destacado") {
      if (d.lineaSuperior) setLinea(d.lineaSuperior);
      if (d.productoDestacadoId) setProductoId(d.productoDestacadoId);
    }
    if (modo === "dinamica" && d.titular) {
      setDin((actual) => ({ ...actual, titulo: d.titular ?? actual.titulo }));
    }
    /* Nunca se pisa la foto del dueño con un sticker. */
    if (d.stickerId && imagen.origen !== "foto") {
      setImagen({
        origen: "sticker",
        foto: null,
        sticker: {
          id: d.stickerId,
          nombre: stickerNombre ?? "",
          url: `/api/estados/stickers/${encodeURIComponent(d.stickerId)}/imagen`,
        },
      });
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
          body: JSON.stringify({ placeId, kind: modo }),
        });
        if (res.ok) {
          const datos = (await res.json()) as {
            fuente: "ia" | "local";
            diseno: Diseno | null;
            stickerNombre?: string | null;
            tope?: boolean;
          };
          if (datos.fuente === "ia" && datos.diseno) {
            aplicarPropuesta(datos.diseno, datos.stickerNombre ?? null);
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
    const payload =
      modo === "dinamica"
        ? aDatos(din)
        : modo === "oferta"
          ? { productoId, precioOferta, vigencia }
          : { productoId, linea };
    const ok = await registrarEstadoFase2(placeId, {
      id: idPorClave(registro, JSON.stringify([payload, imagen.origen, sticker?.id ?? null])),
      kind: modo,
      imageSource: imagen.origen === "sticker" || imagen.origen === "foto" ? imagen.origen : "ninguno",
      stickerId: sticker?.id ?? null,
      payload: payload as Record<string, unknown>,
      frase: resultado.ok ? resultado.nombre : undefined,
    });
    if (ok && modo === "oferta" && publicar && !ofertaCatalogo) {
      await publicarEnCatalogo();
    }
    return ok;
  }

  /** «¿Publicarla también en tu catálogo?». Un fallo avisa y no frena el estado. */
  async function publicarEnCatalogo(): Promise<void> {
    const clave = JSON.stringify([productoId, precioOferta, vigencia]);
    if (publicadas.current.has(clave)) return;
    try {
      const res = await fetch("/api/estados/oferta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId, productoId, precioOferta, vigencia }),
      });
      if (res.ok) {
        publicadas.current.add(clave);
        toast.success("Oferta publicada también en tu catálogo.");
        return;
      }
      const datos = (await res.json().catch(() => null)) as { error?: string } | null;
      toast.error(datos?.error ?? "No se pudo publicar en el catálogo.");
    } catch {
      toast.error("No se pudo publicar en el catálogo. Revisa la conexión.");
    }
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
      const archivo = new File([blob], `${NOMBRE_ARCHIVO[modo]}.png`, {
        type: "image/png",
      });
      const nav = navigator as Navigator & {
        canShare?: (datos?: ShareData) => boolean;
      };
      if (nav.canShare?.({ files: [archivo] }) && nav.share) {
        await nav.share({ files: [archivo], title: resultado.nombre });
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
    a.download = `${NOMBRE_ARCHIVO[modo]}.png`;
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
              {modo === "oferta" ? "Oferta" : modo === "dinamica" ? "Dinámica" : "Producto destacado"}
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
        ) : modo !== "dinamica" && disponibles.length === 0 ? (
          <p className={cn("mt-5 p-5 text-[13px] leading-relaxed", CRISTAL)}>
            Hoy no tienes productos disponibles. Marca alguno en tu carta para
            poder {modo === "oferta" ? "ponerlo en oferta" : "destacarlo"}.
          </p>
        ) : (
          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section className="order-2 space-y-4 lg:order-1">
              <div className={cn("p-4", CRISTAL)}>
                {modo === "dinamica" && (
                  <FormularioDinamica
                    valor={din}
                    onChange={setDin}
                    productos={disponibles}
                  />
                )}
                {modo !== "dinamica" && (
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
                )}

                {modo === "oferta" ? (
                  <div className="mt-4 space-y-3">
                    <label className="block text-[12px] font-semibold">
                      Precio de oferta{producto ? ` (normal: ${producto.precio} ${producto.moneda})` : ""}
                      <input
                        value={precioOferta}
                        onChange={(e) => setPrecioOferta(e.target.value.slice(0, 12))}
                        inputMode="decimal"
                        placeholder="Solo la cifra"
                        className={cn(
                          "mt-1.5 h-11 w-full rounded-xl border border-estado-borde-control bg-estado-fondo px-3 text-[14px] font-medium text-estado-tinta",
                          FOCO,
                        )}
                      />
                    </label>
                    <label className="block text-[12px] font-semibold">
                      Vigencia
                      <select
                        value={vigTipo}
                        onChange={(e) => setVigTipo(e.target.value as TipoVigencia)}
                        className={cn(
                          "mt-1.5 h-11 w-full rounded-xl border border-estado-borde-control bg-estado-fondo px-3 text-[14px] font-medium text-estado-tinta",
                          FOCO,
                        )}
                      >
                        <option value="hoy">Solo hoy</option>
                        <option value="finde">Este fin de semana</option>
                        <option value="hasta">Hasta una fecha…</option>
                      </select>
                    </label>
                    {vigTipo === "hasta" && (
                      <label className="block text-[12px] font-semibold">
                        Último día
                        <input
                          type="date"
                          value={vigFecha}
                          min={hoyCuba()}
                          onChange={(e) => setVigFecha(e.target.value)}
                          className={cn(
                          "mt-1.5 h-11 w-full rounded-xl border border-estado-borde-control bg-estado-fondo px-3 text-[14px] font-medium text-estado-tinta",
                          FOCO,
                        )}
                        />
                      </label>
                    )}
                    {ofertaCatalogo ? (
                      <p className="text-[12px] leading-relaxed">
                        Este producto ya tiene una oferta en tu catálogo: se usa
                        su precio y su fecha ({textoVigencia(vigencia)}).
                      </p>
                    ) : (
                      <label className="flex min-h-11 items-center gap-2 text-[13px] font-semibold">
                        <input
                          type="checkbox"
                          checked={publicar}
                          onChange={(e) => setPublicar(e.target.checked)}
                          className="size-4"
                        />
                        Publicarla también en mi catálogo
                      </label>
                    )}
                  </div>
                ) : modo === "destacado" ? (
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
                ) : null}

                {!resultado.ok && (
                  <p role="alert" className="mt-3 text-[12.5px] leading-relaxed">
                    {resultado.error}
                  </p>
                )}
              </div>

              <SelectorImagen
                placeId={placeId}
                categoria={
                  (modo === "dinamica"
                    ? disponibles.find((p) => p.id === din.premioProductoId)
                    : producto
                  )?.categoria ?? null
                }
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
                  onClick={() => void otraVersion()}
                  disabled={pidiendoVersion || !resultado.ok}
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
                  aria-label={modo === "oferta" ? "Vista previa de la oferta" : modo === "dinamica" ? "Vista previa de la dinámica" : "Vista previa del producto destacado"}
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
                {modo === "oferta"
                  ? "El precio normal sale de tu carta; el de oferta tiene que ser menor. "
                  : modo === "dinamica"
                    ? "Escribe los textos a mano: es gratis. El premio del catálogo sale de tu carta. "
                    : "El título y el precio salen de tu carta. "} Si un producto está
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
