import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { categories, clasificacionCambios, places } from "@/lib/db/schema";
import {
  secundariaPermitida,
  validarClasificacion,
} from "@/lib/ficha/clasificacion";
import {
  categoriaVigente,
  esCategoria,
  type TipoNegocio,
} from "@/lib/ficha/tipos";
import { generateId } from "@/lib/utils";

/**
 * La puerta de escritura de la clasificación: alta, panel, admin y lote pasan
 * por aquí. El cliente manda el tipo (y, solo en «otro», la principal); el
 * servidor valida con `validarClasificacion`, traduce las claves a ids y deja
 * el cambio en `clasificacion_cambios`.
 */

export interface Clasificacion {
  tipo: TipoNegocio | null;
  principal: string | null;
  secundaria: string | null;
}

export type ClasificacionResuelta =
  | {
      ok: true;
      valor: {
        tipo: TipoNegocio;
        principal: string;
        secundaria: string | null;
      };
      columnas: {
        tipoNegocio: TipoNegocio;
        categoryId: string;
        categoriaSecundariaId: string | null;
      };
    }
  | { ok: false; error: string };

/** La clasificación guardada de un negocio, por claves. */
export async function clasificacionActual(
  id: string,
): Promise<Clasificacion | null> {
  const [fila] = await db
    .select({
      tipo: places.tipoNegocio,
      principal: categories.slug,
      secundariaId: places.categoriaSecundariaId,
    })
    .from(places)
    .leftJoin(categories, eq(places.categoryId, categories.id))
    .where(eq(places.id, id))
    .limit(1);
  if (!fila) return null;
  let secundaria: string | null = null;
  if (fila.secundariaId) {
    const [s] = await db
      .select({ slug: categories.slug })
      .from(categories)
      .where(eq(categories.id, fila.secundariaId))
      .limit(1);
    secundaria = s?.slug ?? null;
  }
  return {
    tipo: fila.tipo ?? null,
    principal: fila.principal ? categoriaVigente(fila.principal) : null,
    secundaria: secundaria ? categoriaVigente(secundaria) : null,
  };
}

/**
 * Valida y traduce a columnas. `actual` rellena lo que no viene: cambiar solo
 * el tipo conserva la secundaria si el tipo nuevo la admite, y la suelta si no
 * (no es un error del dueño: es la consecuencia de cambiar de tipo).
 */
export async function resolverClasificacion(
  entrada: { tipo: unknown; principal?: unknown; secundaria?: unknown },
  actual: Clasificacion | null = null,
): Promise<ClasificacionResuelta> {
  let secundaria = entrada.secundaria;
  if (secundaria === undefined) {
    secundaria = actual?.secundaria ?? null;
    const previa = validarClasificacion({
      tipo: entrada.tipo,
      principal: entrada.principal ?? actual?.principal,
    });
    if (
      previa.ok &&
      esCategoria(secundaria) &&
      !secundariaPermitida(
        previa.valor.tipo,
        previa.valor.principal,
        secundaria,
      )
    ) {
      secundaria = null;
    }
  }
  const r = validarClasificacion({
    tipo: entrada.tipo,
    principal: entrada.principal ?? actual?.principal,
    secundaria,
  });
  if (!r.ok) return r;

  const claves = [
    r.valor.principal,
    ...(r.valor.secundaria ? [r.valor.secundaria] : []),
  ];
  const filas = await db
    .select({ id: categories.id, slug: categories.slug })
    .from(categories)
    .where(inArray(categories.slug, claves));
  const id = (clave: string) => filas.find((f) => f.slug === clave)?.id ?? null;
  const categoryId = id(r.valor.principal);
  const categoriaSecundariaId = r.valor.secundaria
    ? id(r.valor.secundaria)
    : null;
  if (!categoryId || (r.valor.secundaria && !categoriaSecundariaId)) {
    return { ok: false, error: "Esa categoría no existe." };
  }
  return {
    ok: true,
    valor: r.valor,
    columnas: { tipoNegocio: r.valor.tipo, categoryId, categoriaSecundariaId },
  };
}

/** Deja el cambio en el historial, solo si algo cambió. Best-effort. */
export async function registrarCambioClasificacion(
  negocioId: string,
  antes: Clasificacion | null,
  despues: Clasificacion,
  autor: string,
  motivo: string,
): Promise<void> {
  if (
    antes &&
    antes.tipo === despues.tipo &&
    antes.principal === despues.principal &&
    antes.secundaria === despues.secundaria
  ) {
    return;
  }
  try {
    await db.insert(clasificacionCambios).values({
      id: generateId(),
      negocioId,
      tipoAntes: antes?.tipo ?? null,
      principalAntes: antes?.principal ?? null,
      secundariaAntes: antes?.secundaria ?? null,
      tipoDespues: despues.tipo,
      principalDespues: despues.principal,
      secundariaDespues: despues.secundaria,
      motivo,
      autor,
    });
  } catch (error) {
    /* El historial no puede tumbar el guardado: el cambio ya está hecho. */
    console.error("[clasificacion] no se pudo registrar el cambio", error);
  }
}
