"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "react-qr-code";
import type { RefObject } from "react";

import type { EstiloEstado, PlantillaEstado } from "@/lib/estados/frases";
import {
  POSTER_ALTO,
  POSTER_ANCHO,
  cargarFuentesPoster,
  prepararAssets,
  renderizarPoster,
  type PosterBrand,
  type PosterContenido,
} from "@/lib/poster-engine";

/**
 * La vista previa: el mismo `renderizarPoster` que producirá el PNG.
 *
 * No hay un segundo dibujo simplificado para la pantalla. Lo que se ve aquí es
 * el canvas de 1080 × 1920 reducido con CSS a 234 × 416, así que el estilo, el
 * ajuste de texto y el QR son exactamente los del archivo que se descarga.
 *
 * Las fuentes se cargan con `FontFace.load()` antes de pintar: el DOM no las
 * usa, así que `document.fonts.ready` por sí solo no las traería. El QR se
 * rasteriza del `<QRCode>` oculto, que es un SVG normal.
 *
 * `canvasRef` se puede pasar desde fuera: la pantalla 3 necesita el mismo
 * canvas para exportar el PNG con `toBlob` justo antes de desmontar esta vista.
 */
export function PreviewPoster({
  brand,
  contenido,
  plantilla,
  estilo,
  conQr,
  marcaAgua = true,
  canvasRef,
  v2 = false,
}: {
  brand: PosterBrand;
  contenido: PosterContenido;
  plantilla: PlantillaEstado;
  estilo: EstiloEstado;
  conQr: boolean;
  /** Plan sin tope = sin «Hecho con La Verde». */
  marcaAgua?: boolean;
  /** Referencia externa para leer el canvas antes de desmontarlo. */
  canvasRef?: RefObject<HTMLCanvasElement | null>;
  /** Pinta con las plantillas v2. */
  v2?: boolean;
}) {
  const propioRef = useRef<HTMLCanvasElement>(null);
  const refCanvas = canvasRef ?? propioRef;
  const qrRef = useRef<HTMLDivElement>(null);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    let cancelado = false;

    async function pintar() {
      await cargarFuentesPoster(v2);
      if (cancelado) return;

      const svg = qrRef.current?.querySelector("svg") ?? null;
      const assets = await prepararAssets({
        brand,
        qrSvg: conQr ? svg : null,
        conQr,
      });
      if (cancelado) return;

      const ctx = refCanvas.current?.getContext("2d");
      if (!ctx) return;

      renderizarPoster(ctx, {
        plantilla,
        estilo,
        brand,
        contenido,
        opciones: { qr: conQr, marcaAgua },
        assets,
        v2,
      });
      if (!cancelado) setListo(true);
    }

    void pintar().catch(() => {
      /* Sin fuentes o sin logo el póster sigue saliendo con la reserva y las
         iniciales. Si algo más falla, se deja el canvas como esté: la pantalla
         no debe romperse por una vista previa. */
      if (!cancelado) setListo(true);
    });

    return () => {
      cancelado = true;
    };
  }, [brand, contenido, plantilla, estilo, conQr, marcaAgua, refCanvas, v2]);

  return (
    <div className="relative">
      <canvas
        ref={refCanvas}
        width={POSTER_ANCHO}
        height={POSTER_ALTO}
        role="img"
        aria-label={`Vista previa del estado: ${contenido.frase}`}
        aria-busy={!listo}
        className={`block h-auto w-[234px] rounded-[14px] bg-estado-lienzo shadow-[0_4px_8px_rgba(20,40,25,0.12)] transition-opacity duration-300 motion-reduce:transition-none ${
          listo ? "opacity-100" : "opacity-0"
        }`}
      />

      {!listo && (
        <div
          aria-hidden
          className="absolute inset-0 w-[234px] animate-pulse rounded-[14px] bg-estado-lienzo motion-reduce:animate-none"
        />
      )}

      {/* El QR real, fuera de pantalla: el canvas lo rasteriza de este SVG. */}
      <div ref={qrRef} aria-hidden className="hidden">
        {/* El QR se rasteriza a un PNG: la tinta va en hex fijo porque debe ser
            oscura sobre el fondo del póster, no sobre el tema de la pantalla. */}
        <QRCode value={brand.fichaUrl} size={256} level="M" fgColor="#08130D" />
      </div>

      <p className="sr-only" aria-live="polite">
        {listo ? "Vista previa lista" : "Preparando la vista previa"}
      </p>
    </div>
  );
}
