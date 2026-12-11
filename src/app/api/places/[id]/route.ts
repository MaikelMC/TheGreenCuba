import { NextRequest, NextResponse, after } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { ACCION, registrarActividad } from "@/lib/admin-actividad";
import { canManagePlace, isAdminRequest } from "@/lib/admin-server";
import { cargarCatalogo } from "@/lib/catalogo-server";
import { conIds, diferenciasCatalogo, fusionarMenu } from "@/lib/catalogo";
import { productosDe } from "@/lib/productos-server";
import { aplicarCatalogo } from "@/lib/productos-escritura";
import { normalizarWhatsappCubano } from "@/lib/contact-links";
import { esEnergia } from "@/lib/energia";
import { esTipoReserva } from "@/lib/reserva";
import {
  avisarNegocioNuevo,
  avisarNovedadesDeNegocio,
} from "@/lib/avisos-app-server";
import { avisosPorCambios } from "@/lib/seguidores";
import { avisarCambios } from "@/lib/seguidores-server";
import { getAppUser } from "@/lib/auth/user";
import { DEV_PLACE_ID } from "@/lib/dev-place";
import { saveDevPlaceOverride } from "@/lib/dev-place-server";
import { trackEvent } from "@/lib/analytics/events";
import { db } from "@/lib/db";
import {
  businessOwners,
  categories,
  notifications,
  novedades,
  ofertas,
  places,
  reviews,
  users,
} from "@/lib/db/schema";
import { esAtributo } from "@/lib/ficha/atributos";
import {
  clasificacionActual,
  registrarCambioClasificacion,
  resolverClasificacion,
  type Clasificacion,
  type ClasificacionResuelta,
} from "@/lib/clasificacion-server";
import { normalizarEtiquetas } from "@/lib/ficha/clasificacion";
import {
  esAccionBarra,
  esAccionFicha,
  MAX_ACCIONES_BARRA,
  MAX_ACCIONES_FILA,
} from "@/lib/ficha/acciones";
import { escribirEntregaParcial } from "@/lib/entrega-server";
import { esHorario, type Horario } from "@/lib/ficha/horario";
import { horarioConApertura } from "@/lib/apertura-server";
import {
  esCatalogoFuente,
  esExistenciasModo,
  esModuloFicha,
  esPortadaEncuadre,
  esTipoNegocio,
} from "@/lib/ficha/tipos";
import { generateId } from "@/lib/utils";
import { parsePrecio, validarOferta } from "@/lib/ofertas";
import { cambiosDeCarta } from "@/lib/novedades";
import { toPlaceValues, toUserPlace } from "@/lib/db/mappers";
import { validarDatosTipo } from "@/lib/ficha/datos-tipo";
import {
  getPlaceById,
  invalidarCatalogo,
  resolveCategoryId,
} from "@/lib/db/queries";
import { limite, puede, suscripcionDe } from "@/lib/plans-server";
import { textoBloqueo } from "@/lib/plans";
import {
  AVISOS_DE_FICHA,
  mensajeNegocioVisible,
} from "@/lib/notificaciones-server";
import {
  notifyAdminsBusinessSubmission,
  notifyOwnerBusinessApproved,
  notifyOwnerBusinessRejected,
} from "@/lib/email";
import type {
  PlaceStatus,
  UserPlace,
  UserPlaceMenuItem,
  UserPlaceOferta,
} from "@/lib/places-store";

type Params = { params: Promise<{ id: string }> };

/**
 * La ficha como estaba antes del `PATCH`, para poder comparar.
 *
 * Es lo que separa «oferta nueva» de «la misma oferta reeditada» y «producto
 * nuevo» de «la carta que ya estaba». Se lee de una vez —las dos consultas en
 * paralelo— y solo cuando el cuerpo trae algo que puede disparar un aviso: el
 * guardado normal del horario no paga este viaje.
 */
async function leerFichaPrevia(id: string): Promise<{
  menu: UserPlaceMenuItem[];
  status: PlaceStatus;
  description: string | null;
  schedule: string | null;
  ofertaIds: Set<string>;
}> {
  const [filas, ofertasPrevias, carta] = await Promise.all([
    db
      .select({
        status: places.status,
        description: places.description,
        schedule: places.schedule,
      })
      .from(places)
      .where(eq(places.id, id))
      .limit(1),
    db
      .select({ id: ofertas.id })
      .from(ofertas)
      .where(eq(ofertas.negocioId, id)),
    productosDe(id),
  ]);

  /* `[0]` y no un destructuring directo: dentro de un `Promise.all` cada
     consulta resuelve a su lista de filas —una, por el `limit`—, no a la fila
     suelta. */
  const fila = filas[0];

  return {
    menu: carta,
    /* El respaldo no adivina nada: sin fila, el `update` de abajo responde 404 y
       no hay ningún aviso que mandar. */
    status: fila?.status ?? "active",
    description: fila?.description ?? null,
    schedule: fila?.schedule ?? null,
    ofertaIds: new Set(ofertasPrevias.map((f) => f.id)),
  };
}

/** ¿Cambió el texto de verdad? Vacío y `null` son lo mismo: «no lo dijo». */
function difiereTexto(
  antes: string | null | undefined,
  ahora: string | null | undefined,
): boolean {
  return (antes ?? "").trim() !== (ahora ?? "").trim();
}

/**
 * Los productos de la carta que antes no estaban.
 *
 * Se empareja por `id` cuando lo hay y por nombre cuando no: media carta se
 * guardó antes de que los productos tuvieran id, y comparar solo por id diría
 * que una carta vieja entera es nueva en el primer guardado. El precio de
 * emparejar por nombre es que renombrar un producto sin id cuenta como uno
 * nuevo; se acepta, porque el aviso de más solo molesta una vez.
 */
function nuevosProductos(
  menu: UserPlace["menu"] | undefined,
  previo: UserPlaceMenuItem[],
): string[] {
  if (!Array.isArray(menu)) return [];

  const antes = new Set(
    previo.map((p) => (p.id ?? p.name).trim().toLowerCase()),
  );
  const vistos = new Set<string>();
  const nuevos: string[] = [];

  for (const item of menu) {
    const nombre = item.name?.trim();
    if (!nombre) continue;
    const clave = (item.id ?? item.name).trim().toLowerCase();
    if (antes.has(clave) || vistos.has(clave)) continue;
    vistos.add(clave);
    nuevos.push(nombre);
  }

  return nuevos;
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const place = await getPlaceById(id);
  if (!place) {
    return NextResponse.json(
      { error: "Negocio no encontrado" },
      { status: 404 },
    );
  }
  return NextResponse.json(place);
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const { id } = await params;

  let body: Partial<UserPlace>;
  try {
    body = (await req.json()) as Partial<UserPlace>;
  } catch {
    return NextResponse.json(
      { error: "Cuerpo JSON inválido" },
      { status: 400 },
    );
  }

  /* El `id` se resuelve **antes** de la comprobación, y no después como estaba:
     `canManagePlace` necesita saber de qué negocio se habla para decidir. El
     dueño guarda su ficha desde el panel y es `owner`, no `admin`, así que la
     comprobación de antes le devolvía un 401 en cada guardado.

     El cuerpo decide qué permiso hace falta. El panel manda secciones enteras
     y separadas —la carta va sola, la ficha va sola—, así que un trabajador al
     que solo le dejaron el catálogo no puede colar un cambio de horario en el
     mismo `PATCH`. Si el cuerpo trae las dos cosas, hacen falta las dos. */
  /* Las claves que pertenecen al catálogo y no a la ficha. La línea de
     categorías, el título de la sección y el modo de existencias los edita
     quien edita la carta, no quien edita la portada; `catalogoFuente` y
     `catalogoActualizadoEn` los escribe el servidor. */
  const CLAVES_CATALOGO = new Set([
    "menu",
    "ofertas",
    "menuCategorias",
    "catalogoTitulo",
    "existenciasModo",
    "catalogoFuente",
    "catalogoActualizadoEn",
  ]);
  const tocaCatalogo = Object.keys(body).some((clave) =>
    CLAVES_CATALOGO.has(clave),
  );
  const tocaFicha = Object.keys(body).some(
    (clave) => !CLAVES_CATALOGO.has(clave),
  );

  if (tocaCatalogo && !(await canManagePlace(req, id, "catalogo"))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  if (tocaFicha && !(await canManagePlace(req, id, "ficha"))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  /* La energía de respaldo es una de cuatro cadenas, o nada. La columna es
     `text` sin restricción —drizzle no genera el `check` al declararla con
     `enum`—, así que esta es la única puerta que impide guardar un valor
     inventado. Cadena vacía o `null` significan «quítalo», que es lo que manda
     el formulario al elegir lo contrario; cualquier otra cosa es un 400 y no un
     silencio: un valor que se cae sin decir nada deja al dueño creyendo que
     guardó lo que escribió. Va antes de la rama del negocio de prueba para que
     el fixture reciba la misma comprobación. */
  /* `unknown` y no el tipo del campo, aunque el cast de arriba diga que ya es
     `EnergiaRespaldo`: el cuerpo viene del navegador y una cadena vacía —que el
     formulario manda al elegir lo contrario— es un valor que TypeScript no ve
     por ningún lado. Tratarlo como lo que es, un dato sin comprobar, es lo que
     hace que esta guarda siga teniendo sentido. */
  const energia: unknown = body.energiaRespaldo;
  if (energia !== undefined) {
    if (energia === null || energia === "") {
      body.energiaRespaldo = null;
    } else if (!esEnergia(energia)) {
      return NextResponse.json(
        { error: "La energía de respaldo no es uno de los valores válidos." },
        { status: 400 },
      );
    }
  }

  /* El interruptor de los pedidos es un booleano, y `Boolean("false")` es
     `true`: sin esta guarda, un cuerpo con `"false"` como cadena encendería lo
     que venía a apagar. Va antes de la rama del fixture para que el negocio de
     prueba reciba la misma comprobación. */
  if (
    body.pedidosWhatsapp !== undefined &&
    typeof body.pedidosWhatsapp !== "boolean"
  ) {
    return NextResponse.json(
      { error: "El interruptor de pedidos tiene que ser verdadero o falso." },
      { status: 400 },
    );
  }

  /* ── Reservas por WhatsApp ────────────────────────────────────────────
     Tres guardas de forma, las tres antes de la rama del negocio de prueba
     para que el fixture reciba lo mismo que una ficha real:

     1. `aceptaReservas` es booleano. Mismo motivo que los pedidos: sin esto,
        un cuerpo con `"false"` como cadena —que es `true`— enciende lo que
        venía a apagar.
     2. `tipoReserva` es una de las tres cadenas. La columna es `text` sin
        `check`, así que esta es la única puerta que impide guardar un tipo
        inventado que luego el botón no sabría pintar.
     3. El aforo es un entero positivo, o nada. `null` es «sin tope», que es
        distinto de `0` («no admite a nadie»), y por eso el vacío se acepta.

     Y el candado del plan: sin `reservas_whatsapp` (Pro) no se escribe nada de
     esto. El panel ya lo pinta bloqueado; esto es lo que impide que desde la
     consola alguien se encienda la función que no paga. */
  if (
    body.aceptaReservas !== undefined &&
    typeof body.aceptaReservas !== "boolean"
  ) {
    return NextResponse.json(
      { error: "El interruptor de reservas tiene que ser verdadero o falso." },
      { status: 400 },
    );
  }

  const tipoReserva: unknown = body.tipoReserva;
  if (tipoReserva !== undefined && !esTipoReserva(tipoReserva)) {
    return NextResponse.json(
      {
        error: "El tipo de reserva tiene que ser mesa, apartado o cita.",
      },
      { status: 400 },
    );
  }

  const aforo: unknown = body.aforoMaxPersonas;
  if (
    aforo !== undefined &&
    aforo !== null &&
    (!Number.isInteger(aforo) ||
      (aforo as number) < 1 ||
      (aforo as number) > 1000)
  ) {
    return NextResponse.json(
      { error: "El aforo tiene que ser un número entero de personas." },
      { status: 400 },
    );
  }

  /* El cupo del día lleva la misma guarda que el aforo: entero positivo o
     nada, porque `null` es «sin tope» y el `0` sería «no admite a nadie», que
     es un estado que no se ofrece. */
  const aforoDiario: unknown = body.aforoDiarioPersonas;
  if (
    aforoDiario !== undefined &&
    aforoDiario !== null &&
    (!Number.isInteger(aforoDiario) ||
      (aforoDiario as number) < 1 ||
      (aforoDiario as number) > 1000)
  ) {
    return NextResponse.json(
      { error: "El cupo diario tiene que ser un número entero de personas." },
      { status: 400 },
    );
  }

  if (
    body.plantillaReserva !== undefined &&
    body.plantillaReserva !== null &&
    typeof body.plantillaReserva !== "string"
  ) {
    return NextResponse.json(
      { error: "La plantilla de la reserva tiene que ser texto." },
      { status: 400 },
    );
  }

  const tocaReservas =
    body.aceptaReservas !== undefined ||
    body.tipoReserva !== undefined ||
    body.aforoMaxPersonas !== undefined ||
    body.aforoDiarioPersonas !== undefined ||
    body.plantillaReserva !== undefined;
  if (tocaReservas && !(await puede(id, "reservas_whatsapp"))) {
    return NextResponse.json(
      {
        error: "Las reservas por WhatsApp están disponibles en el plan Pro.",
      },
      { status: 403 },
    );
  }

  /* ── Ficha por tipo ────────────────────────────────────────────────────
     `toPlaceValues` ya deja pasar estos campos, así que esta es la puerta que
     impide guardar un jsonb inventado que la ficha intentará pintar mañana.
     Se rechaza con 400 en vez de corregir, como con la energía: un valor que
     se cae en silencio deja al dueño creyendo que guardó lo que escribió.
     Todo va antes de la rama del negocio de prueba para que el fixture reciba
     la misma comprobación. */
  if (
    body.tipoNegocio !== undefined &&
    body.tipoNegocio !== null &&
    !esTipoNegocio(body.tipoNegocio)
  ) {
    return NextResponse.json(
      { error: "Ese tipo de negocio no existe." },
      { status: 400 },
    );
  }

  if (
    body.modulosActivos !== undefined &&
    (!Array.isArray(body.modulosActivos) ||
      !body.modulosActivos.every(esModuloFicha))
  ) {
    return NextResponse.json(
      { error: "Hay un módulo de ficha que no existe." },
      { status: 400 },
    );
  }

  if (
    body.atributos !== undefined &&
    (!Array.isArray(body.atributos) || !body.atributos.every(esAtributo))
  ) {
    return NextResponse.json(
      { error: "Hay un atributo que no está en el catálogo." },
      { status: 400 },
    );
  }

  const colorMarca: unknown = body.colorMarca;
  if (
    colorMarca !== undefined &&
    colorMarca !== null &&
    colorMarca !== "" &&
    (typeof colorMarca !== "string" || !/^#[0-9a-fA-F]{6}$/.test(colorMarca))
  ) {
    return NextResponse.json(
      { error: "El color de marca tiene que ser un hex de seis cifras." },
      { status: 400 },
    );
  }

  if (
    body.portadaEncuadre !== undefined &&
    body.portadaEncuadre !== null &&
    !esPortadaEncuadre(body.portadaEncuadre)
  ) {
    return NextResponse.json(
      { error: "El encuadre tiene que ser centro, arriba o abajo." },
      { status: 400 },
    );
  }

  const acciones: unknown = body.acciones;
  if (acciones !== undefined && acciones !== null) {
    const { fila, barra } = acciones as { fila?: unknown; barra?: unknown };
    if (
      !Array.isArray(fila) ||
      !fila.every(esAccionFicha) ||
      fila.length > MAX_ACCIONES_FILA ||
      !Array.isArray(barra) ||
      !barra.every(esAccionBarra) ||
      barra.length > MAX_ACCIONES_BARRA
    ) {
      return NextResponse.json(
        {
          error: `Las acciones tienen que ser las del catálogo, con ${MAX_ACCIONES_FILA} como máximo en la fila y ${MAX_ACCIONES_BARRA} en la barra.`,
        },
        { status: 400 },
      );
    }
  }

  if (
    body.horario !== undefined &&
    body.horario !== null &&
    !esHorario(body.horario)
  ) {
    return NextResponse.json(
      { error: "El horario tiene horas o excepciones mal formadas." },
      { status: 400 },
    );
  }

  /* Abrir o cerrar a mano y el horario van juntos: abrir fuera de horario
     guarda una apertura manual que gana al horario hasta su próxima apertura;
     cerrar la quita; y editar las franjas conserva la que esté vigente. Solo el
     botón rápido del panel manda `abrirAhora`: el guardado de la ficha también
     lleva `status` y no debe abrir nada por su cuenta. */
  if (body.status !== undefined || body.horario !== undefined) {
    const horario = await horarioConApertura(id, {
      status: body.status,
      abrirAhora: (body as { abrirAhora?: unknown }).abrirAhora === true,
      horario: body.horario as Horario | null | undefined,
    });
    if (horario !== undefined) body.horario = horario;
  }

  if (
    body.cerradoMensaje !== undefined &&
    body.cerradoMensaje !== null &&
    (typeof body.cerradoMensaje !== "string" ||
      body.cerradoMensaje.length > 140)
  ) {
    return NextResponse.json(
      {
        error:
          "El mensaje de cierre tiene que ser texto de 140 caracteres como máximo.",
      },
      { status: 400 },
    );
  }

  /* La entrega se escribe aparte y de forma atómica: el `SET` fusiona solo sus
     claves en la base, así que este guardado no puede pisar una pausa puesta
     desde Telegram en el mismo momento. Se quita del cuerpo para que
     `toPlaceValues` no la vuelva a escribir entera. Va antes de las ofertas
     para que un parche inválido no deje media escritura. */
  let entregaEscrita = false;
  if (body.entrega !== undefined) {
    const resultado = await escribirEntregaParcial(id, body.entrega);
    if (!resultado.ok) {
      return NextResponse.json(
        { error: resultado.error },
        { status: resultado.code === "no_encontrado" ? 404 : 400 },
      );
    }
    delete body.entrega;
    entregaEscrita = true;
  }

  const comoComprar: unknown = body.comoComprar;
  if (comoComprar !== undefined && comoComprar !== null) {
    const c = comoComprar as { recoger?: unknown; apartar?: unknown };
    if (typeof c.recoger !== "boolean" || typeof c.apartar !== "boolean") {
      return NextResponse.json(
        {
          error:
            "«Cómo comprar» solo admite recoger y apartar, en verdadero o falso.",
        },
        { status: 400 },
      );
    }
  }

  const comoAtiende: unknown = body.comoAtiende;
  if (comoAtiende !== undefined && comoAtiende !== null) {
    const c = comoAtiende as {
      conCita?: unknown;
      sinCita?: unknown;
      aDomicilio?: unknown;
    };
    if (
      typeof c.conCita !== "boolean" ||
      typeof c.sinCita !== "boolean" ||
      typeof c.aDomicilio !== "boolean"
    ) {
      return NextResponse.json(
        {
          error: "«Cómo atiende» solo admite con cita, sin cita y a domicilio.",
        },
        { status: 400 },
      );
    }
  }

  /* Los datos propios del tipo (equipos, garantía, entrada…): se limpian y, si
     algo no vale, se rechazan con una frase en vez de guardarlo a medias. */
  if (body.datosTipo !== undefined && body.datosTipo !== null) {
    const limpio = validarDatosTipo(body.datosTipo);
    if (!limpio) {
      return NextResponse.json(
        {
          error:
            "Los datos de tu tipo de negocio tienen un valor que no vale: revisa textos largos, números y la lista de equipos.",
        },
        { status: 400 },
      );
    }
    body.datosTipo = limpio;
  }

  const especialDia: unknown = body.especialDia;
  if (especialDia !== undefined && especialDia !== null) {
    const e = especialDia as {
      titulo?: unknown;
      descripcion?: unknown;
      precio?: unknown;
      moneda?: unknown;
      hasta?: unknown;
    };
    if (
      typeof e.titulo !== "string" ||
      !e.titulo.trim() ||
      (e.descripcion !== undefined && typeof e.descripcion !== "string") ||
      typeof e.precio !== "string" ||
      e.precio.length > 40 ||
      typeof e.moneda !== "string" ||
      !e.moneda.trim() ||
      typeof e.hasta !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(e.hasta)
    ) {
      return NextResponse.json(
        {
          error:
            "El especial del día necesita título, precio, moneda y una fecha de fin.",
        },
        { status: 400 },
      );
    }
  }

  if (
    body.catalogoTitulo !== undefined &&
    body.catalogoTitulo !== null &&
    (typeof body.catalogoTitulo !== "string" || body.catalogoTitulo.length > 40)
  ) {
    return NextResponse.json(
      {
        error:
          "El título del catálogo tiene que ser texto de 40 caracteres como máximo.",
      },
      { status: 400 },
    );
  }

  const menuCategorias: unknown = body.menuCategorias;
  if (menuCategorias !== undefined && menuCategorias !== null) {
    if (
      !Array.isArray(menuCategorias) ||
      !menuCategorias.every(
        (c: { nombre?: unknown; orden?: unknown }) =>
          typeof c?.nombre === "string" &&
          c.nombre.trim().length > 0 &&
          c.nombre.length <= 40 &&
          typeof c.orden === "number" &&
          Number.isInteger(c.orden),
      ) ||
      new Set(
        menuCategorias.map((c: { nombre: string }) =>
          c.nombre.trim().toLowerCase(),
        ),
      ).size !== menuCategorias.length
    ) {
      return NextResponse.json(
        {
          error:
            "Las categorías del catálogo necesitan un nombre único y un orden entero.",
        },
        { status: 400 },
      );
    }
  }

  if (
    body.existenciasModo !== undefined &&
    !esExistenciasModo(body.existenciasModo)
  ) {
    return NextResponse.json(
      { error: "El modo de existencias no es uno de los válidos." },
      { status: 400 },
    );
  }

  /* El «actualizado hace X» significa lo que dice: solo se mueve cuando cambia
     la carta. Se ignora lo que mande el cliente —un número inventado haría que
     la ficha presumiera de frescura— y se sella aquí. */
  if (body.menu !== undefined) body.catalogoActualizadoEn = Date.now();
  else delete body.catalogoActualizadoEn;

  if (
    body.catalogoFuente !== undefined &&
    !esCatalogoFuente(body.catalogoFuente)
  ) {
    return NextResponse.json(
      { error: "La fuente del catálogo tiene que ser manual o erp." },
      { status: 400 },
    );
  }
  /* `erp` queda reservado al sincronizador, que entra como administración: si
     lo escribiera el dueño, un guardado manual se haría pasar por una
     sincronización y el siguiente sync se lo creería. */
  if (body.catalogoFuente === "erp" && !(await isAdminRequest(req))) {
    return NextResponse.json(
      {
        error:
          "Solo la administración puede marcar el catálogo como sincronizado.",
      },
      { status: 403 },
    );
  }

  if (body.resenaDestacadaId !== undefined && body.resenaDestacadaId !== null) {
    if (typeof body.resenaDestacadaId !== "string") {
      return NextResponse.json(
        { error: "La reseña destacada no es válida." },
        { status: 400 },
      );
    }
    /* Tiene que ser una reseña **de este negocio**: el id solo no basta, y
       guardarlo sin comprobar dejaría destacar la reseña de otro lugar. */
    const [resena] = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(
        and(eq(reviews.id, body.resenaDestacadaId), eq(reviews.placeId, id)),
      )
      .limit(1);
    if (!resena) {
      return NextResponse.json(
        { error: "Esa reseña no pertenece a este negocio." },
        { status: 400 },
      );
    }
  }

  if (
    body.plantillaPedido !== undefined &&
    body.plantillaPedido !== null &&
    (typeof body.plantillaPedido !== "string" ||
      body.plantillaPedido.length > 500)
  ) {
    return NextResponse.json(
      {
        error:
          "La plantilla del pedido tiene que ser texto de 500 caracteres como máximo.",
      },
      { status: 400 },
    );
  }

  /* El negocio de prueba no tiene fila en `places`, así que su edición no es un
     `update` sino la copia personal del usuario (`place_overrides`). Va aquí,
     antes de toda la lógica de abajo, porque cada bloque siguiente consulta o
     escribe la tabla `places` y el fixture no está allí. `canManagePlace` ya ha
     dejado pasar solo a quien puede verlo. */
  if (id === DEV_PLACE_ID) {
    const user = await getAppUser();
    if (!user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    const saved = await saveDevPlaceOverride(user.id, body);
    return NextResponse.json(saved);
  }

  /* Publicar es cosa de administración, y por eso se tira el campo si quien
     llama no lo es. `canManagePlace` deja pasar al dueño —tiene que poder
     corregir su ficha—, y el dueño que espera aprobación tiene la misma sesión
     que tendrá después: con esto fuera, un `PATCH {"isActive": true}` desde la
     consola se publicaba solo y la revisión no valía nada. El panel del dueño
     no manda ese campo, así que aquí no se pierde nada.

     `plan` va en el mismo saco y por la misma razón: lo elige el dueño **al
     darse de alta**, por `/api/business`, que es la que valida la lista de
     planes; desde aquí no. Hoy solo pinta una etiqueta en el panel, pero el día
     que un plan abra funciones de pago este es el `PATCH` que se regalaría el
     ascenso.

     `verificado` también: el sello lo pone la administración, y el dueño que lo
     mandara desde la consola se lo colgaría sin que nadie lo revisara. El
     formulario del admin —el único que lo escribe— sí pasa la comprobación.

     La comprobación va solo cuando alguno de los dos campos viene, que es el
     caso raro: la aprobación desde `/admin` y los scripts con `x-admin-key`. */
  if (
    (body.isActive !== undefined ||
      body.plan !== undefined ||
      body.reviewStatus !== undefined ||
      body.verificado !== undefined) &&
    !(await isAdminRequest(req))
  ) {
    delete body.isActive;
    delete body.plan;
    delete body.reviewStatus;
    delete body.verificado;
  }

  const name = typeof body.name === "string" ? body.name.trim() : undefined;
  if (name === "") {
    return NextResponse.json(
      { error: "El nombre no puede quedar vacío" },
      { status: 400 },
    );
  }
  if (body.lat !== undefined && !Number.isFinite(body.lat)) {
    return NextResponse.json({ error: "Latitud inválida" }, { status: 400 });
  }
  if (body.lng !== undefined && !Number.isFinite(body.lng)) {
    return NextResponse.json({ error: "Longitud inválida" }, { status: 400 });
  }

  /* Igual que en el alta: el WhatsApp se guarda normalizado (`+53XXXXXXXX`).
     Vacío vale —borrar el número es un dato—, y lo que no se entiende se
     rechaza en vez de guardarse, porque de ahí sale el enlace de los pedidos. */
  if (typeof body.whatsapp === "string" && body.whatsapp.trim()) {
    const numero = normalizarWhatsappCubano(body.whatsapp);
    if (!numero) {
      return NextResponse.json(
        {
          error:
            "El número de WhatsApp no parece cubano. Escríbelo como +53 5 123 4567.",
        },
        { status: 400 },
      );
    }
    body.whatsapp = numero;
  }

  /* La carta que manda la administración —su formulario la edita entera— se
     convierte en operaciones por producto contra la tabla (fase C): solo se
     tocan los productos que cambiaron, y el tope del plan, «Hoy hay» y el
     precio numérico los aplica `aplicarCatalogo`. `places.menu` ya no se
     escribe. Se aplica más abajo, cuando ya pasaron todas las validaciones. */
  const menuEnviado = Array.isArray(body.menu)
    ? conIds(body.menu as UserPlaceMenuItem[])
    : null;
  delete body.menu;

  /* Lo que había antes, una sola vez para los tres avisos. Se lee aquí, con los
     cambios de tipo ya filtrados y antes de tocar las ofertas —que es el único
     bloque de abajo que borra—, y solo si el cuerpo trae algo que avisa. */
  const previo =
    Array.isArray(body.ofertas) ||
    menuEnviado !== null ||
    body.status !== undefined ||
    body.description !== undefined ||
    body.schedule !== undefined
      ? await leerFichaPrevia(id)
      : null;

  /* Las ofertas que se van a guardar y no estaban: son las que avisan. Se llena
     dentro del bloque de abajo y se lee al final, cuando ya se sabe que el
     guardado entró. */
  let ofertasNuevas: UserPlaceOferta[] = [];

  /* Las ofertas flash viven en su propia tabla, así que no pasan por
     `toPlaceValues` —que escribe columnas de `places`— y se guardan aquí
     aparte, igual que el menú. El panel manda la lista entera en cada guardado,
     así que se **reemplaza**: borrar las del negocio e insertar las que vienen.
     Los `id` son del cliente y estables, pero el `createdAt` se reescribe en
     cada guardado; no se enseña por ningún lado.

     Borrado e inserción van en una transacción: si la segunda falla, el
     negocio conserva las ofertas que tenía. */
  if (Array.isArray(body.ofertas)) {
    const limpias: UserPlaceOferta[] = [];
    for (const entrada of body.ofertas) {
      const resultado = validarOferta(entrada);
      if (typeof resultado === "string") {
        return NextResponse.json({ error: resultado }, { status: 400 });
      }
      limpias.push(resultado);
    }

    if (previo) {
      const ahora = Date.now();
      ofertasNuevas = limpias.filter(
        (o) => !previo.ofertaIds.has(o.id) && o.termina > ahora,
      );
    }

    /* Las comprobaciones de plan solo cuando queda alguna oferta, y esto no es
       un atajo: el panel manda la lista entera en **cada** guardado, así que un
       negocio en Gratis —cuyo tope es 0— no podría guardar ni el horario por
       llevar `ofertas: []` en el cuerpo. Vaciar la lista vale siempre; es el
       estado al que apunta bajar de plan. */
    if (limpias.length > 0) {
      /* Primero el permiso, después el tope. Los dos van juntos porque el tope
         solo no basta: sin Marketing activo `ofertas_vigentes_max` es 0, y el
         dueño leería «tu plan permite hasta 0 ofertas», que no explica nada. */
      if (!(await puede(id, "ofertas_flash"))) {
        /* La pieza que la abre sale del catálogo, como el candado del panel:
           el texto fijo nombraba un «módulo Marketing» que ya no existe. */
        const via = textoBloqueo("ofertas_flash", await cargarCatalogo());
        return NextResponse.json(
          { error: `Las ofertas flash no entran en tu plan. ${via}.` },
          { status: 403 },
        );
      }

      /* El tope cuenta las que **no han caducado**, no solo las vivas: una
         oferta programada para mañana ocupa el mismo sitio que una de hoy, y
         contarla aparte dejaría colar una lista entera de futuras. */
      const tope = await limite(id, "ofertas_vigentes_max");
      if (tope !== null) {
        const ahora = Date.now();
        const enPie = limpias.filter((o) => o.termina > ahora).length;
        if (enPie > tope) {
          return NextResponse.json(
            {
              error: `Tu plan permite ${tope} ofertas a la vez. Quita alguna o espera a que caduque.`,
            },
            { status: 400 },
          );
        }
      }
    }

    /* Cada oferta apunta a un producto de la carta (`productos.id`). Con la
       clave foránea de la fase C una que apunte a nada haría fallar el insert
       entero; se dice antes y con una frase que se entiende. */
    if (limpias.length > 0) {
      const carta = previo?.menu ?? (await productosDe(id));
      const ids = new Set(carta.map((p) => p.id));
      if (limpias.some((o) => !ids.has(o.productoId))) {
        return NextResponse.json(
          {
            error:
              "Una oferta apunta a un producto que ya no está en la carta. Elige otro producto.",
          },
          { status: 400 },
        );
      }

      /* Una oferta **nueva** no empieza en el pasado. Antes solo lo comprobaba
         el formulario (`inicioValido`). Las que ya existían se reenvían enteras
         en cada guardado y una en curso empezó, por definición, antes de
         ahora: por eso solo las nuevas. Quince minutos de margen para un
         teléfono con el reloj algo atrasado, que no debe quedarse sin guardar. */
      /* Sin `previo` no se sabe cuáles son nuevas: tratarlas todas como tales
         rechazaría las que ya van en curso. Mejor no comprobar que bloquear. */
      const margen = Date.now() - 15 * 60_000;
      if (
        previo &&
        limpias.some((o) => !previo.ofertaIds.has(o.id) && o.inicia < margen)
      ) {
        return NextResponse.json(
          { error: "Una oferta nueva no puede empezar antes de ahora." },
          { status: 400 },
        );
      }

      /* El precio rebajado tiene que ser menor que el de la carta. Solo cuando
         los dos son cifras: con texto libre («3–5 USD») no hay con qué
         comparar, y `precioConOferta` tampoco tacharía nada. */
      for (const o of limpias) {
        if (!o.precioOferta) continue;
        const original = parsePrecio(
          carta.find((p) => p.id === o.productoId)?.price ?? "",
        );
        const rebajado = parsePrecio(o.precioOferta);
        if (original !== null && rebajado !== null && rebajado >= original) {
          return NextResponse.json(
            {
              error: `«${o.titulo}»: el precio rebajado tiene que ser menor que el de la carta (${original}).`,
            },
            { status: 400 },
          );
        }
      }
    }

    await db.transaction(async (tx) => {
      await tx.delete(ofertas).where(eq(ofertas.negocioId, id));
      if (limpias.length > 0) {
        await tx.insert(ofertas).values(
          limpias.map((o) => ({
            ...o,
            negocioId: id,
            descripcion: o.descripcion ?? null,
            precioOferta: o.precioOferta ?? null,
            descuentoPct: o.descuentoPct ?? null,
            /* Epoch en ms en el cliente, `Date` en la columna: el mapeo lo hace
               aquí porque esta es la única puerta de escritura. */
            inicia: new Date(o.inicia),
            termina: new Date(o.termina),
          })),
        );
      }
    });
  }

  /* Solo se resuelve la categoría si el cuerpo la trae. Si no viene, `values`
     no toca `category_id` y la que tenía se queda. */
  let categoryId: string | null = null;
  if (body.category !== undefined) {
    categoryId = await resolveCategoryId(body.category);
    if (!categoryId) {
      return NextResponse.json(
        { error: `La categoría «${body.category}» no existe.` },
        { status: 400 },
      );
    }
  }

  /* La clasificación nueva: con tipo, la principal la fija el tipo (salvo
     «otro») y la secundaria se valida contra él. Manda sobre `category`, que
     es la etiqueta suelta de antes y no sabe nada del tipo. */
  let clasificacion: Extract<ClasificacionResuelta, { ok: true }> | null = null;
  let clasificacionAntes: Clasificacion | null = null;
  const tocaClasificacion =
    body.tipoNegocio !== undefined ||
    body.categoria !== undefined ||
    body.categoriaSecundaria !== undefined ||
    body.category !== undefined;
  if (tocaClasificacion) {
    clasificacionAntes = await clasificacionActual(id);
    const tipo =
      body.tipoNegocio !== undefined ? body.tipoNegocio : clasificacionAntes?.tipo;
    if (tipo) {
      const principalDeEtiqueta =
        body.category !== undefined && categoryId
          ? (
              await db
                .select({ slug: categories.slug })
                .from(categories)
                .where(eq(categories.id, categoryId))
                .limit(1)
            )[0]?.slug
          : undefined;
      const r = await resolverClasificacion(
        {
          tipo,
          principal: body.categoria ?? principalDeEtiqueta,
          secundaria: body.categoriaSecundaria,
        },
        clasificacionAntes,
      );
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
      clasificacion = r;
      categoryId = r.columnas.categoryId;
    }
  }

  let cartaDespues: UserPlaceMenuItem[] | null = null;
  if (menuEnviado) {
    const cartaAntes = previo?.menu ?? (await productosDe(id));
    const resultado = await aplicarCatalogo(
      id,
      diferenciasCatalogo(
        cartaAntes,
        fusionarMenu(menuEnviado, cartaAntes),
        false,
      ),
    );
    if (!resultado.ok) {
      return NextResponse.json(
        { error: resultado.error },
        { status: resultado.status },
      );
    }
    cartaDespues = resultado.productos;
  }

  const values = toPlaceValues(
    name === undefined ? body : { ...body, name },
    categoryId,
  );
  if (clasificacion) {
    values.tipoNegocio = clasificacion.columnas.tipoNegocio;
    values.categoryId = clasificacion.columnas.categoryId;
    values.categoriaSecundariaId = clasificacion.columnas.categoriaSecundariaId;
  }
  if (body.etiquetas !== undefined) values.tags = normalizarEtiquetas(body.etiquetas);
  /* Las ofertas flash pueden ser lo único que viaja en el cuerpo: su sección
     del panel manda `{ ofertas }` y nada más, porque no toca ninguna columna
     de `places`. Antes ese caso caía en «No hay nada que actualizar» **después**
     de haber reemplazado las ofertas: la base cambiaba y el panel recibía un
     400 que decía que no se había guardado nada. Sin ofertas en el cuerpo, el
     cuerpo vacío sigue siendo un error. */
  if (
    Object.keys(values).length === 0 &&
    !Array.isArray(body.ofertas) &&
    !entregaEscrita &&
    cartaDespues === null
  ) {
    return NextResponse.json(
      { error: "No hay nada que actualizar" },
      { status: 400 },
    );
  }

  /* Aprobar publica: sin tipo de negocio la ficha no tiene forma de ficha y
     Aprobar queda desactivado en el panel. La comprobación se repite aquí
     porque el botón no es la frontera de seguridad; también cubre el atajo de
     `admin-pendientes` y cualquier llamada directa al `PATCH`. */
  if (body.reviewStatus === "approved" && body.isActive === true) {
    const [actual] = await db
      .select({ tipoNegocio: places.tipoNegocio })
      .from(places)
      .where(eq(places.id, id))
      .limit(1);
    const tipo = body.tipoNegocio ?? actual?.tipoNegocio;
    if (!tipo) {
      return NextResponse.json(
        {
          error:
            "Asigna un tipo de negocio antes de aprobar y publicar la solicitud.",
        },
        { status: 400 },
      );
    }
  }

  /* Sin columnas que escribir no se lanza un `update` con `set({})` —Drizzle lo
     rechaza—: se relee la fila para tener el `row` que usan los avisos. */
  const [row] =
    Object.keys(values).length > 0
      ? await db.update(places).set(values).where(eq(places.id, id)).returning()
      : await db.select().from(places).where(eq(places.id, id)).limit(1);
  if (!row) {
    return NextResponse.json(
      { error: "Negocio no encontrado" },
      { status: 404 },
    );
  }

  if (clasificacion) {
    const autor = (await getAppUser())?.id ?? "desconocido";
    await registrarCambioClasificacion(
      id,
      clasificacionAntes,
      clasificacion.valor,
      autor,
      "edición",
    );
  }

  if (body.reviewStatus === "approved" && body.isActive === true) {
    const [owner] = await db
      .select({ userId: businessOwners.userId })
      .from(businessOwners)
      .where(eq(businessOwners.placeId, id))
      .limit(1);

    if (owner) {
      /* El mismo texto que suelta `asegurarAvisosDeNegocio` cuando el aviso no
         lo pone esta ruta: una sola frase que dice que el negocio ya se ve y con
         qué plan. Dos redacciones para el mismo hecho se leen como dos hechos. */
      const aviso = {
        type: "business_approved",
        title: "Tu negocio ya está visible",
        message: mensajeNegocioVisible(
          row.name,
          await suscripcionDe(id),
          await cargarCatalogo(),
        ),
        readAt: null,
      };

      const [previous] = await db
        .update(notifications)
        .set(aviso)
        /* Solo los avisos de estado de **este dueño** en esa ficha. Sin el
           filtro de tipo, reescribir el aviso se llevaba por delante también el
           de «la prueba termina pronto», que cuelga del mismo `placeId`. Sin el
           de usuario, un negocio que cambia de manos reescribía el aviso del
           dueño anterior —que no tiene por qué enterarse de la aprobación
           nueva— y el nuevo se quedaba sin el suyo. */
        .where(
          and(
            eq(notifications.placeId, id),
            eq(notifications.userId, owner.userId),
            inArray(notifications.type, [...AVISOS_DE_FICHA]),
          ),
        )
        .returning({ id: notifications.id });

      if (!previous) {
        await db.insert(notifications).values({
          id: generateId(),
          userId: owner.userId,
          ...aviso,
          placeId: id,
        });
      }

      // Email al propietario (best-effort)
      const [ownerUser] = await db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, owner.userId))
        .limit(1);
      if (ownerUser?.email) {
        const placeUrl = `${process.env.NEXT_PUBLIC_APP_URL}/place/${id}`;
        void notifyOwnerBusinessApproved({
          ownerEmail: ownerUser.email,
          businessName: row.name,
          placeUrl,
        });
      }
    }

    trackEvent({
      type: "business_approved",
      businessId: id,
      userId: owner?.userId ?? null,
    });

    /* «Hay un negocio nuevo en tu provincia». Va con `after()` porque el push
       puede tardar y el administrador está esperando la aprobación, no el
       aviso. `avisarNegocioNuevo` comprueba que la ficha esté publicada y no
       repite el aviso si ya salió. */
    after(async () => {
      await avisarNegocioNuevo(id);
    });
  }

  /* ── Los avisos a seguidores ────────────────────────────────────────────

     Se dispara al publicar una oferta flash, al añadir un producto a la carta o
     al volver a abrir. Qué merece un aviso lo decide `avisosPorCambios`, que es
     puro y está probado; aquí solo se junta lo que había con lo que llega.

     Va **fuera del camino de la respuesta** y después de escribir: el aviso
     sale por Telegram, y el dueño está guardando su ficha, no esperando a que
     salga. `avisarCambios` es quien comprueba el plan (Pro) y el tope de tres
     por semana, y no lanza nunca: un aviso que no sale no puede tumbar un
     guardado que sí entró.

     Con `after()` y no con `void`: en Vercel la función se congela al mandar la
     respuesta y un `void` se queda a medias —los envíos ya empezados no
     terminan—. `after()` mantiene viva la invocación hasta que el trabajo
     acaba, que es lo mismo que hace el webhook de Telegram. */
  if (previo) {
    const avisos = avisosPorCambios({
      negocio: row.name,
      ofertasNuevas: ofertasNuevas.map((o) => ({
        titulo: o.titulo,
        descripcion: o.descripcion,
      })),
      productosNuevos: cartaDespues
        ? nuevosProductos(cartaDespues, previo.menu)
        : [],
      reabre: body.status === "active" && previo.status !== "active",
    });
    if (avisos.length > 0) {
      after(async () => {
        await avisarCambios(id, avisos);
      });
    }
  }

  /* ── Novedades del home ────────────────────────────────────────────────
     Lo que el negocio cambió en su carta o en su ficha se guarda para que el
     home lo pueda enseñar. Se registra para cualquiera: el endpoint decide
     después si el negocio tiene plan vigente. Las **ofertas no se guardan
     aquí**; viven en su tabla y el endpoint las lee en vivo.

     Best-effort a propósito: esto es un extra, y un fallo al escribirlo no
     puede tumbar el guardado que el dueño acaba de hacer. */
  if (previo) {
    const { productosNuevos, cambiosPrecio } = cambiosDeCarta(
      previo.menu,
      cartaDespues ?? previo.menu,
    );
    const filas: (typeof novedades.$inferInsert)[] = [];

    for (const producto of productosNuevos) {
      filas.push({
        id: generateId(),
        negocioId: id,
        tipo: "producto_nuevo",
        titulo: `Nuevo en la carta: ${producto.nombre}`,
        productoId: producto.productoId ?? null,
        productoNombre: producto.nombre,
        imagenUrl: producto.imagenUrl ?? null,
      });
    }

    for (const producto of cambiosPrecio) {
      filas.push({
        id: generateId(),
        negocioId: id,
        tipo: "cambio_precio",
        titulo: `${producto.nombre} cambió de precio`,
        productoId: producto.productoId ?? null,
        productoNombre: producto.nombre,
        imagenUrl: producto.imagenUrl ?? null,
        precioAntes: producto.precioAntes ?? null,
        precioAhora: producto.precio,
      });
    }

    if (row.status === "active" && previo.status !== "active") {
      filas.push({
        id: generateId(),
        negocioId: id,
        tipo: "actualizacion",
        titulo: "Volvió a abrir",
      });
    }
    if (difiereTexto(previo.description, row.description)) {
      filas.push({
        id: generateId(),
        negocioId: id,
        tipo: "actualizacion",
        titulo: "Descripción actualizada",
      });
    }
    if (difiereTexto(previo.schedule, row.schedule)) {
      filas.push({
        id: generateId(),
        negocioId: id,
        tipo: "actualizacion",
        titulo: "Horario actualizado",
        texto: row.schedule?.trim() || null,
      });
    }

    let novedadesGuardadas = false;
    if (filas.length > 0) {
      try {
        await db.insert(novedades).values(filas);
        novedadesGuardadas = true;
      } catch {
        /* Sin novedad, pero el guardado sigue. */
      }
    }

    /* El aviso al móvil sale de aquí y no de `avisarCambios`: aquel habla en
       nombre del negocio por Telegram y tiene su tope semanal; este es La Verde
       contando lo que cambió a quien lo sigue o lo tiene cerca. `after()` para
       que el envío no retrase la respuesta al dueño.

       Las ofertas también cuentan: quien marcó «Avísame» espera enterarse de
       una oferta flash igual que de un producto nuevo, y es lo primero que
       enseña el feed. Van delante porque suelen ser el motivo del guardado. */
    const titulares = [
      ...ofertasNuevas.map((oferta) => oferta.titulo),
      ...filas.map((fila) => fila.titulo),
    ].filter((titulo): titulo is string => Boolean(titulo));

    if (
      (novedadesGuardadas || ofertasNuevas.length > 0) &&
      titulares.length > 0
    ) {
      const provincia = row.province?.trim() || row.city?.trim() || null;
      const visible = row.isActive;
      after(async () => {
        await avisarNovedadesDeNegocio({
          negocioId: id,
          nombre: row.name,
          provincia,
          titulares,
          visible,
        });
      });
    }
  }

  /* Antes de releer, y no después: `getPlaceById` está cacheado, así que sin
     invalidar primero devolvería la ficha vieja y el panel guardaría un cambio
     que no se ve. El orden importa. */
  invalidarCatalogo();

  /* La categoría puede haber cambiado: se relee para devolver la etiqueta nueva
     en vez de la que mandó el cliente, que podría ser otra. */
  /* Solo se registra lo que hace administración. El dueño guarda su ficha a
     diario y esa actividad no es de la bandeja del panel: el historial de
     negocio, cuando llegue, tendrá su propio sitio. */
  const actor = await getAppUser();
  if (actor?.role === "admin" && row) {
    /* `previo` solo trae lo que necesitan los avisos —carta, horario, estado—,
       así que el cambio de revisión y de destacado se lee del cuerpo, que es
       lo que mandó el formulario de administración. */
    const revision = body.reviewStatus;
    const destaque = body.isBoosted === true || body.isBoosted === false;

    await registrarActividad({
      accion:
        revision === "approved"
          ? ACCION.aprobarSolicitud
          : revision === "rejected"
            ? ACCION.rechazarSolicitud
            : destaque
              ? body.isBoosted
                ? ACCION.destacarNegocio
                : ACCION.quitarDestacado
              : ACCION.editarNegocio,
      objetoTipo: "negocio",
      objetoId: id,
      resumen:
        revision === "approved"
          ? `Aprobó el negocio «${row.name}»`
          : revision === "rejected"
            ? `Rechazó el negocio «${row.name}»`
            : destaque
              ? body.isBoosted
                ? `Destacó el negocio «${row.name}»`
                : `Quitó el destacado de «${row.name}»`
              : `Editó el negocio «${row.name}»`,
      datos: {
        estadoRevision: revision ?? row.reviewStatus,
        destacado: row.isBoosted,
      },
    });
  }

  const updated = await getPlaceById(id);
  return NextResponse.json(
    updated ?? toUserPlace({ ...row, categoryName: null }),
  );
}

export async function DELETE(req: NextRequest, { params }: Params) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { id } = await params;
  let rejectionMessage = "";
  try {
    const body = (await req.json()) as { message?: unknown };
    if (typeof body.message === "string")
      rejectionMessage = body.message.trim().slice(0, 1000);
  } catch {
    /* DELETE sin cuerpo sigue siendo válido para las eliminaciones del panel. */
  }

  const [owner] = await db
    .select({ userId: businessOwners.userId })
    .from(businessOwners)
    .where(eq(businessOwners.placeId, id))
    .limit(1);

  const [place] = await db
    .select({ name: places.name, isActive: places.isActive })
    .from(places)
    .where(eq(places.id, id))
    .limit(1);

  if (owner && place && !place.isActive) {
    await db.insert(notifications).values({
      id: generateId(),
      userId: owner.userId,
      type: "business_rejected",
      title: "Solicitud de negocio rechazada",
      message:
        rejectionMessage ||
        `La solicitud de «${place.name}» fue revisada y no aprobada. Puedes corregir los datos y enviarla nuevamente.`,
      placeId: id,
    });

    // Email al propietario (best-effort)
    const [ownerUser] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, owner.userId))
      .limit(1);
    if (ownerUser?.email) {
      const resubmitUrl = `${process.env.NEXT_PUBLIC_APP_URL}/profile?seccion=negocio`;
      void notifyOwnerBusinessRejected({
        ownerEmail: ownerUser.email,
        businessName: place.name,
        reason: rejectionMessage || undefined,
        resubmitUrl,
      });
    }

    await db
      .update(places)
      .set({ reviewStatus: "rejected", isActive: false, updatedAt: new Date() })
      .where(eq(places.id, id));

    trackEvent({
      type: "business_rejected",
      businessId: id,
      userId: owner.userId,
    });

    invalidarCatalogo();
    await registrarActividad({
      accion: ACCION.rechazarSolicitud,
      objetoTipo: "negocio",
      objetoId: id,
      resumen: `Rechazó la solicitud de «${place.name}»`,
      datos: { motivo: rejectionMessage || null },
    });

    return NextResponse.json({ id, rejected: true });
  }

  const [row] = await db
    .delete(places)
    .where(eq(places.id, id))
    .returning({ id: places.id, name: places.name });

  if (!row) {
    return NextResponse.json(
      { error: "Negocio no encontrado" },
      { status: 404 },
    );
  }

  invalidarCatalogo();

  await registrarActividad({
    accion: ACCION.borrarNegocio,
    objetoTipo: "negocio",
    objetoId: row.id,
    resumen: `Eliminó el negocio «${row.name}»`,
  });

  return NextResponse.json({ id: row.id });
}
