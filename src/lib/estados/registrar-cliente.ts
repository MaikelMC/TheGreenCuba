import { toast } from "sonner";

/**
 * Registra en el servidor un estado de la fase 2 antes de compartirlo o
 * descargarlo, para descontar la plaza de la semana.
 *
 * El `id` lo fija el llamador por composición: compartir y luego descargar lo
 * mismo reenvía el mismo id y el servidor no cobra otra plaza.
 *
 * Devuelve `false` solo si el servidor lo rechaza (tope, fase 2 apagada…). Sin
 * conexión devuelve `true` y no registra: no se bloquea al dueño en la calle.
 * ponytail: sin cola offline; el estado compartido sin red no descuenta plaza.
 * Usar `encolar` de la pantalla de frases si hace falta.
 */
export async function registrarEstadoFase2(
  placeId: string,
  cuerpo: {
    id: string;
    kind: "menu" | "destacado" | "oferta" | "dinamica";
    pages?: number;
    imageSource?: "sticker" | "foto" | "ninguno";
    stickerId?: string | null;
    payload?: Record<string, unknown>;
    frase?: string;
  },
): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  try {
    const res = await fetch("/api/business/estados", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...cuerpo, placeId }),
    });
    if (res.ok) return true;
    const datos = (await res.json().catch(() => null)) as { error?: string } | null;
    toast.error(datos?.error ?? "No se pudo registrar el estado.");
    return false;
  } catch {
    return true;
  }
}

/** Id estable por composición: misma clave, mismo id. */
export function idPorClave(
  ref: { current: { clave: string; id: string } | null },
  clave: string,
): string {
  if (ref.current?.clave !== clave) {
    ref.current = { clave, id: crypto.randomUUID() };
  }
  return ref.current.id;
}
