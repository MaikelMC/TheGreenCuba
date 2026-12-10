import { NextResponse } from "next/server";

import { FRASES_ESTADO } from "@/lib/estados/frases";

/**
 * Manifiesto de la app instalada «Estados».
 *
 * Sustituye al global solo dentro de `/estados` (lo enlaza su layout): con su
 * propio `id` es una instalación distinta de La Verde, abre directamente en el
 * editor y su icono lleva la insignia de estados. El alcance es el de La Verde
 * (`/`) para que el login y el panel sigan dentro de la app. Los atajos (pulsación larga
 * sobre el icono en Android) abren el flujo con una frase ya elegida.
 *
 * No depende del usuario ni del negocio, así que se cachea igual para todos.
 */
export function GET() {
  /* Iconos estáticos de `public/estados/icons/`, tal cual se diseñaron. La
     ruta `/api/estados/icono/[size]` queda sin uso. */
  const ICONOS = "/estados/icons";

  const manifest = {
    name: "Estados de WhatsApp · La Verde",
    short_name: "Estados",
    description: "Crea un estado vertical con tu marca para compartir en WhatsApp.",
    id: "/estados",
    start_url: "/estados",
    /* `/` y no `/estados`, igual que la app de La Verde. Con el alcance
       recortado, `/login`, `/api/auth` y `/business` quedaban fuera de la app:
       se abrían en una hoja del navegador aparte y en iPhone la sesión no
       volvía a la app instalada, que se quedaba en bucle o sin responder. */
    scope: "/",
    display: "standalone",
    /* Como La Verde: tocar el icono con la app abierta la reutiliza en vez de
       abrir otra ventana encima. */
    launch_handler: { client_mode: "navigate-existing" },
    orientation: "portrait",
    /* El manifiesto no puede seguir el tema de la página: un solo color sirve
       la pantalla de arranque en claro y en oscuro. El verde de marca funciona
       con el icono sobre fondo claro y evita el destello blanco en oscuro. */
    background_color: "#14532D",
    theme_color: "#14532D",
    lang: "es",
    icons: [
      { src: `${ICONOS}/estados-icono-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${ICONOS}/estados-icono-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${ICONOS}/estados-icono-maskable-192.png`, sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: `${ICONOS}/estados-icono-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    /* Android enseña como mucho cuatro atajos. */
    shortcuts: FRASES_ESTADO.slice(0, 4).map((frase) => ({
      name: frase.texto,
      url: `/estados?frase=${encodeURIComponent(frase.id)}`,
      icons: [{ src: `${ICONOS}/estados-icono-192.png`, sizes: "192x192", type: "image/png" }],
    })),
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
