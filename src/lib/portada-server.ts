import { estadoAhora } from "@/lib/ficha/horario";
import { listCategories, listPlaces } from "@/lib/db/queries";
import { FILLER_PLACE_IDS } from "@/lib/places";
import { isOpenNow, reparteADomicilio } from "@/lib/place-filters";
import { and, gte, inArray, sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { PORTADA } from "@/content/portada";
import { ordenarDomicilio, ordenarPorInteracciones } from "@/lib/portada-orden";
import { db } from "@/lib/db";
import { eventosDiarios } from "@/lib/db/schema";
import type { UserPlace } from "@/lib/places-store";
import { provinciaDeSlog } from "@/lib/map/provincias";
import {
  categoryPath,
  fichaPath,
  provinceCategoryPath,
} from "@/lib/structured-data";
import { slugify } from "@/lib/utils";

/**
 * Los datos de la portada para quien busca.
 *
 * Todo sale de lo que hay publicado: catálogo, horarios y ranking. Nada se
 * inventa y nada se rellena con ejemplos. Si una parte no se puede leer —la
 * base no contesta, el ranking aún no se calculó—, esa sección llega vacía y la
 * portada la omite; el resto de la página se pinta igual.
 *
 * La ciudad por defecto es Santiago de Cuba, que es donde está el grueso del
 * catálogo. No se pide ubicación para pintar la portada: se cambia desde el
 * mapa, en un toque.
 */

export const CIUDAD_POR_DEFECTO = "Santiago de Cuba";
/** Tres fichas abiertas: las que caben sin que la sección sea una lista. */
export const MAX_ABIERTOS = 3;

export interface LugarPortada {
  id: string;
  slug: string;
  /** La URL de su ficha (`/<provincia>/<slug>`). */
  href: string;
  /** Reparte a domicilio: el mismo dato que el filtro «A domicilio» del mapa. */
  aDomicilio: boolean;
  name: string;
  category: string;
  barrio: string;
  city: string;
  province: string;
  logoUrl: string | null;
  /** La foto de portada del negocio (o la primera), para la tarjeta. */
  foto: string | null;
  colorMarca: string | null;
  abierto: boolean;
  /** «Cierra a las 18:00» o «Hoy cerrado», ya en palabras. */
  horarioTexto: string;
}

export interface CategoriaPortada {
  label: string;
  /** El listado de la categoría en la ciudad, o en toda Cuba si la ciudad no tiene fichas. */
  href: string;
  icon: string;
  total: number;
}

/** Un negocio con su puesto por interacciones de los últimos 30 días. */
export interface LugarTop extends LugarPortada {
  posicion: number;
  interacciones: number;
}

export interface Portada {
  ciudad: string;
  abiertos: LugarPortada[];
  cerrados: LugarPortada[];
  categorias: CategoriaPortada[];
  provincias: string[];
  /** Todos los publicados con alguna interacción, de más a menos. */
  top: LugarTop[];
  /** Los que reparten a domicilio, el destacado primero (ver `content/portada.ts`). */
  domicilio: LugarTop[];
  /** `true` si el primero de `domicilio` es de verdad el de más interacciones. */
  domicilioPrimeroEsTop: boolean;
  /** Todos los negocios con foto para el carrusel del hero, los más vistos primero. */
  fotosHero: LugarTop[];
}

const VACIA: Portada = {
  ciudad: CIUDAD_POR_DEFECTO,
  abiertos: [],
  cerrados: [],
  categorias: [],
  provincias: [],
  top: [],
  domicilio: [],
  domicilioPrimeroEsTop: false,
  fotosHero: [],
};

/** Días que cuenta el «Top del mes» de la portada. */
const DIAS_TOP = 30;

/**
 * Qué gestos cuentan para el «Top del mes» de la portada: abrir la ficha o la
 * carta, y tocar WhatsApp, llamar, cómo llegar, reservar o seguir.
 *
 * **`producto_visto` queda fuera a propósito.** No es una interacción con el
 * negocio: es una tarjeta de producto entrando en pantalla al hacer scroll, y
 * contarla premiaba al negocio con la carta más larga y no al más visitado.
 * El podio mensual siempre midió visitas únicas; esto acerca la portada a esa
 * misma idea.
 */
const TIPOS_INTERACCION = [
  "vista_perfil",
  "vista_menu",
  "click_whatsapp",
  "click_llamar",
  "click_como_llegar",
  "click_reserva",
  "click_seguidor",
] as const;

/**
 * Interacciones por negocio en los últimos 30 días, solo de los gestos de
 * `TIPOS_INTERACCION`. Es la suma de `conteo` de `eventos_diarios`, la misma
 * tabla que alimenta las estadísticas del panel del dueño. Cacheada una hora:
 * es un orden, no un marcador en vivo.
 */
const interaccionesRecientes = unstable_cache(
  async (): Promise<[string, number][]> => {
    const desde = new Date(Date.now() - DIAS_TOP * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const filas = await db
      .select({
        negocioId: eventosDiarios.negocioId,
        total: sql<number>`coalesce(sum(${eventosDiarios.conteo}), 0)::int`,
      })
      .from(eventosDiarios)
      .where(
        and(
          gte(eventosDiarios.fecha, desde),
          inArray(eventosDiarios.tipo, [...TIPOS_INTERACCION]),
        ),
      )
      .groupBy(eventosDiarios.negocioId);
    return filas.map((fila) => [fila.negocioId, Number(fila.total)]);
  },
  /* La clave lleva `v2` para no reutilizar la caché vieja, que sumaba también
     `producto_visto`; sin cambiarla, el número nuevo tardaría en verse. */
  ["portada-interacciones-30d-v2"],
  { revalidate: 3600 },
);

/** Sin tildes y en minúsculas: «Santiago» y «santiago» son la misma ciudad. */
function normalizar(valor: string | null | undefined): string {
  return (valor ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

function estaAbierto(place: UserPlace, now: Date): boolean {
  if (place.horario) {
    return (
      estadoAhora({
        horario: place.horario,
        schedule: place.schedule,
        status: place.status,
        now,
      }) === "abierto"
    );
  }
  return isOpenNow(place.schedule, now);
}

/** Lo que la tarjeta dice del horario, sin prometer una apertura que no está. */
function horarioTexto(place: UserPlace, abierto: boolean): string {
  if (!abierto) return "Cerrado ahora · mira su horario";
  const texto = place.schedule?.trim();
  return texto ? texto : "Abierto ahora";
}

function aLugar(
  place: UserPlace,
  now: Date,
  categorias: ReadonlySet<string>,
): LugarPortada {
  const abierto = estaAbierto(place, now);
  return {
    id: place.id,
    slug: place.slug,
    href: fichaPath(place, categorias),
    aDomicilio: reparteADomicilio(place),
    name: place.name,
    category: place.category,
    barrio: place.barrio ?? "",
    city: place.city ?? "",
    province: place.province ?? "",
    logoUrl: place.logoUrl ?? null,
    foto: (place.photos?.find((p) => p.isCover) ?? place.photos?.[0])?.url ?? null,
    colorMarca: place.colorMarca ?? null,
    abierto,
    horarioTexto: horarioTexto(place, abierto),
  };
}

export async function cargarPortada(): Promise<Portada> {
  try {
    const now = new Date();
    const [lugares, categorias, interacciones] = await Promise.all([
      listPlaces({ onlyActive: true, limit: 200 }),
      listCategories(),
      interaccionesRecientes().catch(() => [] as [string, number][]),
    ]);

    const publicados = lugares.filter(
      (p) =>
        p.reviewStatus === "approved" &&
        p.status === "active" &&
        !FILLER_PLACE_IDS.has(p.id),
    );

    const deCiudad = publicados.filter(
      (p) =>
        normalizar(p.city) === normalizar(CIUDAD_POR_DEFECTO) ||
        normalizar(p.province) === normalizar(CIUDAD_POR_DEFECTO),
    );
    /* Si la ciudad no tuviera nada, se enseña el catálogo entero: una sección
       vacía por un filtro de ciudad es peor que una sección con negocios de
       otra provincia, y la tarjeta dice de dónde es cada uno. */
    const ambito = deCiudad.length > 0 ? deCiudad : publicados;

    const slugsCategorias = new Set(categorias.map((categoria) => categoria.value));
    const ordenados = ambito.map((p) => aLugar(p, now, slugsCategorias));
    const abiertos = ordenados.filter((p) => p.abierto).slice(0, MAX_ABIERTOS);
    const cerrados = ordenados.filter((p) => !p.abierto).slice(0, MAX_ABIERTOS);

    /* «Explora [ciudad]»: las categorías con negocios en la provincia de la
       ciudad, de la que más a la que menos, enlazadas a su listado
       (`/santiago-de-cuba/cafeteria`). Se cuentan las mismas fichas que pinta
       ese listado —aprobadas, de esa provincia—, así que ningún enlace lleva a
       un 404. Si la provincia no tuviera nada, se cuenta toda Cuba y se enlaza
       al listado nacional de la categoría. */
    const provinciaSlug = slugify(CIUDAD_POR_DEFECTO);
    const deProvincia = lugares.filter(
      (p) =>
        p.reviewStatus === "approved" &&
        !FILLER_PLACE_IDS.has(p.id) &&
        slugify(p.province ?? "") === provinciaSlug,
    );
    const enProvincia = deProvincia.length > 0;
    const porCategoria = new Map<string, number>();
    for (const place of enProvincia ? deProvincia : publicados) {
      porCategoria.set(place.category, (porCategoria.get(place.category) ?? 0) + 1);
    }
    const categoriasPortada: CategoriaPortada[] = [];
    for (const categoria of categorias) {
      const total = porCategoria.get(categoria.label) ?? 0;
      if (total > 0) {
        categoriasPortada.push({
          label: categoria.label,
          href: enProvincia
            ? provinceCategoryPath(categoria.value, provinciaSlug)
            : categoryPath(categoria.value),
          icon: categoria.icon ?? "MapPin",
          total,
        });
      }
    }
    categoriasPortada.sort((a, b) => b.total - a.total);

    /* «Otras provincias»: las que tienen página (provincia real con fichas),
       sin la de la ciudad, que ya es la de arriba. */
    const provincias = Array.from(
      new Set(publicados.map((p) => p.province).filter((p): p is string => Boolean(p))),
    )
      .filter((p) => {
        const slug = slugify(p);
        return slug !== provinciaSlug && provinciaDeSlog(slug) !== null;
      })
      .sort((a, b) => a.localeCompare(b, "es"));

    /* «Top del mes»: todos los publicados con alguna interacción en 30 días,
       de más a menos. Los que no tienen ninguna no entran: un «Top» con cero
       visitas sería decir algo que no pasó. */
    const porInteracciones = ordenarPorInteracciones(
      publicados.map((p) => aLugar(p, now, slugsCategorias)),
      new Map(interacciones),
    );
    const top = porInteracciones.filter((lugar) => lugar.interacciones > 0);
    const domicilio = ordenarDomicilio(porInteracciones, PORTADA.destacadoDomicilio);

    return {
      ciudad: CIUDAD_POR_DEFECTO,
      abiertos,
      cerrados,
      categorias: categoriasPortada.slice(0, 8),
      provincias,
      top,
      domicilio: domicilio.lista,
      domicilioPrimeroEsTop: domicilio.primeroEsTop,
      fotosHero: porInteracciones.filter((lugar) => lugar.foto),
    };
  } catch (error) {
    console.error("[portada]", error);
    return VACIA;
  }
}
