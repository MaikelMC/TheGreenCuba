import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getAppUser } from "@/lib/auth/user";
import { db } from "@/lib/db";
import { businessOwners, places } from "@/lib/db/schema";
import { enGraciaDe } from "@/lib/plans-server";

/**
 * Lo que la ventana de vencimiento le enseña al dueño al abrir la app.
 *
 * Por cada negocio del que es **dueño** (no editor: la cuenta la paga el
 * dueño), lo que ya venció pero sigue funcionando por la gracia: la prueba, el
 * plan, cada módulo y el pack a medida. Sin sesión, sin negocios o sin nada
 * vencido, la lista va vacía y la ventana no se abre.
 *
 * Se calcula en el servidor —las fechas y los permisos viven aquí— y nunca se
 * cachea: cambia en cuanto el dueño paga.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const usuario = await getAppUser().catch(() => null);
  if (!usuario) return NextResponse.json({ avisos: [] });

  const negocios = await db
    .select({ id: places.id, nombre: places.name })
    .from(businessOwners)
    .innerJoin(places, eq(places.id, businessOwners.placeId))
    .where(and(eq(businessOwners.userId, usuario.id), eq(businessOwners.role, "owner")))
    .catch(() => []);

  const avisos = (
    await Promise.all(
      negocios.map(async (negocio) => {
        const items = await enGraciaDe(negocio.id).catch(() => []);
        return items.length === 0
          ? null
          : {
              negocioId: negocio.id,
              negocio: negocio.nombre,
              items: items.map((item) => ({
                concepto: item.concepto,
                nombre: item.nombre,
                vencio: item.vencio.toISOString(),
                hasta: item.hasta.toISOString(),
              })),
            };
      }),
    )
  ).filter((aviso) => aviso !== null);

  return NextResponse.json(
    { avisos },
    { headers: { "Cache-Control": "no-store" } },
  );
}
