"use client";

import { cn } from "@/lib/utils";
import { INPUT } from "@/components/business/ui/clases";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EQUIPOS } from "@/lib/ficha/bloques";
import type { Arquetipo, DatosTipo } from "@/lib/ficha/tipos";

/**
 * Los datos que solo pide la plantilla del negocio (`places.datos_tipo`):
 * umbral de «quedan pocos» en la tienda, qué repara un servicio técnico y la
 * entrada de un plan nocturno. Los demás tipos no tienen nada que añadir aquí.
 */
export function DatosTipoEditor({
  arquetipo,
  value,
  onChange,
}: {
  arquetipo: Arquetipo;
  value: DatosTipo | null;
  onChange: (next: DatosTipo | null) => void;
}) {
  const v = value ?? {};
  /* Un campo vacío se quita: el servidor tampoco guarda lo que no tiene valor. */
  const poner = <K extends keyof DatosTipo>(clave: K, valor: DatosTipo[K] | "") => {
    const sig = { ...v };
    if (valor === "" || valor === undefined) delete sig[clave];
    else sig[clave] = valor as DatosTipo[K];
    onChange(Object.keys(sig).length > 0 ? sig : null);
  };
  const numero = (texto: string) => (texto === "" ? "" : Number(texto));

  const texto = (
    clave: "revision" | "zona" | "respondeEn" | "entrada" | "vestimenta",
    etiqueta: string,
    ejemplo: string,
    max: number,
  ) => (
    <div className="flex flex-col gap-gap-xs">
      <Label htmlFor={`dt-${clave}`}>{etiqueta}</Label>
      <Input
        id={`dt-${clave}`}
        className={INPUT}
        value={v[clave] ?? ""}
        onChange={(e) => poner(clave, e.target.value)}
        placeholder={ejemplo}
        maxLength={max}
      />
    </div>
  );
  const cifra = (
    clave: "umbralPocas" | "garantiaDias" | "edadMinima",
    etiqueta: string,
    ayuda: string,
  ) => (
    <div className="flex flex-col gap-gap-xs">
      <Label htmlFor={`dt-${clave}`}>{etiqueta}</Label>
      <Input
        id={`dt-${clave}`}
        type="number"
        inputMode="numeric"
        min={0}
        className={INPUT}
        value={v[clave] ?? ""}
        onChange={(e) => poner(clave, numero(e.target.value))}
      />
      <p className="text-meta text-ink-soft/70">{ayuda}</p>
    </div>
  );

  if (arquetipo !== "comprar" && arquetipo !== "presupuesto" && arquetipo !== "plan") {
    return null;
  }

  return (
    <div className="mt-gap-md flex flex-col gap-gap-sm rounded-xl border border-ink/5 bg-sand-warm p-gap-md">
      <p className="font-lv-display text-meta font-semibold uppercase tracking-[0.06em] text-verde-700">
        Datos de tu tipo de negocio
      </p>

      {arquetipo === "comprar" &&
        cifra("umbralPocas", "«Quedan pocos» desde", "La tienda avisa «Quedan N» cuando quedan N o menos. Sin número, 3.")}

      {arquetipo === "presupuesto" && (
        <>
          <div role="group" aria-label="Qué reparas" className="flex flex-col gap-gap-xs">
            <Label>Qué reparas</Label>
            <div className="flex flex-wrap gap-[8px]">
              {Object.entries(EQUIPOS).map(([clave, e]) => {
                const activo = v.equipos?.includes(clave) ?? false;
                return (
                  <button
                    key={clave}
                    type="button"
                    aria-pressed={activo}
                    onClick={() =>
                      poner(
                        "equipos",
                        activo
                          ? (v.equipos ?? []).filter((x) => x !== clave)
                          : [...(v.equipos ?? []), clave],
                      )
                    }
                    className={cn(
                      "min-h-11 rounded-full border px-gap-md font-lv-display text-small font-semibold transition-colors",
                      activo
                        ? "border-verde-400 bg-verde-50 text-verde-700"
                        : "border-ink/15 bg-white text-ink hover:border-verde-300",
                    )}
                  >
                    {e.label}
                  </button>
                );
              })}
            </div>
          </div>
          {texto("revision", "Revisión", "Gratis, o 200 CUP", 40)}
          {cifra("garantiaDias", "Garantía (días)", "0 si no das garantía.")}
          {texto("zona", "Zona a domicilio", "Centro y Vedado", 80)}
          {texto("respondeEn", "Respondes en", "1 hora", 30)}
        </>
      )}

      {arquetipo === "plan" && (
        <>
          {texto("entrada", "Entrada", "500 CUP, o Gratis", 40)}
          {texto("vestimenta", "Vestimenta", "Casual", 40)}
          {cifra("edadMinima", "Edad mínima", "0 si entra cualquiera.")}
        </>
      )}
    </div>
  );
}
