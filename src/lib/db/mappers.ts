import type { categories, places, publicaciones } from "@/lib/db/schema";
import type { BusinessCategory } from "@/lib/places";
import type { EstadoPublicacion } from "@/lib/publicaciones";
import type {
  UserPlace,
  UserPlaceMenuItem,
  UserPlaceOferta,
  UserPlacePhoto,
  UserPlaceReview,
} from "@/lib/places-store";
import {
  CATALOGO,
  enTrial,
  funcionesDe,
  packEfectivo,
  muestraSelloVerificado,
  tieneServicioContratado,
  type Catalogo,
  type Suscripcion,
} from "@/lib/plans";
import { enlaceSeguidores } from "@/lib/seguidores";
import { siteConfig } from "@/config/site";
import { slugify } from "@/lib/utils";
import { conIds } from "@/lib/catalogo";
import { whatsappDePedido } from "@/lib/contact-links";
import { formatearBarrio, formatearDireccion } from "@/lib/texto-lugar";
import { capacidadesDe } from "@/lib/ficha/clasificacion";
import { categoriaVigente } from "@/lib/ficha/tipos";

/**
 * Traducción entre las filas de la base y los tipos que usa la app.
 *
 * Los dos vocabularios no coinciden y no deberían: la base guarda `category_id`
 * (una clave foránea) y el cliente maneja la etiqueta «Restaurante», la base
 * dice `neighborhood` y el cliente `barrio`, la base tiene un `timestamp` y el
 * cliente un número de milisegundos. Todo eso se resuelve aquí y solo aquí, para
 * que ni las rutas ni los componentes tengan que saberlo.
 *
 * El mapeo corre en el servidor: las rutas de API devuelven ya `UserPlace[]`,
 * así que las fechas se convierten a número antes de serializar y el cliente no
 * ve nunca un `Date` ni un `snake_case`.
 *
 * El `import type` de arriba se borra al compilar, así que este archivo se puede
 * importar desde un componente de cliente sin arrastrar drizzle al navegador.
 */

/**
 * La fila de `places`, con el vector como opcional.
 *
 * El `embedding` es opcional y no obligatorio porque las consultas del catálogo
 * ya no lo traen —`PLACE_COLUMNS` en `queries.ts`: son 1024 números por fila que
 * nadie lee y que hacían que el catálogo entero pesara medio mega—. Dejarlo
 * opcional permite que una fila completa siga encajando aquí, que es lo que
 * devuelve un `INSERT ... RETURNING` y lo que se le pasa a `toUserPlace`.
 */
export type PlaceRow = Omit<typeof places.$inferSelect, "embedding"> & {
  embedding?: (typeof places.$inferSelect)["embedding"];
};
type CategoryRow = typeof categories.$inferSelect;

/**
 * Fila de `places` más la etiqueta de su categoría, que viene de un JOIN.
 *
 * `photos` es opcional porque es de otra tabla: la traen las consultas del
 * catálogo, con un segundo viaje, y no la traen las rutas que responden con la
 * fila que acaban de escribir. Un alta nueva no tiene fotos todavía, así que
 * ausente y vacío significan lo mismo.
 */
export type PlaceRowWithCategory = PlaceRow & {
  categoryName: string | null;
  /** Claves de la principal y la secundaria. Las traen las consultas del
      catálogo; las rutas que responden con la fila recién escrita no. */
  categoriaClave?: string | null;
  categoriaSecundariaClave?: string | null;
  photos?: UserPlacePhoto[];
  /**
   * Las ofertas flash del negocio, **todas**, también las caducadas.
   *
   * Llegan de su propia tabla, en el segundo viaje del catálogo. La vigencia se
   * filtra al pintar y no aquí, por dos motivos: el panel necesita ver las
   * terminadas para poder reutilizarlas, y el catálogo cacheado sirve la misma
   * respuesta durante cinco minutos —filtrar en la consulta dejaría viva una
   * oferta que ya caducó—. Ver `src/lib/ofertas.ts`.
   */
  ofertas?: UserPlaceOferta[];
  /**
   * La fila de `suscripciones` del negocio, o `null`/ausente si nunca tuvo una.
   *
   * La traen las consultas del catálogo con un `leftJoin` y **no** las rutas que
   * responden con la fila que acaban de escribir: allí ausente y `null` dan lo
   * mismo, que es lo que significa «sin fila» —un plan gratis—. Decide si el
   * sello verificado se pinta, que es la única cosa de aquí abajo que depende
   * del plan.
   */
  suscripcion?: Suscripcion | null;
  /**
   * Si el negocio está en el podio del último mes calculado.
   *
   * Lo trae la consulta del catálogo con un `exists` contra `ranking_mensual`
   * (ver `SELECT_WITH_CATEGORY`). Ausente en las rutas que responden con la fila
   * que acaban de escribir, y ahí significa lo mismo que `false`: una fila
   * recién creada no ha ganado ningún mes todavía.
   */
  topDelMes?: boolean;
  /**
   * La media y el total de reseñas, traídos de `reviews` en una segunda
   * consulta.
   *
   * No sale de `places.rating` a propósito: la columna es una copia para ordenar
   * el directorio y puede ir por detrás de las reseñas reales. La ficha enseña
   * el número que sale de las filas que existen. Ausente en las rutas que
   * responden con la fila recién escrita y en `listPlaces`, que no lo necesita.
   */
  reviewsStats?: { promedio: number; total: number } | null;
  /** La reseña destacada, si el negocio eligió una. */
  resenaDestacada?: UserPlaceReview | null;
  /**
   * La carta leída de la tabla `productos` (fase B). La traen las consultas del
   * catálogo; si falta —las rutas que responden con la fila recién escrita—,
   * se cae al jsonb `places.menu`, congelado desde la fase C (solo lo usa el
   * negocio de prueba y las rutas que responden con la fila recién escrita).
   */
  carta?: UserPlaceMenuItem[];
};

/**
 * Una fila del catálogo convertida en lo que ve el navegador.
 *
 * `cat` es el catálogo de planes vigente. Va con valor por defecto para que las
 * rutas que responden con la fila que acaban de escribir no tengan que leerlo,
 * y lo pasa quien sí lo tiene a mano —las consultas del catálogo, que ya están
 * gastando un viaje—: resolver las funciones de un negocio con un catálogo
 * viejo pondría el sello sobre quien dejó de pagarlo.
 */
export function toUserPlace(
  row: PlaceRowWithCategory,
  cat: Catalogo = CATALOGO,
): UserPlace {
  /* Las funciones del negocio, resueltas **una vez** y no tres. Todo lo de
     abajo que depende del plan —el botón de reserva, el botón del bot de
     avisos, el sello— pregunta contra este conjunto, y así los tres no pueden
     discrepar. Se resuelve aquí y no en los componentes: decidirlo en el
     navegador dejaría el sello puesto en un negocio que dejó de pagarlo, y el
     mapa de planes no viaja por ficha. */
  const funciones = funcionesDe(row.suscripcion ?? null, new Date(), cat);
  const menu = row.carta ?? conIds((row.menu ?? []) as UserPlaceMenuItem[]);
  const reservaHabilitada =
    row.aceptaReservas &&
    Boolean(row.whatsapp?.trim()) &&
    funciones.has("reservas_whatsapp");

  return {
    id: row.id,
    /* El `slug` ya existe en `places` desde la primera siembra y hasta ahora no
       salía del servidor: sin esto la app no podía construir la URL corta del
       menú (`/m/{slug}`) ni el QR que la lleva. */
    slug: row.slug,
    name: row.name,
    category: row.categoryName ?? "Otro",
    categoria: categoriaVigente(row.categoriaClave) ?? undefined,
    categoriaSecundaria: categoriaVigente(row.categoriaSecundariaClave),
    etiquetas: row.tags ?? [],
    capacidades: capacidadesDe({
      tipo: row.tipoNegocio ?? null,
      entrega: row.entrega ?? null,
      comoAtiende: row.comoAtiende ?? null,
      comoComprar: row.comoComprar ?? null,
      energiaRespaldo: row.energiaRespaldo ?? null,
      payments: row.paymentMethods ?? [],
      reservaHabilitada,
    }),
    icon: row.icon ?? undefined,
    logoUrl: row.logoUrl ?? undefined,
    lat: row.lat,
    lng: row.lng,
    /* La base guarda lo que escribió el dueño; la tarjeta y la ficha lo
       enseñan normalizado. No se reescribe la fila: el dato original sigue
       intacto y el informe de normalización dice qué cambiaría si se limpiara. */
    address: formatearDireccion(row.address ?? ""),
    /* El barrio cae a la ciudad cuando el negocio no tiene uno. Media siembra
       viene sin `neighborhood` —La Cabaña, entre otros—, y con el fallback
       anterior esos negocios acababan con la etiqueta «Cuba» en la ficha, que
       no es un barrio ni un dato: es un hueco disfrazado. `city` es `notNull`,
       así que nunca queda vacío. */
    barrio: formatearBarrio(row.neighborhood || row.city),
    /* La ciudad va aparte del barrio, y no es lo mismo: el barrio cae a la ciudad
       cuando falta, así que sin este campo el marcado estructurado de una ficha
       sin `neighborhood` habría puesto la ciudad como si fuera el barrio. */
    city: row.city,
    province: row.province,
    phone: row.phone ?? undefined,
    website: row.website ?? undefined,
    whatsapp: row.whatsapp ?? undefined,
    instagram: row.instagram ?? undefined,
    facebook: row.facebook ?? undefined,
    description: row.description ?? "",
    shortDescription: row.shortDescription ?? undefined,
    schedule: row.schedule ?? "",
    /* Sin respaldo y sin dato viajan igual —`null`/`undefined`— y la ficha los
       trata igual: no pinta nada. La distinción entre «no lo dijo» y «dijo que
       no» se pierde aquí a propósito, porque para pintar no cambia nada; quien
       la necesita —el filtro del buscador— pregunta por `tieneRespaldo`. */
    energiaRespaldo: row.energiaRespaldo ?? null,
    notaApagon: row.notaApagon ?? undefined,
    /* La base lo guarda desde la primera siembra; sin esto los filtros de
       «Tranquilo» y «Con música» del mapa no tenían nada que mirar. */
    vibe: row.vibe ?? [],
    payments: row.paymentMethods ?? [],
    /* Las entradas guardadas antes de que existiera `id` no lo tienen, y una
       oferta creada desde el panel apunta al id de respaldo que pone `conIds`
       (el índice). Sin rellenarlo aquí, esa oferta no encontraba su producto en
       la carta pública y no salía ni el tachado ni el bloque de ofertas. La
       misma función que usa el editor, para que el id sea el mismo en los dos
       lados. Al guardar la carta, el id de respaldo pasa a ser definitivo. */
    menu,
    /* El cartel de texto que había aquí se sustituye por las ofertas flash. Las
       columnas `offer_text`/`offer_expiry` siguen en la tabla y siguen
       llegando, porque **los proyectos sí las usan** —ofrecen un paquete, no un
       plato—; lo que se retira es la «Oferta especial» del panel de negocio. */
    offer: row.offerText
      ? { text: row.offerText, expiry: row.offerExpiry ?? "" }
      : null,
    ofertas: row.ofertas ?? [],
    status: row.status,
    pedidosWhatsapp: row.pedidosWhatsapp,
    /* El interruptor de despliegue del piloto. Se lee tal cual: el panel del
       negocio solo lo usa para enseñar o esconder la tarjeta de Estados. */
    estadosWhatsappActivo: row.estadosWhatsappActivo,
    /* Misma conjunción que exige `puedePedir` en `/m/{slug}`: carta, interruptor
       del dueño, número y plan. Se resuelve aquí para que el buscador con IA
       —que arma su catálogo en el navegador— sepa a quién se puede pedir sin
       consultar los planes desde el cliente. */
    pedidosHabilitado:
      row.pedidosWhatsapp &&
      /* Vale el teléfono cuando no hay WhatsApp aparte: en Cuba el móvil que
         atiende el local es el mismo. Mismo criterio que `whatsappDePedido`,
         que es quien arma el enlace. */
      whatsappDePedido(row.whatsapp, row.phone) !== null &&
      menu.length > 0 &&
      funciones.has("whatsapp_pedido"),
    /* Las reservas viajan crudas por lo mismo que los pedidos —el panel edita
       `aceptaReservas` y elige el tipo— y resueltas en `reservaHabilitada`, que
       es lo único que miran la ficha y la carta. */
    aceptaReservas: row.aceptaReservas,
    tipoReserva: row.tipoReserva,
    aforoMaxPersonas: row.aforoMaxPersonas ?? null,
    aforoDiarioPersonas: row.aforoDiarioPersonas ?? null,
    plantillaReserva: row.plantillaReserva ?? null,
    reservaHabilitada,
    /* El botón «Avísame de ofertas»: la función entra con Marketing activo y
       hace falta que haya bot configurado. Como el sello y la reserva, la
       decisión viaja ya tomada —el nombre del bot no es asunto del navegador—
       y sin enlace no se pinta nada. */
    enlaceSeguidores: enlaceSeguidores(
      siteConfig.telegramBot,
      row.id,
      funciones.has("seguidores"),
    ),
    avisosHabilitados: funciones.has("seguidores"),
    plan: row.plan,
    /* La prueba se decide por la suscripción, no por el plan elegido en el
       alta: todo negocio nuevo tiene 30 días de Pro, y durante ellos el panel
       enseña «Prueba gratis» en vez de «Plan de pago». */
    enPrueba: enTrial(row.suscripcion ?? null),
    packVigente: packEfectivo(row.suscripcion ?? null, new Date(), cat),
    isActive: row.isActive,
    reviewStatus: row.reviewStatus,
    /* El sello son **dos cosas a la vez**: que el negocio tenga un plan o
       servicio contratado y que la administración no lo haya apagado —la
       columna cruda, `true` por defecto—.
       El `verificado` crudo sale igual para que el panel de administración
       enseñe y edite la verdad. */
    verificado: row.verificado,
    selloVerificado: muestraSelloVerificado(
      row.verificado,
      tieneServicioContratado(row.suscripcion ?? null, new Date(), cat),
    ),
    /* Sin el dato —ruta que no pasó por el catálogo— es `false`, que es lo que
       significa no estar en el ranking. */
    topDelMes: row.topDelMes === true,
    isBoosted: row.isBoosted,
    boostExpiresAt: row.boostExpiresAt ?? "",
    rating: row.rating ?? undefined,
    reviewsStats: row.reviewsStats ?? null,
    resenaDestacada: row.resenaDestacada ?? null,
    /* ── Ficha por tipo ──────────────────────────────────────────────────
       Se copian tal cual; la ficha decide qué pintar con cada uno. Los
       ausentes viajan `null` —o `[]` en los arrays, que son `notNull`— y la
       ficha no pinta el bloque. `catalogoActualizadoEn` es la única fecha,
       y sale en epoch ms como el resto de fechas que llegan al navegador. */
    tipoNegocio: row.tipoNegocio ?? null,
    datosTipo: row.datosTipo ?? null,
    tipoConfirmado: row.tipoConfirmado ?? false,
    modulosActivos: row.modulosActivos ?? [],
    atributos: row.atributos ?? [],
    colorMarca: row.colorMarca ?? null,
    portadaEncuadre: row.portadaEncuadre ?? null,
    acciones: row.acciones ?? null,
    horario: row.horario ?? null,
    cerradoMensaje: row.cerradoMensaje ?? null,
    entrega: row.entrega ?? null,
    comoComprar: row.comoComprar ?? null,
    comoAtiende: row.comoAtiende ?? null,
    especialDia: row.especialDia ?? null,
    catalogoTitulo: row.catalogoTitulo ?? null,
    menuCategorias: row.menuCategorias ?? null,
    existenciasModo: row.existenciasModo,
    catalogoActualizadoEn: row.catalogoActualizadoEn
      ? row.catalogoActualizadoEn.getTime()
      : null,
    catalogoFuente: row.catalogoFuente,
    resenaDestacadaId: row.resenaDestacadaId ?? null,
    plantillaPedido: row.plantillaPedido ?? null,
    tasaUsdCup: row.tasaUsdCup ?? null,
    tasaActualizadaEn: row.tasaActualizadaEn ? row.tasaActualizadaEn.getTime() : null,
    tasaRedondeo: row.tasaRedondeo,
    tasaActiva: row.tasaActiva,
    tasaEurCup: row.tasaEurCup ?? null,
    tasaMlcCup: row.tasaMlcCup ?? null,
    transferenciaPct: row.transferenciaPct ?? null,
    aiTags: row.aiTags ?? undefined,
    priceLabel: row.priceLabel ?? undefined,
    /* Las fotos viven en su propia tabla y llegan ya agrupadas por quien
       consulta. Si no vinieron —una ruta que responde con la fila recién
       escrita— la lista va vacía, que es lo que significa no tener fotos. */
    photos: row.photos ?? [],
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  };
}

/**
 * Una publicación de la cola de Facebook, ya lista para el cliente.
 *
 * El `timestamp` se convierte a epoch ms, como el resto de tipos que salen al
 * navegador, y `publicadaEn` puede ser `null` —lo normal hasta que se postea—.
 * Vive aquí y no en cada ruta porque la leen las dos —la de la cola y la de la
 * publicación suelta— y una sola forma de traducir la fila evita que la pantalla
 * reciba el mismo dato con dos formas distintas.
 */
export interface Publicacion {
  id: string;
  texto: string;
  imagenUrl: string | null;
  estado: EstadoPublicacion;
  semana: string;
  /** Día programado, en epoch ms. `null` = sin fecha. */
  programadaPara: number | null;
  enlace: string | null;
  publicadaEn: number | null;
  createdAt: number;
}

type PublicacionRow = typeof publicaciones.$inferSelect;

export function toPublicacion(row: PublicacionRow): Publicacion {
  return {
    id: row.id,
    texto: row.texto,
    imagenUrl: row.imagenUrl,
    estado: row.estado,
    semana: row.semana,
    programadaPara: row.programadaPara ? row.programadaPara.getTime() : null,
    enlace: row.enlace,
    publicadaEn: row.publicadaEn ? row.publicadaEn.getTime() : null,
    createdAt: row.createdAt.getTime(),
  };
}

export function toBusinessCategory(row: CategoryRow): BusinessCategory {
  return {
    /* `slug` y no `id`: el cliente identifica las categorías por un valor
       legible («restaurante») que además es lo que guarda el formulario, y el
       `id` es un aleatorio que no significa nada fuera de la base. */
    value: row.slug,
    label: row.name,
    emoji: row.emoji ?? "📍",
    icon: row.icon ?? undefined,
    visible: row.visible,
    orden: row.sortOrder,
  };
}

/**
 * Campos de escritura, a partir de lo que manda el cliente.
 *
 * Se construye solo con lo que viene en `patch`: en un PATCH parcial, escribir
 * `undefined` en una columna la dejaría a `null` y borraría datos que el
 * formulario ni siquiera tocó. Lo que no llega, no se escribe.
 *
 * `categoryId` va aparte porque resolver la etiqueta «Restaurante» a su clave
 * foránea es cosa de quien llama, que es quien tiene la tabla delante.
 */
export function toPlaceValues(
  patch: Partial<UserPlace>,
  categoryId: string | null,
): Partial<typeof places.$inferInsert> {
  const values: Partial<typeof places.$inferInsert> = {};

  if (patch.name !== undefined) values.name = patch.name;
  if (categoryId !== null) values.categoryId = categoryId;
  if (patch.icon !== undefined) values.icon = patch.icon || null;
  /* Vaciar el campo quita el logo —`|| null`—, que es lo que hace quien lo
     borra a propósito: sin esto no habría forma de volver a la portada. */
  if (patch.logoUrl !== undefined) values.logoUrl = patch.logoUrl || null;
  if (patch.lat !== undefined) values.lat = patch.lat;
  if (patch.lng !== undefined) values.lng = patch.lng;
  if (patch.address !== undefined) values.address = patch.address;
  if (patch.barrio !== undefined) values.neighborhood = patch.barrio;
  /* Ciudad y provincia solo se escribían al crear: la lista blanca del `PATCH`
     no las mapeaba, así que una ficha que nació sin ellas no se podía
     completar desde el panel —sus tarjetas salían sin provincia para siempre—. */
  if (patch.city !== undefined) values.city = patch.city;
  if (patch.province !== undefined) values.province = patch.province;
  /* El teléfono faltaba aquí, y no es un detalle: el formulario de
     administración no lo pedía y esta lista lo habría tirado igualmente. Una
     cadena vacía lo borra —`|| null`—, que es lo que hace quien vacía el campo
     a propósito. */
  if (patch.phone !== undefined) values.phone = patch.phone || null;
  /* `website` no estaba en la lista y era el único de los cuatro que ya tenía
     columna: sin esto, lo que el formulario de contacto escribía se caía en
     silencio aquí, que es la lista blanca por la que pasan todos los `PATCH`. */
  if (patch.website !== undefined) values.website = patch.website || null;
  if (patch.whatsapp !== undefined) values.whatsapp = patch.whatsapp || null;
  if (patch.instagram !== undefined) values.instagram = patch.instagram || null;
  if (patch.facebook !== undefined) values.facebook = patch.facebook || null;
  if (patch.description !== undefined) values.description = patch.description;
  /* Vaciar el subtítulo lo borra a propósito: la cabecera vuelve a enseñar solo
     el nombre, no un hueco. */
  if (patch.shortDescription !== undefined) {
    values.shortDescription = patch.shortDescription || null;
  }
  if (patch.schedule !== undefined) values.schedule = patch.schedule;
  /* `?? null` y no `|| null`: los cuatro valores son cadenas no vacías, así que
     el `||` daría lo mismo, pero aquí un `""` no es un valor válido y
     convertirlo en `null` sí es lo correcto —el formulario manda cadena vacía
     cuando no se elige—. Se pasa por `esEnergia` en la ruta, no aquí. */
  if (patch.energiaRespaldo !== undefined) {
    values.energiaRespaldo = patch.energiaRespaldo || null;
  }
  if (patch.notaApagon !== undefined)
    values.notaApagon = patch.notaApagon || null;
  if (patch.payments !== undefined) values.paymentMethods = patch.payments;
  /* `menu` ya no se escribe (fase C): la carta vive en la tabla `productos` y
     `places.menu` queda congelado como respaldo. Quien manda una carta la
     aplica con `aplicarCatalogo`. */
  if (patch.offer !== undefined) {
    values.offerText = patch.offer?.text ?? null;
    values.offerExpiry = patch.offer?.expiry ?? null;
  }
  if (patch.status !== undefined) values.status = patch.status;
  if (patch.pedidosWhatsapp !== undefined) {
    values.pedidosWhatsapp = patch.pedidosWhatsapp;
  }
  /* Las reservas entran por la misma lista blanca: lo que no se nombre aquí se
     cae en cada guardado del panel. `?? null` en el aforo y `|| null` en la
     plantilla porque vaciar el campo es un dato —«sin tope», «vuelve a la
     plantilla por defecto»—, no un hueco. */
  if (patch.aceptaReservas !== undefined) {
    values.aceptaReservas = patch.aceptaReservas;
  }
  if (patch.tipoReserva !== undefined) values.tipoReserva = patch.tipoReserva;
  if (patch.aforoMaxPersonas !== undefined) {
    values.aforoMaxPersonas = patch.aforoMaxPersonas ?? null;
  }
  if (patch.aforoDiarioPersonas !== undefined) {
    values.aforoDiarioPersonas = patch.aforoDiarioPersonas ?? null;
  }
  if (patch.plantillaReserva !== undefined) {
    values.plantillaReserva = patch.plantillaReserva || null;
  }
  if (patch.plan !== undefined) values.plan = patch.plan ?? null;
  if (patch.isActive !== undefined) values.isActive = patch.isActive;
  if (patch.reviewStatus !== undefined)
    values.reviewStatus = patch.reviewStatus;
  /* El sello es cosa de administración —la ruta le tira el campo a todo el que
     no lo sea— y la fecha se sella sola: nadie la escribe a mano, y encender el
     sello dejando la fecha vieja —o apagarlo dejándola puesta— sería mentir. */
  if (patch.verificado !== undefined) {
    values.verificado = patch.verificado;
    values.verificadoEn = patch.verificado ? new Date() : null;
  }
  if (patch.isBoosted !== undefined) values.isBoosted = patch.isBoosted;
  if (patch.boostExpiresAt !== undefined)
    values.boostExpiresAt = patch.boostExpiresAt;
  if (patch.rating !== undefined) values.rating = patch.rating ?? null;
  if (patch.priceLabel !== undefined) values.priceLabel = patch.priceLabel;
  if (patch.aiTags !== undefined) values.aiTags = patch.aiTags;

  /* ── Ficha por tipo ──────────────────────────────────────────────────
     Misma regla que el resto: lo que no llega no se toca, así un `PATCH`
     parcial del panel de pedidos no borra el horario. Las claves de los
     módulos, atributos y acciones se validan en la ruta antes de llegar
     aquí; esta función solo traduce. Vaciar un texto deja `null` —es lo que
     hace quien borra el mensaje de cierre a propósito—. */
  if (patch.tipoNegocio !== undefined) {
    values.tipoNegocio = patch.tipoNegocio ?? null;
  }
  if (patch.modulosActivos !== undefined) {
    values.modulosActivos = patch.modulosActivos;
  }
  if (patch.atributos !== undefined) values.atributos = patch.atributos;
  if (patch.colorMarca !== undefined) {
    values.colorMarca = patch.colorMarca || null;
  }
  if (patch.portadaEncuadre !== undefined) {
    values.portadaEncuadre = patch.portadaEncuadre ?? null;
  }
  if (patch.acciones !== undefined) values.acciones = patch.acciones;
  if (patch.horario !== undefined) values.horario = patch.horario;
  if (patch.cerradoMensaje !== undefined) {
    values.cerradoMensaje = patch.cerradoMensaje || null;
  }
  if (patch.entrega !== undefined) values.entrega = patch.entrega;
  if (patch.comoComprar !== undefined) values.comoComprar = patch.comoComprar;
  if (patch.comoAtiende !== undefined) values.comoAtiende = patch.comoAtiende;
  if (patch.especialDia !== undefined) values.especialDia = patch.especialDia;
  if (patch.datosTipo !== undefined) values.datosTipo = patch.datosTipo;
  if (patch.catalogoTitulo !== undefined) {
    values.catalogoTitulo = patch.catalogoTitulo || null;
  }
  if (patch.menuCategorias !== undefined) {
    values.menuCategorias = patch.menuCategorias;
  }
  if (patch.existenciasModo !== undefined) {
    values.existenciasModo = patch.existenciasModo;
  }
  /* El cliente habla epoch ms y la columna es `timestamp`: la traducción va
     aquí, como en `createdAt` al revés. `null` explícito significa «nunca se
     guardó», no «no lo toques». */
  if (patch.catalogoActualizadoEn !== undefined) {
    values.catalogoActualizadoEn =
      patch.catalogoActualizadoEn === null
        ? null
        : new Date(patch.catalogoActualizadoEn);
  }
  if (patch.catalogoFuente !== undefined) {
    values.catalogoFuente = patch.catalogoFuente;
  }
  if (patch.resenaDestacadaId !== undefined) {
    values.resenaDestacadaId = patch.resenaDestacadaId || null;
  }
  if (patch.plantillaPedido !== undefined) {
    values.plantillaPedido = patch.plantillaPedido || null;
  }

  /* `photos` y `distanceLabel` no tienen columna: las fotos van a su propia
     tabla y la distancia la calcula el render, que es quien tiene la ubicación
     del usuario. Se quedan fuera del mapeo a propósito, no por olvido.

     `aiReasoning` estaba en esta lista y ya no existe: nadie lo escribía, nadie
     lo leía, y la ficha lo pintaba con un texto de relleno creyendo que venía
     de la base. */

  return values;
}

/** Fila nueva completa. El `slug` solo se calcula al crear. */
export function toNewPlaceValues(
  input: Partial<UserPlace>,
  categoryId: string | null,
  id: string,
): typeof places.$inferInsert {
  /* Solo al crear: el barrio y la dirección de una ficha nueva se guardan ya
     limpios. Las filas existentes no se tocan; su informe va aparte. */
  const normalizado: Partial<UserPlace> = {
    ...input,
    ...(input.address !== undefined
      ? { address: formatearDireccion(input.address) }
      : {}),
    ...(input.barrio !== undefined
      ? { barrio: formatearBarrio(input.barrio) }
      : {}),
  };

  return {
    id,
    name: normalizado.name ?? "",
    slug: slugify(normalizado.name ?? id),
    description: normalizado.description ?? null,
    categoryId,
    lat: normalizado.lat ?? 0,
    lng: normalizado.lng ?? 0,
    address: normalizado.address ?? null,
    city: normalizado.city ?? "",
    province: normalizado.province ?? "",
    reviewStatus: "pending",
    neighborhood: normalizado.barrio ?? null,
    ...toPlaceValues(normalizado, categoryId),
  } as typeof places.$inferInsert;
}
