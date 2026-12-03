"use client";

import { useCallback, useEffect, useState } from "react";
import { History, Loader2, RotateCcw } from "lucide-react";

import { cambiosDeCatalogo } from "@/lib/catalogo-cambios";
import type { Catalogo } from "@/lib/plans";

import { Tarjeta } from "./ui";

/**
 * El historial del catálogo.
 *
 * Cada guardado deja una versión, y restaurar no borra: guarda la versión
 * elegida como una nueva. Aquí solo se pide y se confirma; quien crea la
 * versión y registra la actividad es el servidor.
 */

interface Version {
  id: string;
  creadaEn: string;
  adminNombre: string | null;
  cambios: string[];
  restauraDe: string | null;
}

const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-CU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export function SeccionHistorial({
  version,
  actual,
  onRestaurada,
}: {
  version: string | null;
  actual: Catalogo;
  onRestaurada: () => void;
}) {
  const [versiones, setVersiones] = useState<Version[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [restaurando, setRestaurando] = useState<string | null>(null);
  /* Qué ha cambiado desde cada versión abierta, calculado bajo demanda. */
  const [desde, setDesde] = useState<Record<string, string[] | "cargando">>({});

  const cargar = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/planes/versiones", {
        cache: "no-store",
      });
      if (!r.ok) throw new Error("No se pudo leer el historial.");
      const datos = (await r.json()) as { versiones: Version[] };
      setVersiones(datos.versiones);
      setDesde({});
      setError(null);
    } catch {
      setError("No se pudo leer el historial. Vuelve a intentarlo.");
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const verVersion = async (id: string) => {
    if (abierta === id) {
      setAbierta(null);
      return;
    }
    setAbierta(id);
    if (desde[id]) return;
    setDesde((d) => ({ ...d, [id]: "cargando" }));
    try {
      const r = await fetch(
        `/api/admin/planes/versiones?id=${encodeURIComponent(id)}`,
        {
          cache: "no-store",
        },
      );
      if (!r.ok) throw new Error();
      const datos = (await r.json()) as { catalogo: Catalogo };
      setDesde((d) => ({
        ...d,
        [id]: cambiosDeCatalogo(datos.catalogo, actual),
      }));
    } catch {
      setDesde((d) => ({ ...d, [id]: ["No se pudo leer esta versión."] }));
    }
  };

  const restaurar = async (id: string) => {
    setRestaurando(id);
    setError(null);
    try {
      const r = await fetch("/api/admin/planes/versiones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, version }),
      });
      const datos = (await r.json()) as { error?: string };
      if (!r.ok) throw new Error(datos.error ?? "No se pudo restaurar.");
      setAbierta(null);
      await cargar();
      onRestaurada();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo restaurar.");
    } finally {
      setRestaurando(null);
    }
  };

  return (
    <div className="flex flex-col gap-gap-md">
      <p className="text-small text-ink-soft/75">
        Cada guardado deja una versión con lo que cambió y quién lo cambió.
        Restaurar no borra nada: guarda esa versión como una nueva.
      </p>

      {error && (
        <p className="rounded-xl bg-destructive/10 px-4 py-3 text-small text-destructive-ink">
          {error}
        </p>
      )}

      {versiones === null && !error && (
        <p className="text-small text-ink-soft/75">Cargando el historial…</p>
      )}

      {versiones?.length === 0 && (
        <p className="text-small text-ink-soft/75">
          Todavía no hay versiones: la primera se crea al guardar.
        </p>
      )}

      {versiones?.map((v) => (
        <Tarjeta key={v.id}>
          <div className="flex flex-wrap items-start justify-between gap-gap-sm">
            <div className="flex items-start gap-gap-sm">
              <History size={18} className="mt-1 shrink-0 text-verde-700" />
              <div>
                <p className="font-lv-display text-small font-semibold text-ink">
                  {fecha(v.creadaEn)}
                </p>
                <p className="text-meta text-ink-soft/75">
                  {v.adminNombre ?? "Administración"}
                  {v.restauraDe
                    ? " · restauración de una versión anterior"
                    : ""}
                  {` · ${v.cambios.length} cambio${v.cambios.length === 1 ? "" : "s"}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void verVersion(v.id)}
              aria-expanded={abierta === v.id}
              className="min-h-11 cursor-pointer rounded-xl border border-ink/10 px-4 text-small font-semibold text-ink transition-colors hover:bg-sand"
            >
              {abierta === v.id ? "Cerrar" : "Ver y restaurar"}
            </button>
          </div>

          {abierta === v.id && (
            <div className="flex flex-col gap-gap-sm">
              {desde[v.id] === "cargando" ? (
                <p className="flex items-center gap-2 text-meta text-ink-soft/75">
                  <Loader2 size={14} className="animate-spin" /> Comparando con
                  el catálogo de hoy…
                </p>
              ) : Array.isArray(desde[v.id]) &&
                (desde[v.id] as string[]).length > 0 ? (
                <div className="flex flex-col gap-1">
                  <p className="text-meta font-semibold text-ink-soft/75">
                    Qué cambió desde esta versión
                  </p>
                  <ul className="flex list-disc flex-col gap-1 pl-5 text-meta text-ink-soft/75">
                    {(desde[v.id] as string[]).slice(0, 40).map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-meta text-ink-soft/75">
                  {v.cambios.length === 0
                    ? "La versión inicial del catálogo."
                    : "Esta versión es igual al catálogo de hoy."}
                </p>
              )}
              {v.cambios.length > 0 && (
                <details className="text-meta text-ink-soft/75">
                  <summary className="cursor-pointer">
                    Qué cambió en ese guardado ({v.cambios.length})
                  </summary>
                  <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
                    {v.cambios.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </details>
              )}
              <div className="flex flex-wrap items-center gap-gap-sm">
                <button
                  type="button"
                  onClick={() => void restaurar(v.id)}
                  disabled={restaurando !== null}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-verde-700 px-4 text-small font-semibold text-white transition-colors hover:bg-verde-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <RotateCcw size={15} />
                  {restaurando === v.id
                    ? "Restaurando…"
                    : "Restaurar esta versión"}
                </button>
                <p className="text-meta text-ink-soft/75">
                  Se guarda como una versión nueva; ninguna se borra.
                </p>
              </div>
            </div>
          )}
        </Tarjeta>
      ))}
    </div>
  );
}
