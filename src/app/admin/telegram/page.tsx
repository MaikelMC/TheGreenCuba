import { AgenteTelegram } from "@/components/admin/agente-telegram";
import { estadoAgenteAdmin } from "@/lib/telegram-admin-server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Agente de Telegram · Administración",
  robots: { index: false, follow: false },
};

/**
 * La puerta del agente de administración.
 *
 * El panel ya está protegido por el layout; aquí solo se leen el bot, los chats
 * vinculados y el número de fallos recientes. Las acciones —generar código y
 * revocar— pasan por `/api/admin/telegram`, que vuelve a comprobar la sesión.
 */
export default async function AgenteTelegramPage() {
  const estado = await estadoAgenteAdmin();
  return <AgenteTelegram inicial={estado} />;
}
