import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  inArray,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { enCategoria } from "@/lib/ficha/clasificacion";
import { categoriaVigente } from "@/lib/ficha/tipos";
import { revalidateTag, unstable_cache } from "next/cache";
import { cargarCatalogo } from "@/lib/catalogo-server";
import { db } from "@/lib/db";
import {
  businessOwners,
  categories,
  ofertas,
  placeImages,
  placeMetrics,
  places,
  rankingMensual,
  reviews,
  savedPlaces,
  suscripciones,
  users,
} from "@/lib/db/schema";
import type { ModuloGuardado } from "@/lib/db/schema/suscripciones";
import { DEV_PLACE_ID, devPlace, devPlaceEnabled } from "@/lib/dev-place";
import { conSelloVerificado, getDevPlaceFor } from "@/lib/dev-place-server";
import type { UserPlaceOferta, UserPlacePhoto } from "@/lib/places-store";
import { cartasPorNegocio, productosDe } from "@/lib/productos-server";
import { aSuscripcion, type Suscripcion } from "@/lib/plans";
import {
  toBusinessCategory,
  toUserPlace,
  type PlaceRow,
  type PlaceRowWithCategory,
} from "./mappers";

/**
 * Las consultas que comparten las rutas de API.
 *
 * Están juntas y no repartidas por cada `route.ts` porque las usan las tres
 * —listar, leer una, crear, editar— y la traducción de fila a tipo de cliente
 * tiene que ocurrir en un solo sitio. Las rutas se quedan con lo suyo: validar
 * la entrada y decidir el código de estado.
 */

/**
 * Etiqueta con la que se invalida el catálogo cacheado.
 *
 * **Todo el que escriba en `places`, `categories` o `place_images` tiene que
 * llamar a `invalidarCatalogo()` antes de responder.** Si se olvida, el cambio
 * no se ve hasta que caduque el TTL —cinco minutos— y el síntoma es un panel
 * que dice «guardado» y sigue enseñando lo viejo.
 *
 * La etiqueta es una sola para las tres tablas y no una por tabla: el catálogo
 * se lee entero y se sirve entero, así que separarlas solo daría pie a
 * invalidar de menos.
 */
export const CATALOG_TAG = "catalog";

/**
 * Invalida de verdad el catálogo cacheado, para la siguiente lectura.
 *
 * **`{ expire: 0 }` y no `"max"`.** El perfil «max» marca la etiqueta como
 * *stale* (`stale = ahora`, `expired = ahora + un año`), no como caducada: la
 * siguiente lectura recibe el dato viejo y la fresca se genera en segundo
 * plano, así que el primero que entra tras un cambio —el dueño abriendo su
 * carta desde el panel— ve justo lo de antes. Con `expire: 0` la etiqueta
 * nace caducada y esa lectura ya va a la base. Se comprobó en el código
 * instalado: `server/lib/cache-handlers/default.js` (`updateTags`) y
 * `server/lib/incremental-cache/tags-manifest.external.js`
 * (`areTagsExpired`). `updateTag` no sirve aquí: exige una Server Action y
 * estas llamadas viven en `route.ts`.
 */
export function invalidarCatalogo(): void {
  revalidateTag(CATALOG_TAG, { expire: 0 });
}

/** Cuánto aguanta una entrada sin que nadie la invalide. */
const CACHE_TTL_S = 300;

/**
 * Envuelve una lectura del catálogo para que no se repita contra la base.
 *
 * El catálogo son 31 filas que cambian cuando un administrador entra al panel, y
 * se leen en **cada** carga de página: la lista del home, el mapa, cada ficha,
 * el panel y el `sitemap`. Sin esto, mil visitas son mil consultas para devolver
 * exactamente lo mismo. Con esto la base se toca una vez cada cinco minutos por
 * mucho tráfico que haya.
 *
 * **En desarrollo no se cachea**, a propósito. Aquí el catálogo se toca a mano
 * —`npm run db:seed`, un `UPDATE` a mano en la base— y con la caché puesta
 * esos cambios tardarían hasta cinco minutos en verse, sin ningún síntoma que lo
 * explique: se busca el fallo en el `insert`, no en una caché que nadie
 * recuerda. La caché es para producción, que es donde está el tráfico.
 *
 * Las funciones pasan a ser `const` con función flecha porque `unstable_cache`
 * recibe la función como valor, no como declaración.
 */
function cached<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
  key: string,
): (...args: A) => Promise<R> {
  if (process.env.NODE_ENV !== "production") return fn;
  return unstable_cache(fn, [key], {
    tags: [CATALOG_TAG],
    revalidate: CACHE_TTL_S,
  });
}

/**
 * Todas las columnas de `places` menos `embedding`.
 *
 * El vector son 1024 números por negocio y **no lo lee nadie de aquí**:
 * `toUserPlace` lo tiraba en cuanto llegaba. Traerlo costaba en torno a medio
 * mega por carga del catálogo —treinta negocios— viajando de la base al servidor en
 * cada visita, y en esta red un cuerpo así se corta a mitad: es el `ECONNRESET`
 * que dejaba el mapa sin pines. La búsqueda por IA no pasa por aquí; consulta el
 * vector en su propia ruta.
 */
const { embedding: _embedding, ...PLACE_COLUMNS } = getTableColumns(places);

/**
 * Las cuatro columnas que deciden el plan, tal como las devuelve el `leftJoin`.
 *
 * Todas admiten `null` porque sin coincidencia el join las devuelve así; quien
 * las normaliza es `unwrap`.
 */
type SuscripcionRow = {
  plan: Suscripcion["plan"] | null;
  estado: Suscripcion["estado"] | null;
  trialHasta: Date | null;
  venceEn: Date | null;
  /* Los módulos sueltos llegan ya como `jsonb`, así que aquí son el tipo de la
     columna y no el que resuelve `aSuscripcion` —con las fechas en `Date`—. */
  modulos: ModuloGuardado[] | null;
} | null;

const SELECT_WITH_CATEGORY = {
  place: PLACE_COLUMNS,
  categoryName: categories.name,
  /* La clave de la principal y la de la secundaria: el cliente filtra y elige
     icono por clave, no por el nombre, que el admin puede cambiar. */
  categoriaClave: categories.slug,
  categoriaSecundariaClave: sql<string | null>`(
    select c2.slug from ${categories} c2 where c2.id = ${places.categoriaSecundariaId}
  )`,
  /* La suscripción se trae **con el catálogo** y no en una consulta aparte: es
     una fila por negocio (`suscripciones_negocio_unique`), así que el join no
     duplica nada, y sin ella el sello verificado no se podría decidir al pintar
     la lista. Va por `negocioId` y no por `places.plan`, que es otro dato —qué
     eligió el dueño al darse de alta— y no dice nada de los permisos. */
  suscripcion: {
    plan: suscripciones.plan,
    estado: suscripciones.estado,
    trialHasta: suscripciones.trialHasta,
    venceEn: suscripciones.venceEn,
    /* Los módulos sueltos viajan con el catálogo por el mismo motivo que el
       pack: sin ellos la ficha no puede decidir qué funciones tiene el negocio.
       Cabe en el mismo viaje porque es una columna de la misma fila. */
    modulos: suscripciones.modulos,
  },
  /* La insignia «Top del mes» en la misma consulta que el resto del catálogo.
     Va como `exists` y no como un segundo viaje por negocio porque la lista
     pinta treinta fichas de golpe: treinta consultas para saber quién ganó el
     mes sería justo lo que el catálogo cacheado existe para evitar. El `max`
     del periodo deja «el último mes calculado», que es el que enseña la
     insignia —el job cierra un mes al empezar el siguiente—. */
  topDelMes: sql<boolean>`exists (
    select 1 from ${rankingMensual}
    where ${rankingMensual.negocioId} = ${places.id}
      and ${rankingMensual.periodo} = (select max(${rankingMensual.periodo}) from ${rankingMensual})
  )`,
};

function unwrap(row: {
  place: PlaceRow;
  categoryName: string | null;
  categoriaClave: string | null;
  categoriaSecundariaClave: string | null;
  suscripcion: SuscripcionRow;
  topDelMes: boolean;
}): PlaceRowWithCategory {
  const s = row.suscripcion;
  return {
    ...row.place,
    topDelMes: row.topDelMes === true,
    categoryName: row.categoryName,
    categoriaClave: row.categoriaClave,
    categoriaSecundariaClave: row.categoriaSecundariaClave,
    /* Sin fila, el join deja las columnas a `null` y eso se lee como «sin
       suscripción» —gratis—, que es lo que `funcionesDe` espera. La conversión
       —fechas de los módulos incluidas— la hace `aSuscripcion`, la misma que
       usa el servidor de permisos, para que las dos lecturas no se separen. */
    suscripcion:
      s?.plan && s.estado
        ? aSuscripcion({
            plan: s.plan,
            estado: s.estado,
            trialHasta: s.trialHasta,
            venceEn: s.venceEn,
            modulos: s.modulos ?? [],
          })
        : null,
  };
}

/**
 * Las fotos de varios negocios, agrupadas por negocio.
 *
 * Va en un segundo viaje y no en un JOIN con `place_images`. Uno a varios en un
 * `select` plano duplica la fila del negocio por cada foto que tenga, y luego
 * hay que desduplicar en JavaScript igualmente. Dos consultas se leen mejor, y
 * con `inArray` el catálogo entero sigue costando un solo viaje.
 *
 * El orden es el que quiere el carrusel: la portada primero. En Postgres, un
 * `ORDER BY` descendente sobre un booleano pone `true` delante de `false`, que
 * es justo lo que hace falta.
 *
 * Se exporta para que otras lecturas que enseñan una miniatura del negocio
 * —las novedades del home— no repitan la consulta ni se salten el orden.
 */
export async function photosByPlace(
  ids: string[],
): Promise<Map<string, UserPlacePhoto[]>> {
  const grouped = new Map<string, UserPlacePhoto[]>();
  if (ids.length === 0) return grouped;

  const rows = await db
    .select()
    .from(placeImages)
    .where(inArray(placeImages.placeId, ids))
    .orderBy(
      desc(placeImages.isCover),
      asc(placeImages.sortOrder),
      asc(placeImages.createdAt),
    );

  for (const row of rows) {
    const photo: UserPlacePhoto = {
      url: row.url,
      alt: row.alt,
      width: row.width,
      height: row.height,
      isCover: row.isCover,
      seccion: row.seccion,
    };
    const list = grouped.get(row.placeId);
    if (list) list.push(photo);
    else grouped.set(row.placeId, [photo]);
  }

  return grouped;
}

/**
 * Las ofertas flash de varios negocios, agrupadas por negocio.
 *
 * Mismo segundo viaje que `photosByPlace` y por lo mismo: un uno-a-varios en un
 * `select` plano duplica la fila del negocio por cada oferta, y `inArray` deja
 * el catálogo entero en una sola consulta.
 *
 * **Trae también las caducadas, a propósito.** Aquí se decidió no filtrar por
 * fecha, y no es un olvido: el panel las necesita para poder reutilizarlas, y
 * `getPlaceById` está cacheado —filtrar aquí congelaría la respuesta y una
 * oferta que caduca dentro de la ventana de caché seguiría saliendo hasta cinco
 * minutos más—. Las fechas viajan al cliente y el filtro lo hace `estaVigente`
 * al pintar, con el «ahora» de cada petición. Ver `src/lib/ofertas.ts`.
 *
 * El orden es el de `termina`: la que antes caduca delante, que es el mismo que
 * quiere el cartel de la ficha.
 */
async function ofertasByPlace(
  ids: string[],
): Promise<Map<string, UserPlaceOferta[]>> {
  const grouped = new Map<string, UserPlaceOferta[]>();
  if (ids.length === 0) return grouped;

  const rows = await db
    .select()
    .from(ofertas)
    .where(inArray(ofertas.negocioId, ids))
    .orderBy(asc(ofertas.termina));

  for (const row of rows) {
    const oferta: UserPlaceOferta = {
      id: row.id,
      productoId: row.productoId,
      titulo: row.titulo,
      descripcion: row.descripcion ?? undefined,
      precioOferta: row.precioOferta ?? undefined,
      descuentoPct: row.descuentoPct ?? undefined,
      inicia: row.inicia.getTime(),
      termina: row.termina.getTime(),
    };
    const list = grouped.get(row.negocioId);
    if (list) list.push(oferta);
    else grouped.set(row.negocioId, [oferta]);
  }

  return grouped;
}

/**
 * La valoración viva de una ficha: media, total y la reseña destacada.
 *
 * Va en un segundo viaje, como las fotos, y solo lo pide la ficha. La media no
 * se lee de `places.rating`: esa columna se denormaliza para ordenar el
 * directorio y puede quedarse atrás. Aquí se cuenta lo que hay en `reviews`, que
 * es lo que la ficha puede afirmar sin inventar.
 *
 * La destacada se busca solo cuando el negocio eligió una (`resenaDestacadaId`).
 * Si el id apunta a una reseña borrada, la consulta no devuelve nada y la ficha
 * no pinta el bloque: no se sustituye por otra en silencio.
 */
async function reviewsStatsByPlace(
  placeId: string,
  resenaDestacadaId: string | null,
) {
  const [stats] = await db
    .select({
      total: sql<number>`count(*)::int`,
      promedio: sql<number>`coalesce(avg(${reviews.rating}), 0)::float`,
    })
    .from(reviews)
    .where(eq(reviews.placeId, placeId));

  let resenaDestacada = null;
  if (resenaDestacadaId) {
    const [row] = await db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        content: reviews.content,
        createdAt: reviews.createdAt,
        respuesta: reviews.respuesta,
        author: users.name,
      })
      .from(reviews)
      .innerJoin(users, eq(reviews.userId, users.id))
      .where(
        and(eq(reviews.id, resenaDestacadaId), eq(reviews.placeId, placeId)),
      )
      .limit(1);

    if (row) {
      resenaDestacada = {
        ...row,
        createdAt: row.createdAt.getTime(),
      };
    }
  }

  return {
    reviewsStats: {
      promedio: stats?.promedio ?? 0,
      total: stats?.total ?? 0,
    },
    resenaDestacada,
  };
}

export interface ListPlacesOptions {
  city?: string | null;
  /** Slug de la categoría («restaurante»), no su etiqueta. */
  categorySlug?: string | null;
  /** Sin especificar devuelve todo, que es lo que necesita el panel de admin:
      un negocio cerrado tiene que seguir apareciendo para poder reabrirlo. */
  onlyActive?: boolean;
  limit?: number;
  /**
   * Cuela el negocio de prueba en la lista.
   *
   * Va de parámetro por lo mismo que en `getPlaceById`: esta función está
   * cacheada y la sesión —que es lo que decide— no se puede leer dentro de una
   * caché. Sin especificar manda `NODE_ENV`, así que en desarrollo entra solo y
   * en producción no entra para nadie.
   *
   * Aquí sí hace falta, a diferencia de la ficha: el mapa y el home se pintan
   * con esta lista, y sin esto el pin del negocio de prueba no habría forma de
   * verlo en producción.
   */
  includeDev?: boolean;
}

async function listarLugares(options: ListPlacesOptions = {}) {
  const filters = [];
  /* Una solicitud rechazada no es un negocio: es una fila que se conserva
     apagada para que su dueño pueda corregirla y reenviarla desde el perfil.
     Aparecía en la lista de negocios del panel con la píldora «Pendiente»,
     como si siguiera esperando revisión. Se excluye siempre, también en la
     consulta del panel, que es la que pedía todo. */
  filters.push(ne(places.reviewStatus, "rejected"));
  if (options.city) filters.push(eq(places.city, options.city));
  /* La categoría la decide `enCategoria`, la misma regla que los chips del
     mapa: principal, secundaria y, en «Comida a domicilio», las cafeterías y
     restaurantes que reparten. El SQL solo acota a los candidatos; el reparto
     sale de `entrega` (jsonb) y se comprueba al mapear. */
  const categoria = options.categorySlug
    ? (categoriaVigente(options.categorySlug) ?? options.categorySlug)
    : null;
  if (categoria) {
    filters.push(
      or(
        eq(categories.slug, categoria),
        sql`${places.categoriaSecundariaId} = (select id from ${categories} c3 where c3.slug = ${categoria})`,
        categoria === "comida-a-domicilio"
          ? inArray(places.tipoNegocio, ["cafeteria", "restaurante"])
          : undefined,
      )!,
    );
  }
  if (options.onlyActive) filters.push(eq(places.isActive, true));

  const limit = Math.min(options.limit ?? 200, 500);

  const rows = await db
    .select(SELECT_WITH_CATEGORY)
    .from(places)
    .leftJoin(categories, eq(categories.id, places.categoryId))
    .leftJoin(suscripciones, eq(suscripciones.negocioId, places.id))
    /* Un solo `where` con `and(...)`. Antes se llamaba a `.where()` dos veces y
       en drizzle la segunda **sustituye** a la primera, así que filtrar por
       ciudad y categoría a la vez aplicaba solo la categoría y devolvía
       negocios de otra ciudad sin avisar. */
    .where(filters.length > 0 ? and(...filters) : undefined)
    /* Orden fijo, y no es cosmético: sin él Postgres devuelve las filas en el
       orden que le apetece —el del montón, que cambia al borrar y reinsertar— y
       con un `limit` por debajo del total eso significa que **qué negocios se
       caen de la lista es aleatorio**. La tira del landing pedía 8 de 10 activos
       y dejaba 2 fuera sin que nadie pudiera decir cuáles ni por qué.

       `nulls last` porque el rating es opcional: sin eso, un negocio sin
       valoraciones encabezaría la lista. Y `name` como desempate para que dos
       con la misma nota no bailen de sitio entre peticiones.

       El catálogo de la app no se apoya en este orden —reordena por distancia
       en el navegador—, así que aquí solo manda la presentación. */
    .orderBy(sql`${places.rating} desc nulls last`, asc(places.name))
    .limit(limit);

  const ids = rows.map((row) => row.place.id);
  /* El catálogo de planes en el mismo viaje que las fotos: es una fila, y
     resolver las funciones de treinta negocios contra un catálogo leído en
     paralelo no cuesta nada más. */
  const [photos, ofertasPorNegocio, cat, cartas] = await Promise.all([
    photosByPlace(ids),
    ofertasByPlace(ids),
    cargarCatalogo(),
    cartasPorNegocio(ids),
  ]);

  const catalog = rows
    .map((row) =>
      toUserPlace(
        {
          ...unwrap(row),
          photos: photos.get(row.place.id) ?? [],
          ofertas: ofertasPorNegocio.get(row.place.id) ?? [],
          carta: cartas.get(row.place.id) ?? [],
        },
        cat,
      ),
    )
    .filter((place) => !categoria || enCategoria(place, categoria));

  /* Solo en la lista **pública** —la que pide el catálogo con `onlyActive:
     true`—: el panel de administración pide todo lo que hay, y ahí un negocio
     que no existe en la base solo sirve para que editar su ficha falle con un
     404. Ver `src/lib/dev-place.ts`. */
  /* La guarda de producción vive aquí y no en `devPlace()`, que ya no la lleva:
     esa función solo construye los datos. Ver el porqué en `dev-place.ts`.

     `includeDev` lo pone quien sabe si hay sesión —la ruta de API—; sin él
     manda `NODE_ENV`. El `onlyActive` sigue siendo obligatorio: el panel de
     administración pide la lista entera y ahí un negocio que no está en la base
     solo serviría para que editarlo fallara con un 404. */
  const dev =
    options.onlyActive === true && (options.includeDev ?? devPlaceEnabled())
      ? await conSelloVerificado(devPlace(), cat)
      : null;
  if (!dev) return catalog;

  return [dev, ...catalog].slice(0, limit);
}

export const listPlaces = cached(listarLugares, "places:list");

/**
 * La misma lista **sin** la caché de datos de Next. La usa la lista del panel de
 * administración (`/api/places?all=true`): lleva negocios sin publicar y las
 * cartas completas, y no debe quedarse guardada en ningún sitio del servidor.
 */
export const listPlacesSinCache = listarLugares;

/**
 * Una ficha concreta. Se cachea por el mismo motivo que la lista —el `sitemap`
 * y las previsualizaciones la piden sin parar— y se invalida con la misma
 * etiqueta, que es por lo que no lleva una propia.
 */
export const getPlaceById = cached(
  async (
    id: string,
    options: { includeDev?: boolean; overrideFor?: string } = {},
  ) => {
    /* Antes de tocar la base: así la URL directa `/place/dev-cafe-la-ceiba`
     funciona igual que si la fila existiera, que es lo que hace falta para
     recargar la página sin volver al mapa. Aquí no lleva la guarda de
     `onlyActive` que sí tiene la lista: quien pide una ficha concreta ya sabe
     qué id quiere.

     `includeDev` es lo que la deja abierta **en producción** para las cuentas
     de `DEV_PLACE_VIEWERS`. Por defecto manda `NODE_ENV`, así que en desarrollo
     todo sigue igual sin que nadie pase nada. Va de parámetro y no se resuelve
     aquí dentro porque esta función está cacheada, y la sesión —que es lo que
     hace falta para decidir— no se puede leer dentro de una caché.

     El parámetro entra en la clave de la caché, así que la respuesta con el
     negocio de prueba y la respuesta sin él son dos entradas distintas y no se
     pisan. */
    if (id === DEV_PLACE_ID) {
      if (!(options.includeDev ?? devPlaceEnabled())) return null;
      const cat = await cargarCatalogo();
      /* `overrideFor` aplica la copia personal del fixture (ver
       `dev-place-server.ts`). Va de parámetro y entra en la clave de la caché,
       así que la copia de un usuario nunca se sirve a otro. En producción solo
       el dueño autorizado llega aquí, y en desarrollo no hay caché. */
      return options.overrideFor
        ? getDevPlaceFor(options.overrideFor, cat)
        : conSelloVerificado(devPlace(), cat);
    }

    const [row] = await db
      .select(SELECT_WITH_CATEGORY)
      .from(places)
      .leftJoin(categories, eq(categories.id, places.categoryId))
      .leftJoin(suscripciones, eq(suscripciones.negocioId, places.id))
      .where(eq(places.id, id))
      .limit(1);

    if (!row) return null;

    const [photos, ofertasPorNegocio, valoracion, cat, carta] = await Promise.all([
      photosByPlace([row.place.id]),
      ofertasByPlace([row.place.id]),
      reviewsStatsByPlace(row.place.id, row.place.resenaDestacadaId),
      cargarCatalogo(),
      productosDe(row.place.id),
    ]);
    return toUserPlace(
      {
        ...unwrap(row),
        photos: photos.get(row.place.id) ?? [],
        ofertas: ofertasPorNegocio.get(row.place.id) ?? [],
        ...valoracion,
        carta,
      },
      cat,
    );
  },
  "places:get",
);

/**
 * Una ficha por su `slug`: es lo que resuelve la URL corta del menú.
 *
 * Misma caché y misma etiqueta que `getPlaceById` —el `slug` es de la misma fila,
 * así que un cambio en el negocio tiene que invalidar las dos—. El negocio de
 * prueba entra por la misma puerta que en `getPlaceById`: su `slug` es su propio
 * id (ver `dev-place.ts`), y así `/m/dev-cafe-la-ceiba` funciona en local sin
 * una fila real detrás.
 */
export const getPlaceBySlug = cached(
  async (
    slug: string,
    options: { includeDev?: boolean; overrideFor?: string } = {},
  ) => {
    if (slug === DEV_PLACE_ID) {
      if (!(options.includeDev ?? devPlaceEnabled())) return null;
      return options.overrideFor
        ? getDevPlaceFor(options.overrideFor)
        : devPlace();
    }

    const [row] = await db
      .select(SELECT_WITH_CATEGORY)
      .from(places)
      .leftJoin(categories, eq(categories.id, places.categoryId))
      .leftJoin(suscripciones, eq(suscripciones.negocioId, places.id))
      .where(eq(places.slug, slug))
      .limit(1);

    if (!row) return null;

    /* La carta pública (`/m/[slug]`) y la tarjeta de `/api/og` no pintan la
       valoración ni la reseña destacada, así que aquí no se paga el segundo
       viaje de `reviewsStatsByPlace`. La ficha sí lo hace, en `getPlaceById`. */
    const [photos, ofertasPorNegocio, cat, carta] = await Promise.all([
      photosByPlace([row.place.id]),
      ofertasByPlace([row.place.id]),
      cargarCatalogo(),
      productosDe(row.place.id),
    ]);
    return toUserPlace(
      {
        ...unwrap(row),
        photos: photos.get(row.place.id) ?? [],
        ofertas: ofertasPorNegocio.get(row.place.id) ?? [],
        carta,
      },
      cat,
    );
  },
  "places:get-by-slug",
);

/**
 * Nombre, `slug` y logo de un negocio, por `slug`.
 *
 * Es lo único que necesitan el manifiesto y el icono de pantalla de inicio de la
 * carta online. Pasan por aquí en vez de por `getPlaceBySlug` porque esa lectura
 * trae fotos, ofertas y la carta entera: para pintar un icono de 512 px no se
 * justifica, y el navegador pide el manifiesto y los iconos por separado, así
 * que serían tres lecturas completas por instalación.
 *
 * El negocio de prueba entra por la misma puerta que en `getPlaceBySlug`: su
 * `slug` es su id y así `/m/dev-cafe-la-ceiba` también se puede instalar en
 * local sin una fila real detrás.
 */
export const getPlaceBrandBySlug = cached(async (slug: string) => {
  if (slug === DEV_PLACE_ID) {
    if (!devPlaceEnabled()) return null;
    const dev = devPlace();
    return {
      id: dev.id,
      name: dev.name,
      slug: dev.slug,
      logoUrl: dev.logoUrl ?? null,
    };
  }

  const [row] = await db
    .select({
      id: places.id,
      name: places.name,
      slug: places.slug,
      logoUrl: places.logoUrl,
    })
    .from(places)
    .where(eq(places.slug, slug))
    .limit(1);

  return row ?? null;
}, "places:brand-by-slug");

/** Clave foránea a partir de la etiqueta («Restaurante»). `null` si no existe. */
export async function resolveCategoryId(
  label: string | null | undefined,
): Promise<string | null> {
  const name = label?.trim();
  if (!name) return null;
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.name, name))
    .limit(1);
  return row?.id ?? null;
}

/** Doce filas que cambian cuando un administrador toca el panel y se leen en
    todas partes: el desplegable del buscador, el mapa, los filtros, el home. */
export const listCategories = cached(async () => {
  const rows = await db.select().from(categories).orderBy(categories.sortOrder);
  return rows.map(toBusinessCategory);
}, "categories:list");

/** `true` si el slug ya lo usa otra categoría. El índice único lo rechazaría
    igual, pero un 409 con nombre es mejor que un error de Postgres. */
export async function categorySlugTaken(slug: string): Promise<boolean> {
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.slug, slug))
    .limit(1);
  return Boolean(row);
}

export async function findCategoryBySlug(slug: string) {
  const [row] = await db
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      visible: categories.visible,
    })
    .from(categories)
    .where(eq(categories.slug, slug))
    .limit(1);
  return row ?? null;
}

/** La categoría de un listado público: `null` si no existe o el admin la apagó. */
export async function categoriaPublica(slug: string) {
  const row = await findCategoryBySlug(slug);
  return row?.visible ? row : null;
}

/** Un negocio que lleva el usuario, con lo justo para nombrarlo. */
export interface OwnedPlace {
  id: string;
  name: string;
}

/**
 * Todos los negocios que lleva esta persona, del nombre y el id, o `[]`.
 *
 * **Todos y no el primero.** Antes había un `ownerPlaceId` que devolvía uno con
 * un `limit(1)`, porque el panel siempre enseñó uno. En cuanto pueden convivir
 * dos —el propio y el negocio de prueba, que no está en `business_owners`— el
 * panel necesita ofrecerlos, y el `limit(1)` dejaba al segundo inalcanzable.
 *
 * Se devuelven el id y el nombre, no la ficha entera: quien llama quiere después
 * `getPlaceById`, que está cacheada y la comparten la ficha pública y el `sitemap`,
 * y duplicar aquí el `select` con join dejaría dos formas de leer lo mismo que se
 * separan en cuanto una cambie.
 *
 * El negocio de prueba lo añade quien llama: aquí no se mezcla, porque esta
 * consulta es de la relación real entre usuarios y negocios, y el fixture no
 * tiene ninguna.
 */
export async function ownerPlaces(userId: string): Promise<OwnedPlace[]> {
  return db
    .select({ id: places.id, name: places.name })
    .from(businessOwners)
    .innerJoin(places, eq(places.id, businessOwners.placeId))
    .where(eq(businessOwners.userId, userId))
    .orderBy(asc(places.name));
}

/**
 * Todos los negocios de la app, solo id y nombre, en orden alfabético.
 *
 * Lo usa el selector del panel para una cuenta administradora: puede abrir
 * cualquier negocio y editarlo como si fuera su dueño (`accesoNegocio` ya le da
 * `esDueno` sobre cualquiera). Devuelve la misma forma que `ownerPlaces` para
 * que el selector no distinga el origen; sin caché porque la lista cambia cada
 * vez que se da de alta un negocio y el admin necesita verlo al momento.
 */
export async function allPlaceNames(): Promise<OwnedPlace[]> {
  return db
    .select({ id: places.id, name: places.name })
    .from(places)
    .orderBy(asc(places.name));
}

export interface PlaceStats {
  saved: number;
  reviews: number;
  photos: number;
  /** Veces que apareció como opción en una búsqueda con IA. */
  aiMatches: number;
}

/**
 * Los números que el panel puede contar de verdad.
 *
 * Antes aquí había «342 visitas esta semana», «87 clics en Cómo llegar» y «156
 * recomendaciones IA», todos inventados: no existe ninguna tabla que registre
 * visitas ni clics, así que no había forma de calcularlos. Estos sí salen de la
 * base, y enseñar cifras ciertas es mejor que seis falsas — una métrica que no
 * se puede comprobar no es una métrica.
 *
 * Todos los recuentos van en **una sola consulta** con subconsultas y no en
 * varios viajes: es un panel que se abre a menudo y cada ida y vuelta a la base se
 * paga. El `::int` es necesario —`count(*)` devuelve `bigint`, que el driver
 * entrega como cadena— y sin él los números llegarían como `"7"` y el panel los
 * pintaría entre comillas.
 */
export async function placeStats(placeId: string): Promise<PlaceStats> {
  const [row] = await db
    .select({
      saved: sql<number>`(select count(*)::int from ${savedPlaces} where ${savedPlaces.placeId} = ${placeId})`,
      reviews: sql<number>`(select count(*)::int from ${reviews} where ${reviews.placeId} = ${placeId})`,
      photos: sql<number>`(select count(*)::int from ${placeImages} where ${placeImages.placeId} = ${placeId})`,
      aiMatches: sql<number>`coalesce((select ${placeMetrics.aiMatches} from ${placeMetrics} where ${placeMetrics.placeId} = ${placeId}), 0)::int`,
    })
    .from(places)
    .where(eq(places.id, placeId))
    .limit(1);

  return row ?? { saved: 0, reviews: 0, photos: 0, aiMatches: 0 };
}

/** Cuántos negocios cuelgan de una categoría. `places.category_id` es
    `onDelete: restrict`, así que borrarla con negocios dentro falla — mejor
    contarlos antes y decirlo con un número. */
export async function countPlacesInCategory(
  categoryId: string,
): Promise<number> {
  const rows = await db
    .select({ id: places.id })
    .from(places)
    .where(eq(places.categoryId, categoryId));
  return rows.length;
}
