"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle, Check, Loader2, X } from "lucide-react";

import type { ImpactoPieza } from "@/lib/catalogo-cambios";
import type { AlertaCatalogo } from "@/lib/catalogo-reglas";
import { textoUsd } from "@/lib/constructor-modulos";
import { cn } from "@/lib/utils";

/**
 * «Revisar y guardar»: qué va a cambiar, a quién alcanza y qué avisos quedan.
 *
 * Existe porque el catálogo es de todos los negocios: un precio cambiado se ve
 * en la próxima renovación de cada uno, y guardar sin ver eso era escribir a
 * ciegas. El impacto se calcula sobre el borrador y el uso de hoy; los cobros
 * ya hechos no entran en ninguna cuenta.
 */

export function DialogoRevisar({
  abierto,
  cambios,
  impacto,
  alertas,
  guardando,
  error,
  onCerrar,
  onGuardar,
}: {
  abierto: boolean;
  cambios: string[];
  impacto: ImpactoPieza[];
  alertas: AlertaCatalogo[];
  guardando: boolean;
  error: string | null;
  onCerrar: () => void;
  onGuardar: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const alEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !guardando) onCerrar();
    };
    document.addEventListener("keydown", alEsc);
    return () => {
      document.removeEventListener("keydown", alEsc);
      previo?.focus();
    };
  }, [abierto, guardando, onCerrar]);

  if (!abierto) return null;

  const deltaTotal = impacto.reduce((t, p) => t + p.deltaMesUsd, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-sm sm:items-center sm:p-gap-md">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="revisar-titulo"
        tabIndex={-1}
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white outline-none sm:rounded-3xl"
      >
        <header className="flex items-start justify-between gap-gap-sm border-b border-ink/5 p-gap-md">
          <div>
            <h2
              id="revisar-titulo"
              className="font-lv-display text-title text-ink"
            >
              Revisar y guardar
            </h2>
            <p className="text-meta text-ink-soft/75">
              Se aplica al guardar. Ningún cobro ya hecho cambia: el precio
              nuevo entra en la próxima renovación.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando}
            aria-label="Cerrar"
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-sand disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </header>

        <div className="flex flex-col gap-gap-md overflow-y-auto p-gap-md">
          <section className="flex flex-col gap-gap-xs">
            <h3 className="font-lv-display text-small font-bold text-ink">
              {cambios.length} cambio{cambios.length === 1 ? "" : "s"}
            </h3>
            <ul className="flex flex-col gap-1 rounded-xl bg-sand/50 p-gap-sm text-meta text-ink">
              {cambios.map((c) => (
                <li key={c} className="flex items-start gap-2">
                  <Check size={13} className="mt-0.5 shrink-0 text-verde-600" />
                  {c}
                </li>
              ))}
            </ul>
          </section>

          {impacto.length > 0 && (
            <section className="flex flex-col gap-gap-xs">
              <h3 className="font-lv-display text-small font-bold text-ink">
                A quién alcanza
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-meta">
                  <thead>
                    <tr className="text-left text-ink-soft/75">
                      <th className="py-1 pr-2 font-semibold">Pieza</th>
                      <th className="py-1 pr-2 font-semibold">Precio</th>
                      <th className="py-1 pr-2 font-semibold">Negocios</th>
                      <th className="py-1 font-semibold">Al mes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {impacto.map((p) => (
                      <tr
                        key={`${p.tipo}-${p.clave}`}
                        className="border-t border-ink/5"
                      >
                        <td className="py-2 pr-2">{p.nombre}</td>
                        <td className="py-2 pr-2 tabular-nums">
                          {textoUsd(p.antesUsd)} → {textoUsd(p.despuesUsd)} USD
                        </td>
                        <td className="py-2 pr-2 tabular-nums">{p.negocios}</td>
                        <td
                          className={cn(
                            "py-2 tabular-nums font-semibold",
                            p.deltaMesUsd > 0
                              ? "text-verde-800"
                              : "text-destructive-ink",
                          )}
                        >
                          {p.deltaMesUsd > 0 ? "+" : ""}
                          {textoUsd(p.deltaMesUsd)} USD
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-meta text-ink-soft/75">
                Total al mes cuando renueven: {deltaTotal > 0 ? "+" : ""}
                {textoUsd(deltaTotal)} USD.
              </p>
            </section>
          )}

          {alertas.length > 0 && (
            <section className="flex flex-col gap-gap-xs">
              <h3 className="flex items-center gap-1.5 font-lv-display text-small font-bold text-ink">
                <AlertTriangle size={15} className="text-amber-600" />
                {alertas.length} aviso{alertas.length === 1 ? "" : "s"} del
                catálogo
              </h3>
              <ul className="flex flex-col gap-1 text-meta text-ink-soft/75">
                {alertas.map((a) => (
                  <li key={a.id}>· {a.mensaje}</li>
                ))}
              </ul>
              <p className="text-meta text-ink-soft/60">
                Los avisos no impiden guardar: son cosas que quizá quieras
                arreglar después.
              </p>
            </section>
          )}

          {error && (
            <p className="rounded-xl bg-destructive/10 px-4 py-3 text-small text-destructive-ink">
              {error}
            </p>
          )}
        </div>

        <footer className="flex flex-col gap-gap-xs border-t border-ink/5 p-gap-md sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando}
            className="min-h-11 cursor-pointer rounded-xl border border-ink/10 px-5 text-small font-semibold text-ink transition-colors hover:bg-sand disabled:opacity-50"
          >
            Seguir editando
          </button>
          <button
            type="button"
            onClick={onGuardar}
            disabled={guardando || cambios.length === 0}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-verde-700 px-5 text-small font-semibold text-white transition-colors hover:bg-verde-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {guardando ? <Loader2 size={16} className="animate-spin" /> : null}
            {guardando ? "Guardando…" : "Guardar y publicar"}
          </button>
        </footer>
      </div>
    </div>
  );
}
