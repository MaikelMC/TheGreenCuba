import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-server";
import {
  enviarRecordatoriosDePackMedida,
  enviarRecordatoriosDePago,
} from "@/lib/recordatorios-pago-server";

/**
 * El recordatorio mensual de pago (crontab del VPS, una vez al día).
 *
 * Cubre los dos conceptos que vencen por su cuenta: el **plan** de la ficha
 * (`suscripciones`) y los **packs a medida** (`packs_medida`). Cada uno lleva su
 * propio `concepto` en `recordatorios_pago`, así que un aviso de pack no pisa ni
 * duplica el del plan aunque caigan el mismo día.
 *
 * Es idempotente por construcción: la tabla `recordatorios_pago` guarda qué
 * aviso salió por negocio, fecha y concepto, así que lanzarlo dos veces el mismo
 * día —o a mano desde el panel— no duplica correos. Se puede llamar con
 * `Authorization: Bearer $CRON_SECRET` (lo pone el crontab del VPS) o con `x-admin-key` /
 * sesión de administrador para probarlo desde fuera.
 *
 * La respuesta lleva el recuento y no los destinatarios: sirve para saber si el
 * trabajo corrió y cuánto envió, sin filtrar correos de dueños al log.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const authorized =
    (secret
      ? req.headers.get("authorization") === `Bearer ${secret}`
      : false) || (await isAdminRequest(req));

  if (!authorized) {
    return NextResponse.json(
      { ok: false, error: "No autorizado" },
      { status: 401 },
    );
  }

  try {
    const plan = await enviarRecordatoriosDePago();
    const packs = await enviarRecordatoriosDePackMedida();

    /* Un solo resumen para el cron: los dos conceptos comparten forma. Se
       suman sus contadores y se devuelven también por separado para poder
       distinguir un fallo de planes de uno de packs. */
    const resumen = {
      revisados: plan.revisados + packs.revisados,
      avisados: plan.avisados + packs.avisados,
      push: plan.push + packs.push,
      emails: plan.emails + packs.emails,
      pendientes: plan.pendientes + packs.pendientes,
    };

    return NextResponse.json({ ok: true, ...resumen, plan, packs });
  } catch (error) {
    console.error(
      "[cron/recordatorios]",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json(
      { ok: false, error: "Falló el envío de recordatorios de pago" },
      { status: 500 },
    );
  }
}
