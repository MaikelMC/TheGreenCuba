"use client";

import { useEffect, useId, useState } from "react";
import { Check } from "lucide-react";
import { clsx } from "clsx";
import {
  coloresDeMarca,
  luminancia,
  normalizarHex,
  PALETA_SUGERIDA,
  textoLegible,
} from "@/lib/marca/color";
import { INPUT_NATIVO_ANILLO } from "@/components/business/ui/clases";
import { BotonSecundario } from "@/components/business/ui/botones";

/**
 * Elegir el color de la marca: los sacados del logo, una paleta que se lee
 * bien y «Otro color» con el selector nativo y el hex.
 *
 * Solo elige: no guarda ni pinta la vista previa. Lo usa «Cómo se ve tu
 * tarjeta» y está pensado para que lo use igual la app del negocio.
 *
 * Si el color elegido no deja leer el texto en modo claro, propone el mismo
 * tono ajustado («Lo oscurecimos un poco…») y no lo cambia solo: el dueño lo
 * acepta. Quien guarda debe esperar a que `coloresDeMarca(valor).ajustado`
 * sea `false`; el servidor rechaza el color sin ajustar de todos modos.
 */
export function SelectorColor({
  valor,
  onCambio,
  coloresLogo,
}: {
  valor: string;
  onCambio: (hex: string) => void;
  coloresLogo: string[];
}) {
  const idHex = useId();
  const [texto, setTexto] = useState(valor);
  /* Si el color cambia desde fuera (una muestra, deshacer), el campo lo sigue. */
  useEffect(() => setTexto(valor), [valor]);

  const actual = normalizarHex(valor);
  const colores = actual ? coloresDeMarca(actual) : null;
  const propuesta = colores?.ajustado ? colores.claro.fondo : null;
  const verbo = propuesta && luminancia(propuesta) < luminancia(colores!.base) ? "oscurecimos" : "aclaramos";

  return (
    <div className="flex flex-col gap-gap-md">
      {coloresLogo.length > 0 && (
        <Muestras titulo="Sacados de tu logo" lista={coloresLogo} actual={actual} onCambio={onCambio} />
      )}
      <Muestras titulo="Sugerencias" lista={PALETA_SUGERIDA} actual={actual} onCambio={onCambio} />

      <div className="flex flex-col gap-gap-xs">
        <label htmlFor={idHex} className="font-lv-display text-meta font-semibold text-ink-soft/75">
          Otro color
        </label>
        <div className="flex items-center gap-gap-sm">
          <input
            type="color"
            aria-label="Elegir otro color"
            value={actual ?? "#0F7A41"}
            onChange={(e) => onCambio(normalizarHex(e.target.value) ?? e.target.value)}
            className="h-11 w-16 cursor-pointer rounded-xl border border-ink/10 bg-white p-1"
          />
          <input
            id={idHex}
            type="text"
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            maxLength={7}
            placeholder="#RRGGBB"
            value={texto}
            aria-invalid={texto.trim() !== "" && !normalizarHex(texto)}
            onChange={(e) => {
              setTexto(e.target.value);
              const hex = normalizarHex(e.target.value);
              if (hex) onCambio(hex);
            }}
            className={clsx(INPUT_NATIVO_ANILLO, "w-32 uppercase tabular-nums")}
          />
        </div>
      </div>

      {propuesta && colores && (
        <div role="status" className="flex flex-col gap-gap-sm rounded-2xl border border-lv-amber/40 bg-lv-amber/10 p-gap-sm">
          <p className="text-small text-ink">
            Lo {verbo} un poco para que se lea bien. ¿Te parece?
          </p>
          <div className="flex items-center gap-gap-md">
            {[
              { titulo: "Tu color", color: colores.base },
              { titulo: "Así se lee bien", color: propuesta },
            ].map(({ titulo, color }) => (
              <div key={titulo} className="flex items-center gap-gap-xs">
                <span
                  className="grid size-11 place-items-center rounded-full border border-ink/10 font-lv-display text-small font-bold"
                  style={{ backgroundColor: color, color: textoLegible(color) }}
                  aria-hidden="true"
                >
                  Aa
                </span>
                <span className="text-meta text-ink-soft/75">{titulo}</span>
              </div>
            ))}
          </div>
          <BotonSecundario type="button" onClick={() => onCambio(propuesta)} className="self-start">
            Sí, usar este
          </BotonSecundario>
        </div>
      )}
    </div>
  );
}

function Muestras({
  titulo,
  lista,
  actual,
  onCambio,
}: {
  titulo: string;
  lista: readonly string[];
  actual: string | null;
  onCambio: (hex: string) => void;
}) {
  return (
    <div className="flex flex-col gap-gap-xs">
      <p className="font-lv-display text-meta font-semibold text-ink-soft/75">{titulo}</p>
      <div className="flex flex-wrap gap-gap-xs">
        {lista.map((color) => {
          const elegido = color === actual;
          return (
            <button
              key={color}
              type="button"
              aria-pressed={elegido}
              aria-label={`Color ${color}`}
              onClick={() => onCambio(color)}
              className={clsx(
                "grid size-11 cursor-pointer place-items-center rounded-full border border-ink/10 transition-shadow duration-300 ease-outquint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/60 focus-visible:ring-offset-2",
                elegido && "ring-2 ring-verde-500 ring-offset-2",
              )}
              style={{ backgroundColor: color }}
            >
              {elegido && (
                <Check size={18} strokeWidth={2.4} style={{ color: textoLegible(color) }} aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
