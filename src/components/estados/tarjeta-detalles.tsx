"use client";

import { CalendarDays, Plus, X } from "lucide-react";

import { quedanEnDia, type CupoReservas } from "@/lib/estados/datos-negocio";
import { diaChipCuba } from "@/lib/estados/dia";
import type { PlantillaEstado } from "@/lib/estados/frases";
import { MAX_DIAS_TURNOS, type TurnoDia } from "@/lib/estados/validar";
import { EditorFranjas } from "./editor-franjas";

const SUPERFICIE =
  "rounded-2xl border border-estado-borde-control bg-estado-superficie-opaca";
const FOCO =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo";

/** «YYYY-MM-DD» del día siguiente, en UTC para no correrse por la zona. */
function diaSiguiente(iso: string): string {
  const [a, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}

/**
 * La tarjeta «Detalles» de la pantalla 1.
 *
 * En esta fase solo «Turnos disponibles» tiene algo que capturar además de la
 * frase: los días y sus horas. Las demás plantillas enseñan sus datos en el
 * póster sin pedirlos (los productos de «Hoy hay» salen de la carta), así que
 * la tarjeta no aparece para no ofrecer campos que no se guardan.
 *
 * Cada día tiene su chip de fecha (abre el selector nativo, que está encima
 * del chip y transparente) y sus horas. «Añadir otro día» propone el siguiente
 * al último elegido, hasta `MAX_DIAS_TURNOS`. Con Reservas, al lado del chip va
 * «Quedan N»: un día lleno avisa, pero no bloquea. Cambiar un día no borra sus
 * horas, y no se puede elegir un día que ya está en la lista.
 */
export function TarjetaDetalles({
  plantilla,
  turnos,
  hoy,
  reservas,
  onTurnos,
  maxHoras,
}: {
  maxHoras?: number;
  plantilla: PlantillaEstado;
  /** Días en orden, cada uno «YYYY-MM-DD» en hora de Cuba con sus horas. */
  turnos: readonly TurnoDia[];
  /** «YYYY-MM-DD» de hoy en Cuba: no se elige un día anterior. */
  hoy: string;
  reservas: CupoReservas | null;
  onTurnos: (turnos: TurnoDia[]) => void;
}) {
  if (plantilla !== "turnos") return null;

  const ordenar = (lista: TurnoDia[]) =>
    [...lista].sort((a, b) => a.dia.localeCompare(b.dia));

  function cambiar(i: number, parcial: Partial<TurnoDia>) {
    onTurnos(ordenar(turnos.map((t, j) => (j === i ? { ...t, ...parcial } : t))));
  }

  function anadirDia() {
    let dia = diaSiguiente(turnos[turnos.length - 1]?.dia ?? hoy);
    while (turnos.some((t) => t.dia === dia)) dia = diaSiguiente(dia);
    onTurnos(ordenar([...turnos, { dia, horas: [] }]));
  }

  return (
    <section className={`mt-4 p-4 ${SUPERFICIE}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-lv-display text-[15px] font-bold">Detalles</h2>
        <p className="text-[11px] font-semibold text-estado-tinta-suave">
          {turnos.length} de {MAX_DIAS_TURNOS} días
        </p>
      </div>

      {turnos.map((turno, i) => {
        const quedan = reservas ? quedanEnDia(reservas, turno.dia) : null;
        return (
          <div
            key={turno.dia}
            className={i > 0 ? "mt-4 border-t border-estado-borde-control pt-4" : "mt-3"}
          >
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-estado-fuerte px-3 font-lv-display text-[12px] font-bold tabular-nums tracking-[0.04em] text-estado-accion-texto focus-within:ring-2 focus-within:ring-estado-accion focus-within:ring-offset-2 focus-within:ring-offset-estado-fondo">
                <CalendarDays size={14} aria-hidden />
                {diaChipCuba(turno.dia) || "HOY"}
                <input
                  type="date"
                  value={turno.dia}
                  min={hoy}
                  aria-label={`Día ${i + 1} del estado`}
                  onChange={(e) => {
                    /* Borrar la fecha deja `""`: se ignora. Un día ya elegido
                       en otra fila tampoco se acepta. */
                    const nuevo = e.target.value;
                    if (!nuevo || nuevo < hoy) return;
                    if (turnos.some((t, j) => j !== i && t.dia === nuevo)) return;
                    cambiar(i, { dia: nuevo });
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

              {turnos.length > 1 && (
                <button
                  type="button"
                  onClick={() => onTurnos(turnos.filter((_, j) => j !== i))}
                  aria-label={`Quitar el ${diaChipCuba(turno.dia).toLowerCase() || "día"}`}
                  className={`ml-auto grid size-9 place-items-center rounded-full text-estado-tinta-suave transition-colors hover:bg-estado-fondo hover:text-estado-tinta ${FOCO}`}
                >
                  <X size={16} aria-hidden />
                </button>
              )}
            </div>

            <div className="mt-3">
              <EditorFranjas
                horas={turno.horas}
                dia={turno.dia}
                onCambiar={(horas) => cambiar(i, { horas })}
                max={maxHoras}
              />
            </div>
          </div>
        );
      })}

      {turnos.length < MAX_DIAS_TURNOS && (
        <button
          type="button"
          onClick={anadirDia}
          className={`mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border-2 border-dashed border-estado-accion-borde font-lv-display text-[14px] font-bold text-estado-accion transition-colors hover:border-estado-accion hover:bg-estado-superficie ${FOCO}`}
        >
          <Plus size={16} aria-hidden />
          Añadir otro día
        </button>
      )}
    </section>
  );
}
