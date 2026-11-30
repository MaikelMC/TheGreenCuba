import { and, count, eq, gte, inArray, notInArray, sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import {
  analyticsEvents,
  categories,
  eventosDiarios,
  pedidos,
  places,
  suscripciones,
  testimonios,
} from "@/lib/db/schema";
import { FILLER_PLACE_IDS } from "@/lib/places";
import { MODULOS, PACKS } from "@/lib/plans";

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

/** Los conteos crudos, antes del umbral. Todo en los últimos 30 días salvo `negocios`. */
export interface ConteosPublicos {
  /** Negocios publicados en el mapa (total, no del periodo). */
  negocios: number;
  /** Aperturas de fichas. */
  visitasFichas: number;
  /** Aperturas de cartas y catálogos (`/m/<slug>`). */
  aperturasCarta: number;
  /** Toques en «WhatsApp» desde fichas y cartas. */
  contactosWhatsapp: number;
  /** Búsquedas lanzadas en el mapa. */
  busquedas: number;
  /** Pedidos recibidos. */
  pedidos: number;
}

/** Cifras agregadas. `null` = no llega al umbral y no se pinta. */
export type CifrasPublicas = { [K in keyof ConteosPublicos]: number | null } & {
  /** Nombre del plan o módulo que más negocios tienen activo; `null` si
      ninguno lo tienen al menos `MIN_CONTRATOS` negocios. */
  servicioTop: string | null;
};

/** Días que cuentan las cifras del periodo. Ventana móvil: el día 1 no se vacía. */
export const DIAS_CIFRAS = 30;

export interface PruebaSocial {
  negocios: NegocioPruebaSocial[];
  testimonio: TestimonioPruebaSocial | null;
  cifras: CifrasPublicas;
}

const VACIA: PruebaSocial = {
  negocios: [],
  testimonio: null,
  cifras: {
    negocios: null,
    visitasFichas: null,
    aperturasCarta: null,
    contactosWhatsapp: null,
    busquedas: null,
    pedidos: null,
    servicioTop: null,
  },
};

/**
 * Aplica el umbral a las cifras: lo que no llega se queda en `null`.
 *
 * Es una función aparte y pura para poder probarla sin base de datos: la regla
 * —«mejor no enseñar 12 negocios, que parece que la app está vacía»— es del
 * producto, no de la consulta.
 */
export function aplicarUmbral(
  cifras: ConteosPublicos,
  umbral: number = UMBRAL_CIFRAS,
): { [K in keyof ConteosPublicos]: number | null } {
  const visible = (valor: number) => (valor >= umbral ? valor : null);
  return {
    negocios: visible(cifras.negocios),
    visitasFichas: visible(cifras.visitasFichas),
    aperturasCarta: visible(cifras.aperturasCarta),
    contactosWhatsapp: visible(cifras.contactosWhatsapp),
    busquedas: visible(cifras.busquedas),
    pedidos: visible(cifras.pedidos),
  };
}

/** Negocios que tienen que tener un servicio para llamarlo «el más contratado». */
export const MIN_CONTRATOS = 2;

/**
 * El servicio de pago que más negocios tienen activo: un plan (Esencial,
 * Publicidad Max, Pro) o un módulo suelto (Menú Pro, Reservas y pedidos…).
 * Cuenta negocios, no cobros: un negocio con Pro y Menú Pro suma uno a cada.
 * El plan gratis no cuenta, y un módulo con `hasta` ya pasado tampoco.
 */
export function servicioMasContratado(
  suscripciones: readonly {
    plan: string;
    modulos: readonly { clave: string; hasta: string | null }[];
  }[],
  ahora: Date,
  nombres: Record<string, string>,
  minimo: number = MIN_CONTRATOS,
): string | null {
  const cuenta = new Map<string, number>();
  const sumar = (clave: string) => cuenta.set(clave, (cuenta.get(clave) ?? 0) + 1);
  for (const s of suscripciones) {
    if (s.plan !== "gratis") sumar(s.plan);
    const vistos = new Set<string>();
    for (const m of s.modulos) {
      if (m.hasta && new Date(m.hasta) < ahora) continue;
      if (vistos.has(m.clave)) continue;
      vistos.add(m.clave);
      sumar(m.clave);
    }
  }
  let mejor: [string, number] | null = null;
  for (const [clave, n] of cuenta) {
    if (!nombres[clave]) continue;
    if (!mejor || n > mejor[1]) mejor = [clave, n];
  }
  return mejor && mejor[1] >= minimo ? nombres[mejor[0]]! : null;
}

async function leerPruebaSocial(): Promise<PruebaSocial> {
  const ahora = new Date();
  const desde = new Date(ahora.getTime() - DIAS_CIFRAS * 86_400_000);
  /* `eventos_diarios.fecha` es «YYYY-MM-DD» en UTC. */
  const desdeFecha = desde.toISOString().slice(0, 10);
  const relleno = [...FILLER_PLACE_IDS];

  const [negocios, citas, cuentaNegocios, eventos, busquedas, pedidosPeriodo, subs] =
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
      /* Ficha, carta y WhatsApp: la misma tabla que alimenta las
         estadísticas de cada dueño y el Top del mes. */
      db
        .select({
          tipo: eventosDiarios.tipo,
          total: sql<number>`coalesce(sum(${eventosDiarios.conteo}), 0)::int`,
        })
        .from(eventosDiarios)
        .where(
          and(
            gte(eventosDiarios.fecha, desdeFecha),
            inArray(eventosDiarios.tipo, ["vista_perfil", "vista_menu", "click_whatsapp"]),
          ),
        )
        .groupBy(eventosDiarios.tipo),
      db
        .select({ total: count() })
        .from(analyticsEvents)
        .where(
          and(
            eq(analyticsEvents.eventType, "search_performed"),
            gte(analyticsEvents.createdAt, desde),
          ),
        ),
      db
        .select({ total: count() })
        .from(pedidos)
        .where(gte(pedidos.createdAt, desde)),
      db
        .select({ plan: suscripciones.plan, modulos: suscripciones.modulos })
        .from(suscripciones)
        .where(eq(suscripciones.estado, "activa")),
    ]);

  const porTipo = new Map(eventos.map((e) => [e.tipo, Number(e.total)]));
  const nombres: Record<string, string> = {
    ...Object.fromEntries(
      Object.entries(PACKS).map(([clave, pack]) => [clave, pack.nombre]),
    ),
    ...Object.fromEntries(
      Object.entries(MODULOS).map(([clave, modulo]) => [clave, modulo.nombre]),
    ),
  };

  const cifras: CifrasPublicas = {
    ...aplicarUmbral({
      negocios: Number(cuentaNegocios[0]?.total ?? 0),
      visitasFichas: porTipo.get("vista_perfil") ?? 0,
      aperturasCarta: porTipo.get("vista_menu") ?? 0,
      contactosWhatsapp: porTipo.get("click_whatsapp") ?? 0,
      busquedas: Number(busquedas[0]?.total ?? 0),
      pedidos: Number(pedidosPeriodo[0]?.total ?? 0),
    }),
    servicioTop: servicioMasContratado(subs, ahora, nombres),
  };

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
