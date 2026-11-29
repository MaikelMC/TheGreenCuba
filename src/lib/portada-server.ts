import { estadoAhora } from "@/lib/ficha/horario";
import { listCategories, listPlaces } from "@/lib/db/queries";
import { FILLER_PLACE_IDS } from "@/lib/places";
import { isOpenNow } from "@/lib/place-filters";
import { leerRanking, ultimoPeriodo, type PuestoPublico } from "@/lib/ranking-server";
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
  /** La URL de su ficha (`/<provincia>/<slug>`). */
  href: string;
  name: string;
  category: string;
  barrio: string;
  city: string;
  province: string;
  logoUrl: string | null;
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

export interface Portada {
  ciudad: string;
  abiertos: LugarPortada[];
  cerrados: LugarPortada[];
  categorias: CategoriaPortada[];
  provincias: string[];
  ranking: PuestoPublico[];
}

const VACIA: Portada = {
  ciudad: CIUDAD_POR_DEFECTO,
  abiertos: [],
  cerrados: [],
  categorias: [],
  provincias: [],
  ranking: [],
};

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
    href: fichaPath(place, categorias),
    name: place.name,
    category: place.category,
    barrio: place.barrio ?? "",
    city: place.city ?? "",
    province: place.province ?? "",
    logoUrl: place.logoUrl ?? null,
    colorMarca: place.colorMarca ?? null,
    abierto,
    horarioTexto: horarioTexto(place, abierto),
  };
}

/**
 * El ranking del último mes calculado, con un puesto por negocio.
 *
 * Un negocio puede ganar en su categoría **y** su municipio, y en el carril no
 * se quiere la misma tarjeta dos veces. Se toma el primero de sus puestos, que
 * es el que ya viene ordenado por posición.
 */
function unPuestoPorNegocio(puestos: PuestoPublico[]): PuestoPublico[] {
  const vistos = new Set<string>();
  const unicos: PuestoPublico[] = [];
  for (const puesto of puestos) {
    if (vistos.has(puesto.negocioId)) continue;
    vistos.add(puesto.negocioId);
    unicos.push(puesto);
  }
  return unicos;
}

export async function cargarPortada(): Promise<Portada> {
  try {
    const now = new Date();
    const [lugares, categorias, periodo] = await Promise.all([
      listPlaces({ onlyActive: true, limit: 200 }),
      listCategories(),
      ultimoPeriodo(),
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

    const ranking = periodo
      ? unPuestoPorNegocio(await leerRanking(periodo)).slice(0, 10)
      : [];

    return {
      ciudad: CIUDAD_POR_DEFECTO,
      abiertos,
      cerrados,
      categorias: categoriasPortada.slice(0, 8),
      provincias,
      ranking,
    };
  } catch (error) {
    console.error("[portada]", error);
    return VACIA;
  }
}
