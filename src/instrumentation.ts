import type { Instrumentation } from "next";

/**
 * Errores del servidor de Next.
 *
 * `onRequestError` es el único enganche que ve los fallos no capturados de
 * rutas de API, renders de servidor y acciones: lo que en el VPS aparecía, como
 * mucho, como un `500` suelto en el log del contenedor. Aquí se guarda en
 * `diagnosticos` con la misma forma que los errores del cliente, para que la
 * pantalla `/admin/diagnostico` los agrupe y muestre la pila.
 *
 * El import va dentro de la función a propósito: `instrumentation.ts` también
 * se evalúa en el runtime edge, y el cliente de Postgres no puede cargarse ahí.
 * En node, el registro espera a la base antes de terminar, como pide Next.
 */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { registrarErrorServidor } = await import("@/lib/errores-servidor");
  await registrarErrorServidor(error, request, context);
};
