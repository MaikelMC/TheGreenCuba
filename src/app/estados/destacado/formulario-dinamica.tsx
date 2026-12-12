"use client";

import { Minus, Plus } from "lucide-react";

import {
  DINAMICA_POR_DEFECTO,
  LIMITES_DINAMICA,
  TIPOS_DINAMICA,
  type TipoDinamica,
} from "@/lib/estados/dinamica";
import { hoyCuba } from "@/lib/estados/dia";
import type { ProductoMenu } from "@/lib/estados/menu";
import { cn } from "@/lib/utils";

/** Lo que escribe el dueño, tal cual; `aDatos` lo convierte para validarlo. */
export interface FormDinamica {
  tipo: TipoDinamica;
  etiqueta: string;
  titulo: string;
  pasos: string[];
  premioModo: "texto" | "catalogo";
  premioTexto: string;
  premioProductoId: string;
  premioCantidad: string;
  fecha: string;
  hora: string;
  bases: string;
}

const NOMBRE_TIPO: Record<TipoDinamica, string> = {
  sorteo: "Sorteo",
  reto: "Reto",
  encuesta: "Encuesta",
  promo: "2x1",
};

export function formInicial(tipo: TipoDinamica): FormDinamica {
  const base = DINAMICA_POR_DEFECTO[tipo];
  return {
    tipo,
    etiqueta: base.etiqueta,
    titulo: base.titulo,
    pasos: [...base.pasos],
    premioModo: "texto",
    premioTexto: "",
    premioProductoId: "",
    premioCantidad: "1",
    fecha: "",
    hora: "",
    bases: "",
  };
}

/** Los datos para `construirDinamica` / el payload del estado. */
export function aDatos(f: FormDinamica) {
  const premio =
    f.premioModo === "catalogo"
      ? f.premioProductoId
        ? {
            tipo: "catalogo" as const,
            productoId: f.premioProductoId,
            cantidad: Number(f.premioCantidad) || 0,
          }
        : null
      : f.premioTexto.trim()
        ? { tipo: "texto" as const, texto: f.premioTexto }
        : null;
  return {
    tipo: f.tipo,
    etiqueta: f.etiqueta,
    titulo: f.titulo,
    pasos: f.pasos,
    premio,
    fecha: f.fecha,
    hora: f.hora,
    bases: f.bases,
  };
}

const CAMPO =
  "mt-1.5 h-11 w-full rounded-xl border border-estado-borde-control bg-estado-fondo px-3 text-[14px] font-medium text-estado-tinta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion";

export function FormularioDinamica({
  valor,
  onChange,
  productos,
}: {
  valor: FormDinamica;
  onChange: (f: FormDinamica) => void;
  /** Productos disponibles; vacío = el premio solo puede ser texto. */
  productos: ProductoMenu[];
}) {
  const set = (cambio: Partial<FormDinamica>) => onChange({ ...valor, ...cambio });
  const encuesta = valor.tipo === "encuesta";
  const rango = encuesta ? LIMITES_DINAMICA.opciones : LIMITES_DINAMICA.pasos;
  const base = DINAMICA_POR_DEFECTO[valor.tipo];

  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label="Tipo de dinámica" className="flex flex-wrap gap-2">
        {TIPOS_DINAMICA.map((tipo) => (
          <button
            key={tipo}
            type="button"
            role="radio"
            aria-checked={valor.tipo === tipo}
            onClick={() => onChange(formInicial(tipo))}
            className={cn(
              "min-h-11 rounded-full border px-4 text-[13px] font-semibold",
              valor.tipo === tipo
                ? "border-estado-accion bg-estado-accion text-estado-fondo"
                : "border-estado-borde-control text-estado-tinta",
            )}
          >
            {NOMBRE_TIPO[tipo]}
          </button>
        ))}
      </div>

      <label className="block text-[12px] font-semibold">
        Etiqueta
        <input
          value={valor.etiqueta}
          maxLength={LIMITES_DINAMICA.etiqueta}
          onChange={(e) => set({ etiqueta: e.target.value.toUpperCase() })}
          className={CAMPO}
        />
      </label>

      <label className="block text-[12px] font-semibold">
        {encuesta ? "Pregunta" : "Título"} ({valor.titulo.length}/{LIMITES_DINAMICA.titulo})
        <input
          value={valor.titulo}
          maxLength={LIMITES_DINAMICA.titulo}
          onChange={(e) => set({ titulo: e.target.value })}
          className={CAMPO}
        />
      </label>

      <fieldset className="space-y-2">
        <legend className="text-[12px] font-semibold">
          {encuesta ? "Opciones" : "Pasos"} ({rango.min} a {rango.max})
        </legend>
        {valor.pasos.map((paso, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              value={paso}
              maxLength={LIMITES_DINAMICA.paso}
              aria-label={`${encuesta ? "Opción" : "Paso"} ${i + 1}`}
              onChange={(e) =>
                set({ pasos: valor.pasos.map((p, j) => (j === i ? e.target.value : p)) })
              }
              className={cn(CAMPO, "mt-0")}
            />
            <button
              type="button"
              aria-label={`Quitar ${encuesta ? "opción" : "paso"} ${i + 1}`}
              disabled={valor.pasos.length <= rango.min}
              onClick={() => set({ pasos: valor.pasos.filter((_, j) => j !== i) })}
              className="grid size-11 shrink-0 place-items-center rounded-full border border-estado-borde-control disabled:opacity-40"
            >
              <Minus size={16} aria-hidden />
            </button>
          </div>
        ))}
        {valor.pasos.length < rango.max && (
          <button
            type="button"
            onClick={() => set({ pasos: [...valor.pasos, ""] })}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-estado-borde-control px-4 text-[13px] font-semibold"
          >
            <Plus size={14} aria-hidden />
            Añadir {encuesta ? "opción" : "paso"}
          </button>
        )}
      </fieldset>

      {base.rotuloPremio && (
        <fieldset className="space-y-2">
          <legend className="text-[12px] font-semibold">
            {base.rotuloPremio === "PREMIO" ? "Premio" : "Promoción"}
          </legend>
          <div role="radiogroup" className="flex gap-2">
            {(["texto", "catalogo"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={valor.premioModo === m}
                disabled={m === "catalogo" && productos.length === 0}
                onClick={() => set({ premioModo: m })}
                className={cn(
                  "min-h-11 rounded-full border px-4 text-[13px] font-semibold disabled:opacity-40",
                  valor.premioModo === m
                    ? "border-estado-accion bg-estado-accion text-estado-fondo"
                    : "border-estado-borde-control",
                )}
              >
                {m === "texto" ? "Texto libre" : "Producto de mi catálogo"}
              </button>
            ))}
          </div>
          {valor.premioModo === "texto" ? (
            <input
              value={valor.premioTexto}
              maxLength={LIMITES_DINAMICA.premioTexto}
              placeholder="Ej: Una cena para dos"
              aria-label="Texto del premio"
              onChange={(e) => set({ premioTexto: e.target.value })}
              className={CAMPO}
            />
          ) : (
            <div className="flex gap-2">
              <select
                value={valor.premioProductoId}
                aria-label="Producto del premio"
                onChange={(e) => set({ premioProductoId: e.target.value })}
                className={cn(CAMPO, "mt-0 flex-1")}
              >
                <option value="">Elige un producto…</option>
                {productos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={LIMITES_DINAMICA.cantidad}
                value={valor.premioCantidad}
                aria-label="Cantidad"
                onChange={(e) => set({ premioCantidad: e.target.value })}
                className={cn(CAMPO, "mt-0 w-20")}
              />
            </div>
          )}
        </fieldset>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="block text-[12px] font-semibold">
          {base.rotuloFecha}: fecha
          <input
            type="date"
            value={valor.fecha}
            min={hoyCuba()}
            onChange={(e) => set({ fecha: e.target.value })}
            className={CAMPO}
          />
        </label>
        <label className="block text-[12px] font-semibold">
          Hora
          <input
            type="time"
            value={valor.hora}
            onChange={(e) => set({ hora: e.target.value })}
            className={CAMPO}
          />
        </label>
      </div>

      <label className="block text-[12px] font-semibold">
        Bases (opcional)
        <input
          value={valor.bases}
          maxLength={LIMITES_DINAMICA.bases}
          placeholder="Ej: Solo clientes de La Habana"
          onChange={(e) => set({ bases: e.target.value })}
          className={CAMPO}
        />
      </label>
    </div>
  );
}
