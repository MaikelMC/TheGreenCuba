"use client";

import { useMemo } from "react";
import type { RefObject } from "react";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";

import {
  ETIQUETA_ESTILO,
  MuestraEstilo,
} from "@/components/estados/muestra-estilo";
import { PreviewPoster } from "@/components/estados/preview-poster";
import {
  ESTILOS_ESTADO,
  type EstiloEstado,
  type PlantillaEstado,
} from "@/lib/estados/frases";
import type { PosterBrand, PosterContenido } from "@/lib/poster-engine";
import { cn } from "@/lib/utils";

const CRISTAL =
  "border border-white/95 bg-white/75 shadow-[0_1px_2px_rgba(20,40,25,0.04),0_14px_34px_rgba(20,40,25,0.08)] backdrop-blur-[18px]";

/**
 * Pantalla 2: elegir estilo y QR, viendo el estado real.
 *
 * El borrador llega resuelto del servidor (frase y negocio); aquí solo se
 * eligen el estilo y si lleva QR. La composición no se toca: la plantilla la
 * fija la frase, igual que en el PNG final.
 *
 * El estilo y el QR viven en la máquina de las tres pantallas, no aquí: si el
 * dueño vuelve al paso 1 y regresa, se encuentra lo que eligió. `onCrear` queda
 * opcional hasta que el alta del Paso 6 exista: sin él, el botón se pinta
 * deshabilitado en vez de fingir que crea algo.
 */
export function PantallaEstilos({
  negocio,
  contenido,
  plantilla,
  estilo,
  conQr,
  onEstilo,
  onConQr,
  marcaAgua = true,
  canvasRef,
  creando = false,
  onCrear,
  onVolver,
}: {
  negocio: PosterBrand;
  contenido: PosterContenido;
  plantilla: PlantillaEstado;
  estilo: EstiloEstado;
  conQr: boolean;
  onEstilo: (estilo: EstiloEstado) => void;
  onConQr: (conQr: boolean) => void;
  marcaAgua?: boolean;
  /** El canvas real, para exportar el PNG antes de salir de esta pantalla. */
  canvasRef?: RefObject<HTMLCanvasElement | null>;
  /** Mientras se codifica la imagen, el botón no se puede pulsar dos veces. */
  creando?: boolean;
  onCrear?: () => void;
  onVolver: () => void;
}) {
  const visibles = useMemo(
    () =>
      ESTILOS_ESTADO.filter(
        (clave) => clave !== "marca" || Boolean(negocio.colorMarca),
      ),
    [negocio.colorMarca],
  );

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[#F1F6F2] px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))] text-[#13201A]">
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <span className="absolute -left-24 -top-28 size-[320px] rounded-full bg-[#86EFAC]/55 blur-[70px]" />
        <span className="absolute -right-28 top-24 size-[300px] rounded-full bg-[#FDE68A]/50 blur-[64px]" />
      </div>

      <header className="relative mx-auto flex max-w-[420px] items-center gap-3">
        <button
          type="button"
          onClick={onVolver}
          aria-label="Volver a la frase"
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-full text-[#13201A] transition-colors hover:bg-white",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2",
            CRISTAL,
          )}
        >
          <ArrowLeft size={18} aria-hidden />
        </button>
        <div className="min-w-0">
          <p className="font-lv-display text-[11px] font-bold uppercase tracking-[0.18em] text-[#15803D]">
            Paso 2 de 3
          </p>
          <h1 className="truncate font-lv-display text-[22px] font-extrabold leading-tight tracking-[-0.03em]">
            Elige un estilo
          </h1>
        </div>
      </header>

      <main className="relative mx-auto mt-5 max-w-[420px]">
        <section className={cn("mx-auto w-[262px] rounded-[26px] p-[14px]", CRISTAL)}>
          <PreviewPoster
            brand={negocio}
            contenido={contenido}
            plantilla={plantilla}
            estilo={estilo}
            conQr={conQr}
            marcaAgua={marcaAgua}
            canvasRef={canvasRef}
          />
        </section>

        <div className="mt-6 flex items-baseline justify-between gap-3">
          <p className="font-lv-display text-[15px] font-bold">
            Estilo: {ETIQUETA_ESTILO[estilo]}
          </p>
          <p className="text-[12px] font-semibold text-[#4B5B52]">
            Con tu logo y colores
          </p>
        </div>

        <div
          role="group"
          aria-label="Estilo del estado"
          className="-mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-1"
        >
          {visibles.map((clave) => (
            <MuestraEstilo
              key={clave}
              clave={clave}
              colorMarca={negocio.colorMarca ?? null}
              elegida={clave === estilo}
              onElegir={() => onEstilo(clave)}
            />
          ))}
        </div>

        <div className={cn("mt-6 rounded-[22px] px-4 py-2", CRISTAL)}>
          <button
            type="button"
            role="switch"
            aria-checked={conQr}
            onClick={() => onConQr(!conQr)}
            className="flex min-h-11 w-full items-center justify-between gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2"
          >
            <span className="min-w-0">
              <span className="block font-lv-display text-[15px] font-bold">
                QR de tu ficha en La Verde
              </span>
              <span className="mt-0.5 block text-[12px] leading-snug text-[#4B5B52]">
                Quien escanee el estado llega a tu negocio.
              </span>
            </span>
            <span
              aria-hidden
              className={cn(
                "relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300",
                conQr ? "bg-[#15803D]" : "bg-[#13201A]/15",
              )}
            >
              <span
                className={cn(
                  "absolute top-1 size-5 rounded-full bg-white shadow-sm transition-transform duration-300",
                  conQr ? "translate-x-6" : "translate-x-1",
                )}
              />
            </span>
          </button>
        </div>

        <button
          type="button"
          disabled={!onCrear || creando}
          onClick={onCrear}
          aria-busy={creando}
          className="mt-6 inline-flex h-[60px] w-full items-center justify-center gap-2 rounded-[20px] bg-[#15803D] font-lv-display text-[17px] font-bold text-white shadow-[0_12px_28px_-14px_rgba(21,128,61,0.85)] transition duration-300 ease-outquint hover:bg-[#14532D] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2"
        >
          {creando ? (
            <>
              <Loader2 size={18} aria-hidden className="animate-spin" />
              Creando el estado…
            </>
          ) : (
            <>
              Crear estado
              <ArrowRight size={18} aria-hidden />
            </>
          )}
        </button>
      </main>
    </div>
  );
}
