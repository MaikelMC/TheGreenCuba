import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { trackEvent } from "@/lib/analytics/events";
import { getAppUser } from "@/lib/auth/user";
import { db } from "@/lib/db";
import { businessOwners, notifications, places, users } from "@/lib/db/schema";
import { toNewPlaceValues, toPlaceValues } from "@/lib/db/mappers";
import { invalidarCatalogo, resolveCategoryId } from "@/lib/db/queries";
import { notifyAdminsBusinessSubmission } from "@/lib/email";
import { avisarSolicitudAdmin } from "@/lib/telegram-admin-server";
import { crearSuscripcion } from "@/lib/plans-server";
import { isKnownLocation, locationLabel } from "@/lib/user-preferences-store";
import { generateId } from "@/lib/utils";
import {
  clasificacionActual,
  registrarCambioClasificacion,
  resolverClasificacion,
  type ClasificacionResuelta,
} from "@/lib/clasificacion-server";
import { normalizarEtiquetas } from "@/lib/ficha/clasificacion";
import type { UserPlace } from "@/lib/places-store";

/**
 * Alta del negocio desde el perfil.
 *
 * Es la puerta que faltaba: hasta ahora un usuario normal no tenía ninguna. El
 * camino que había era una lista de espera que nadie escribía —existían el
 * store, la API y la pantalla de administración, pero ningún formulario que la
 * llenara—, así que quien quería su negocio en La Verde no podía ni pedirlo.
 *
 * **Un negocio por persona.** No es una limitación técnica —`business_owners`
 * admite varias filas—, es que «Tengo un negocio» es singular y el panel enseña
 * uno. El día que haga falta más de uno, lo que cambia es esto y el panel, no
 * las tablas.
 *
 * **El negocio nace sin publicar** (`is_active = false`). `status` y `isActive`
 * parecen lo mismo y no lo son: `status` es lo que dice el dueño sobre si su
 * negocio está abierto ahora, e `isActive` es lo que dice el sistema sobre si la
 * ficha está publicada. Nace apagada y la enciende un administrador desde
 * `/admin/negocios`. Sin eso, cualquiera con cuenta podría meter una ficha falsa
 * y la vería todo el mundo al instante.
 */

/** Los dos planes del formulario. Se repiten aquí a propósito: el servidor no
    puede dar por buena una lista que le llega del navegador. */
const PLAN_IDS = new Set(["trial", "paid"]);

/** Los campos que este formulario puede escribir, y ninguno más. */
function curatedInput(body: Partial<UserPlace>): Partial<UserPlace> {
  /* Lista blanca y no lista negra, y la diferencia importa: `toNewPlaceValues`
     vuelca el objeto que le llegue sobre la fila, así que pasarle el cuerpo tal
     cual dejaría al usuario escribir `isBoosted`, `boostExpiresAt`, `rating` o
     `aiTags` — campos que no son suyos—. El alta de administración sí pasa el
     cuerpo entero, y está bien: allí quien llama es de confianza. Aquí no. */
  const text = (value: unknown): string =>
    typeof value === "string" ? value.trim() : "";
  const list = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((v): v is string => typeof v === "string").slice(0, 20)
      : [];

  return {
    name: text(body.name),
    category: text(body.category),
    description: text(body.description),
    address: text(body.address),
    barrio: text(body.barrio),
    schedule: text(body.schedule),
    phone: text(body.phone) || undefined,
    /* `website`, `whatsapp`, `instagram` y `facebook` **no están aquí**, y es a
       propósito: este formulario ya no los pide. Los cuatro se editan en el
       panel —Ajustes → «Cómo te contactan»—, que es donde el dueño ve su ficha
       funcionando. Dejarlos en la lista blanca con `text()` tendría un efecto
       peor que no tenerlos: el reenvío de una solicitud rechazada manda el
       objeto entero, y un campo que ya no viaja llegaría como `""` y la
       columna se vaciaría sin que nadie lo pidiera. */
    lat: body.lat,
    lng: body.lng,
    payments: list(body.payments),
    vibe: list(body.vibe),
    /* Un plan que no sea uno de los dos se descarta en vez de caer a «trial»:
       guardar una prueba que nadie eligió es peor que no guardar nada, porque
       el panel lo enseñaría como un dato. */
    plan:
      typeof body.plan === "string" && PLAN_IDS.has(body.plan)
        ? (body.plan as UserPlace["plan"])
        : undefined,
  };
}

export async function POST(req: NextRequest) {
  const user = await getAppUser();
  if (!user) {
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

  const input = curatedInput(body);

  /* La ciudad y la provincia salen del **perfil del dueño**, no del formulario,
     que no las pregunta: ya las eligió al darse de alta en la app y volver a
     pedirlas es una pregunta más con una respuesta peor. Sin esto la ficha
     nacía con las dos columnas vacías, y ese hueco el recorte por provincia lo
     leía como «está fuera» — ver `placeInUserProvince`.
     `isKnownLocation` descarta «otra» y cualquier valor viejo: preferimos el
     hueco a escribir una provincia inventada. */
  const ciudad =
    user.locationCity && isKnownLocation(user.locationCity)
      ? locationLabel(user.locationCity)
      : "";

  if (!input.name) {
    return NextResponse.json(
      { error: "El nombre del negocio es obligatorio" },
      { status: 400 },
    );
  }

  /* El rango además de `isFinite`: esto viene del navegador y termina en un pin
     del mapa compartido. Un `lat` de 500 no revienta nada, simplemente sitúa el
     negocio en ningún sitio. */
  const lat = input.lat;
  const lng = input.lng;
  if (
    typeof lat !== "number" ||
    typeof lng !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return NextResponse.json(
      {
        error: "Marca tu negocio en el mapa: hacen falta coordenadas válidas.",
      },
      { status: 400 },
    );
  }

  /* «¿Cómo vendes?» primero: el tipo fija la categoría (salvo «otro», que la
     elige). Un cliente viejo que solo manda la etiqueta de la categoría sigue
     entrando sin tipo; el administrador se lo asigna antes de aprobar. */
  let categoryId: string | null;
  let clasificacion: Extract<ClasificacionResuelta, { ok: true }> | null = null;
  if (body.tipoNegocio !== undefined) {
    const r = await resolverClasificacion({
      tipo: body.tipoNegocio,
      principal: body.categoria,
      secundaria: body.categoriaSecundaria,
    });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    clasificacion = r;
    categoryId = r.columnas.categoryId;
    input.tipoNegocio = r.columnas.tipoNegocio;
  } else {
    categoryId = await resolveCategoryId(input.category);
  }
  if (!categoryId) {
    return NextResponse.json(
      { error: `La categoría «${input.category ?? ""}» no existe.` },
      { status: 400 },
    );
  }
  const columnasExtra = {
    ...(clasificacion
      ? { categoriaSecundariaId: clasificacion.columnas.categoriaSecundariaId }
      : {}),
    ...(Array.isArray(body.etiquetas) ? { tags: normalizarEtiquetas(body.etiquetas) } : {}),
  };

  const [existing] = await db
    .select({
      placeId: businessOwners.placeId,
      reviewStatus: places.reviewStatus,
    })
    .from(businessOwners)
    .innerJoin(places, eq(businessOwners.placeId, places.id))
    .where(eq(businessOwners.userId, user.id))
    .limit(1);

  if (existing) {
    if (existing.reviewStatus === "rejected") {
      const antes = clasificacion ? await clasificacionActual(existing.placeId) : null;
      await db
        .update(places)
        .set({
          ...toPlaceValues(input, categoryId),
          ...columnasExtra,
          isActive: false,
          reviewStatus: "pending",
          updatedAt: new Date(),
          /* Solo cuando se sabe: una solicitud rechazada pudo nacer antes de que
             esto existiera, y reenviarla es la ocasión de rellenar el hueco.
             Con la ubicación del dueño en «otra» se deja lo que hubiera. */
          ...(ciudad ? { city: ciudad, province: ciudad } : {}),
        })
        .where(eq(places.id, existing.placeId));
      if (clasificacion) {
        await registrarCambioClasificacion(
          existing.placeId,
          antes,
          clasificacion.valor,
          user.id,
          "reenvío del alta",
        );
      }

      /* Se asegura la fila: una ficha rechazada pudo darse de alta antes de que
         existieran las suscripciones, y sin ella su plan sería gratis sin
         prueba. Idempotente, así que repetirla aquí no hace nada. */
      await crearSuscripcion(existing.placeId);

      invalidarCatalogo();

      /* Reenvío de una solicitud rechazada: es un alta completada otra vez. La
         categoría viaja tal como la resolvió el servidor, no como la mandó el
         navegador. */
      trackEvent({
        type: "business_registration_completed",
        userId: user.id,
        businessId: existing.placeId,
        categoryId,
      });

      void avisarSolicitudAdmin({
        tipo: "negocio",
        titulo: input.name || "Negocio sin nombre",
        detalle: `Reenvío tras un rechazo · ${ciudad || "sin ciudad"} · ${user.email}`,
        enlace: "/admin/solicitudes",
      });

      return NextResponse.json(
        { id: existing.placeId, name: input.name, isActive: false },
        { status: 200 },
      );
    }

    return NextResponse.json(
      { error: "Ya tienes un negocio dado de alta." },
      { status: 409 },
    );
  }

  const placeId = generateId();

  /* **El orden importa: negocio, vínculo, rol.** Si se corta a mitad queda un
     negocio sin dueño —que un administrador puede reclamar desde el panel— pero
     nunca un `owner` sin negocio, que es el estado que rompe: `/business` busca
     el suyo y no lo encuentra. */
  await db.insert(places).values({
    ...toNewPlaceValues(input, categoryId, placeId),
    ...columnasExtra,
    /* Después del volcado, para que ganen: `toNewPlaceValues` no toca ninguna de
       las dos, pero el orden deja claro quién manda si algún día lo hace. */
    isActive: false,
    reviewStatus: "pending",
    createdBy: user.id,
    /* La ciudad y la provincia, del perfil del dueño (ver arriba). Van también
       después del volcado: `toNewPlaceValues` las deja en `""` porque su
       formulario no las manda. */
    ...(ciudad ? { city: ciudad, province: ciudad } : {}),
  });

  if (clasificacion) {
    await registrarCambioClasificacion(placeId, null, clasificacion.valor, user.id, "alta");
  }

  await db.insert(businessOwners).values({
    id: generateId(),
    userId: user.id,
    placeId,
    role: "owner",
    /* Se acepta en el acto: quien rellena el formulario es quien lleva el
       negocio. El campo existe para las invitaciones, que no es este camino. */
    acceptedAt: new Date(),
  });

  /* Negocio nuevo = gratis con 30 días de Pro de prueba. Va después del vínculo
     porque la fila apunta a la ficha, y la ficha ya existe desde el `insert`
     de arriba. */
  await crearSuscripcion(placeId);

  /* El alta del negocio solo debe subir a un usuario normal al rol `owner`.
     Un admin no debe perder su acceso al panel por probar un flujo de negocio.
     `owner` es una capacidad de negocio, no una sustitución del nivel de
     administración. */
  if (user.role === "user") {
    await db
      .update(users)
      .set({ role: "owner", updatedAt: new Date() })
      .where(eq(users.id, user.id));
  }

  /* El negocio nace sin publicar, así que el catálogo público no cambia. Se
     invalida igual: el panel de administración lo lee todo y tiene que verlo
     aparecer para poder aprobarlo. */
  await db.insert(notifications).values({
    id: generateId(),
    userId: user.id,
    type: "business_submitted",
    title: "Solicitud de negocio enviada",
    message: `Hemos recibido tu solicitud para «${input.name}». Te avisaremos en menos de 24 horas cuando un administrador la revise.`,
    placeId,
  });

  /* Aviso por correo al equipo de administración. Best-effort: si el correo no
     está configurado o falla, la solicitud ya está guardada y aparece en el
     panel — el correo acelera la revisión, no la garantiza. */
  void notifyAdminsBusinessSubmission({
    businessName: input.name,
    category: input.category ?? "—",
    ownerName: user.name ?? "",
    ownerEmail: user.email,
    plan: input.plan ?? "—",
    address: input.address ?? "",
    barrio: input.barrio ?? "",
    province: input.province ?? "",
  });

  void avisarSolicitudAdmin({
    tipo: "negocio",
    titulo: input.name,
    detalle: `${ciudad || "sin ciudad"} · ${user.name ?? user.email}`,
    enlace: "/admin/solicitudes",
  });

  invalidarCatalogo();

  trackEvent({
    type: "business_registration_completed",
    userId: user.id,
    businessId: placeId,
    categoryId,
  });

  return NextResponse.json(
    { id: placeId, name: input.name, isActive: false },
    { status: 201 },
  );
}
