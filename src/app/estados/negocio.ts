import { and, asc, eq } from "drizzle-orm";
import { cookies } from "next/headers";

import type { AppUser } from "@/lib/auth/user";
import { db } from "@/lib/db";
import { businessOwners, places } from "@/lib/db/schema";
import { normalizarPermisos } from "@/lib/permisos-negocio";

/**
 * El negocio con estados al que puede entrar esta cuenta.
 *
 * Vive aquí y no dentro de la página porque `/estados` y `/estados/marca`
 * tienen que resolver exactamente la misma regla: dueño, o trabajador con el
 * permiso `estados`; administrador, siempre. Duplicarla sería la forma más
 * rápida de que una de las dos pantallas dejara entrar a quien la otra no.
 */

export type FilaNegocio = {
  id: string;
  nombre: string;
  slug: string;
  province: string | null;
  logoUrl: string | null;
  colorMarca: string | null;
  plantillasV2: boolean;
  fase2: boolean;
  rol?: "owner" | "manager" | "editor";
  permisos?: string[];
};

const CAMPOS = {
  id: places.id,
  nombre: places.name,
  slug: places.slug,
  province: places.province,
  logoUrl: places.logoUrl,
  colorMarca: places.colorMarca,
  plantillasV2: places.estadosPlantillasV2,
  fase2: places.estadosFase2,
};

/**
 * El primer negocio con el servicio activo al que esta cuenta puede entrar.
 *
 * `requiereFase2` filtra por el flag de la fase 2; con él apagado, la pantalla
 * de la marca no tiene nada que enseñar. Se limita a 10 candidatos: un dueño
 * normal tiene uno o dos, y un administrador no necesita recorrer la base.
 */
/** El último negocio con el que se abrió `/estados` (lo escribe el cliente). */
export const COOKIE_NEGOCIO_ESTADOS = "lv_estados_negocio";

export async function negocioConEstados(
  user: AppUser,
  pedido?: string,
  requiereFase2 = false,
): Promise<FilaNegocio | null> {
  if (pedido) return buscarNegocio(user, pedido, requiereFase2);

  /* Sin `?negocio=` (icono instalado, enlace antiguo) se vuelve al último que se
     usó; si ese ya no sirve, al primero de siempre. Sin esto, un administrador
     que cambia de negocio caía siempre en el primero por orden alfabético. */
  const ultimo = (await cookies()).get(COOKIE_NEGOCIO_ESTADOS)?.value?.trim();
  if (ultimo) {
    const fila = await buscarNegocio(user, ultimo, requiereFase2);
    if (fila) return fila;
  }
  return buscarNegocio(user, undefined, requiereFase2);
}

async function buscarNegocio(
  user: AppUser,
  pedido: string | undefined,
  requiereFase2: boolean,
): Promise<FilaNegocio | null> {
  const esAdmin = user.role === "admin";
  const filtro = and(
    eq(places.estadosWhatsappActivo, true),
    requiereFase2 ? eq(places.estadosFase2, true) : undefined,
    pedido ? eq(places.id, pedido) : undefined,
  );

  const filas = esAdmin
    ? await db
        .select(CAMPOS)
        .from(places)
        .where(filtro)
        .orderBy(asc(places.name))
        .limit(10)
    : await db
        .select({
          ...CAMPOS,
          rol: businessOwners.role,
          permisos: businessOwners.permissions,
        })
        .from(businessOwners)
        .innerJoin(places, eq(places.id, businessOwners.placeId))
        .where(and(eq(businessOwners.userId, user.id), filtro))
        .orderBy(asc(places.name))
        .limit(10);

  for (const fila of filas as FilaNegocio[]) {
    if (esAdmin) return fila;
    if (fila.rol === "owner") return fila;
    if (normalizarPermisos(fila.permisos).includes("estados")) return fila;
  }

  return null;
}
