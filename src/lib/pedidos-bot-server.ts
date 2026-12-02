import { and, eq, inArray } from "drizzle-orm";
import { siteConfig } from "@/config/site";
import { db } from "@/lib/db";
import {
  businessOwners,
  pedidos,
  places,
  telegramVinculos,
} from "@/lib/db/schema";
import { whatsappHref } from "@/lib/contact-links";
import {
  normalizarPermisos,
  recibeAvisosDePedidos,
} from "@/lib/permisos-negocio";
import {
  mensajeAlCliente,
  textoAvisoPedido,
  textoAvisosAgrupados,
  urlPedidoEnPanel,
  urlPedidosEnPanel,
} from "@/lib/pedidos-bot";

/**
 * El aviso de «pedido nuevo» por Telegram.
 *
 * Lo llama `POST /api/pedidos` después de contestar al cliente, en el mismo
 * `after()` que el push: nada de aquí puede frenar el pedido, y un fallo se
 * queda en el log.
 *
 * Solo va a los chats vinculados que pueden atender pedidos, con la misma regla
 * que el cron de recordatorios —dueño, o trabajador con el permiso— y además
 * con el permiso del asistente: un chat sin acceso al bot no debe recibir
 * mensajes suyos ni aunque el panel le deje atender pedidos.
 *
 * **La agrupación es corta a propósito.** El plan pide juntar los pedidos que
 * entran en un minuto, pero también que el aviso llegue en menos de diez
 * segundos, y las dos cosas no caben juntas. Se esperan cuatro segundos: una
 * ráfaga del mismo cliente —o dos clientes a la vez— sale en un solo mensaje,
 * y un pedido suelto llega enseguida.
 */

const TG_TIMEOUT_MS = 8_000;

/** Lo que se espera antes de mandar, para juntar una ráfaga. */
export const AGRUPAR_MS = 4_000;

type BotonTelegram =
  { text: string; callback_data: string } | { text: string; url: string };

type Cola = { ids: string[]; esperar: Promise<void>; resolver: () => void };

/** Pedidos esperando el turno, por negocio. */
const colas = new Map<string, Cola>();

async function enviarTelegram(
  chatId: string,
  texto: string,
  botones: BotonTelegram[][],
): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
  if (!token) return;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: texto,
        reply_markup: { inline_keyboard: botones },
      }),
      signal: AbortSignal.timeout(TG_TIMEOUT_MS),
    });
  } catch {
    /* Best-effort: el pedido ya está en el panel y el push ya salió. */
  }
}

/** Los chats de un negocio que pueden ver pedidos por el bot. */
async function chatsConPedidos(placeId: string): Promise<string[]> {
  const filas = await db
    .select({
      chatId: telegramVinculos.chatId,
      userId: telegramVinculos.userId,
      rol: businessOwners.role,
      permisos: businessOwners.permissions,
    })
    .from(telegramVinculos)
    .leftJoin(
      businessOwners,
      and(
        eq(businessOwners.userId, telegramVinculos.userId),
        eq(businessOwners.placeId, telegramVinculos.negocioId),
      ),
    )
    .where(eq(telegramVinculos.negocioId, placeId));

  return filas
    .filter((fila) => {
      if (!recibeAvisosDePedidos(fila)) return false;
      if (!fila.userId || fila.rol === "owner") return true;
      return normalizarPermisos(fila.permisos).includes("telegram");
    })
    .map((fila) => fila.chatId);
}

/** Arma y manda el aviso de los pedidos que se juntaron. */
async function enviarAviso(placeId: string, ids: string[]): Promise<void> {
  const [filas, [negocio], chats] = await Promise.all([
    db
      .select({
        id: pedidos.id,
        codigo: pedidos.codigo,
        lineas: pedidos.lineas,
        modoEntrega: pedidos.modoEntrega,
        zonaNombre: pedidos.zonaNombre,
        telefonoCliente: pedidos.telefonoCliente,
      })
      .from(pedidos)
      .where(and(eq(pedidos.placeId, placeId), inArray(pedidos.id, ids)))
      .orderBy(pedidos.createdAt),
    db
      .select({ nombre: places.name })
      .from(places)
      .where(eq(places.id, placeId))
      .limit(1),
    chatsConPedidos(placeId),
  ]);

  if (chats.length === 0 || filas.length === 0) return;

  const nombre = negocio?.nombre ?? "Tu negocio";

  /* Un pedido: código, líneas y total, con sus botones. Varios: una línea por
     pedido y el panel para atenderlos. */
  if (filas.length === 1) {
    const pedido = filas[0]!;
    const texto = textoAvisoPedido(pedido);
    const panel = urlPedidoEnPanel(siteConfig.url, placeId, pedido.id);
    const cliente = pedido.telefonoCliente
      ? whatsappHref(pedido.telefonoCliente)
      : "";

    const botones: BotonTelegram[][] = [
      [{ text: "Aceptar", callback_data: `pa:${pedido.id}` }],
      [
        { text: "Ver pedido", url: panel },
        ...(cliente
          ? [
              {
                text: "Escribir al cliente",
                url: `${cliente}?text=${encodeURIComponent(
                  mensajeAlCliente(nombre, pedido.codigo),
                )}`,
              },
            ]
          : []),
      ],
    ];

    for (const chatId of chats) await enviarTelegram(chatId, texto, botones);
    return;
  }

  const texto = textoAvisosAgrupados(filas);
  const botones: BotonTelegram[][] = [
    [{ text: "Ver pedidos", url: urlPedidosEnPanel(siteConfig.url, placeId) }],
  ];

  for (const chatId of chats) await enviarTelegram(chatId, texto, botones);
}

/**
 * Avisa del pedido por Telegram. Nunca lanza: lo que falle se queda en el log.
 *
 * El primer pedido de una ráfaga espera `AGRUPAR_MS` y manda el grupo; los que
 * llegan mientras tanto se apuntan a esa cola y no mandan nada por su cuenta.
 */
export function avisarPedidoAlBot(
  placeId: string,
  pedidoId: string,
): Promise<void> {
  const enCurso = colas.get(placeId);
  if (enCurso) {
    enCurso.ids.push(pedidoId);
    return enCurso.esperar;
  }

  let resolver: () => void = () => {};
  const esperar = new Promise<void>((listo) => {
    resolver = listo;
  });
  const cola: Cola = { ids: [pedidoId], esperar, resolver };
  colas.set(placeId, cola);

  setTimeout(() => {
    colas.delete(placeId);
    void enviarAviso(placeId, cola.ids)
      .catch((error) => {
        console.error("[pedidos] no se pudo avisar por Telegram", {
          placeId,
          pedidoId,
          error: error instanceof Error ? error.message : String(error),
        });
      })
      .finally(resolver);
  }, AGRUPAR_MS);

  return esperar;
}
