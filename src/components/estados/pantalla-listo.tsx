"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Loader2, RotateCcw, Share2 } from "lucide-react";

import { AnimacionVisto } from "@/components/estados/animacion-visto";
import {
  compartirEstadoPng,
  descargarPng,
  type ResultadoCompartir,
} from "@/components/estados/compartir";
import { cn } from "@/lib/utils";

const CRISTAL =
  "border border-estado-borde bg-estado-superficie shadow-[var(--estado-sombra)] backdrop-blur-[18px]";

const SUPERFICIE =
  "rounded-xl border border-estado-borde-control bg-estado-superficie-opaca";

const FOCO =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo";

/**
 * Pantalla 3: el PNG ya está generado y el dueño decide qué hacer con él.
 *
 * La miniatura es el blob real que se comparte —no un segundo render—, así que
 * lo que se ve es exactamente el archivo. «Subir a mi estado» usa la hoja del
 * sistema; si el navegador no acepta ficheros, descarga y lo dice en la misma
 * línea, sin un diálogo que tapar.
 *
 * El aviso del plan solo aparece cuando hay marca de agua (`restantes` no es
 * `null`). El texto sale del tope y del uso, no de un literal: al contratar el
 * complemento desaparece solo.
 */
export function PantallaListo({
  blob,
  urlMiniatura,
  nombreArchivo,
  descripcion,
  restantes,
  onOtro,
  onSalida,
}: {
  blob: Blob;
  /** Object URL del mismo blob; lo libera la máquina al reiniciar. */
  urlMiniatura: string;
  nombreArchivo: string;
  /** Frase del estado, para el texto alternativo y la hoja de compartir. */
  descripcion: string;
  /** Estados que quedan esta semana, o `null` si el plan no tiene tope. */
  restantes: number | null;
  onOtro: () => void;
  /** Cómo salió el PNG, para las métricas. No se llama si se cancela. */
  onSalida?: (via: "compartido" | "descargado") => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState("");

  async function subir() {
    if (ocupado) return;
    setOcupado(true);
    setMensaje("");
    const resultado: ResultadoCompartir = await compartirEstadoPng(
      blob,
      nombreArchivo,
      descripcion,
    );
    if (resultado === "descargado") {
      setMensaje("PNG descargado. Ábrelo en WhatsApp › Estados.");
    }
    if (resultado !== "cancelado") onSalida?.(resultado);
    setOcupado(false);
  }

  function descargar() {
    descargarPng(blob, nombreArchivo);
    onSalida?.("descargado");
    setMensaje("PNG descargado.");
  }

  return (
    <div className="estados-flow relative min-h-dvh overflow-x-hidden bg-estado-fondo px-4 pb-10 pt-[max(2rem,env(safe-area-inset-top))] text-estado-tinta">
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <span className="estados-mancha-verde absolute -left-28 -top-32 size-[420px]" />
        <span className="estados-mancha-amarilla absolute -right-32 top-16 size-[400px]" />
      </div>

      <main className="relative mx-auto max-w-[420px]">
        <AnimacionVisto className="mx-auto" />

        <h1
          data-estado-titulo
          tabIndex={-1}
          className="mt-5 text-center font-lv-display text-[40px] font-extrabold leading-none tracking-[-0.04em] text-balance outline-none"
        >
          Estado listo
        </h1>
        <p className="mt-2 text-center font-lv-display text-[12px] font-semibold tracking-[0.06em] text-estado-tinta-suave">
          Vertical 1080 × 1920 · PNG
        </p>

        <div className={cn("mx-auto mt-6 w-fit rounded-[20px] p-[14px]", CRISTAL)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={urlMiniatura}
            alt={`Miniatura del estado: ${descripcion}`}
            width={190}
            height={338}
            className="block h-auto w-[190px] rounded-[14px] shadow-[0_4px_8px_rgba(20,40,25,0.12)]"
          />
        </div>

        <button
          type="button"
          onClick={subir}
          disabled={ocupado}
          className={cn(
            "mt-6 inline-flex h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-estado-accion font-lv-display text-[17px] font-bold text-estado-accion-texto shadow-primary-halo transition duration-300 ease-outquint hover:bg-estado-accion-hover active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:active:scale-100",
            FOCO,
          )}
        >
          {ocupado ? (
            <Loader2 size={18} aria-hidden className="animate-spin" />
          ) : (
            <Share2 size={18} aria-hidden />
          )}
          Subir a mi estado
        </button>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={descargar}
            className={cn(
              "inline-flex h-[54px] items-center justify-center gap-2 rounded-xl font-lv-display text-[14px] font-semibold text-estado-tinta transition-colors hover:bg-estado-fondo",
              FOCO,
              SUPERFICIE,
            )}
          >
            <Download size={17} aria-hidden />
            Descargar PNG
          </button>
          <button
            type="button"
            onClick={onOtro}
            className={cn(
              "inline-flex h-[54px] items-center justify-center gap-2 rounded-xl font-lv-display text-[14px] font-semibold text-estado-tinta transition-colors hover:bg-estado-fondo",
              FOCO,
              SUPERFICIE,
            )}
          >
            <RotateCcw size={16} aria-hidden />
            Crear otro
          </button>
        </div>

        <p
          aria-live="polite"
          className="mt-3 min-h-[18px] text-center text-[12px] font-semibold text-estado-tinta-suave"
        >
          {mensaje}
        </p>

        {restantes !== null && (
          <div
            className={cn(
              "mt-3 flex items-center justify-between gap-3 px-4 py-3",
              SUPERFICIE,
            )}
          >
            <p className="text-[12px] font-semibold leading-snug text-estado-tinta-suave">
              {textoRestantes(restantes)}
            </p>
            <Link
              href="/business?seccion=planes"
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center font-lv-display text-[13px] font-bold text-estado-accion underline decoration-estado-accion underline-offset-4 transition-colors hover:text-estado-accion-hover",
                FOCO,
              )}
            >
              Quitar marca
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}

function textoRestantes(restantes: number): string {
  if (restantes <= 0) return "Plan Gratis · no te quedan estados esta semana";
  return restantes === 1
    ? "Plan Gratis · te queda 1 esta semana"
    : `Plan Gratis · te quedan ${restantes} esta semana`;
}
