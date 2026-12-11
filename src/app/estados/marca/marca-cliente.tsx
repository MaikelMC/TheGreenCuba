"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Palette,
} from "lucide-react";

import {
  CAMPOS_PALETA,
  CONTRASTE_TEXTO,
  FRANJAS_ESTADO,
  TIPOGRAFIAS_ESTADO,
  contraste,
  type CampoPaleta,
  type FranjaEstado,
  type MarcaEstado,
  type PaletaEstado,
  type TipografiaEstado,
} from "@/lib/estados/marca";
import { paletasDesdeLogo } from "@/lib/estados/paletas-cliente";
import { cn } from "@/lib/utils";

const CRISTAL =
  "border border-estado-borde bg-estado-superficie shadow-[var(--estado-sombra)] backdrop-blur-[18px]";
const SUPERFICIE =
  "rounded-2xl border border-estado-borde-control bg-estado-superficie-opaca";
const FOCO =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo";

const PASOS = ["Logo", "Colores", "Franja y contacto"] as const;

const ETIQUETA_COLOR: Record<CampoPaleta, string> = {
  fondo: "Fondo",
  superficie: "Tarjeta",
  acento: "Acento",
  precio: "Precio",
  secundario: "Secundario",
  texto: "Texto",
};

const ETIQUETA_FRANJA: Record<FranjaEstado, string> = {
  geometrico: "Geométrico",
  puntos: "Puntos",
  ondas: "Ondas",
  hojas: "Hojas",
  ninguna: "Ninguna",
};

const ETIQUETA_TIPOGRAFIA: Record<TipografiaEstado, string> = {
  fraunces: "Fraunces",
  inter: "Inter",
  serif: "Con remates",
};

/**
 * El paso guiado de la marca: logo → paleta → franja.
 *
 * La paleta se puede escribir a mano o partir de una de las tres propuestas
 * que salen del logo. Al guardar, el servidor vuelve a normalizar y corrige el
 * texto que no se lea; los avisos se enseñan aquí.
 */
export function MarcaCliente({
  placeId,
  nombre,
  logoUrl,
  tieneLogo,
  marcaInicial,
  guardada: guardadaInicial,
  categorias,
}: {
  placeId: string;
  nombre: string;
  logoUrl: string;
  tieneLogo: boolean;
  marcaInicial: MarcaEstado;
  guardada: boolean;
  categorias: string[];
}) {
  const [paso, setPaso] = useState(0);
  const [marca, setMarca] = useState<MarcaEstado>(marcaInicial);
  const [sugerencias, setSugerencias] = useState<PaletaEstado[]>([]);
  const [cargandoPaletas, setCargandoPaletas] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [guardada, setGuardada] = useState(guardadaInicial);
  const [avisos, setAvisos] = useState<string[]>([]);

  useEffect(() => {
    if (paso !== 1 || sugerencias.length > 0) return;
    let vivo = true;
    setCargandoPaletas(true);
    void paletasDesdeLogo(tieneLogo ? logoUrl : "").then((paletas) => {
      if (!vivo) return;
      setSugerencias(paletas);
      setCargandoPaletas(false);
    });
    return () => {
      vivo = false;
    };
  }, [paso, logoUrl, tieneLogo, sugerencias.length]);

  const ratios = useMemo(
    () => [
      {
        nombre: "Texto sobre la tarjeta",
        ratio: contraste(marca.superficie, marca.texto),
        minimo: CONTRASTE_TEXTO,
      },
      {
        nombre: "Texto sobre la pastilla",
        ratio: contraste(marca.acento, marca.texto),
        minimo: CONTRASTE_TEXTO,
      },
      {
        nombre: "Tarjeta sobre el fondo",
        ratio: contraste(marca.fondo, marca.superficie),
        minimo: 3,
      },
    ],
    [marca],
  );

  const todoSeLee = ratios.every((r) => r.ratio >= r.minimo);

  function cambiarColor(campo: CampoPaleta, valor: string) {
    setMarca((actual) => ({ ...actual, [campo]: valor.toUpperCase() }));
    setGuardada(false);
  }

  function aplicarPaleta(paleta: PaletaEstado) {
    setMarca((actual) => ({ ...actual, ...paleta }));
    setGuardada(false);
  }

  async function guardar() {
    if (guardando) return;
    setGuardando(true);
    try {
      const respuesta = await fetch("/api/business/estados/marca", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId, marca }),
      });
      const datos = (await respuesta.json().catch(() => null)) as {
        marca?: MarcaEstado;
        avisos?: string[];
        error?: string;
      } | null;

      if (!respuesta.ok || !datos?.marca) {
        toast.error(datos?.error ?? "No se pudo guardar la marca.");
        return;
      }
      setMarca(datos.marca);
      setAvisos(datos.avisos ?? []);
      setGuardada(true);
      toast.success("Marca guardada.");
    } catch {
      toast.error("No hubo respuesta del servidor. Inténtalo de nuevo.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="estados-flow relative min-h-dvh overflow-x-hidden bg-estado-fondo px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))] text-estado-tinta">
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <span className="estados-mancha-verde absolute -left-28 -top-32 size-[420px]" />
        <span className="estados-mancha-amarilla absolute -right-32 top-16 size-[400px]" />
      </div>

      <header className="relative mx-auto flex max-w-[420px] items-center gap-3">
        <Link
          href={`/estados?negocio=${encodeURIComponent(placeId)}`}
          aria-label="Volver a mis estados"
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-full text-estado-tinta transition-colors hover:bg-estado-superficie-opaca",
            FOCO,
            CRISTAL,
          )}
        >
          <ArrowLeft size={18} aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="font-lv-display text-[11px] font-bold uppercase tracking-[0.18em] text-estado-accion">
            Paso {paso + 1} de 3
          </p>
          <h1 className="text-balance font-lv-display text-[22px] font-extrabold leading-tight tracking-[-0.03em]">
            Tu marca
          </h1>
        </div>
        {guardada && (
          <span className="inline-flex items-center gap-1 rounded-full bg-estado-verde-suave px-2.5 py-1 text-[11px] font-bold text-estado-accion">
            <Check size={13} aria-hidden /> Guardada
          </span>
        )}
      </header>

      <main className="relative mx-auto mt-5 max-w-[420px]">
        <ol className="mb-4 flex gap-1.5" aria-label="Pasos de la marca">
          {PASOS.map((nombrePaso, i) => (
            <li
              key={nombrePaso}
              aria-current={i === paso ? "step" : undefined}
              className={cn(
                "flex-1 rounded-full px-2 py-1.5 text-center text-[11px] font-bold",
                i === paso
                  ? "bg-estado-accion text-white"
                  : i < paso
                    ? "bg-estado-verde-suave text-estado-accion"
                    : "bg-estado-superficie-opaca text-estado-tinta-suave",
              )}
            >
              {nombrePaso}
            </li>
          ))}
        </ol>

        {avisos.length > 0 && (
          <div
            role="status"
            className="mb-4 rounded-2xl border border-estado-borde-control bg-estado-verde-suave p-3 text-[12px] font-semibold leading-relaxed text-estado-accion"
          >
            {avisos.map((aviso) => (
              <p key={aviso}>{aviso}</p>
            ))}
          </div>
        )}

        {paso === 0 && (
          <section className={cn("p-5", SUPERFICIE)}>
            <div className="flex flex-col items-center text-center">
              {tieneLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt={`Logo de ${nombre}`}
                  width={128}
                  height={128}
                  style={{ borderColor: marca.fondo }}
                  className="size-32 rounded-[22px] border-4 object-cover shadow-lg"
                />
              ) : (
                <div
                  style={{ backgroundColor: marca.acento, color: marca.texto }}
                  className="grid size-32 place-items-center rounded-[22px] border-4 border-white/20 text-4xl font-black"
                >
                  {nombre.slice(0, 2).toUpperCase()}
                </div>
              )}
              <h2 className="mt-4 font-lv-display text-[19px] font-extrabold">
                {nombre}
              </h2>
              <p className="mt-2 max-w-[300px] text-[13px] leading-relaxed text-estado-tinta-suave">
                {tieneLogo
                  ? "Usamos el logo de tu ficha, recortado en cuadrado. Si lo cambias allí, el estado cambia también."
                  : "Todavía no tienes logo en la ficha. El estado usará tus iniciales; puedes subir el logo desde el panel del negocio."}
              </p>
            </div>
          </section>
        )}

        {paso === 1 && (
          <>
            <section className={cn("p-4", SUPERFICIE)}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-lv-display text-[15px] font-bold">
                  Propuestas desde tu logo
                </h2>
                {cargandoPaletas && (
                  <Loader2
                    size={16}
                    aria-hidden
                    className="motion-safe:animate-spin text-estado-accion"
                  />
                )}
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-estado-tinta-suave">
                Toca una para probarla. Puedes ajustar cada color después.
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {sugerencias.map((paleta, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => aplicarPaleta(paleta)}
                    aria-label={`Usar la paleta ${i + 1}`}
                    className={cn(
                      "min-h-11 rounded-xl border border-estado-borde-control p-1.5 transition-transform hover:-translate-y-0.5",
                      FOCO,
                    )}
                  >
                    <span className="flex overflow-hidden rounded-lg">
                      {CAMPOS_PALETA.map((campo) => (
                        <span
                          key={campo}
                          className="h-7 flex-1"
                          style={{ backgroundColor: paleta[campo] }}
                        />
                      ))}
                    </span>
                  </button>
                ))}
                {sugerencias.length === 0 && !cargandoPaletas && (
                  <p className="col-span-3 text-[12px] text-estado-tinta-suave">
                    No se pudo leer el logo. Escribe los colores a mano.
                  </p>
                )}
              </div>
            </section>

            <section className={cn("mt-4 p-4", SUPERFICIE)}>
              <h2 className="font-lv-display text-[15px] font-bold">Colores</h2>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {CAMPOS_PALETA.map((campo) => (
                  <label key={campo} className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.08em] text-estado-tinta-suave">
                      {ETIQUETA_COLOR[campo]}
                    </span>
                    <span className="flex min-h-11 items-center gap-2 rounded-xl border border-estado-borde-control bg-white/70 px-2">
                      <input
                        type="color"
                        value={marca[campo]}
                        onChange={(e) => cambiarColor(campo, e.target.value)}
                        aria-label={`Color de ${ETIQUETA_COLOR[campo]}`}
                        className="size-7 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <span className="font-mono text-[11px] font-bold uppercase">
                        {marca[campo]}
                      </span>
                    </span>
                  </label>
                ))}
              </div>

              <div className="mt-4 space-y-1.5 border-t border-estado-borde-control pt-3">
                {ratios.map((r) => {
                  const ok = r.ratio >= r.minimo;
                  return (
                    <p
                      key={r.nombre}
                      className={cn(
                        "flex items-center justify-between gap-2 text-[11.5px] font-semibold",
                        ok ? "text-estado-accion" : "text-red-700",
                      )}
                    >
                      <span>{r.nombre}</span>
                      <span>
                        {r.ratio.toFixed(1)}:1 {ok ? "✓" : "✕"}
                      </span>
                    </p>
                  );
                })}
                {!todoSeLee && (
                  <p className="pt-1 text-[11.5px] leading-relaxed text-red-700">
                    Algunos textos no llegan al contraste mínimo. Al guardar,
                    corregimos el color del texto y te avisamos.
                  </p>
                )}
              </div>
            </section>
          </>
        )}

        {paso === 2 && (
          <>
            <section className={cn("p-4", SUPERFICIE)}>
              <h2 className="font-lv-display text-[15px] font-bold">
                Franja de arriba
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-2">
                {FRANJAS_ESTADO.map((franja) => (
                  <button
                    key={franja}
                    type="button"
                    onClick={() => {
                      setMarca((actual) => ({ ...actual, franja }));
                      setGuardada(false);
                    }}
                    aria-pressed={marca.franja === franja}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-xl border p-1.5 pr-3 text-left transition-colors",
                      marca.franja === franja
                        ? "border-estado-accion bg-estado-verde-suave"
                        : "border-estado-borde-control bg-white/60 hover:border-estado-accion",
                      FOCO,
                    )}
                  >
                    <span className="w-28 overflow-hidden rounded-lg">
                      <FranjaMuestra franja={franja} marca={marca} alto={30} />
                    </span>
                    <span className="text-[13px] font-bold">
                      {ETIQUETA_FRANJA[franja]}
                    </span>
                    {marca.franja === franja && (
                      <Check
                        size={16}
                        aria-hidden
                        className="ml-auto text-estado-accion"
                      />
                    )}
                  </button>
                ))}
              </div>
            </section>

            <section className={cn("mt-4 p-4", SUPERFICIE)}>
              <h2 className="font-lv-display text-[15px] font-bold">
                Tipografía de títulos
              </h2>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {TIPOGRAFIAS_ESTADO.map((tipografia) => (
                  <button
                    key={tipografia}
                    type="button"
                    onClick={() => {
                      setMarca((actual) => ({ ...actual, tipografia }));
                      setGuardada(false);
                    }}
                    aria-pressed={marca.tipografia === tipografia}
                    className={cn(
                      "min-h-11 rounded-xl border px-2 text-[13px] font-bold transition-colors",
                      marca.tipografia === tipografia
                        ? "border-estado-accion bg-estado-verde-suave text-estado-accion"
                        : "border-estado-borde-control bg-white/60",
                      FOCO,
                    )}
                  >
                    {ETIQUETA_TIPOGRAFIA[tipografia]}
                  </button>
                ))}
              </div>
            </section>

            <section className={cn("mt-4 p-4", SUPERFICIE)}>
              <h2 className="font-lv-display text-[15px] font-bold">Contacto</h2>
              <label className="mt-3 block">
                <span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.08em] text-estado-tinta-suave">
                  WhatsApp
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  value={marca.whatsapp}
                  onChange={(e) => {
                    setMarca((actual) => ({ ...actual, whatsapp: e.target.value }));
                    setGuardada(false);
                  }}
                  placeholder="5900 4318"
                  maxLength={40}
                  className="min-h-11 w-full rounded-xl border border-estado-borde-control bg-white/80 px-3 text-[15px] font-semibold outline-none focus:border-estado-accion"
                />
              </label>
              <label className="mt-3 block">
                <span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.08em] text-estado-tinta-suave">
                  Horario del pie
                </span>
                <input
                  type="text"
                  value={marca.horario}
                  onChange={(e) => {
                    setMarca((actual) => ({ ...actual, horario: e.target.value }));
                    setGuardada(false);
                  }}
                  placeholder="4 pm a 10 pm"
                  maxLength={80}
                  className="min-h-11 w-full rounded-xl border border-estado-borde-control bg-white/80 px-3 text-[15px] font-semibold outline-none focus:border-estado-accion"
                />
              </label>
            </section>

            {categorias.length > 0 && (
              <section className={cn("mt-4 p-4", SUPERFICIE)}>
                <h2 className="font-lv-display text-[15px] font-bold">
                  Descripción de tus categorías
                </h2>
                <p className="mt-1 text-[12px] leading-relaxed text-estado-tinta-suave">
                  Sale al lado del nombre en el menú de hoy: «TACOS · RACIÓN DE 3».
                </p>
                <div className="mt-3 space-y-2">
                  {categorias.map((categoria) => (
                    <label key={categoria} className="flex items-center gap-2">
                      <span className="w-24 shrink-0 truncate text-[12px] font-bold">
                        {categoria}
                      </span>
                      <input
                        type="text"
                        value={marca.categorias[categoria] ?? ""}
                        onChange={(e) => {
                          const valor = e.target.value;
                          setMarca((actual) => ({
                            ...actual,
                            categorias: {
                              ...actual.categorias,
                              [categoria]: valor,
                            },
                          }));
                          setGuardada(false);
                        }}
                        placeholder="RACIÓN DE 3"
                        maxLength={60}
                        className="min-h-11 min-w-0 flex-1 rounded-xl border border-estado-borde-control bg-white/80 px-3 text-[13px] font-semibold outline-none focus:border-estado-accion"
                      />
                    </label>
                  ))}
                </div>
              </section>
            )}

            <section className={cn("mt-4 p-4", SUPERFICIE)}>
              <h2 className="flex items-center gap-2 font-lv-display text-[15px] font-bold">
                <Palette size={16} aria-hidden className="text-estado-accion" />
                Así se ve
              </h2>
              <div className="mt-3">
                <VistaMarca marca={marca} />
              </div>
            </section>
          </>
        )}

        <div className="mt-5 flex items-center gap-2">
          {paso > 0 && (
            <button
              type="button"
              onClick={() => setPaso((p) => p - 1)}
              className={cn(
                "inline-flex min-h-11 items-center gap-1 rounded-full px-4 font-lv-display text-[13px] font-bold text-estado-tinta transition-colors hover:bg-estado-superficie-opaca",
                FOCO,
              )}
            >
              <ArrowLeft size={16} aria-hidden /> Atrás
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (paso < 2) {
                setPaso((p) => p + 1);
                return;
              }
              void guardar();
            }}
            disabled={guardando}
            aria-busy={guardando}
            className={cn(
              "ml-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-estado-accion px-5 font-lv-display text-[14px] font-bold text-white transition-transform hover:-translate-y-0.5 disabled:opacity-60",
              FOCO,
            )}
          >
            {guardando && <Loader2 size={16} aria-hidden className="animate-spin" />}
            {paso < 2 ? "Continuar" : guardada ? "Guardar cambios" : "Guardar marca"}
            {paso < 2 && <ArrowRight size={16} aria-hidden />}
          </button>
        </div>
      </main>
    </div>
  );
}

/** La franja del encabezado, simplificada para la muestra de 30 px. */
export function FranjaMuestra({
  franja,
  marca,
  alto = 40,
}: {
  franja: FranjaEstado;
  marca: PaletaEstado;
  alto?: number;
}) {
  const id = useId().replace(/:/g, "");
  if (franja === "ninguna") {
    return <span className="block" style={{ height: alto, background: marca.fondo }} />;
  }
  if (franja === "puntos") {
    return (
      <span
        className="block"
        style={{
          height: alto,
          backgroundColor: marca.secundario,
          backgroundImage: `radial-gradient(${marca.acento} 1.5px, transparent 1.6px)`,
          backgroundSize: "8px 8px",
        }}
      />
    );
  }
  if (franja === "ondas") {
    return (
      <svg
        width="100%"
        height={alto}
        aria-hidden
        preserveAspectRatio="none"
        viewBox={`0 0 100 ${alto}`}
      >
        <defs>
          <pattern id={`ondas-${id}`} width="20" height={alto} patternUnits="userSpaceOnUse">
            <rect width="20" height={alto} fill={marca.secundario} />
            <path
              d={`M0 ${alto * 0.65} Q5 ${alto * 0.25} 10 ${alto * 0.65} T20 ${alto * 0.65}`}
              fill="none"
              stroke={marca.acento}
              strokeWidth="3"
            />
            <path
              d={`M0 ${alto * 0.95} Q5 ${alto * 0.55} 10 ${alto * 0.95} T20 ${alto * 0.95}`}
              fill="none"
              stroke={marca.precio}
              strokeWidth="2"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#ondas-${id})`} />
      </svg>
    );
  }
  if (franja === "hojas") {
    return (
      <svg width="100%" height={alto} aria-hidden viewBox={`0 0 100 ${alto}`}>
        <defs>
          <pattern id={`hojas-${id}`} width="24" height={alto} patternUnits="userSpaceOnUse">
            <rect width="24" height={alto} fill={marca.secundario} />
            <path
              d={`M4 ${alto - 4} Q4 ${alto / 2} 12 ${alto / 4} Q20 ${alto / 2} 20 ${alto - 4}`}
              fill="none"
              stroke={marca.superficie}
              strokeWidth="2"
            />
            <path d={`M12 ${alto / 4} V${alto - 4}`} stroke={marca.superficie} strokeWidth="1.5" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#hojas-${id})`} />
      </svg>
    );
  }
  /* Geométrico: dos grecas alternas, como la tesela de la referencia. */
  return (
    <svg width="100%" height={alto} aria-hidden viewBox={`0 0 100 ${alto}`}>
      <defs>
        <pattern id={`geo-${id}`} width="28" height={alto} patternUnits="userSpaceOnUse">
          <rect width="28" height={alto} fill={marca.secundario} />
          <path
            d={`M2 ${alto - 3}V3h10v10H6V7h4v4H8`}
            fill="none"
            stroke={marca.precio}
            strokeWidth="3"
          />
          <path
            d={`M16 ${alto - 3}V3h10v10h-6V7h4v4h-2`}
            fill="none"
            stroke={marca.acento}
            strokeWidth="3"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#geo-${id})`} />
    </svg>
  );
}

/** Una tarjeta de muestra con la paleta: banda, fila de precio y pastilla. */
export function VistaMarca({ marca }: { marca: MarcaEstado }) {
  return (
    <div
      className="overflow-hidden rounded-xl p-3"
      style={{ background: marca.fondo }}
    >
      <FranjaMuestra franja={marca.franja} marca={marca} alto={34} />
      <div
        className="mt-2 rounded-xl p-3"
        style={{ background: marca.superficie, color: marca.texto }}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[13px] font-bold">Tacos de cerdo</span>
          <span
            className="text-[15px] font-black"
            style={{ color: marca.precio }}
          >
            2 100
          </span>
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span
            className="inline-flex items-baseline gap-1 rounded-full px-3 py-1 text-[13px] font-black"
            style={{ background: marca.acento, color: marca.texto }}
          >
            3 800
            <span className="text-[9px] font-black">CUP</span>
          </span>
          <span
            className="text-[10px] font-bold opacity-70"
            style={{ color: marca.texto }}
          >
            4.00 USD
          </span>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between">
        <span
          className="text-[10px] font-bold"
          style={{ color: marca.superficie }}
        >
          Pide por WhatsApp · {marca.horario || "hoy"}
        </span>
        <span
          className="text-[11px] font-black"
          style={{ color: marca.acento }}
        >
          {marca.whatsapp || "5900 4318"}
        </span>
      </div>
    </div>
  );
}
