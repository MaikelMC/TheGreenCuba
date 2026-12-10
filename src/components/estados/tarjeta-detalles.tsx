"use client";

import { CalendarDays } from "lucide-react";

import { quedanEnDia, type CupoReservas } from "@/lib/estados/datos-negocio";
import { diaChipCuba } from "@/lib/estados/dia";
import type { PlantillaEstado } from "@/lib/estados/frases";
import { EditorFranjas } from "./editor-franjas";

const SUPERFICIE =
  "rounded-2xl border border-estado-borde-control bg-estado-superficie-opaca";

/**
 * La tarjeta «Detalles» de la pantalla 1.
 *
 * En esta fase solo «Turnos disponibles» tiene algo que capturar además de la
 * frase: el día y las horas. Las demás plantillas enseñan sus datos en el
 * póster sin pedirlos (los productos de «Hoy hay» salen de la carta), así que
 * la tarjeta no aparece para no ofrecer campos que no se guardan.
 *
 * El chip del día abre el selector de fecha nativo, que está encima del chip y
 * transparente. Con Reservas, a su lado va «Desde tus Reservas · Quedan N»: es
 * lo único que aporta Reservas. Un día lleno avisa, pero no bloquea: el dueño
 * puede anunciarlo igual. Las horas son siempre a mano y cambiar el día no las
 * borra.
 */
export function TarjetaDetalles({
  plantilla,
  dia,
  hoy,
  reservas,
  horas,
  onHoras,
  onDia,
  maxHoras,
}: {
  maxHoras?: number;
  plantilla: PlantillaEstado;
  /** «YYYY-MM-DD» en hora de Cuba. */
  dia: string;
  /** «YYYY-MM-DD» de hoy en Cuba: no se elige un día anterior. */
  hoy: string;
  reservas: CupoReservas | null;
  horas: readonly string[];
  onHoras: (horas: string[]) => void;
  onDia: (dia: string) => void;
}) {
  if (plantilla !== "turnos") return null;

  const quedan = reservas ? quedanEnDia(reservas, dia) : null;

  return (
    <section className={`mt-4 p-4 ${SUPERFICIE}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-lv-display text-[15px] font-bold">Detalles</h2>
        <p className="text-[11px] font-semibold text-estado-tinta-suave">
          Horas a mano
        </p>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="relative inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-estado-fuerte px-3 font-lv-display text-[12px] font-bold tabular-nums tracking-[0.04em] text-estado-accion-texto focus-within:ring-2 focus-within:ring-estado-accion focus-within:ring-offset-2 focus-within:ring-offset-estado-fondo">
          <CalendarDays size={14} aria-hidden />
          {diaChipCuba(dia) || "HOY"}
          <input
            type="date"
            value={dia}
            min={hoy}
            aria-label="Día del estado"
            onChange={(e) => {
              /* Borrar la fecha en el selector deja `""`: se ignora y el chip
                 sigue con el día que tenía. */
              if (e.target.value && e.target.value >= hoy) onDia(e.target.value);
            }}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>

        {quedan !== null && (
          <span
            className={`text-[11px] font-semibold ${quedan > 0 ? "text-estado-tinta-suave" : "text-estado-aviso"}`}
          >
            Desde tus Reservas ·{" "}
            {quedan > 0 ? `Quedan ${quedan}` : "Ese día ya está lleno"}
          </span>
        )}
      </div>

      <div className="mt-3">
        <EditorFranjas horas={horas} dia={dia} onCambiar={onHoras} max={maxHoras} />
      </div>
    </section>
  );
}
