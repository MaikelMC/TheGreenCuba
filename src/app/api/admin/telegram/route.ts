import { NextRequest, NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin-server";
import { getAppUser } from "@/lib/auth/user";
import {
  crearCodigoAdmin,
  estadoAgenteAdmin,
  revocarAdmin,
} from "@/lib/telegram-admin-server";

export const dynamic = "force-dynamic";

/** Estado del agente: configuración, chats vinculados y fallos recientes. */
export async function GET(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return NextResponse.json(await estadoAgenteAdmin());
}

/**
 * Un código de vinculación pertenece siempre a una persona con sesión, no a la
 * clave de administración: el chat queda atado a esa cuenta y el rol se vuelve
 * a comprobar en cada mensaje.
 */
export async function POST(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const user = await getAppUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json(
      {
        error:
          "Este código se genera desde una sesión de administración, no con la clave de API.",
      },
      { status: 401 },
    );
  }

  const codigo = await crearCodigoAdmin(user.id);
  if (!codigo) {
    return NextResponse.json(
      {
        error:
          "Falta NEXT_PUBLIC_TELEGRAM_BOT_USERNAME o TELEGRAM_BOT_TOKEN. Configúralos en el servidor.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json(codigo);
}

/** Revoca un chat. El código ya gastado no vuelve a servir. */
export async function DELETE(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const id = new URL(req.url).searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return NextResponse.json({ error: "Falta el id del vínculo." }, { status: 400 });
  }

  await revocarAdmin(id);
  return NextResponse.json({ ok: true });
}
