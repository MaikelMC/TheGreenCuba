/**
 * Los tipos del catálogo tal como los usa la app.
 *
 * Aquí vivían además la lectura y la escritura en `localStorage`, con su
 * sembrado desde una lista del código. Se han ido con la migración a Postgres: el
 * catálogo lo sirve `/api/places` y la base es la única fuente. Dejarlas habría
 * sido mantener dos verdades que se separan en cuanto una falla, sin forma de
 * saber cuál manda.
 *
 * Queda el vocabulario, que siguen usando el provider, las rutas de API y los
 * paneles. El nombre del archivo ya no describe lo que hay dentro —es
 * `places-store` y no guarda nada—, pero renombrarlo toca una treintena de
 * importaciones y el valor es cosmético.
 */

import type { ProjectOfferPackage } from "@/lib/db/schema/project_requests";
import type { Disponibilidad } from "@/lib/disponibilidad";
import type { EnergiaRespaldo } from "@/lib/energia";
import type { TipoReserva } from "@/lib/reserva";
import type { Acciones } from "@/lib/ficha/acciones";
import type { EntregaConfig } from "@/lib/ficha/entrega";
import type { Horario } from "@/lib/ficha/horario";
import type { Plan } from "@/lib/plans";
import type { Capacidades } from "@/lib/ficha/clasificacion";
import type {
  CatalogoFuente,
  ComoAtiende,
  ComoComprar,
  DatosTipo,
  EspecialDelDia,
  ExistenciasModo,
  MenuCategoria,
  ModuloFicha,
  PortadaEncuadre,
  TipoNegocio,
} from "@/lib/ficha/tipos";

export type PlaceStatus = "active" | "closed" | "temporary_closed";
export type PlaceReviewStatus = "pending" | "approved" | "rejected";

/** Los dos planes del alta. `null` en `UserPlace.plan` = no eligió ninguno. */
export type PlacePlan = "trial" | "paid";

/**
 * Cómo se llama cada plan **fuera** del formulario de alta.
 *
 * Allí se venden con otros nombres —«Eres nuevo», «Plan de pago»— porque están
 * compitiendo entre sí; en el panel lo que hace falta es reconocer de un vistazo
 * qué eligió el dueño, y «Eres nuevo» no dice que sea el mes de prueba.
 */
export const PLAN_LABEL: Record<PlacePlan, string> = {
  trial: "Prueba gratis",
  paid: "Plan de pago",
};

export interface UserPlaceMenuItem {
  /**
   * Identificador estable del producto dentro de la carta.
   *
   * Es lo que usa `setDisponibilidad(negocioId, productoId, …)` para señalar
   * **un** producto sin depender de su posición en el array —que cambia en
   * cuanto el dueño borra una entrada de en medio—. Se genera al guardar la
   * carta si la entrada no lo tiene, y no se recalcula después.
   */
  id?: string;
  name: string;
  description: string;
  /**
   * Texto libre, tal como lo escribe el dueño: `"1200"`, `"3–5 USD"`, `"Desde 8"`.
   * **No es un número.** El jsonb lo guarda como cadena a propósito y convertirlo
   * con `Number()` dejaba en cero todo lo que no fuera una cifra pelada.
   */
  price: string;
  currency: string;
  /** Chapita del producto («Popular», «Nuevo», «2x1»). Vacío = sin chapita. */
  tag?: string;
  /** Etiqueta de variante de la fila del menú de hoy («Q. BLANCO»). */
  variante?: string;
  /** «DE LA CASA» en el menú de hoy. */
  especialidad?: boolean;
  /**
   * Familia del producto: «Entrantes», «Bebidas», «Servicios». Texto libre, no
   * una clave foránea — es lo que el dueño escribe en su panel para agrupar su
   * propia carta, y dos negocios no tienen por qué llamar igual a lo mismo.
   *
   * Vive aquí y no en la tabla `place_menu_items` porque `menu` es el jsonb que
   * la app lee de verdad: la tabla existe, guarda el precio como número y
   * pierde el texto libre («3–5 USD») que este campo acompaña.
   *
   * Opcional: media carta ya guardada no tiene categoría, y sin ninguna —o con
   * una sola— no hay navegación que ofrecer, así que la carta se lee igual.
   */
  category?: string;
  /**
   * «Hoy hay»: si el producto está disponible o agotado ahora.
   *
   * Ojo: es el valor **guardado**, no el efectivo. Un producto marcado como
   * `agotado` con `agotadoHasta` ya vencido se lee como disponible al pintar
   * —`estaAgotado` en `disponibilidad.ts` lo resuelve—, sin cron ni escritura.
   * Opcional: todo lo guardado antes de esta función no lo tiene y equivale a
   * `disponible`.
   */
  disponibilidad?: Disponibilidad;
  /** Cuándo vuelve solo a estar disponible, en epoch ms. `null` = sin fecha. */
  agotadoHasta?: number | null;
  /** Fuera de la carta pública sin borrarlo. Ausente = se ve. */
  oculto?: boolean;
  /** Resaltado en la ficha: va primero dentro de su categoría. */
  destacado?: boolean;
  /**
   * Puede llevar agregos: en la carta online se abre un modal para elegirlos.
   * Lo marca el dueño (panel o asistente) producto a producto, para que un
   * refresco no ofrezca «agrego de queso». Ausente = no admite.
   */
  admiteAgregos?: boolean;
  /** Duración del servicio, en minutos. Solo la usa el módulo servicios. */
  duracionMin?: number;
  /** Cómo se lee el precio: cifra fija, «desde» o «a consultar». */
  tipoPrecio?: "fijo" | "desde" | "consultar";
  /** Existencias exactas. Solo se pinta con `existenciasModo = "exacta"`. */
  stock?: number;
  /** Identificador en el ERP del negocio, para la futura sincronización. */
  externalId?: string;
  /**
   * Una sola foto por producto, la que se elige tocando el icono de imagen en
   * «Lo que ofrece».
   *
   * Es la URL pública del objeto en el bucket (`places/{id}/menu/{gen}.webp`),
   * subida por `/api/places/[id]/menu-image`, y **no** un data URL: `menu` viaja
   * entero en el catálogo del home y con los bytes dentro cada plato haría de
   * esa respuesta un despropósito de peso. Opcional porque la mayoría de los
   * productos no lleva foto.
   */
  image?: string;
  /**
   * Marca de la importación por CSV que dio de alta este producto, si vino de
   * una. Es lo que permite el botón «Deshacer importación»: se borran los
   * productos que llevan esta clave. Vacío = se creó a mano.
   *
   * Vive en el jsonb y no en una columna porque la carta entera vive ahí (ver
   * la cabecera del tipo). Es opcional y lo escriben solo las importaciones.
   */
  importacionId?: string;
  /**
   * La versión de la fila en la tabla `productos` (bloqueo optimista). La pone
   * el servidor al leer; el panel la devuelve al guardar para que un cambio
   * hecho mientras tanto —desde Telegram, por ejemplo— no se pise.
   */
  version?: number;
}

export interface UserPlaceOffer {
  text: string;
  expiry: string;
}

/**
 * Una oferta flash: la rebaja de un producto de la carta, con fecha de
 * caducidad.
 *
 * Es lo que sustituye al cartel de texto de `UserPlaceOffer`, que sigue vivo
 * **solo para los proyectos** —que ofrecen un paquete, no un plato—.
 *
 * Las fechas van en **epoch ms**, como el resto del tipo (`createdAt`): el mapeo
 * corre en el servidor y el cliente no ve nunca un `Date`.
 */
export interface UserPlaceOferta {
  id: string;
  /**
   * El `id` de la entrada de `menu` a la que apunta. La carta no es una tabla,
   * así que esto es una referencia de convención y no una clave foránea: un
   * producto borrado deja la oferta huérfana hasta que el dueño la quite.
   */
  productoId: string;
  titulo: string;
  descripcion?: string;
  /**
   * Precio rebajado, tal como lo escribe el dueño —texto, como el de la carta—.
   * Es **uno de los dos**: o esto o `descuentoPct`.
   */
  precioOferta?: string;
  /** Rebaja en tanto por ciento (1–99). La alternativa a `precioOferta`. */
  descuentoPct?: number;
  /** Cuándo empieza a valer. */
  inicia: number;
  /** Cuándo deja de valer. Exclusivo: en ese instante ya no está vigente. */
  termina: number;
}

/**
 * Una foto subida del negocio.
 *
 * La `url` es la del bucket, entera. El cliente no sabe nada de R2: no ve la
 * clave del objeto ni el nombre del bucket, solo una dirección que puede pedir.
 * `isCover` llega ya ordenado desde la API —la portada primero—, porque es la
 * que se enseña en la ficha.
 */
export interface UserPlacePhoto {
  url: string;
  alt: string | null;
  width: number | null;
  height: number | null;
  isCover: boolean;
  /**
   * Galería del local o portafolio de trabajos.
   *
   * Opcional porque el fixture y las fotos anteriores a la columna no la
   * traen; quien la lee la interpreta como `local`, que es lo que la ficha
   * enseñaba antes de que existiera el portafolio.
   */
  seccion?: "local" | "trabajos";
}

/** Una reseña ya resuelta para la ficha, con el nombre de quien la escribió. */
export interface UserPlaceReview {
  id: string;
  rating: number;
  content: string | null;
  author: string | null;
  /** Epoch ms, como el resto de fechas que llegan al navegador. */
  createdAt: number;
  respuesta?: string | null;
}

export interface UserPlace {
  id: string;
  /**
   * Identificador legible y **estable** del negocio. Es la URL corta del menú
   * (`/m/{slug}`) y la que va dentro de un QR impreso.
   *
   * Se calcula una sola vez, al crear la ficha (`toNewPlaceValues`), y no se
   * recalcula al renombrar: cambiar el slug rompería un QR ya pegado en una mesa.
   * `toPlaceValues` lo ignora a propósito, así que ningún `PATCH` lo mueve.
   */
  slug: string;
  name: string;
  isProject?: boolean;
  /** Nombre visible de la categoría principal («Cafetería»). Solo para pintar. */
  category: string;
  /**
   * Clave de la categoría principal («cafeteria»). Es la que se compara: el
   * nombre lo puede cambiar el admin. Ausente en filas que no vienen del
   * catálogo (un proyecto, un alta recién escrita).
   */
  categoria?: string;
  /** Clave de la secundaria, si el negocio tiene una segunda línea real. */
  categoriaSecundaria?: string | null;
  /** Especialidades («pizza», «uñas»). Las usan la búsqueda y la IA. */
  etiquetas?: string[];
  /** Lo que sabe hacer, derivado de sus datos en el servidor. */
  capacidades?: Capacidades;
  /**
   * Nombre del icono Lucide que el dueño eligió para su pin. Vacío o ausente
   * significa «el de mi categoría»; la regla vive en `placeIcon`
   * (`src/lib/places.ts`), no aquí.
   */
  icon?: string;
  /**
   * Logotipo del negocio, en el bucket. Vacío o ausente significa «enseña la
   * portada» y, si tampoco hay fotos, el icono de la categoría. Lo sube con
   * `LogoUpload` tanto el formulario de administración como el panel del
   * negocio.
   */
  logoUrl?: string;
  lat: number;
  lng: number;
  address: string;
  barrio: string;
  /**
   * Ciudad y provincia, tal como están en la base.
   *
   * Opcionales y no obligatorias a propósito: `NewUserPlace` se deriva de este
   * tipo, así que hacerlas obligatorias obligaría a rellenarlas en todos los
   * formularios que crean un negocio, que no las piden porque las pone el
   * servidor. Existen para el `PostalAddress` del marcado estructurado y para el
   * título de la ficha: sin localidad, un `LocalBusiness` no está atado a ningún
   * sitio.
   */
  city?: string;
  province?: string;
  /** Contacto del negocio cuando la base lo tiene. La ficha lo usa en el
      marcado estructurado y en la tarjeta «Contacto». */
  phone?: string;
  website?: string;
  /* Los tres de la sección «Contacto» del formulario. Opcionales como el resto
     del contacto: media tabla se dio de alta antes de que existieran y
     `undefined` significa «no lo rellenó», que es exactamente lo que la ficha
     entiende para no pintar el botón. */
  /** Teléfono con el que atiende WhatsApp, distinto del `phone` de la ficha. */
  whatsapp?: string;
  instagram?: string;
  facebook?: string;
  description: string;
  /**
   * El subtítulo corto que se enseña bajo el nombre.
   *
   * `places.short_description` existía desde el principio pero solo la usaba el
   * embedding y un respaldo del mapeo. Ahora la cabecera la pinta como
   * subtítulo, así que viaja aparte de `description` en vez de fundirse con ella.
   */
  shortDescription?: string;
  schedule: string;
  /**
   * Energía de respaldo: qué tiene el negocio para seguir con luz durante un
   * apagón. `null`/ausente significa «el dueño no lo dijo», que no es lo mismo
   * que `"ninguna"` —eso es decirlo y no tener—. Ver `src/lib/energia.ts`,
   * donde vive la regla de cuándo se pinta la etiqueta.
   */
  energiaRespaldo?: EnergiaRespaldo | null;
  /**
   * Frase corta del dueño sobre cómo lo lleva durante los apagones. Opcional, y
   * sin ella la etiqueta de energía se sostiene sola.
   */
  notaApagon?: string;
  /**
   * Ambiente del lugar («Tranquilo», «Musical», «Céntrico»). La base ya lo
   * guardaba desde la primera siembra y el mapeo no lo pasaba, así que los
   * filtros del mapa no tenían con qué filtrar.
   */
  vibe?: string[];
  payments: string[];
  menu: UserPlaceMenuItem[];
  /**
   * El índice ligero de la carta: los nombres normalizados de los productos
   * visibles, con tope de 1,5 KB (`indiceMenu`). Solo lo trae el catálogo
   * público de `/api/places`, que ya no manda la carta entera: es lo que usa la
   * búsqueda sin conexión. La ficha y la carta llegan completas del servidor.
   */
  menuIndice?: string;
  /** Cuántos productos visibles tiene la carta. Viaja junto a `menuIndice`. */
  menuTotal?: number;
  offer: UserPlaceOffer | null;
  /**
   * Las ofertas flash del negocio, **con las caducadas dentro**: el filtro por
   * vigencia se hace al leer (`ofertasVigentes`), así que una oferta terminada
   * sigue en la lista y el dueño la puede reutilizar cambiándole la fecha. La
   * base no borra nada al caducar.
   */
  ofertas?: UserPlaceOferta[];
  offerPackages?: ProjectOfferPackage[];
  status: PlaceStatus;
  /**
   * Si el negocio quiere pedidos por WhatsApp en su carta.
   *
   * Es **el interruptor del dueño**, no el permiso: la función la enciende el
   * plan (`whatsapp_pedido`: módulo Pedidos y reservas, o un pack) y esto la
   * apaga cuando al negocio no le
   * conviene ese día. Los dos tienen que estar en «sí» para que el carrito
   * aparezca en `/m/{slug}`. Ver `src/lib/plans.ts` y la página del menú.
   */
  pedidosWhatsapp: boolean;
  /**
   * Interruptor de **despliegue** de los estados de WhatsApp.
   *
   * Lo enciende administración negocio a negocio mientras el servicio está en
   * piloto; no se edita desde el panel del dueño. Con el interruptor apagado la
   * sección no existe para ese negocio, y con él encendido aparece la tarjeta
   * «Estados de WhatsApp» y se abre `/estados`. No es un permiso de plan: el
   * tope y la marca de agua los sigue decidiendo el catálogo.
   */
  estadosWhatsappActivo?: boolean;
  /**
   * Si el negocio puede recibir pedidos por el catálogo **ahora mismo**: el
   * dueño no apagó `pedidosWhatsapp`, hay carta, hay número de WhatsApp y el
   * plan incluye `whatsapp_pedido`.
   *
   * Se resuelve en el servidor al mapear la fila, igual que `reservaHabilitada`
   * y por lo mismo: el navegador no conoce los planes. Lo usa la búsqueda con
   * IA para no recomendar un lugar que el usuario no podría pedir.
   */
  pedidosHabilitado?: boolean;
  /**
   * Si el negocio acepta reservas por WhatsApp.
   *
   * Mismo reparto que los pedidos: la función la enciende el plan
   * (`reservas_whatsapp`, Pro) y esto la apaga cuando al negocio no le conviene.
   * Los dos tienen que estar en «sí» —y hace falta el número de WhatsApp— para
   * que el botón aparezca en la ficha y en la carta; eso lo resuelve el servidor
   * en `reservaHabilitada`, que es lo que miran los componentes.
   *
   * Opcional porque media tabla se dio de alta antes de que esto existiera y el
   * `default` de la columna ya la siembra en `false`.
   */
  aceptaReservas?: boolean;
  /**
   * Qué se reserva: una mesa, un apartado de la carta o una cita. Decide el
   * texto del botón y qué pide el formulario. `undefined` se lee como `mesa`.
   */
  tipoReserva?: TipoReserva;
  /** Tope de personas por reserva. `null`/ausente = sin tope. Solo para `mesa`. */
  aforoMaxPersonas?: number | null;
  /**
   * Cupo del día: personas que caben **en total** en una misma fecha.
   * `null`/ausente = sin tope, y el formulario no consulta ni bloquea nada.
   * Solo para `mesa`, como el aforo por reserva.
   *
   * Lo que se va gastando vive en `reservas_dias`, una fila por negocio y fecha
   * (ver `src/lib/reservas-server.ts`). Como la clave es la fecha **reservada**,
   * el cupo se recarga solo al cambiar de día y el dueño puede liberar uno a
   * mano; no hay contador diario que reiniciar.
   */
  aforoDiarioPersonas?: number | null;
  /**
   * El mensaje del dueño, con `{nombre}` `{fecha}` `{hora}` `{personas}` como
   * huecos. `null`/vacío = la plantilla por defecto de su tipo, que se resuelve
   * al armar el mensaje (ver `src/lib/reserva.ts`), no al guardar.
   */
  plantillaReserva?: string | null;
  /**
   * Lo que decide si el botón de reservar se pinta: el dueño lo aceptó **y**
   * hay número **y** el plan incluye la función (Pro). Lo calcula el servidor al
   * mapear la fila, igual que `selloVerificado`: un negocio que baja de plan
   * pierde el botón sin que nadie toque la columna, y —lo que importa— el
   * navegador no puede encenderlo por su cuenta.
   */
  reservaHabilitada?: boolean;
  /**
   * El enlace al bot de avisos, **ya montado** (`https://t.me/<bot>?start=seg_<id>`),
   * o `null`/ausente si no hay enlace que ofrecer.
   *
   * Es la conjunción que decide el botón «Avísame de ofertas»: el plan incluye la
   * función (Pro) **y** hay bot configurado. Se resuelve en el servidor al mapear
   * la fila, como `reservaHabilitada` y `selloVerificado`, para que el navegador
   * no tenga que conocer los planes ni el nombre del bot.
   *
   * Que llegue un enlace no significa que el cliente pueda suscribirse: pulsar
   * «Iniciar» en Telegram es lo que da el consentimiento y lo que crea la fila
   * (ver el webhook del bot). Aquí solo se ofrece el camino.
   */
  enlaceSeguidores?: string | null;
  /**
   * El negocio tiene la función de avisos a seguidores (cualquier servicio
   * activo). Es lo que decide el botón «Avísame»: la vía de la app no necesita
   * bot, y `enlaceSeguidores` solo añade la de Telegram.
   */
  avisosHabilitados?: boolean;
  /**
   * El plan que eligió el dueño al dar de alta el negocio, y que se queda con
   * la ficha: es lo que el administrador ve en la solicitud antes de aprobarla.
   *
   * Opcional porque media tabla no pasó por ese formulario —la siembra, las
   * fichas que crea administración— y `null`/`undefined` significan lo mismo:
   * aquí nadie eligió plan.
   */
  plan?: PlacePlan | null;
  /**
   * Si el negocio está dentro de los 30 días de prueba de Pro.
   *
   * Se resuelve en el servidor al mapear la fila, contra `suscripciones`, y no
   * se deduce de `plan`: la prueba la recibe **todo negocio nuevo**, haya
   * elegido «Prueba gratis» o «Plan de pago» al darse de alta. Mientras dura,
   * el panel enseña esa píldora en vez del plan contratado.
   */
  enPrueba?: boolean;
  /**
   * El pack pagado y vigente ahora mismo, sin contar la prueba (eso es
   * `enPrueba`). `gratis` si no paga o venció. Lo resuelve el servidor contra
   * `suscripciones`; `plan` es solo lo que eligió el dueño en el alta.
   */
  packVigente?: Plan;
  /**
   * Si la ficha está publicada. `false` = pendiente de que un administrador la
   * apruebe, que es como nacen los negocios dados de alta desde el perfil.
   *
   * Es distinto de `status`, y la diferencia importa: `status` es lo que dice
   * el dueño sobre si su negocio está abierto ahora mismo —y la ficha se enseña
   * igual, cerrada—, mientras que esto lo decide el sistema y significa que la
   * ficha todavía no existe para nadie de fuera.
   *
   * Lo escribe solo la administración: `toPlaceValues` no lo mapea, así que un
   * `PATCH` del dueño no puede publicarse a sí mismo.
   */
  isActive: boolean;
  reviewStatus: PlaceReviewStatus;
  /**
   * Si la administración ha verificado el negocio. **Es la columna cruda**: la
   * escribe solo el panel de administración —`toPlaceValues` la mapea y la ruta
   * se la tira a cualquier otro—, así que un `PATCH` del dueño no se pone el
   * sello a sí mismo.
   *
   * No es lo mismo que `selloVerificado`, y por eso son dos campos: esta dice lo
   * que decidió la administración, la otra lo que se pinta. El panel edita esta.
   */
  verificado?: boolean;
  /**
   * Lo que decide si el sello se pinta: `verificado` **y** que las funciones del
   * negocio incluyan la del sello (módulo Visibilidad, o un pack). Lo calcula
   * el servidor al mapear la
   * fila, así que un negocio que baja de plan pierde el sello sin que nadie
   * toque la columna —y sin que un cliente pueda encenderlo por su cuenta—.
   */
  selloVerificado?: boolean;
  /**
   * Insignia «Top del mes»: el negocio está en el podio de su categoría y su
   * municipio en el último mes calculado.
   *
   * Lo resuelve el servidor al mapear la fila —un `exists` contra
   * `ranking_mensual` dentro de la consulta del catálogo—, no el navegador: el
   * mismo motivo que `selloVerificado`, que la decisión viaje ya tomada y no
   * obligue a cargar la tabla del ranking en el cliente.
   */
  topDelMes?: boolean;
  isBoosted: boolean;
  boostExpiresAt: string;
  rating?: number;
  /**
   * La valoración viva: media y número de reseñas que la forman.
   *
   * No se usa `rating` para la ficha porque la columna puede estar vieja —la
   * escribe el backfill y cada reseña nueva, pero no hay garantía de que exista—
   * y una media sin saber sobre cuántas opiniones se calculó es un dato que no
   * se puede enseñar con honestidad. Se oculta por debajo de
   * `MIN_RESENAS_PARA_NOTA` (ver `src/config/ficha.ts`).
   */
  reviewsStats?: { promedio: number; total: number } | null;
  /** La reseña que el negocio eligió destacar, ya con el autor resuelto. */
  resenaDestacada?: UserPlaceReview | null;

  /* ── Ficha por tipo ────────────────────────────────────────────────────
     Todos opcionales a propósito: `NewUserPlace` se deriva de este tipo y
     media tabla se dio de alta antes de que existieran. `undefined` y `null`
     significan «no configurado» y la ficha no pinta el bloque. */
  /** Tipo principal. `null`/ausente = sin clasificar; la ficha usa el esqueleto común. */
  tipoNegocio?: TipoNegocio | null;
  /** Datos propios del arquetipo (`places.datos_tipo`). */
  datosTipo?: DatosTipo | null;
  /** `true` si el dueño eligió o confirmó el tipo explícitamente. */
  tipoConfirmado?: boolean;
  /** Bloques encendidos. Nace vacío también en negocios nuevos. */
  modulosActivos?: ModuloFicha[];
  /** Claves del catálogo de atributos (nunca texto libre). */
  atributos?: string[];
  /** Color de la paleta cerrada; `null` = sin marca elegida. */
  colorMarca?: string | null;
  portadaEncuadre?: PortadaEncuadre | null;
  /** Orden de la fila de acciones y de la barra fija. */
  acciones?: Acciones | null;
  /** Horario estructurado. `null` = ficha antigua, se lee `schedule`. */
  horario?: Horario | null;
  /** Mensaje del cierre temporal. `null` = el texto por defecto. */
  cerradoMensaje?: string | null;
  /** Tarjeta de domicilio. */
  entrega?: EntregaConfig | null;
  comoComprar?: ComoComprar | null;
  comoAtiende?: ComoAtiende | null;
  especialDia?: EspecialDelDia | null;
  /** Título de la sección de catálogo; `null` = el del tipo. */
  catalogoTitulo?: string | null;
  /** Orden de las categorías de la carta. */
  menuCategorias?: MenuCategoria[] | null;
  existenciasModo?: ExistenciasModo;
  /** Epoch ms del último cambio de catálogo, o `null` si nunca se guardó. */
  catalogoActualizadoEn?: number | null;
  catalogoFuente?: CatalogoFuente;
  resenaDestacadaId?: string | null;
  /** Plantilla propia del mensaje de pedido. `null` = la de por defecto. */
  plantillaPedido?: string | null;
  /** Tasa CUP/USD que el dueño fija para su carta. `null` = sin configurar. */
  tasaUsdCup?: number | null;
  /** Cuándo se actualizó la tasa por última vez. Epoch ms. */
  tasaActualizadaEn?: number | null;
  /** Múltiplo al que se redondea el precio en CUP (1, 5, 10, 50, 100). */
  tasaRedondeo?: number;
  /** Si la conversión a CUP está activa en la carta pública. */
  tasaActiva?: boolean;
  /** CUP por EUR / por USD Clásica, y recargo % por transferencia. `null` = sin configurar. */
  tasaEurCup?: number | null;
  tasaMlcCup?: number | null;
  transferenciaPct?: number | null;
  /** Vacío o ausente = el negocio todavía no tiene fotos subidas. */
  photos?: UserPlacePhoto[];
  /** Foto elegida para el pin del mapa; en negocios cae a la portada. */
  mapImageUrl?: string | null;
  /* Hubo aquí un `aiReasoning` que no tenía columna detrás: `toUserPlace` nunca
     lo llenaba, así que llegaba siempre `undefined` y quien lo pintara creía
     estar enseñando un dato de la base. Se quitó en vez de dejar el hueco. */
  aiTags?: string[];
  distanceLabel?: string;
  priceLabel?: string;
  createdAt: number;
  updatedAt?: number;
}

/* Los cuatro campos del final se **quitan** del `Omit` para volver a entrar por
   el `Partial`, y ese paso es necesario: una intersección no ablanda lo que ya
   es obligatorio en el tipo de la izquierda. Dejando `isActive` en el `Omit`,
   `Partial<Pick<...>>` no lo hace opcional y cada formulario que crea un
   negocio tendría que declarar si se publica, que es una decisión del servidor
   y no suya.

   `pedidosWhatsapp` se queda fuera del todo —ni en el `Omit` ni en el
   `Partial`—: no lo elige quien da de alta el negocio, y sin declararlo no se
   le exige. Lo pone el `default` de la columna. */
export type NewUserPlace = Omit<
  UserPlace,
  | "id"
  | "slug"
  | "createdAt"
  | "updatedAt"
  | "status"
  | "isActive"
  | "reviewStatus"
  | "isBoosted"
  | "boostExpiresAt"
  | "pedidosWhatsapp"
> &
  Partial<
    Pick<UserPlace, "status" | "isActive" | "isBoosted" | "boostExpiresAt">
  >;

export type UserPlacePatch = Partial<
  Omit<UserPlace, "id" | "createdAt" | "updatedAt">
>;
