"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";

import { ChipsFrase } from "@/components/estados/chips-frase";
import { AvisoLimite, EtiquetaLimite } from "@/components/estados/etiqueta-limite";
import { TarjetaDetalles } from "@/components/estados/tarjeta-detalles";
import type { CupoReservas } from "@/lib/estados/datos-negocio";
import type { FraseEstado, PlantillaEstado } from "@/lib/estados/frases";
import { LARGO_MAX_FRASE, palabraClaveDe } from "@/lib/estados/validar";
import { cn } from "@/lib/utils";

const CRISTAL =
  "border border-white/95 bg-white/75 shadow-[0_1px_2px_rgba(20,40,25,0.04),0_14px_34px_rgba(20,40,25,0.08)] backdrop-blur-[18px]";

/**
 * Pantalla 1: escribir el estado antes de elegir cómo se ve.
 *
 * La frase manda: elegir un chip fija el texto y la composición del póster, y
 * escribir a mano lo desmarca del chip pero conserva la composición para no
 * perder las horas ya capturadas. El botón no avanza hasta que hay frase y —en
 * «Turnos»— al menos una hora, con el mismo criterio que aplicará el servidor.
 *
 * «Dame ideas» trae hasta seis frases pensadas para el negocio. Elegir una la
 * pone en «Tu frase» con composición libre, como si se hubiera escrito a mano.
 */
export function PantallaFrase({
  texto,
  plantilla,
  fraseElegida,
  dia,
  hoy,
  reservas,
  horas,
  usadas,
  tope,
  onTexto,
  onFrase,
  onHoras,
  onDia,
  onIdea,
  placeId,
  onSiguiente,
}: {
  /** Negocio de la sesión; la ruta de ideas lo vuelve a comprobar. */
  placeId: string;
  /** Usar una idea: frase a mano, composición libre. */
  onIdea: (texto: string) => void;
  texto: string;
  plantilla: PlantillaEstado;
  fraseElegida: string | null;
  dia: string;
  hoy: string;
  reservas: CupoReservas | null;
  horas: readonly string[];
  usadas: number;
  tope: number | null;
  onTexto: (texto: string) => void;
  onFrase: (frase: FraseEstado) => void;
  onHoras: (horas: string[]) => void;
  onDia: (dia: string) => void;
  onSiguiente: () => void;
}) {
  const [ideas, setIdeas] = useState<string[]>([]);
  const [pidiendo, setPidiendo] = useState(false);

  /* El servidor siempre devuelve ideas usables, también en el 429 (las de
     respaldo); el aviso solo explica por qué no son nuevas. */
  async function pedirIdeas() {
    setPidiendo(true);
    try {
      const respuesta = await fetch("/api/business/estados/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId }),
      });
      const cuerpo = (await respuesta.json().catch(() => null)) as {
        ideas?: string[];
        error?: string;
      } | null;
      if (cuerpo?.ideas?.length) setIdeas(cuerpo.ideas);
      if (!respuesta.ok) toast(cuerpo?.error ?? "No se pudieron traer ideas.");
    } catch {
      toast.error("Sin conexión. Prueba con las frases de arriba.");
    } finally {
      setPidiendo(false);
    }
  }

  const palabra = palabraClaveDe(texto);
  const sinFrase = texto.trim().length === 0;
  const faltanHoras = plantilla === "turnos" && horas.length === 0;
  const listo = !sinFrase && !faltanHoras;

  const ayuda = sinFrase
    ? "Escribe una frase para continuar"
    : faltanHoras
      ? "Añade al menos una hora"
      : "";

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[#F1F6F2] px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))] text-[#13201A]">
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <span className="absolute -left-24 -top-28 size-[320px] rounded-full bg-[#86EFAC]/55 blur-[70px]" />
        <span className="absolute -right-28 top-24 size-[300px] rounded-full bg-[#FDE68A]/50 blur-[64px]" />
      </div>

      <header className="relative mx-auto flex max-w-[420px] items-center gap-3">
        <Link
          href="/business"
          aria-label="Volver al panel"
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-full text-[#13201A] transition-colors hover:bg-white",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2",
            CRISTAL,
          )}
        >
          <ArrowLeft size={18} aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="font-lv-display text-[11px] font-bold uppercase tracking-[0.18em] text-[#15803D]">
            Paso 1 de 3
          </p>
          <h1 className="truncate font-lv-display text-[22px] font-extrabold leading-tight tracking-[-0.03em]">
            Nuevo estado
          </h1>
        </div>
        <EtiquetaLimite usadas={usadas} tope={tope} />
      </header>

      <main className="relative mx-auto mt-5 max-w-[420px]">
        <AvisoLimite usadas={usadas} tope={tope} />

        <div
          role="group"
          aria-label="Tipo de estado"
          className={cn("mt-4 flex gap-1 rounded-full p-1", CRISTAL)}
        >
          <button
            type="button"
            aria-pressed="true"
            className="min-h-11 flex-1 rounded-full bg-[#14532D] font-lv-display text-[14px] font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2"
          >
            Con frase
          </button>
          <button
            type="button"
            disabled
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full font-lv-display text-[14px] font-semibold text-[#13201A] opacity-55"
          >
            Menú
            <span className="rounded-full bg-[#13201A]/8 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em]">
              Pronto
            </span>
          </button>
        </div>

        <section className={cn("mt-4 rounded-[22px] p-4", CRISTAL)}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-lv-display text-[15px] font-bold">
              Frases para tu negocio
            </h2>
            <button
              type="button"
              onClick={() => void pedirIdeas()}
              disabled={pidiendo}
              aria-busy={pidiendo}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 font-lv-display text-[13px] font-semibold text-[#15803D] transition-colors hover:bg-[#15803D]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2 disabled:opacity-55"
            >
              <Sparkles
                size={15}
                aria-hidden
                className={pidiendo ? "motion-safe:animate-pulse" : undefined}
              />
              {pidiendo ? "Pensando…" : "Dame ideas"}
            </button>
          </div>

          <ChipsFrase elegida={fraseElegida} onElegir={onFrase} />

          {ideas.length > 0 && (
            <div aria-live="polite" className="mt-4">
              <p className="font-lv-display text-[11px] font-bold uppercase tracking-[0.14em] text-[#4B5B52]">
                Ideas para ti
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {ideas.map((idea) => (
                  <li key={idea}>
                    <button
                      type="button"
                      onClick={() => onIdea(idea)}
                      aria-pressed={texto === idea}
                      className={cn(
                        "min-h-11 rounded-full px-3.5 font-lv-display text-[13px] font-semibold transition duration-200 ease-outquint",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2",
                        texto === idea
                          ? "bg-[#14532D] text-white"
                          : "border border-dashed border-[#15803D]/40 bg-white/75 text-[#13201A] hover:bg-white active:scale-[0.98]",
                      )}
                    >
                      {idea}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className={cn("mt-4 rounded-[22px] p-4", CRISTAL)}>
          <label
            htmlFor="frase-estado"
            className="font-lv-display text-[12px] font-bold uppercase tracking-[0.14em] text-[#4B5B52]"
          >
            Tu frase
          </label>
          <div className="mt-1 flex items-baseline gap-2">
            <input
              id="frase-estado"
              value={texto}
              maxLength={LARGO_MAX_FRASE}
              autoComplete="off"
              placeholder="Escribe tu frase"
              onChange={(evento) => onTexto(evento.target.value)}
              aria-describedby="frase-ayuda"
              className="h-12 min-w-0 flex-1 border-0 bg-transparent p-0 font-lv-display text-[22px] font-extrabold tracking-[-0.02em] text-[#13201A] placeholder:text-[#13201A]/30 focus-visible:outline-none"
            />
            <span className="shrink-0 font-lv-display text-[11px] font-semibold tabular-nums text-[#4B5B52]">
              {texto.length}/{LARGO_MAX_FRASE}
            </span>
          </div>
          <p id="frase-ayuda" className="mt-1 text-[12px] leading-snug text-[#4B5B52]">
            {palabra ? (
              <>
                Se resaltará la palabra clave:{" "}
                <strong className="font-bold text-[#15803D]">{palabra}</strong>
              </>
            ) : (
              "La palabra más larga será la que se resalte en el póster."
            )}
          </p>
        </section>

        <TarjetaDetalles
          plantilla={plantilla}
          dia={dia}
          hoy={hoy}
          reservas={reservas}
          horas={horas}
          onHoras={onHoras}
          onDia={onDia}
        />

        <p aria-live="polite" className="mt-4 min-h-[18px] text-center text-[12px] font-semibold text-[#4B5B52]">
          {ayuda}
        </p>

        <button
          type="button"
          onClick={onSiguiente}
          disabled={!listo}
          className="inline-flex h-[60px] w-full items-center justify-center gap-2 rounded-[20px] bg-[#15803D] font-lv-display text-[17px] font-bold text-white shadow-[0_12px_28px_-14px_rgba(21,128,61,0.85)] transition duration-300 ease-outquint hover:bg-[#14532D] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2"
        >
          Elegir estilo
          <ArrowRight size={18} aria-hidden />
        </button>
      </main>
    </div>
  );
}
