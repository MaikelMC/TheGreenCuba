/**
 * La llamada mínima a la Bot API de Telegram.
 *
 * Vive aparte del asistente porque ahora hay dos consumidores —el bot de los
 * dueños y el modo administración— y una segunda copia del `fetch` acabaría
 * olvidando el tope de tiempo o el `catch`. Todo es best-effort: si Telegram no
 * contesta, se pierde un mensaje, no se lanza una excepción hacia el webhook.
 */

const TG_TIMEOUT_MS = 8000;

export function tokenTelegram(): string {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
}

export async function apiTelegram(
  metodo: string,
  cuerpo: Record<string, unknown>,
): Promise<unknown> {
  const token = tokenTelegram();
  if (!token) return null;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(TG_TIMEOUT_MS),
    });
    if (!res.ok) {
      const detalle = await res.text().catch(() => "");
      console.error(
        `[telegram] ${metodo} ${res.status}: ${detalle.slice(0, 200)}`,
      );
      return null;
    }
    return await res.json().catch(() => null);
  } catch (error) {
    console.error(
      `[telegram] ${metodo} no llegó:`,
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

/** Quita el relojito de un botón inline. */
export async function responderCallbackTelegram(
  callbackId: string,
  texto: string,
  alerta = false,
): Promise<void> {
  if (!callbackId) return;
  await apiTelegram("answerCallbackQuery", {
    callback_query_id: callbackId,
    text: texto,
    show_alert: alerta,
  });
}
