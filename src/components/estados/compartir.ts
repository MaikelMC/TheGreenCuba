"use client";

/**
 * Compartir el PNG del estado con el teléfono.
 *
 * Android y la mayoría de móviles aceptan un `File` en `navigator.share`, y la
 * hoja del sistema deja elegir WhatsApp. Cuando no se puede —Safari de
 * escritorio, navegadores viejos, un share que rechaza ficheros— se descarga el
 * PNG y la pantalla avisa de que hay que abrirlo en WhatsApp › Estados: es el
 * único camino que queda y es mejor que un botón muerto.
 *
 * Cancelar la hoja no es un fallo: se devuelve `cancelado` y la pantalla no
 * dice nada.
 */

import { slugify } from "@/lib/utils";

export type ResultadoCompartir = "compartido" | "descargado" | "cancelado";

/** `estado-la-flor-de-cuba.png`, estable para que el móvil no duplique. */
export function nombreArchivoEstado(nombreNegocio: string): string {
  return `estado-${slugify(nombreNegocio) || "la-verde"}.png`;
}

/** Dispara la descarga del blob sin salir de la página. */
export function descargarPng(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  /* El `revoke` va con retardo: la descarga no arranca en el mismo turno en
     todos los navegadores y liberar la URL en el acto la cancela. */
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Intenta compartir el archivo; si no, lo descarga.
 *
 * `texto` acompaña al archivo en la hoja nativa y sirve de mensaje para el
 * estado de WhatsApp; algunas apps lo ignoran cuando hay fichero, y no pasa
 * nada.
 */
export async function compartirEstadoPng(
  blob: Blob,
  nombre: string,
  texto: string,
): Promise<ResultadoCompartir> {
  const archivo = new File([blob], nombre, { type: "image/png" });

  if (puedeCompartirArchivo(archivo)) {
    try {
      await navigator.share({ files: [archivo], title: texto, text: texto });
      return "compartido";
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return "cancelado";
      /* Si el share falla con el fichero, se sigue a la descarga: el PNG es lo
         que el dueño necesita y no debe quedarse sin nada. */
    }
  }

  descargarPng(blob, nombre);
  return "descargado";
}

/**
 * ¿Este navegador puede compartir un archivo?
 *
 * Sin `canShare` se intenta igual —hay navegadores que comparten ficheros sin
 * anunciarlo— y si falla se cae a la descarga. Con `canShare`, su respuesta es
 * la que manda: dice que no cuando la hoja solo acepta texto.
 */
function puedeCompartirArchivo(archivo: File): boolean {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
    return false;
  }
  if (typeof navigator.canShare !== "function") return true;
  try {
    return navigator.canShare({ files: [archivo] });
  } catch {
    return false;
  }
}
