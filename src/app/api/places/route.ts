import { NextRequest, NextResponse, after } from "next/server";
import { eq } from "drizzle-orm";
import { ACCION, registrarActividad } from "@/lib/admin-actividad";
import { isAdminRequest } from "@/lib/admin-server";
import { avisarNegocioNuevo } from "@/lib/avisos-app-server";
import { getAppUser } from "@/lib/auth/user";
import { db } from "@/lib/db";
import { categories, places, projectRequests } from "@/lib/db/schema";
import {
  registrarCambioClasificacion,
  resolverClasificacion,
} from "@/lib/clasificacion-server";
import { normalizarEtiquetas } from "@/lib/ficha/clasificacion";
import { toNewPlaceValues, toUserPlace } from "@/lib/db/mappers";
import {
  getPlaceById,
  invalidarCatalogo,
  listPlaces,
  listPlacesSinCache,
  resolveCategoryId,
} from "@/lib/db/queries";
import { canViewDevPlace } from "@/lib/dev-place";
import { crearSuscripcion } from "@/lib/plans-server";
import { generateId } from "@/lib/utils";
import type { UserPlace, UserPlaceMenuItem } from "@/lib/places-store";
import { indiceMenu, totalVisibles } from "@/lib/productos";
import { aplicarCatalogo } from "@/lib/productos-escritura";
import { diferenciasCatalogo } from "@/lib/catalogo";

/**
 * Lista y alta de negocios.
 *
 * Devuelve `UserPlace[]` ya traducido: el cliente no ve `snake_case`, ni `Date`,
 * ni `category_id`. La distancia no se ordena aquí — el catálogo es de una sola
 * ciudad y el home ya calcula su etiqueta en el navegador, que es donde está la
 * ubicación del usuario.
 *
 * Los parámetros `lat` y `lng` que aceptaba antes se han quitado: se leían y no
 * se usaban para nada, así que quien los mandaba creía estar ordenando por
 * cercanía y recibía el orden de la base.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  /* `?all=true` es la lista del panel de administración: trae los negocios
     sin publicar y las cartas enteras. Solo para administradores —antes la
     podía pedir cualquiera—, sin caché de datos en el servidor y con
     `private, no-store`, que ni el CDN ni el service worker guardan. */
  const todo = searchParams.get("all") === "true";
  if (todo && !(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  /* Quién pregunta, pero **solo para el negocio de prueba**: el catálogo se
     sirve igual a todo el mundo y esto no es una puerta.

     Sin cookie de sesión, `getSession` devuelve `null` sin tocar la base, así
     que preguntarlo en cada carga del catálogo no cuesta una consulta: quien
     más lo carga es un anónimo, porque la ficha se comparte por WhatsApp y
     desde ella se pide esta ruta. */
  const email = (await getAppUser())?.email ?? null;

  /* Qué respuestas puede servir el borde. El catálogo público es idéntico para
     todo el mundo y sale sin tocar la función; las otras dos no:
     `?all=true` es el panel —que no debe enseñar lo apagado a nadie más— y el
     pin del negocio de prueba solo existe para quien lo mantiene. Esas van sin
     caché, y la del borde se decide por URL, no por cookie, así que una
     respuesta privada cacheada se le serviría a cualquiera. */
  const cacheable =
    searchParams.get("all") !== "true" && !canViewDevPlace(email);

  const items = await (todo ? listPlacesSinCache : listPlaces)({
    city: searchParams.get("city"),
    categorySlug: searchParams.get("category"),
    /* **Solo lo publicado, por defecto.** Antes era al revés —sin `?active=true`
       devolvía todo— y el catálogo público enseñaba los negocios apagados: el
       home y el mapa piden esta ruta sin parámetros, así que un negocio que
       administración había cerrado seguía saliendo con su pin.

       Con el alta desde el perfil deja de ser un detalle: un negocio recién
       creado nace apagado, pendiente de aprobación, y con el defecto viejo
       habría aparecido en el mapa antes de que nadie lo mirara.

       El panel de administración lo necesita todo y por eso pide `?all=true`. */
    onlyActive: searchParams.get("all") !== "true",
    /* El pin del negocio de prueba, solo en el mapa de quien lo mantiene. Ver
       `dev-place.ts`. */
    includeDev: canViewDevPlace(email),
    limit: Number(searchParams.get("limit") ?? 200) || 200,
  });

  let approvedProjects: (typeof projectRequests.$inferSelect)[] = [];
  try {
    approvedProjects = await db
      .select()
      .from(projectRequests)
      .where(eq(projectRequests.status, "approved"));
  } catch (error) {
    /* La tabla llega con la migración de proyectos. Mientras un despliegue aún
       no la haya aplicado, los negocios normales deben seguir apareciendo. */
    console.error("[api/places] project_requests no disponible", error);
  }

  const projects = approvedProjects
    .filter((project) => !searchParams.get("category"))
    .map((project) => {
      const coverImageUrl =
        project.coverImageUrl ?? project.imageUrls[0] ?? null;
      const galleryUrls = [...new Set(project.imageUrls)].filter(
        (url) => url !== coverImageUrl,
      );
      const photos = [
        ...(coverImageUrl
          ? [
              {
                url: coverImageUrl,
                alt: `Foto principal de ${project.name}`,
                width: null,
                height: null,
                isCover: true,
              },
            ]
          : []),
        ...galleryUrls
          .filter((url) => url !== coverImageUrl)
          .map((url, index) => ({
            url,
            alt: `Foto ${index + 1} de ${project.name}`,
            width: null,
            height: null,
            isCover: false,
          })),
      ];

      return {
        id: `project-${project.id}`,
        name: project.name,
        isProject: true,
        icon: "Sparkles",
        category: "Proyecto",
        lat: project.lat,
        lng: project.lng,
        address: project.venueName,
        barrio: project.venueName,
        city: project.provinces[0] ?? "Cuba",
        province: project.provinces[0] ?? "Cuba",
        description: project.description,
        offerPackages: project.offerPackages ?? [],
        photos,
        mapImageUrl:
          project.mapImageUrl ?? coverImageUrl ?? galleryUrls[0] ?? null,
        schedule: `${project.startsAt} a ${project.endsAt}`,
        payments: [],
        menu: [],
        offer: project.offers
          ? { text: project.offers, expiry: project.endsAt }
          : null,
        status: "active" as const,
        isActive: true,
        reviewStatus: "approved" as const,
        isBoosted: false,
        boostExpiresAt: "",
        createdAt: project.createdAt.getTime(),
        updatedAt: project.updatedAt.getTime(),
      };
    });

  /* El catálogo público ya no lleva las cartas: con ellas la portada
     descargaba todos los productos de todos los negocios para pintar pins y
     tarjetas. Va el índice ligero (nombres normalizados, tope de 1,5 KB) para
     la búsqueda sin conexión y el total; la búsqueda con IA arma las líneas de
     la carta en el servidor y la ficha llega completa. La lista del panel de
     administración (`?all=true`, sin caché) **sí** lleva la carta: su
     formulario la edita entera y sin ella la guardaría vacía. */
  const lista = todo
    ? items
    : items.map((place) => ({
        ...place,
        menu: [],
        menuIndice: indiceMenu(place.menu),
        menuTotal: totalVisibles(place.menu),
      }));

  return NextResponse.json([...lista, ...projects], {
    /* Cinco minutos en el borde y diez sirviendo lo viejo mientras se refresca
       por detrás. Sin esto, cada carga del catálogo —y el catálogo se comparte
       por WhatsApp, así que la mayoría de quien lo abre es anónimo— es una
       invocación de función y su CPU. El precio: una alta tarda hasta cinco
       minutos en verse en el borde, y `revalidateTag` no lo adelanta porque
       invalida la caché de datos, no la del CDN. */
    headers: {
      /* `max-age=60` deja que el navegador —y el service worker, que respeta
         la cabecera— reutilice el catálogo durante un minuto sin preguntar.
         Sin él, cada montaje de `/home` volvía a pedirlo y el modo offline
         dependía solo de la copia del SW. */
      "Cache-Control": cacheable
        ? "public, max-age=60, s-maxage=300, stale-while-revalidate=600"
        : "private, no-store",
    },
  });
}

export async function POST(req: NextRequest) {
  /* Escribir sí exige sesión de administrador. Leer no: el catálogo es público,
     que es el producto. */
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  let body: Partial<UserPlace>;
  try {
    body = (await req.json()) as Partial<UserPlace>;
  } catch {
    return NextResponse.json(
      { error: "Cuerpo JSON inválido" },
      { status: 400 },
    );
  }

  /* Validación en la frontera: esto viene del navegador y termina en un INSERT.
     `Number.isFinite` descarta `undefined`, `null`, `NaN` y las cadenas. */
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json(
      { error: "El nombre es obligatorio" },
      { status: 400 },
    );
  }
  /* Sin provincia la tarjeta del landing pinta una línea vacía y la ficha no
     sale en los filtros por provincia. Es un dato de presentación en toda la
     app, así que el alta no lo deja en blanco. */
  const province =
    typeof body.province === "string" ? body.province.trim() : "";
  if (!province) {
    return NextResponse.json(
      { error: "La provincia es obligatoria" },
      { status: 400 },
    );
  }
  if (!Number.isFinite(body.lat) || !Number.isFinite(body.lng)) {
    return NextResponse.json(
      {
        error:
          "Hacen falta coordenadas válidas: el negocio no se puede situar en el mapa.",
      },
      { status: 400 },
    );
  }

  /* `category_id` es `notNull` y tiene clave foránea, así que una categoría
     inventada no se puede guardar. Mejor un 400 que explique qué pasa que un
     error de Postgres a medio camino. */
  let categoryId = await resolveCategoryId(body.category);
  /* Con tipo, la categoría la fija el tipo (salvo «otro»), igual que en el alta
     del dueño y en el `PATCH`. */
  let clasificacion: Awaited<ReturnType<typeof resolverClasificacion>> | null = null;
  if (body.tipoNegocio) {
    const principal =
      body.categoria ??
      (categoryId
        ? (
            await db
              .select({ slug: categories.slug })
              .from(categories)
              .where(eq(categories.id, categoryId))
              .limit(1)
          )[0]?.slug
        : undefined);
    clasificacion = await resolverClasificacion({
      tipo: body.tipoNegocio,
      principal,
      secundaria: body.categoriaSecundaria,
    });
    if (!clasificacion.ok) {
      return NextResponse.json({ error: clasificacion.error }, { status: 400 });
    }
    categoryId = clasificacion.columnas.categoryId;
  }
  if (!categoryId) {
    return NextResponse.json(
      { error: `La categoría «${body.category ?? ""}» no existe.` },
      { status: 400 },
    );
  }

  let row: typeof places.$inferSelect;
  try {
    const [insertada] = await db
      .insert(places)
      .values({
        ...toNewPlaceValues(body, categoryId, generateId()),
        ...(clasificacion?.ok
          ? { categoriaSecundariaId: clasificacion.columnas.categoriaSecundariaId }
          : {}),
        ...(Array.isArray(body.etiquetas) ? { tags: normalizarEtiquetas(body.etiquetas) } : {}),
        /* Un alta manual del administrador no pasa por moderación: nace
           revisada y publicada. La cola de Solicitudes es solo para los altas
           que envía el dueño desde su perfil. */
        reviewStatus: "approved",
      })
      .returning();
    if (!insertada) throw new Error("El INSERT no devolvió la fila creada.");
    row = insertada;
  } catch (error) {
    console.error("[api/places] no se pudo insertar el negocio", error);
    return NextResponse.json(
      {
        error:
          "No se pudo crear el negocio. No se guardó nada; inténtalo otra vez.",
      },
      { status: 500 },
    );
  }

  if (clasificacion?.ok) {
    const autor = (await getAppUser())?.id ?? "admin";
    await registrarCambioClasificacion(row.id, null, clasificacion.valor, autor, "alta del admin");
  }

  /* **Lo que puede fallar va antes de dar el alta por buena.** Antes el
     `INSERT` quedaba confirmado y los pasos de después —suscripción, carta—
     iban sueltos: un corte de conexión en cualquiera de ellos devolvía 500 con
     el negocio ya creado y publicado (`isActive` nace en `true`), así que
     aparecía en el mapa mientras el panel decía «no se pudo guardar», y al
     reintentar quedaba duplicado. Si algo falla aquí, la ficha se borra (la
     suscripción y la carta caen con ella por las claves foráneas) y la
     respuesta vuelve a significar «no se creó nada». */
  try {
    /* Misma regla que el alta del perfil: negocio nuevo, gratis con 30 días de
       Pro de prueba. Sin esto, una ficha creada desde el panel nacería gratis y
       sin prueba, y su dueño vería menos que quien se dio de alta solo. */
    await crearSuscripcion(row.id);

    /* El alta puede traer carta (formulario de administración). Va a la tabla
       `productos`, con el tope del plan y el precio numérico de siempre; la
       prueba de 30 días ya está creada, así que el tope es el de Pro. */
    if (Array.isArray(body.menu) && body.menu.length > 0) {
      const catalogo = await aplicarCatalogo(
        row.id,
        diferenciasCatalogo([], body.menu as UserPlaceMenuItem[], false),
      );
      /* Un tope de plan incumplido no se puede ignorar: la ficha quedaría sin
         la carta que el administrador acaba de escribir. */
      if (!catalogo.ok) {
        throw new ErrorAlta(catalogo.error, catalogo.status);
      }
    }
  } catch (error) {
    await db
      .delete(places)
      .where(eq(places.id, row.id))
      .catch((borrado: unknown) => {
        console.error(
          "[api/places] el alta falló y no se pudo deshacer la ficha",
          borrado,
        );
      });
    console.error("[api/places] el alta falló y se deshizo", error);
    if (error instanceof ErrorAlta) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    return NextResponse.json(
      {
        error:
          "No se pudo crear el negocio. No se guardó nada; inténtalo otra vez.",
      },
      { status: 500 },
    );
  }

  await registrarActividad({
    accion: ACCION.crearNegocio,
    objetoTipo: "negocio",
    objetoId: row.id,
    resumen: `Creó el negocio «${row.name}»`,
  });

  invalidarCatalogo();

  /* Un alta desde el panel nace publicada, así que también es «negocio nuevo»
     para quien vive en su provincia. La función comprueba por sí misma que la
     ficha esté activa. */
  after(async () => {
    await avisarNegocioNuevo(row.id);
  });

  /* Se relee con la suscripción ya creada: el alta acaba de arrancar la prueba
     de 30 días, y devolver la fila cruda dejaba al panel sin la píldora de
     «Prueba gratis» hasta la siguiente recarga. Si la relectura falla, la ficha
     ya está creada: se devuelve la fila del `INSERT` en vez de un 500 que haría
     pensar en un alta duplicada. */
  const created = await getPlaceById(row.id).catch((error: unknown) => {
    console.error("[api/places] la ficha se creó pero no se pudo releer", error);
    return null;
  });
  return NextResponse.json(
    created ?? toUserPlace({ ...row, categoryName: body.category ?? null }),
    { status: 201 },
  );
}

/** Un fallo del alta con su código HTTP, para responder sin convertirlo en 500. */
class ErrorAlta extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
