"use client";

import type { ReactNode } from "react";

import { DESVIACION_TASA_PCT } from "@/lib/catalogo-reglas";
import { PACKS_ORDER, type ClaveModulo, type Pack } from "@/lib/plans";

import {
  alertasDe,
  Avisos,
  CampoPrecio,
  Chapita,
  INPUT,
  LABEL,
  Tarjeta,
  type EditorApi,
} from "./ui";
import { cn } from "@/lib/utils";

/**
 * La tasa con la que se pinta el CUP y las dos ofertas.
 *
 * El respaldo solo entra cuando la fuente no responde, así que verlo junto a la
 * tasa viva —y saber cuánto se desvía— es lo que evita publicar precios en
 * pesos con un número de hace meses.
 */

function Fechas({
  prefijo,
  vigencia,
  onCambio,
}: {
  prefijo: string;
  vigencia: { desde: string | null; hasta: string | null };
  onCambio: (v: { desde: string | null; hasta: string | null }) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-gap-sm sm:grid-cols-2">
      <div className="flex flex-col gap-gap-xs">
        <label htmlFor={`${prefijo}-desde`} className={LABEL}>
          Desde (vacío = ya)
        </label>
        <input
          id={`${prefijo}-desde`}
          type="date"
          value={vigencia.desde ?? ""}
          onChange={(e) =>
            onCambio({ ...vigencia, desde: e.target.value || null })
          }
          className={cn(INPUT, "cursor-text")}
        />
      </div>
      <div className="flex flex-col gap-gap-xs">
        <label htmlFor={`${prefijo}-hasta`} className={LABEL}>
          Hasta (vacío = sin fin)
        </label>
        <input
          id={`${prefijo}-hasta`}
          type="date"
          value={vigencia.hasta ?? ""}
          onChange={(e) =>
            onCambio({ ...vigencia, hasta: e.target.value || null })
          }
          className={cn(INPUT, "cursor-text")}
        />
      </div>
    </div>
  );
}

function Casilla({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-gap-xs text-small text-ink">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 shrink-0 accent-verde-500"
      />
      {children}
    </label>
  );
}

export function SeccionOfertas({ api }: { api: EditorApi }) {
  const d = api.borrador;
  const dos = d.ofertas.dosPorUno;
  const prueba = d.ofertas.pruebaGratis;
  const modulos = Object.keys(d.modulos) as ClaveModulo[];
  const slugs = Object.keys(d.packsCategoria);

  const cambioDos = (parche: Partial<typeof dos>) =>
    api.set((x) => ({
      ...x,
      ofertas: {
        ...x.ofertas,
        dosPorUno: { ...x.ofertas.dosPorUno, ...parche },
      },
    }));
  const cambioPrueba = (parche: Partial<typeof prueba>) =>
    api.set((x) => ({
      ...x,
      ofertas: {
        ...x.ofertas,
        pruebaGratis: { ...x.ofertas.pruebaGratis, ...parche },
      },
    }));

  const desvio =
    d.tasaRespaldo > 0 && d.tasaCup > 0
      ? Math.abs(d.tasaCup - d.tasaRespaldo) / d.tasaCup
      : 0;

  return (
    <div className="flex flex-col gap-gap-md">
      <Tarjeta id="pieza-tasa-respaldo">
        <div className="flex flex-wrap items-start justify-between gap-gap-sm">
          <div>
            <h3 className="font-lv-display text-body font-bold text-ink">
              Tasa y CUP
            </h3>
            <p className="text-meta text-ink-soft/75">
              Los precios se guardan en USD y se muestran en pesos con la tasa
              viva. El respaldo entra cuando la fuente no responde.
            </p>
          </div>
          <Chapita tono={desvio > DESVIACION_TASA_PCT / 100 ? "aviso" : "ok"}>
            {d.tasaCupFuente === "cambiocup" ? "Tasa viva" : "Tasa de respaldo"}
          </Chapita>
        </div>

        <div className="grid grid-cols-1 gap-gap-sm sm:grid-cols-3">
          <div className="rounded-xl bg-sand/50 p-gap-sm">
            <p className={LABEL}>En uso ahora</p>
            <p className="font-lv-display text-body font-bold tabular-nums text-ink">
              {d.tasaCup.toLocaleString("es-CU")} CUP
            </p>
            <p className="text-meta text-ink-soft/75">
              {d.tasaCupFuente === "cambiocup"
                ? "de la fuente"
                : "respaldo guardado"}
              {d.tasaCupActualizadaEn
                ? ` · ${new Date(d.tasaCupActualizadaEn).toLocaleDateString(
                    "es-CU",
                    {
                      day: "2-digit",
                      month: "short",
                    },
                  )}`
                : ""}
            </p>
          </div>
          <div className="rounded-xl bg-sand/50 p-gap-sm">
            <p className={LABEL}>Desviación del respaldo</p>
            <p className="font-lv-display text-body font-bold tabular-nums text-ink">
              {(desvio * 100).toFixed(1)} %
            </p>
            <p className="text-meta text-ink-soft/75">
              avisa por encima del {DESVIACION_TASA_PCT} %
            </p>
          </div>
          <CampoPrecio
            id="tasaRespaldo"
            etiqueta="Respaldo (CUP por USD)"
            api={api}
            usd={d.tasaRespaldo}
            nota="Lo que se pinta si la fuente no responde"
            onCambio={(tasaRespaldo) =>
              api.set((x) => ({
                ...x,
                tasaRespaldo,
                tasaRespaldoActualizadaEn: new Date().toISOString(),
              }))
            }
          />
        </div>

        <div className="flex flex-wrap items-center gap-gap-sm">
          <button
            type="button"
            onClick={() => {
              api.set((x) => ({
                ...x,
                tasaRespaldo: x.tasaCup,
                tasaRespaldoActualizadaEn: new Date().toISOString(),
              }));
              api.limpiarNumero("tasaRespaldo");
            }}
            className="min-h-11 cursor-pointer rounded-xl border border-ink/10 px-4 text-small font-semibold text-ink transition-colors hover:bg-sand"
          >
            Usar la tasa de hoy como respaldo
          </button>
          <p className="text-meta text-ink-soft/75">
            Los CUP se redondean al peso entero.
          </p>
        </div>

        <Avisos alertas={alertasDe(api.alertas, "tasa", "respaldo")} />
      </Tarjeta>

      <Tarjeta id="pieza-oferta-dosPorUno">
        <div className="flex flex-wrap items-start justify-between gap-gap-sm">
          <div>
            <h3 className="font-lv-display text-body font-bold text-ink">
              2×1 en el primer pago
            </h3>
            <p className="text-meta text-ink-soft/75">
              Pagas un mes y el negocio usa dos, solo en su primer pago.
            </p>
          </div>
          <Casilla
            checked={dos.activa}
            onChange={(activa) => cambioDos({ activa })}
          >
            Activa
          </Casilla>
        </div>

        <Fechas
          prefijo="dosPorUno"
          vigencia={dos}
          onCambio={(v) => cambioDos(v)}
        />

        <fieldset className="flex flex-col gap-gap-xs">
          <legend className={LABEL}>A qué se aplica</legend>
          <div className="grid grid-cols-1 gap-gap-xs sm:grid-cols-3">
            {PACKS_ORDER.map((p: Pack) => (
              <Casilla
                key={p}
                checked={dos.aplicaA.planes.includes(p)}
                onChange={(v) =>
                  cambioDos({
                    aplicaA: {
                      ...dos.aplicaA,
                      planes: v
                        ? [...dos.aplicaA.planes, p]
                        : dos.aplicaA.planes.filter((x) => x !== p),
                    },
                  })
                }
              >
                {d.packs[p].nombre}
              </Casilla>
            ))}
            {modulos.map((m) => (
              <Casilla
                key={m}
                checked={dos.aplicaA.modulos.includes(m)}
                onChange={(v) =>
                  cambioDos({
                    aplicaA: {
                      ...dos.aplicaA,
                      modulos: v
                        ? [...dos.aplicaA.modulos, m]
                        : dos.aplicaA.modulos.filter((x) => x !== m),
                    },
                  })
                }
              >
                {d.modulos[m].nombre}
              </Casilla>
            ))}
            {slugs.map((s) => (
              <Casilla
                key={s}
                checked={dos.aplicaA.packsCategoria.includes(s)}
                onChange={(v) =>
                  cambioDos({
                    aplicaA: {
                      ...dos.aplicaA,
                      packsCategoria: v
                        ? [...dos.aplicaA.packsCategoria, s]
                        : dos.aplicaA.packsCategoria.filter((x) => x !== s),
                    },
                  })
                }
              >
                {d.packsCategoria[s]?.nombre ?? s}
              </Casilla>
            ))}
          </div>
        </fieldset>

        <Avisos alertas={alertasDe(api.alertas, "oferta", "dosPorUno")} />
      </Tarjeta>

      <Tarjeta id="pieza-oferta-pruebaGratis">
        <div className="flex flex-wrap items-start justify-between gap-gap-sm">
          <div>
            <h3 className="font-lv-display text-body font-bold text-ink">
              Prueba gratuita de Pro
            </h3>
            <p className="text-meta text-ink-soft/75">
              Los días de Pro que recibe un negocio nuevo al darse de alta.
            </p>
          </div>
          <Casilla
            checked={prueba.activa}
            onChange={(activa) => cambioPrueba({ activa })}
          >
            Activa
          </Casilla>
        </div>

        <div className="flex flex-col gap-gap-xs">
          <label htmlFor="pruebaDias" className={LABEL}>
            Días de prueba
          </label>
          <input
            id="pruebaDias"
            type="number"
            min={0}
            step={1}
            value={api.numero("pruebaDias", prueba.dias)}
            aria-invalid={api.malo("pruebaDias")}
            onChange={(e) =>
              api.escribirNumero("pruebaDias", e.target.value, (n) =>
                cambioPrueba({ dias: n }),
              )
            }
            className={cn(INPUT, "cursor-text tabular-nums sm:max-w-[200px]")}
          />
          {api.errorDe("pruebaDias")}
        </div>

        <Fechas
          prefijo="prueba"
          vigencia={prueba}
          onCambio={(v) => cambioPrueba(v)}
        />

        <Avisos alertas={alertasDe(api.alertas, "oferta", "pruebaGratis")} />
      </Tarjeta>
    </div>
  );
}
