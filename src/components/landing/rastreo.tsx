"use client";

import { useEffect } from "react";
import { trackClientEvent } from "@/lib/analytics/client";
import type { AnalyticsEventType } from "@/lib/analytics/events";

/**
 * La medición de la portada y de `/negocios`, en un solo componente sin UI.
 *
 * Las secciones son de servidor y no llevan JavaScript; marcan sus enlaces con
 * `data-evento="<tipo>"` y, si hace falta, `data-negocio` y `data-meta-*`. Aquí
 * se escucha el clic (y el envío del buscador) en el documento y se manda el
 * evento al sistema propio, fuego y olvido: nunca estorba la navegación.
 *
 * Sin datos personales: de una búsqueda solo viaja la longitud del texto y el
 * chip; nunca lo que se escribió.
 */
export function RastreoLanding({ vista }: { vista?: AnalyticsEventType }) {
  useEffect(() => {
    if (vista) trackClientEvent(vista);

    const enviar = (el: HTMLElement, extra?: Record<string, string>) => {
      const tipo = el.dataset.evento as AnalyticsEventType | undefined;
      if (!tipo) return;
      const metadata: Record<string, string> = { ...extra };
      for (const [clave, valor] of Object.entries(el.dataset)) {
        /* `data-meta-seccion` llega como `metaSeccion`. */
        if (clave.startsWith("meta") && clave.length > 4 && valor) {
          metadata[clave.charAt(4).toLowerCase() + clave.slice(5)] = valor;
        }
      }
      trackClientEvent(tipo, {
        businessId: el.dataset.negocio,
        metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
      });
    };

    const alClic = (evento: MouseEvent) => {
      const el = (evento.target as Element | null)?.closest?.<HTMLElement>(
        "a[data-evento], button[data-evento]",
      );
      if (el) enviar(el);
    };
    const alEnviar = (evento: SubmitEvent) => {
      const form = evento.target as HTMLFormElement | null;
      if (!form?.dataset?.evento) return;
      const q = new FormData(form).get("q");
      enviar(form, {
        longitud: String(typeof q === "string" ? q.trim().length : 0),
        chip: "ninguno",
      });
    };

    document.addEventListener("click", alClic, true);
    document.addEventListener("submit", alEnviar, true);
    return () => {
      document.removeEventListener("click", alClic, true);
      document.removeEventListener("submit", alEnviar, true);
    };
  }, [vista]);

  return null;
}
