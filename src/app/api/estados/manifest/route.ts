import { NextResponse } from "next/server";

import { FRASES_ESTADO } from "@/lib/estados/frases";

/**
 * Manifiesto de la app instalada «Estados».
 *
 * Sustituye al global solo dentro de `/estados` (lo enlaza su layout): con su
 * propio `id` es una instalación distinta de La Verde, abre directamente en el
 * editor y su icono lleva la insignia de estados. Los atajos (pulsación larga
 * sobre el icono en Android) abren el flujo con una frase ya elegida.
 *
 * No depende del usuario ni del negocio, así que se cachea igual para todos.
 */
export function GET() {
  const icono = (lado: number) => `/api/estados/icono/${lado}`;

  const manifest = {
    name: "Estados de WhatsApp · La Verde",
    short_name: "Estados",
    description: "Crea un estado vertical con tu marca para compartir en WhatsApp.",
    id: "/estados",
    start_url: "/estados",
    scope: "/estados",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F1F6F2",
    theme_color: "#14532D",
    lang: "es",
    icons: [
      { src: icono(192), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: icono(512), sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: `${icono(512)}?maskable=1`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    /* Android enseña como mucho cuatro atajos. */
    shortcuts: FRASES_ESTADO.slice(0, 4).map((frase) => ({
      name: frase.texto,
      url: `/estados?frase=${encodeURIComponent(frase.id)}`,
      icons: [{ src: icono(192), sizes: "192x192", type: "image/png" }],
    })),
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
