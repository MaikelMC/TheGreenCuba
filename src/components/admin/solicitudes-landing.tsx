"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Check, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SolicitudLandingResumen } from "@/lib/solicitudes-landing-server";

/**
 * Las solicitudes del diagnóstico del landing, para administración.
 *
 * Se ven con lo que la persona contestó y la recomendación que dio la IA, y
 * desde aquí se marcan como atendidas. El WhatsApp se enlaza a wa.me para
 * responder en un toque; no se guarda nada más de quien escribió.
 */

function fecha(iso: string) {
  return new Date(iso).toLocaleDateString("es-CU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function whatsappHref(numero: string) {
  return `https://wa.me/${numero.replace(/\D/g, "")}`;
}

export function SolicitudesLanding({
  iniciales,
}: {
  iniciales: SolicitudLandingResumen[];
}) {
  const [solicitudes, setSolicitudes] = useState(iniciales);

  async function alternar(solicitud: SolicitudLandingResumen) {
    const atendida = solicitud.estado !== "atendida";
    try {
      const res = await fetch(`/api/admin/solicitudes-landing/${solicitud.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ atendida }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Error al guardar");
      setSolicitudes((prev) =>
        prev.map((s) =>
          s.id === solicitud.id
            ? { ...s, estado: atendida ? "atendida" : "nueva" }
            : s,
        ),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar");
    }
  }

  if (solicitudes.length === 0) {
    return (
      <p className="py-gap-md text-center text-small text-ink-soft/60">
        Todavía no hay solicitudes del diagnóstico.
      </p>
    );
  }

  return (
    <ul className="flex flex-col divide-y divide-ink/5">
      {solicitudes.map((solicitud) => {
        const atendida = solicitud.estado === "atendida";
        return (
          <li
            key={solicitud.id}
            className={cn(
              "flex flex-wrap items-start justify-between gap-gap-sm py-gap-md",
              atendida && "opacity-60",
            )}
          >
            <div className="flex min-w-0 flex-col gap-[3px]">
              <div className="flex flex-wrap items-center gap-gap-xs">
                <span className="font-lv-display text-body font-semibold text-ink">
                  {solicitud.negocio || "Sin nombre"}
                </span>
                <span className="rounded-full border border-ink/10 bg-sand px-[9px] py-[2px] text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-soft/70">
                  {solicitud.categoria}
                </span>
                {atendida && (
                  <span className="rounded-full border border-verde-200 bg-verde-50 px-[9px] py-[2px] text-[10px] font-semibold uppercase tracking-[0.08em] text-verde-700">
                    Atendida
                  </span>
                )}
              </div>
              {solicitud.problemas && (
                <p className="max-w-[70ch] text-meta text-ink-soft/75">
                  Quiere: {solicitud.problemas}
                </p>
              )}
              {solicitud.detalle && (
                <p className="max-w-[70ch] text-meta text-ink-soft/60">
                  «{solicitud.detalle}»
                </p>
              )}
              {solicitud.recomendados.length > 0 && (
                <p className="text-meta text-ink-soft/60">
                  Recomendó: {solicitud.recomendados.join(", ")}
                  {solicitud.totalUsd !== null &&
                    ` · $${solicitud.totalUsd.toLocaleString("es-CU")}/mes`}
                </p>
              )}
              <span className="text-meta text-ink-soft/50">{fecha(solicitud.creadoEn)}</span>
            </div>

            <div className="flex shrink-0 items-center gap-gap-xs">
              <a
                href={whatsappHref(solicitud.whatsapp)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/10 px-3 text-meta font-semibold text-verde-700 transition hover:bg-verde-50"
              >
                <Phone size={13} aria-hidden />
                WhatsApp
              </a>
              <button
                type="button"
                onClick={() => alternar(solicitud)}
                aria-pressed={atendida}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/10 px-3 text-meta font-semibold text-ink-soft/75 transition hover:border-ink/25 hover:text-ink"
              >
                <Check size={13} aria-hidden />
                {atendida ? "Reabrir" : "Atendida"}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
