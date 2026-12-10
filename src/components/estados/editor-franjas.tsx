"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { esHoraPasadaHoy } from "@/lib/estados/dia";
import {
  MAX_HORAS,
  agregarHora,
  normalizarHora,
  quitarHora,
} from "@/lib/estados/franjas";
import { ChipHora } from "./chip-hora";

/**
 * Las horas de «Turnos disponibles», escritas a mano por el dueño.
 *
 * Reservas no tiene franjas —solo cupo por día—, así que esta es la única
 * puerta de escritura. Las reglas no viven aquí: `agregarHora` normaliza,
 * ordena, rechaza repetidas y corta en `MAX_HORAS`, y el servidor usará las
 * mismas cuando exista el alta. Lo único que añade el editor es el reloj: hoy
 * no se ofrecen horas que ya pasaron en La Habana.
 *
 * El «+» es el disparador del diálogo, así que Radix devuelve el foco ahí al
 * cerrarlo. Con `prefers-reduced-motion` la animación de Radix ya está
 * desactivada por la clase del proyecto; los chips entran sin salto.
 */
export function EditorFranjas({
  horas,
  dia,
  onCambiar,
  max = MAX_HORAS,
}: {
  /** La agenda de la v2 pinta 4 horas; la v1, `MAX_HORAS`. */
  max?: number;
  /** `HH:MM` ya ordenadas y sin repetir. */
  horas: readonly string[];
  /** Día del estado, «YYYY-MM-DD» en hora de Cuba. */
  dia: string;
  onCambiar: (horas: string[]) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [valor, setValor] = useState("");
  const [error, setError] = useState("");

  const lleno = horas.length >= max;

  function abrir(estado: boolean) {
    setAbierto(estado);
    if (!estado) {
      setValor("");
      setError("");
    }
  }

  function agregar() {
    const hora = normalizarHora(valor);
    if (!hora) {
      setError("Elige una hora");
      return;
    }
    /* Se comprueba antes que el duplicado: una hora pasada que además repite
       no aporta nada, y el aviso de «ya pasó» es el que el dueño necesita. */
    if (esHoraPasadaHoy(dia, hora)) {
      setError("Esa hora ya pasó");
      return;
    }

    const resultado = agregarHora(horas, hora, max);
    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }

    onCambiar(resultado.horas);
    setAbierto(false);
    setValor("");
    setError("");
  }

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-lv-display text-[13px] font-bold">Horas libres</p>
        <p className="text-[12px] font-semibold tabular-nums text-estado-tinta-suave">
          {horas.length} de {max}
        </p>
      </div>

      <ul className="mt-2 flex flex-wrap items-center gap-2">
        {horas.map((hora) => (
          <ChipHora
            key={hora}
            hora={hora}
            onQuitar={() => onCambiar(quitarHora(horas, hora))}
          />
        ))}

        <li>
          <Dialog open={abierto} onOpenChange={abrir}>
            <DialogTrigger asChild>
              <button
                type="button"
                aria-label="Añadir una hora"
                title={lleno ? `Máximo ${max} horas` : "Añadir una hora"}
                className="grid size-11 place-items-center rounded-full border-2 border-dashed border-estado-accion-borde bg-estado-superficie-opaca text-estado-accion transition duration-200 hover:border-estado-accion hover:bg-estado-superficie active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo"
              >
                <Plus size={19} aria-hidden />
              </button>
            </DialogTrigger>

            <DialogContent className="estados-flow max-w-[360px] overflow-x-hidden p-5">
              <DialogHeader className="text-left">
                <DialogTitle className="text-[18px] font-extrabold tracking-[-0.02em]">
                  Añadir una hora
                </DialogTitle>
                <DialogDescription className="text-[13px] leading-snug">
                  Elige la hora en que tienes un turno libre. Se añade en orden y
                  se pinta tal cual en el estado.
                </DialogDescription>
              </DialogHeader>

              <form
                noValidate
                onSubmit={(evento) => {
                  evento.preventDefault();
                  agregar();
                }}
              >
                <label
                  htmlFor="hora-turno"
                  className="block font-lv-display text-[13px] font-semibold text-estado-tinta-suave"
                >
                  Hora
                </label>
                <input
                  id="hora-turno"
                  type="time"
                  value={valor}
                  onChange={(evento) => {
                    setValor(evento.target.value);
                    setError("");
                  }}
                  className="mt-2 block h-12 w-full min-w-0 max-w-full appearance-none text-center [&::-webkit-date-and-time-value]:text-center [&::-webkit-datetime-edit]:inline-flex [&::-webkit-datetime-edit]:justify-center rounded-xl border border-estado-borde-control bg-estado-superficie-opaca px-3 font-lv-display text-[18px] font-bold tabular-nums text-estado-tinta transition-colors duration-300 ease-outquint focus:border-estado-accion focus:outline-none focus:ring-2 focus:ring-estado-anillo"
                />

                <p
                  aria-live="polite"
                  className="mt-2 min-h-[18px] text-[12px] font-semibold text-destructive-ink"
                >
                  {error}
                </p>

                <DialogFooter className="mt-2 gap-2">
                  <DialogClose asChild>
                    <button
                      type="button"
                      className="inline-flex h-11 items-center justify-center rounded-full border border-estado-borde-control bg-estado-superficie-opaca px-4 font-lv-display text-[14px] font-semibold text-estado-tinta transition-colors hover:bg-estado-fondo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo"
                    >
                      Cancelar
                    </button>
                  </DialogClose>
                  <button
                    type="submit"
                    className="inline-flex h-11 items-center justify-center rounded-full bg-estado-accion px-5 font-lv-display text-[14px] font-bold text-estado-accion-texto transition-colors hover:bg-estado-accion-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo"
                  >
                    Añadir
                  </button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </li>
      </ul>

      {horas.length === 0 && (
        <p className="mt-2 text-[12px] leading-snug text-estado-tinta-suave">
          Añade al menos una hora.
        </p>
      )}
    </div>
  );
}
