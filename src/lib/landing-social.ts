import { and, count, eq, gte, notInArray } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import {
  analyticsEvents,
  categories,
  pedidos,
  places,
  testimonios,
} from "@/lib/db/schema";
import { FILLER_PLACE_IDS } from "@/lib/places";

/**
 * La prueba social de la landing, resuelta en el servidor.
 *
 * Solo entra un negocio cuando la administración registró su permiso
 * (`places.mostrar_en_landing`) y el negocio está publicado de verdad. Los
 * testimonios exigen además su propio `permiso`: la cita y el logo son dos
 * autorizaciones distintas y la landing no puede dar por hecha la segunda.
 *
 * Todo va cacheado cinco minutos —es contenido de portada que no cambia de un
 * minuto a otro—, y si la base no contesta se devuelve vacío: el landing se pinta
 * sin la sección, que es mejor que romperse.
 */

const CACHE_TTL_S = 300;

/** Umbral por debajo del cual una cifra no se enseña. Configurable. */
export const UMBRAL_CIFRAS = (() => {
  const valor = Number(process.env.LANDING_UMBRAL_CIFRAS);
  return Number.isFinite(valor) && valor >= 0 ? valor : 50;
})();

export interface NegocioPruebaSocial {
  id: string;
  name: string;
  slug: string;
  category: string;
  city: string;
  province: string;
  logoUrl: string | null;
  /** Color de marca de la paleta, para las iniciales cuando no hay logo. */
  colorMarca: string | null;
}

export interface TestimonioPruebaSocial {
  id: string;
  texto: string;
  autor: string;
  negocioNombre: string;
  negocioSlug: string;
  ciudad: string;
}

/** Cifras agregadas. `null` = no llega al umbral y no se pinta. */
export interface CifrasPublicas {
  negocios: number | null;
  visitasMes: number | null;
  pedidosMes: number | null;
}

export interface PruebaSocial {
  negocios: NegocioPruebaSocial[];
  testimonio: TestimonioPruebaSocial | null;
  cifras: CifrasPublicas;
}

const VACIA: PruebaSocial = {
  negocios: [],
  testimonio: null,
  cifras: { negocios: null, visitasMes: null, pedidosMes: null },
};

/**
 * Aplica el umbral a las cifras: lo que no llega se queda en `null`.
 *
 * Es una función aparte y pura para poder probarla sin base de datos: la regla
 * —«mejor no enseñar 12 negocios, que parece que la app está vacía»— es del
 * producto, no de la consulta.
 */
export function aplicarUmbral(
  cifras: { negocios: number; visitasMes: number; pedidosMes: number },
  umbral: number = UMBRAL_CIFRAS,
): CifrasPublicas {
  const visible = (valor: number) => (valor >= umbral ? valor : null);
  return {
    negocios: visible(cifras.negocios),
    visitasMes: visible(cifras.visitasMes),
    pedidosMes: visible(cifras.pedidosMes),
  };
}

function inicioDeMes(ahora: Date): Date {
  return new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), 1));
}

async function leerPruebaSocial(): Promise<PruebaSocial> {
  const ahora = new Date();
  const desde = inicioDeMes(ahora);
  const relleno = [...FILLER_PLACE_IDS];

  const [negocios, citas, cuentaNegocios, visitas, pedidosMes] =
    await Promise.all([
      db
        .select({
          id: places.id,
          name: places.name,
          slug: places.slug,
          city: places.city,
          province: places.province,
          logoUrl: places.logoUrl,
          colorMarca: places.colorMarca,
          category: categories.name,
        })
        .from(places)
        .innerJoin(categories, eq(categories.id, places.categoryId))
        .where(
          and(
            eq(places.mostrarEnLanding, true),
            eq(places.isActive, true),
            eq(places.reviewStatus, "approved"),
            notInArray(places.id, relleno),
          ),
        )
        .orderBy(places.name)
        /* Todos los que dieron permiso: van en el carrusel de tres filas de
           /negocios. El tope es solo de seguridad para el peso de la página. */
        .limit(60),
      db
        .select({
          id: testimonios.id,
          texto: testimonios.texto,
          autor: testimonios.autor,
          negocioNombre: places.name,
          negocioSlug: places.slug,
          ciudad: places.city,
        })
        .from(testimonios)
        .innerJoin(places, eq(places.id, testimonios.negocioId))
        .where(
          and(
            eq(testimonios.permiso, true),
            eq(places.mostrarEnLanding, true),
            eq(places.isActive, true),
            eq(places.reviewStatus, "approved"),
          ),
        )
        .orderBy(testimonios.permisoEn)
        .limit(1),
      db
        .select({ total: count() })
        .from(places)
        .where(
          and(
            eq(places.isActive, true),
            eq(places.reviewStatus, "approved"),
            notInArray(places.id, relleno),
          ),
        ),
      db
        .select({ total: count() })
        .from(analyticsEvents)
        .where(
          and(
            eq(analyticsEvents.eventType, "business_viewed"),
            gte(analyticsEvents.createdAt, desde),
          ),
        ),
      db
        .select({ total: count() })
        .from(pedidos)
        .where(gte(pedidos.createdAt, desde)),
    ]);

  const cifras = aplicarUmbral({
    negocios: Number(cuentaNegocios[0]?.total ?? 0),
    visitasMes: Number(visitas[0]?.total ?? 0),
    pedidosMes: Number(pedidosMes[0]?.total ?? 0),
  });

  return {
    negocios,
    /* Un solo testimonio: la sección es una cita, no un muro de citas. */
    testimonio: citas[0] ?? null,
    cifras,
  };
}

const cacheada =
  process.env.NODE_ENV === "production"
    ? unstable_cache(leerPruebaSocial, ["landing-prueba-social"], {
        revalidate: CACHE_TTL_S,
      })
    : leerPruebaSocial;

/** La prueba social vigente. Nunca lanza: sin datos, vacía. */
export async function cargarPruebaSocial(): Promise<PruebaSocial> {
  try {
    return await cacheada();
  } catch (error) {
    console.error("[landing-prueba-social]", error);
    return VACIA;
  }
}

/** Lo que la landing puede afirmar de las cifras, ya filtrado por umbral. */
export async function cargarCifrasPublicas(): Promise<CifrasPublicas> {
  return (await cargarPruebaSocial()).cifras;
}
