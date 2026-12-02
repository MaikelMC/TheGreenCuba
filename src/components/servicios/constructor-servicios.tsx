"use client";

import { useState, type KeyboardEvent, type MouseEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Plus } from "lucide-react";
import {
  GRUPOS_CONSTRUCTOR,
  anadirModulo,
  hrefContratar,
  hrefServicios,
  planQueConviene,
  precioSuelto,
  quitarModulo,
  textoUsd,
  type Sesion,
} from "@/lib/constructor-modulos";
import { trackServicios } from "@/lib/analytics";
import {
  PROPUESTA_MODULOS,
  textoCup,
  type Catalogo,
  type ClaveModulo,
} from "@/lib/plans";

interface Props {
  catalogo: Catalogo;
  /** La categoría de la URL, para que los enlaces la conserven. */
  tipo: string | null;
  /** La selección de `?modulos=`, ya validada en el servidor. */
  inicial: readonly ClaveModulo[];
  /** «Incluye:» de cada módulo, con el nombre que usa la categoría. */
  incluye: Readonly<Record<ClaveModulo, readonly string[]>>;
  /** La ficha «Cómo funciona» de cada módulo, si existe. */
  fichas: Readonly<Partial<Record<ClaveModulo, string>>>;
  sesion: Sesion;
  oferta2x1: boolean;
}

/**
 * «O arma el tuyo»: los módulos por objetivo, con «Añadir» y una barra fija
 * con el total.
 *
 * Cada botón es un enlace a la misma página con la selección cambiada, así que
 * funciona sin JavaScript (el servidor aplica dependencias y alternativas al
 * leer `?modulos=`). Con JavaScript, el cambio se hace aquí sin recargar, se
 * dice en voz alta qué más cambió y la URL se actualiza para compartirla.
 */
export function ConstructorServicios({
  catalogo,
  tipo,
  inicial,
  incluye,
  fichas,
  sesion,
  oferta2x1,
}: Props) {
  const [seleccion, setSeleccion] = useState<ClaveModulo[]>([...inicial]);
  const [avisos, setAvisos] = useState<string[]>([]);

  function siguiente(clave: ClaveModulo) {
    return seleccion.includes(clave)
      ? quitarModulo(seleccion, clave, catalogo)
      : anadirModulo(seleccion, clave, catalogo);
  }

  function alternar(clave: ClaveModulo) {
    const r = siguiente(clave);
    trackServicios(
      seleccion.includes(clave) ? "servicios_modulo_quitado" : "servicios_modulo_anadido",
      { modulo: clave, categoria: tipo ?? "cualquier-negocio" },
    );
    setSeleccion(r.seleccion);
    setAvisos(r.avisos);
    /* Sin navegar: la página no tiene nada que volver a pedir al servidor. */
    window.history.replaceState(null, "", hrefServicios(tipo, r.seleccion));
  }

  function alPulsar(e: MouseEvent<HTMLAnchorElement>, clave: ClaveModulo) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    alternar(clave);
  }

  /* `role="button"` en un enlace: el espacio también tiene que activarlo. */
  function alTeclear(e: KeyboardEvent<HTMLAnchorElement>, clave: ClaveModulo) {
    if (e.key !== " ") return;
    e.preventDefault();
    alternar(clave);
  }

  const total = precioSuelto(seleccion, catalogo);
  const plan = planQueConviene(seleccion, catalogo);

  return (
    <>
      <div className="mt-gap-md space-y-gap-lg">
        {GRUPOS_CONSTRUCTOR.map((grupo) => (
          <div key={grupo.titulo}>
            <h3 className="font-lv-display text-body font-bold text-ink">
              {grupo.titulo}
            </h3>
            <ul className="mt-gap-sm grid grid-cols-1 gap-gap-sm md:grid-cols-2 xl:grid-cols-3">
              {grupo.modulos.map((clave) => {
                const modulo = catalogo.modulos[clave];
                const propuesta = PROPUESTA_MODULOS[clave];
                const elegido = seleccion.includes(clave);
                const ficha = fichas[clave];
                const requiere = modulo.requiere;
                return (
                  <li
                    key={clave}
                    className={
                      elegido
                        ? "flex flex-col rounded-2xl border border-verde-400 bg-verde-50 p-gap-md"
                        : "flex flex-col rounded-2xl border border-ink/10 bg-white p-gap-md"
                    }
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h4 className="font-lv-display text-body font-bold leading-snug text-ink">
                        {modulo.nombre}
                      </h4>
                      <p className="shrink-0 text-right">
                        <span className="block font-lv-display text-body font-bold text-ink">
                          {textoUsd(modulo.usd)} USD
                          <span className="text-meta font-medium text-ink-soft/70">
                            /mes
                          </span>
                        </span>
                        <span className="block text-meta text-ink-soft/70">
                          ≈ {textoCup(modulo.usd, catalogo)}
                        </span>
                      </p>
                    </div>
                    <p className="mt-1 text-small text-ink-soft/80">
                      {propuesta.beneficio}
                    </p>

                    {incluye[clave].length > 0 && (
                      <>
                        <p className="mt-gap-sm text-meta font-semibold text-ink">
                          Incluye:
                        </p>
                        <ul className="mt-1 space-y-1">
                          {incluye[clave].map((linea) => (
                            <li
                              key={linea}
                              className="flex gap-2 text-small leading-snug text-ink-soft/80"
                            >
                              <Check
                                size={14}
                                strokeWidth={2.4}
                                className="mt-0.5 shrink-0 text-verde-600"
                                aria-hidden
                              />
                              {linea}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    {requiere.length > 0 && (
                      <p className="mt-gap-sm text-meta text-ink-soft/70">
                        Necesita {requiere.map((r) => catalogo.modulos[r].nombre).join(" y ")}.
                      </p>
                    )}

                    <div className="mt-auto flex flex-wrap items-center gap-2 pt-gap-sm">
                      <a
                        href={hrefServicios(tipo, siguiente(clave).seleccion)}
                        role="button"
                        aria-pressed={elegido}
                        onClick={(e) => alPulsar(e, clave)}
                        onKeyDown={(e) => alTeclear(e, clave)}
                        className={
                          elegido
                            ? "inline-flex min-h-11 items-center gap-1.5 rounded-full bg-verde-600 px-4 font-lv-display text-small font-semibold text-white transition duration-300 ease-outquint hover:bg-verde-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/60"
                            : "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/15 px-4 font-lv-display text-small font-semibold text-ink transition duration-300 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/60"
                        }
                      >
                        {elegido ? (
                          <>
                            <Check size={15} strokeWidth={2.4} aria-hidden />
                            Añadido
                          </>
                        ) : (
                          <>
                            <Plus size={15} strokeWidth={2.4} aria-hidden />
                            Añadir
                          </>
                        )}
                      </a>
                      {ficha && (
                        <Link
                          href={`/servicios/${ficha}${tipo ? `?tipo=${tipo}` : ""}`}
                          className="inline-flex min-h-11 items-center gap-1 px-2 text-small font-semibold text-ink-soft/80 transition-colors duration-300 hover:text-verde-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/60"
                        >
                          Cómo funciona
                          <ArrowUpRight size={13} strokeWidth={2.2} aria-hidden />
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {/* Lo que cambió además de lo pedido. Vacío no ocupa sitio. */}
      <div role="status" aria-live="polite" className="mt-gap-sm">
        {avisos.length > 0 && (
          <ul className="space-y-1 rounded-2xl border border-verde-300 bg-verde-50 p-gap-sm text-small text-verde-700">
            {avisos.map((aviso) => (
              <li key={aviso}>{aviso}</li>
            ))}
          </ul>
        )}
      </div>

      {seleccion.length > 0 && (
        <>
          {/* Hueco para que la barra fija no tape el final de la página. */}
          <div className="h-32" aria-hidden />
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/10 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
            <div className="mx-auto flex w-full max-w-container flex-wrap items-center justify-between gap-x-4 gap-y-2 px-gutter py-3 md:px-gutter-lg">
              <div className="min-w-0">
                <p
                  role="status"
                  aria-live="polite"
                  className="font-lv-display text-small font-semibold text-ink"
                >
                  {seleccion.length}{" "}
                  {seleccion.length === 1 ? "servicio" : "servicios"} ·{" "}
                  {textoUsd(total)} USD/mes · ≈ {textoCup(total, catalogo)}
                </p>
                <p className="text-meta text-ink-soft/75">
                  {oferta2x1 && "2×1 en el primer pago. "}
                  {plan &&
                    `Con ${catalogo.packs[plan.pack].nombre} (${textoUsd(plan.usd)} USD) tienes todo esto${plan.usd < total ? " por menos" : ""}.`}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {plan && (
                  <Link
                    href={hrefContratar(sesion, { plan: plan.pack })}
                    onClick={() =>
                      trackServicios("servicios_plan_estandar", {
                        plan: plan.pack,
                        desde: "barra",
                        usd: total,
                      })
                    }
                    className="inline-flex min-h-11 items-center rounded-full border border-ink/15 px-4 font-lv-display text-small font-semibold text-ink transition duration-300 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-700"
                  >
                    Ver {catalogo.packs[plan.pack].nombre}
                  </Link>
                )}
                <Link
                  href={hrefContratar(sesion, { modulos: seleccion })}
                  onClick={() =>
                    trackServicios("servicios_contratar", {
                      modulos: seleccion.join(","),
                      usd: total,
                      categoria: tipo ?? "cualquier-negocio",
                    })
                  }
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-verde-400 px-5 font-lv-display text-small font-semibold text-verde-950 transition duration-300 ease-outquint hover:bg-verde-300 active:scale-[0.98]"
                >
                  Contratar
                  <ArrowUpRight size={15} strokeWidth={2.2} aria-hidden />
                </Link>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
