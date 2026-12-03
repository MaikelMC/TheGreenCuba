"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";

import { piezasDeFuncion } from "@/lib/catalogo-reglas";
import type { Funcion } from "@/lib/plans";

import { alertasDe, Avisos, Chapita, INPUT, LABEL, type EditorApi } from "./ui";
import { cn } from "@/lib/utils";

/**
 * Las funciones: su nombre, la línea de resultado, si ya existen y el tope que
 * llevan. Es la única pestaña donde se ve en qué piezas está cada una, que es
 * justo lo que hace falta antes de renombrarla o pasarla a «Próximamente».
 */
export function SeccionFunciones({ api }: { api: EditorApi }) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<
    "todas" | "disponibles" | "proximamente" | "avisos"
  >("todas");
  const claves = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return (Object.keys(api.borrador.funciones) as Funcion[]).filter((f) => {
      const x = api.borrador.funciones[f];
      if (filtro === "disponibles" && !x.disponible) return false;
      if (filtro === "proximamente" && x.disponible) return false;
      if (
        filtro === "avisos" &&
        alertasDe(api.alertas, "funcion", f).length === 0
      )
        return false;
      return (
        !q ||
        x.texto.toLowerCase().includes(q) ||
        (x.beneficio ?? "").toLowerCase().includes(q)
      );
    });
  }, [api.alertas, api.borrador.funciones, busca, filtro]);

  const cambio = (
    f: Funcion,
    parche: Partial<(typeof api.borrador.funciones)[Funcion]>,
  ) =>
    api.set((d) => ({
      ...d,
      funciones: { ...d.funciones, [f]: { ...d.funciones[f], ...parche } },
    }));

  return (
    <div className="flex flex-col gap-gap-md">
      <div className="flex flex-col gap-gap-sm sm:flex-row sm:items-end">
        <label className="relative block flex-1">
          <span className="sr-only">Buscar función</span>
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft/60"
          />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nombre o resultado…"
            className={cn(INPUT, "cursor-text pl-9")}
          />
        </label>
        <label className="flex flex-col gap-gap-xs">
          <span className={LABEL}>Ver</span>
          <select
            value={filtro}
            onChange={(e) => setFiltro(e.target.value as typeof filtro)}
            className={cn(INPUT, "cursor-pointer")}
          >
            <option value="todas">Todas</option>
            <option value="disponibles">Disponibles</option>
            <option value="proximamente">Próximamente</option>
            <option value="avisos">Con avisos</option>
          </select>
        </label>
      </div>

      <p className="text-meta text-ink-soft/75">
        {claves.length} función{claves.length === 1 ? "" : "es"}. Una función en
        «Próximamente» se anuncia sin coste extra y no puede venderse suelta.
      </p>

      <div className="flex flex-col gap-gap-sm">
        {claves.map((f) => {
          const x = api.borrador.funciones[f];
          const piezas = piezasDeFuncion(f, api.borrador);
          const idLimite = `fLimite-${f}`;
          return (
            <div
              key={f}
              id={`pieza-funcion-${f}`}
              className="flex flex-col gap-gap-sm rounded-2xl border border-ink/5 bg-white p-gap-md"
            >
              <div className="grid grid-cols-1 gap-gap-sm sm:grid-cols-2">
                <div className="flex flex-col gap-gap-xs">
                  <label htmlFor={`fTexto-${f}`} className={LABEL}>
                    Nombre
                  </label>
                  <input
                    id={`fTexto-${f}`}
                    value={x.texto}
                    onChange={(e) => cambio(f, { texto: e.target.value })}
                    className={cn(INPUT, "cursor-text")}
                  />
                </div>
                <div className="flex flex-col gap-gap-xs">
                  <label htmlFor={`fBeneficio-${f}`} className={LABEL}>
                    Línea de resultado (opcional)
                  </label>
                  <input
                    id={`fBeneficio-${f}`}
                    value={x.beneficio ?? ""}
                    placeholder="«Tus clientes vuelven solos»"
                    onChange={(e) => cambio(f, { beneficio: e.target.value })}
                    className={cn(INPUT, "cursor-text")}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-end gap-gap-md">
                <label className="flex min-h-11 cursor-pointer items-center gap-gap-xs text-small text-ink">
                  <input
                    type="checkbox"
                    checked={x.disponible}
                    onChange={(e) =>
                      cambio(f, { disponible: e.target.checked })
                    }
                    className="size-4 accent-verde-500"
                  />
                  Disponible
                </label>

                <div className="flex flex-col gap-gap-xs">
                  <label htmlFor={idLimite} className={LABEL}>
                    Tope (vacío = sin tope)
                  </label>
                  <input
                    id={idLimite}
                    type="number"
                    min={0}
                    step={1}
                    value={api.numero(idLimite, x.limite ?? 0)}
                    onChange={(e) =>
                      api.escribirNumero(idLimite, e.target.value, (n) =>
                        cambio(f, { limite: n > 0 ? n : undefined }),
                      )
                    }
                    className={cn(INPUT, "w-32 cursor-text tabular-nums")}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-gap-xs">
                  <span className={LABEL}>En</span>
                  {piezas.map((p) => (
                    <Chapita key={`${p.tipo}-${p.clave}`}>{p.nombre}</Chapita>
                  ))}
                  {piezas.length === 0 && (
                    <span className="text-meta text-ink-soft/60">
                      ninguna pieza
                    </span>
                  )}
                </div>
              </div>

              <Avisos alertas={alertasDe(api.alertas, "funcion", f)} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
