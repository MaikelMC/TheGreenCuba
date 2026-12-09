"use client";

import { CalendarDays } from "lucide-react";

import { diaChipCuba } from "@/lib/estados/dia";
import type { PlantillaEstado } from "@/lib/estados/frases";
import { EditorFranjas } from "./editor-franjas";

const CRISTAL =
  "border border-white/95 bg-white/75 shadow-[0_1px_2px_rgba(20,40,25,0.04),0_14px_34px_rgba(20,40,25,0.08)] backdrop-blur-[18px]";

/**
 * La tarjeta «Detalles» de la pantalla 1.
 *
 * En esta fase solo «Turnos disponibles» tiene algo que capturar además de la
 * frase: el día y las horas. Las demás plantillas enseñan sus datos en el
 * póster sin pedirlos todavía (productos del catálogo, precio, dirección), así
 * que la tarjeta no aparece para no ofrecer campos que no se guardan.
 *
 * «Horas a mano» es la aclaración que importa: Reservas aporta fechas y cupo,
 * nunca franjas. El día se muestra fijo al de hoy en Cuba hasta que llegue el
 * selector de fecha; cambiarlo no borrará las horas que ya estén puestas.
 */
export function TarjetaDetalles({
  plantilla,
  dia,
  horas,
  onHoras,
}: {
  plantilla: PlantillaEstado;
  /** «YYYY-MM-DD» en hora de Cuba. */
  dia: string;
  horas: readonly string[];
  onHoras: (horas: string[]) => void;
}) {
  if (plantilla !== "turnos") return null;

  return (
    <section className={`mt-4 rounded-[22px] p-4 ${CRISTAL}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-lv-display text-[15px] font-bold">Detalles</h2>
        <p className="text-[11px] font-semibold text-[#4B5B52]">
          Horas a mano
        </p>
      </div>

      <div className="mt-3">
        <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#14532D] px-3 font-lv-display text-[12px] font-bold tabular-nums tracking-[0.04em] text-white">
          <CalendarDays size={14} aria-hidden />
          {diaChipCuba(dia) || "HOY"}
        </span>
      </div>

      <div className="mt-3">
        <EditorFranjas horas={horas} dia={dia} onCambiar={onHoras} />
      </div>
    </section>
  );
}
