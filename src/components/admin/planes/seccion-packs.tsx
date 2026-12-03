"use client";

import { ahorroDe } from "@/lib/catalogo-reglas";
import { SLUGS_PACK_CATEGORIA, type ClaveModulo } from "@/lib/plans";

import {
  alertasDe,
  Avisos,
  CampoPrecio,
  CampoTexto,
  Chapita,
  Tarjeta,
  VistaPrevia,
  type EditorApi,
} from "./ui";

/**
 * Los packs por categoría.
 *
 * No se contratan: el dueño los pide como propuesta y se le cobra ese precio.
 * Por eso no llevan descuento inventado — su precio sí se puede bajar para que
 * la propuesta cierre.
 */
export function SeccionPacks({ api }: { api: EditorApi }) {
  const slugs = SLUGS_PACK_CATEGORIA.filter(
    (s) => api.borrador.packsCategoria[s],
  );

  return (
    <div className="flex flex-col gap-gap-md">
      <p className="text-small text-ink-soft/75">
        El precio que se propone a cada tipo de negocio por un conjunto de
        módulos. El negocio lo pide; no hay botón de compra.
      </p>

      {slugs.map((slug) => {
        const pack = api.borrador.packsCategoria[slug];
        if (!pack) return null;
        const sueltos = pack.modulos.reduce(
          (t, m) => t + api.borrador.modulos[m].usd,
          0,
        );
        const a = ahorroDe(pack.usd, sueltos);
        const alertas = alertasDe(api.alertas, "pack_categoria", slug);
        const claves = Object.keys(api.borrador.modulos) as ClaveModulo[];

        return (
          <Tarjeta key={slug} id={`pieza-pack_categoria-${slug}`}>
            <div className="flex flex-wrap items-start justify-between gap-gap-sm">
              <div>
                <h3 className="font-lv-display text-body font-bold text-ink">
                  {pack.nombre}
                </h3>
                <p className="text-meta text-ink-soft/75">{slug}</p>
              </div>
              <Chapita tono={a.estado === "ahorra" ? "ok" : "aviso"}>
                {a.estado === "ahorra"
                  ? `${a.pct} % bajo suelto`
                  : a.estado === "igual"
                    ? "Igual que suelto"
                    : "Más caro que suelto"}
              </Chapita>
            </div>

            <div className="grid grid-cols-1 gap-gap-sm sm:grid-cols-2">
              <CampoTexto
                id={`pcNombre-${slug}`}
                etiqueta="Nombre"
                valor={pack.nombre}
                onCambio={(nombre) =>
                  api.set((d) => ({
                    ...d,
                    packsCategoria: {
                      ...d.packsCategoria,
                      [slug]: { ...d.packsCategoria[slug]!, nombre },
                    },
                  }))
                }
              />
              <CampoTexto
                id={`pcLema-${slug}`}
                etiqueta="Lema"
                valor={pack.lema}
                onCambio={(lema) =>
                  api.set((d) => ({
                    ...d,
                    packsCategoria: {
                      ...d.packsCategoria,
                      [slug]: { ...d.packsCategoria[slug]!, lema },
                    },
                  }))
                }
              />
            </div>

            <CampoPrecio
              id={`pc-${slug}`}
              etiqueta="Precio propuesto (USD / mes)"
              api={api}
              usd={pack.usd}
              onCambio={(usd) =>
                api.set((d) => ({
                  ...d,
                  packsCategoria: {
                    ...d.packsCategoria,
                    [slug]: { ...d.packsCategoria[slug]!, usd },
                  },
                }))
              }
            />
            <p className="text-meta text-ink-soft/75">
              Sus módulos sueltos cuestan {sueltos} USD al mes.
            </p>

            <Avisos alertas={alertas} />

            <VistaPrevia
              nombre={pack.nombre}
              lema={pack.lema}
              usd={pack.usd}
              cat={api.borrador}
              incluye={pack.modulos.map((m) => api.borrador.modulos[m].nombre)}
            />

            <fieldset className="flex flex-col gap-gap-xs">
              <legend className="font-lv-display text-meta font-semibold text-ink-soft/75">
                Módulos que incluye
              </legend>
              <div className="grid grid-cols-1 gap-gap-xs sm:grid-cols-2">
                {claves.map((m) => (
                  <label
                    key={m}
                    className="flex min-h-11 cursor-pointer items-center gap-gap-xs text-small text-ink"
                  >
                    <input
                      type="checkbox"
                      checked={pack.modulos.includes(m)}
                      onChange={(e) =>
                        api.set((d) => ({
                          ...d,
                          packsCategoria: {
                            ...d.packsCategoria,
                            [slug]: {
                              ...d.packsCategoria[slug]!,
                              modulos: e.target.checked
                                ? [...d.packsCategoria[slug]!.modulos, m]
                                : d.packsCategoria[slug]!.modulos.filter(
                                    (x) => x !== m,
                                  ),
                            },
                          },
                        }))
                      }
                      className="size-4 shrink-0 accent-verde-500"
                    />
                    {api.borrador.modulos[m].nombre}
                    <span className="ml-auto text-meta tabular-nums text-ink-soft/60">
                      {api.borrador.modulos[m].usd} USD
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </Tarjeta>
        );
      })}
    </div>
  );
}
