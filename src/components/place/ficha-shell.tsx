"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { PlacesProvider } from "@/providers/places-provider";
import { SearchProvider } from "@/providers/search-provider";

/**
 * Lo que el layout de `(main)` le da a la ficha, para servirla fuera de él.
 *
 * La URL legible (`/<provincia>/<slug>`) vive en la raíz porque comparte el
 * primer tramo con las páginas de provincia, que no llevan ese layout. La ficha
 * necesita los mismos proveedores que en `/place/<id>` —`PlaceView` lee el
 * catálogo de `usePlaces`— y, como allí, va sin la cabecera global.
 */
export function FichaShell({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <a href="#content" className="skip-link">
        Saltar al contenido
      </a>
      <PlacesProvider>
        <SearchProvider>
          <main id="content" className="min-h-screen min-h-dvh">
            {children}
          </main>
        </SearchProvider>
      </PlacesProvider>
    </MotionConfig>
  );
}
