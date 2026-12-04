import { and, desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import { actualizarTasa, configTasaDe } from "@/lib/tasa-server";
import { chatJSON } from "@/lib/ai";
import { resolveBotProviders } from "@/lib/ai/providers-store";
import { whatsappHref } from "@/lib/contact-links";
import { db } from "@/lib/db";
import { SUPPORT_WHATSAPP } from "@/lib/legal";
import { invalidarCatalogo, placeStats } from "@/lib/db/queries";
import {
  asistenteCodigos,
  asistenteLog,
  businessOwners,
  pedidos,
  placeMetrics,
  places,
  telegramUpdates,
  telegramVinculos,
} from "@/lib/db/schema";
import {
  normalizarPermisos,
  permisoDeAccion,
  type PermisoNegocio,
} from "@/lib/permisos-negocio";
import {
  estaAgotado,
  hastaManana,
  type Disponibilidad,
} from "@/lib/disponibilidad";
import { setDisponibilidad } from "@/lib/disponibilidad-server";
import { productosDe as cartaDeLaTabla } from "@/lib/productos-server";
import { aplicarCatalogo } from "@/lib/productos-escritura";
import { horarioConApertura } from "@/lib/apertura-server";
import { diferenciasCatalogo, hayOperaciones } from "@/lib/catalogo";
import type { UserPlaceMenuItem } from "@/lib/places-store";
import { puede } from "@/lib/plans-server";
import { estadoCocinaDeNegocio, actualizarPausa } from "@/lib/cocina-server";
import {
  alCompletarPedido,
  sellarAMano,
  tarjetaPorTelefono,
} from "@/lib/fidelidad-server";
import type { EstadoTarjeta } from "@/lib/fidelidad";
import { enmascararTelefono } from "@/lib/telefono";
import { rateLimitKey } from "@/lib/rate-limit";
import { fechaHoraCuba, horaCuba, inicioDelDiaCuba } from "@/lib/hora-cuba";
import { crearAvisoDiario } from "@/lib/aviso-diario";
import { ICONO } from "@/lib/estilo-bot";
import { crearContadorIntentos } from "@/lib/vinculacion-limite";
import {
  registrarSeguidor,
  responderTelegram,
  darDeBaja,
  darDeBajaDe,
  suscripcionesDe,
} from "@/lib/seguidores-server";
import { enlacePerfilDe } from "@/lib/publicaciones-server";
import { esBaja, negocioDeStart } from "@/lib/seguidores";
import { generateId } from "@/lib/utils";
import * as A from "@/lib/asistente";
import { agregosDisponibles, esAgrego, nombreConAgregos } from "@/lib/agregos";
import { apiTelegram, responderCallbackTelegram } from "@/lib/telegram-bot-api";
import {
  cargarAdminTelegram,
  manejarCallbackAdmin,
  manejarStartAdmin,
  manejarTextoAdmin,
} from "@/lib/telegram-admin-server";
import { ADMIN_START_PREFIX } from "@/lib/telegram-admin";

/**
 * El asistente de Telegram, del lado del servidor: lo que habla con la base, con
 * la Bot API y —solo cuando hace falta— con el modelo.
 *
 * Las reglas puras viven en `asistente.ts`; aquí solo se aplican. La ruta del
 * webhook es una cáscara de veinte líneas: verifica el secreto, lee el cuerpo,
 * contesta 200 y encola esto con `after()`. **Todo el trabajo pasa por aquí**,
 * así que no hay dos sitios que decidan cosas distintas.
 *
 * Tres reglas gobiernan el archivo:
 *
 * 1. **El negocio sale del vínculo del chat.** Nunca del texto, nunca de lo que
 *    conteste el modelo. El modelo propone un *nombre* de producto; quién es el
 *    dueño lo dice `telegram_vinculos` y nada más.
 * 2. **Lo barato primero.** Comandos y botones (coste cero), después regex
 *    (coste cero), y solo si nada de eso resuelve se llama al modelo. La mayoría
 *    de los mensajes —«se acabó el pan»— mueren en la capa 2.
 * 3. **Nada de lo que llegue de fuera se cree.** Ni nombres de producto, ni
 *    precios, ni el `hasta` de la IA: todo se valida contra la carta real del
 *    negocio antes de escribir.
 */

/* ── Bot API de Telegram ──────────────────────────────────────────────────
   Sin librería: son cinco llamadas y todas son un POST con JSON. La única cosa
   que no se puede olvidar es el tope de tiempo —un `fetch` colgado deja al dueño
   mirando un mensaje que nunca llega— y el `catch`, porque esto es
   best-effort: si Telegram no contesta, el daño es un mensaje que falta, no una
   excepción que suba por el webhook. */

/** Una fila de botones. Telegram corta a 64 bytes el `callback_data`, así que los
 * identificadores que van ahí son cortos a propósito (`d:agotado:3`, `u:<id>`). */
/** Un botón de Telegram de los dos que se usan aquí: o vuelve al bot con un
 * callback, o abre un enlace. Los de URL no llevan `callback_data`: Telegram no
 * deja mezclarlos en el mismo botón. */
type Boton =
  { text: string; callback_data: string } | { text: string; url: string };

/** Texto plano, sin `parse_mode`. Lo que se manda lleva nombres de producto que
 * escribe el dueño: con HTML activado, un `<` en un nombre rompe el mensaje. */
function enviarTexto(chatId: string, texto: string): Promise<void> {
  return responderTelegram(chatId, texto);
}

/** El «escribiendo…» del chat, para las esperas: la del modelo es la única que
 * se nota. No se comprueba el resultado: es un adorno, y si falla no cambia
 * nada de lo que se responde. */
async function enviarEscribiendo(chatId: string): Promise<void> {
  await apiTelegram("sendChatAction", { chat_id: chatId, action: "typing" });
}

async function enviarBotones(
  chatId: string,
  texto: string,
  botones: Boton[][],
): Promise<void> {
  await apiTelegram("sendMessage", {
    chat_id: chatId,
    text: texto,
    reply_markup: { inline_keyboard: botones },
  });
}

/**
 * Una pantalla que sustituye a la del botón pulsado.
 *
 * Si el update vino de un botón con mensaje, se **edita** ese mensaje: así
 * navegar no deja un reguero de menús en el chat. Si el texto llegó escrito
 * —un `/carta`— no hay mensaje que editar y se manda uno nuevo.
 */
async function pintarPantalla(
  chatId: string,
  texto: string,
  botones: Boton[][],
  mensajeId?: number,
): Promise<void> {
  if (mensajeId) await editarTexto(chatId, mensajeId, texto, botones);
  else await enviarBotones(chatId, texto, botones);
}

async function editarTexto(
  chatId: string,
  mensajeId: number,
  texto: string,
  botones?: Boton[][],
): Promise<void> {
  await apiTelegram("editMessageText", {
    chat_id: chatId,
    message_id: mensajeId,
    text: texto,
    ...(botones ? { reply_markup: { inline_keyboard: botones } } : {}),
  });
}

/** Quita el relojito del botón. Sin esto Telegram deja el «cargando» unos
 * segundos y parece que el bot se ha caído. */
async function responderCallback(
  callbackId: string,
  texto: string,
  alerta = false,
): Promise<void> {
  await responderCallbackTelegram(callbackId, texto, alerta);
}

/* ── el menú de comandos ──────────────────────────────────────────────────
   La lista que Telegram enseña en su botón azul, junto al campo de texto.

   Se registra con la primera actualización que atiende el proceso. No hay un
   paso de despliegue donde hacerlo —el webhook se registra a mano, una vez— y
   colgarlo del arranque deja el botón puesto sin que nadie tenga que acordarse
   de nada. Cuesta una llamada por arranque en frío y la lista es la misma, así
   que repetirlo no rompe nada.

   El pestillo se cierra **después** de que Telegram conteste: si la llamada se
   pierde con la red que hay aquí, el mensaje siguiente lo vuelve a intentar. */

let comandosRegistrados = false;

async function registrarComandos(): Promise<void> {
  if (comandosRegistrados) return;
  const res = await apiTelegram("setMyCommands", {
    commands: A.comandosTelegram(),
  });
  if (res) comandosRegistrados = true;
}

/* ── el negocio del chat ──────────────────────────────────────────────────
   Una sola consulta resuelve el vínculo, el nombre, la carta, el estado y el
   horario. Antes eran dos viajes a la base por mensaje; el join no cuesta y el
   precio de cada ida y vuelta sí. */

type Menu = typeof places.$inferSelect.menu;
type EstadoNegocio = typeof places.$inferSelect.status;

interface Negocio {
  negocioId: string;
  nombre: string;
  menu: Menu;
  status: EstadoNegocio;
  schedule: string | null;
  /** `null` en los vínculos anteriores a los trabajadores: se tratan como dueño. */
  userId: string | null;
  esDueno: boolean;
  permisos: Set<PermisoNegocio>;
}

async function cargarNegocio(chatId: string): Promise<Negocio | null> {
  const [fila] = await db
    .select({
      negocioId: telegramVinculos.negocioId,
      nombre: places.name,
      status: places.status,
      schedule: places.schedule,
      userId: telegramVinculos.userId,
      rol: businessOwners.role,
      permisos: businessOwners.permissions,
    })
    .from(telegramVinculos)
    .innerJoin(places, eq(places.id, telegramVinculos.negocioId))
    /* La fila del trabajador, si la hay. Un vínculo sin `user_id` —anterior a
       los trabajadores o creado por un script— no casa con nada y se queda
       como dueño. */
    .leftJoin(
      businessOwners,
      and(
        eq(businessOwners.userId, telegramVinculos.userId),
        eq(businessOwners.placeId, telegramVinculos.negocioId),
      ),
    )
    .where(eq(telegramVinculos.chatId, chatId))
    .limit(1);

  if (!fila) return null;

  /* Un chat con usuario pero sin fila es alguien a quien le quitaron el acceso:
     no se le deja ni leer. */
  if (fila.userId && !fila.rol) return null;

  const esDueno = !fila.userId || fila.rol === "owner";

  return {
    negocioId: fila.negocioId,
    nombre: fila.nombre,
    /* La carta, de la tabla `productos` (fase C): todos con id estable. */
    menu: await cartaDeLaTabla(fila.negocioId),
    status: fila.status,
    schedule: fila.schedule,
    userId: fila.userId ?? null,
    esDueno,
    permisos: esDueno
      ? new Set<PermisoNegocio>()
      : new Set(normalizarPermisos(fila.permisos)),
  };
}

/** ¿Puede este chat hacer algo que exige `permiso`? El dueño puede todo. */
function permite(negocio: Negocio, permiso: PermisoNegocio | null): boolean {
  if (!permiso) return true;
  return negocio.esDueno || negocio.permisos.has(permiso);
}

/**
 * La respuesta de una escritura que el trabajador no tiene permitida.
 *
 * Devuelve la forma de `Resultado` para que las mismas funciones que ejecutan
 * los cambios puedan negarlos sin que cada camino —texto libre, regex, modelo,
 * botón o confirmación— tenga que acordarse de comprobarlo.
 */
function negado(accion: string, permiso: PermisoNegocio): Resultado {
  const motivo =
    permiso === "catalogo"
      ? `${ICONO.aviso} El dueño no te dio permiso para cambiar el catálogo.`
      : `${ICONO.aviso} El dueño no te dio permiso para cambiar la ficha del negocio.`;
  return { ok: false, accion, antes: null, despues: null, texto: motivo };
}

/** Un producto, con el índice que ocupa en la carta.
 *
 * El índice es lo que viaja en los botones —`d:agotado:3`, unos doce bytes frente a
 * los cuarenta y ocho de un UUID— y lo que se vuelve a resolver al pulsar, así que
 * el id no puede quedarse obsoleto entre el mensaje y el toque. `id` es el de la
 * entrada, o su posición cuando la carta se guardó antes de que los productos
 * tuvieran id: `setDisponibilidad` acepta los dos. */
interface Producto {
  indice: number;
  id: string;
  name: string;
}

function productosDe(menu: Menu): Producto[] {
  return (menu ?? []).map((item, indice) => ({
    indice,
    id: item.id ?? String(indice),
    name: item.name,
  }));
}

/** El índice del producto que `buscarProducto` eligió.
 *
 * `buscarProducto` es puro y devuelve `{id, name}` —no conoce la carta—, así que
 * el índice se recupera por el id que él mismo copió de la lista que le dimos.
 * Con carta vacía o sin coincidencia, `-1`. */
function indiceDe(productos: Producto[], id: string | undefined): number {
  if (!id) return -1;
  return productos.findIndex((p) => p.id === id);
}

/** El estado del producto **antes** de tocarlo, que es lo que permite deshacer. */
function estadoPrevio(menu: Menu, indice: number) {
  const item = menu?.[indice];
  return {
    productoId: item?.id ?? String(indice),
    estado: item?.disponibilidad ?? ("disponible" as Disponibilidad),
  };
}

/* ── el registro ──────────────────────────────────────────────────────────
   `asistente_log` es a la vez la memoria del Deshacer, el contador del techo
   diario de IA y la prueba de qué se cambió. Devuelve el id porque el botón
   «Deshacer» lo necesita para apuntar a la fila exacta —deshacer «lo último» a
   secas acabaría revirtiendo el cambio equivocado si llegan dos seguidos—. */

async function registrarLog(entrada: {
  negocioId: string;
  chatId: string;
  mensaje: string | null;
  accion: string;
  antes: unknown;
  despues: unknown;
  via: "comando" | "regex" | "llm";
  tokensIn?: number;
  tokensOut?: number;
  pendiente?: boolean;
}): Promise<string | null> {
  try {
    const id = generateId();
    await db.insert(asistenteLog).values({
      id,
      negocioId: entrada.negocioId,
      chatId: entrada.chatId,
      mensaje: entrada.mensaje,
      accion: entrada.accion,
      antes: (entrada.antes ?? null) as never,
      despues: (entrada.despues ?? null) as never,
      via: entrada.via,
      tokensIn: entrada.tokensIn ?? 0,
      tokensOut: entrada.tokensOut ?? 0,
      pendiente: entrada.pendiente ?? false,
    });
    return id;
  } catch (error) {
    console.error(
      "[asistente] no se pudo registrar en el log:",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

/* ── escrituras ───────────────────────────────────────────────────────────
   Cada acción devuelve `{antes, despues}` y no un booleano: el `antes` es lo que
   el Deshacer vuelve a escribir, y calcularlo al deshacer sería tarde —para
   entonces el estado ya es el nuevo—. */

interface Resultado {
  ok: boolean;
  accion: string;
  antes: unknown;
  despues: unknown;
  /** Lo que se le cuenta al dueño. En un fallo, el motivo, ya en castellano. */
  texto: string;
}

/**
 * Guarda en la tabla `productos` lo que el asistente cambió en la carta.
 *
 * El asistente sigue trabajando sobre la carta como lista —la que cargó al
 * llegar el mensaje—, pero ya no la escribe entera: se compara con esa misma
 * carta y solo se aplican los productos que este mensaje tocó (fase C). Lo que
 * el panel cambiara mientras tanto en otros productos no se pisa. Todas las
 * escrituras de carta del asistente —también «Deshacer»— pasan por aquí, y
 * `aplicarCatalogo` aplica el tope del plan, el precio numérico y la caché.
 *
 * Devuelve el error para el dueño, o `null` si se guardó.
 */
async function escribirMenu(
  negocio: Negocio,
  menu: Menu,
): Promise<string | null> {
  const antes = (negocio.menu ?? []) as UserPlaceMenuItem[];
  const despues = (menu ?? []) as UserPlaceMenuItem[];
  const ops = diferenciasCatalogo(antes, despues, false);
  if (!hayOperaciones(ops)) return null;
  const resultado = await aplicarCatalogo(negocio.negocioId, ops);
  return resultado.ok ? null : resultado.error;
}

async function ejecutarDisponibilidad(
  negocio: Negocio,
  indice: number,
  estado: Disponibilidad,
  hasta: number | null,
): Promise<Resultado> {
  if (!permite(negocio, "catalogo"))
    return negado("set_disponibilidad", "catalogo");
  const producto = productosDe(negocio.menu)[indice];
  const antes = estadoPrevio(negocio.menu, indice);
  if (!producto) {
    return {
      ok: false,
      accion: "set_disponibilidad",
      antes,
      despues: antes,
      texto: `${ICONO.aviso} Ese producto ya no está en tu carta.`,
    };
  }

  /* Quien decide y valida el plan es `setDisponibilidad`, el mismo camino que usa
     el panel. Aquí no se comprueba nada por segunda vez. */
  const res = await setDisponibilidad(
    negocio.negocioId,
    producto.id,
    estado,
    estado === "agotado" ? hasta : null,
  );

  if (!res.success) {
    return {
      ok: false,
      accion: "set_disponibilidad",
      antes,
      despues: antes,
      texto: res.error,
    };
  }

  return {
    ok: true,
    accion: "set_disponibilidad",
    antes: { productoId: producto.id, estado: antes.estado },
    despues: { productoId: producto.id, estado },
    texto:
      estado === "agotado"
        ? `Listo: «${producto.name}» queda agotado para tus clientes.`
        : `Listo: «${producto.name}» vuelve a estar disponible.`,
  };
}

async function ejecutarPrecio(
  negocio: Negocio,
  indice: number,
  precio: string,
): Promise<Resultado> {
  if (!permite(negocio, "catalogo")) return negado("set_precio", "catalogo");
  const menu = negocio.menu ?? [];
  const producto = productosDe(menu)[indice];
  const precioAntes = menu[indice]?.price ?? "";
  const antes = {
    productoId: producto?.id ?? String(indice),
    precio: precioAntes,
  };

  if (!producto) {
    return {
      ok: false,
      accion: "set_precio",
      antes,
      despues: antes,
      texto: `${ICONO.aviso} Ese producto ya no está en tu carta.`,
    };
  }

  const siguiente = menu.map((item, i) =>
    i === indice ? { ...item, price: precio } : item,
  );
  await escribirMenu(negocio, siguiente);

  return {
    ok: true,
    accion: "set_precio",
    antes,
    despues: { productoId: producto.id, precio },
    texto: `${ICONO.listo} Listo: «${producto.name}» queda en ${precio}.`,
  };
}

type ItemMenu = NonNullable<Menu>[number];

/** «Pan — 25 CUP», para la respuesta del alta. */
function lineaProducto(item: ItemMenu): string {
  const precio = [item.price?.trim(), item.currency?.trim()]
    .filter(Boolean)
    .join(" ");
  return `• ${item.name}${precio ? ` — ${precio}` : ""}`;
}

/**
 * Añade varios productos de una vez. Es el único camino del alta.
 *
 * Los nombres repetidos se saltan —comparando sin acentos ni artículo, como
 * `buscarProducto`— para que reenviar el mismo mensaje no llene la carta de
 * duplicados. El `npm` id se genera aquí y no lo decide el texto.
 */
async function ejecutarAgregarProductos(
  negocio: Negocio,
  nuevos: A.ProductoNuevo[],
): Promise<Resultado> {
  if (!permite(negocio, "catalogo"))
    return negado("agregar_productos", "catalogo");
  const menu = negocio.menu ?? [];
  const vistos = new Set(
    menu.map((item) => A.sinAcento(A.sinArticulo(item.name))),
  );
  const creados: ItemMenu[] = [];
  const repetidos: string[] = [];

  for (const nuevo of nuevos) {
    const clave = A.sinAcento(A.sinArticulo(nuevo.nombre));
    if (!clave) continue;
    if (vistos.has(clave)) {
      repetidos.push(nuevo.nombre);
      continue;
    }
    vistos.add(clave);
    creados.push({
      id: generateId(),
      name: nuevo.nombre,
      description: nuevo.descripcion,
      price: nuevo.precio,
      currency: nuevo.moneda,
      ...(nuevo.categoria ? { category: nuevo.categoria } : {}),
      ...(nuevo.etiqueta ? { tag: nuevo.etiqueta } : {}),
      ...(nuevo.admiteAgregos ? { admiteAgregos: true } : {}),
    });
  }

  const antes = { ids: [] as string[] };
  const despues = { ids: creados.map((item) => item.id as string) };

  if (creados.length === 0) {
    return {
      ok: false,
      accion: "agregar_productos",
      antes,
      despues,
      texto:
        repetidos.length > 0
          ? `Esos productos ya están en tu carta: ${repetidos.map((n) => `«${n}»`).join(", ")}.`
          : "No me llegó ningún producto con nombre.",
    };
  }

  /* Antes el alta por Telegram no miraba `productos_max`; ahora lo aplica
     `aplicarCatalogo`, como en el resto de vías. */
  const errorAlta = await escribirMenu(negocio, [...menu, ...creados]);
  if (errorAlta) {
    return {
      ok: false,
      accion: "agregar_productos",
      antes,
      despues: antes,
      texto: errorAlta,
    };
  }

  const yaEstaban =
    repetidos.length > 0
      ? `\n\nYa estaban en tu carta: ${repetidos.map((n) => `«${n}»`).join(", ")}.`
      : "";
  const cuantos =
    creados.length === 1 ? "1 producto" : `${creados.length} productos`;

  return {
    ok: true,
    accion: "agregar_productos",
    antes,
    despues,
    texto:
      `Listo: añadí ${cuantos} a tu carta:\n${creados.map(lineaProducto).join("\n")}${yaEstaban}` +
      "\n\nPor ahora, para cargar la imagen de un producto tienes que hacerlo desde el panel de tu negocio.",
  };
}

/** Cambia solo los campos que llegaron. `null` = el producto ya no está. */
async function ejecutarEditarProducto(
  negocio: Negocio,
  indice: number,
  cambios: Partial<
    Pick<
      ItemMenu,
      | "name"
      | "description"
      | "price"
      | "currency"
      | "tag"
      | "category"
      | "admiteAgregos"
    >
  >,
): Promise<Resultado | null> {
  if (!permite(negocio, "catalogo"))
    return negado("editar_producto", "catalogo");
  const menu = negocio.menu ?? [];
  const item = menu[indice];
  if (!item) return null;

  const productoId = item.id ?? String(indice);
  const antes = { productoId, item };
  const despuesItem = { ...item, ...cambios };
  const despues = { productoId, item: despuesItem };

  if (Object.keys(cambios).length === 0) {
    return {
      ok: false,
      accion: "editar_producto",
      antes,
      despues: antes,
      texto: `${ICONO.noEntendi} No me dijiste qué cambiar de «${item.name}».`,
    };
  }

  await escribirMenu(
    negocio,
    menu.map((entrada, i) => (i === indice ? despuesItem : entrada)),
  );

  return {
    ok: true,
    accion: "editar_producto",
    antes,
    despues,
    texto: `${ICONO.listo} Listo: actualicé «${despuesItem.name}» en tu carta.`,
  };
}

/** Quita el producto de la carta, guardando dónde estaba para el Deshacer. */
async function ejecutarEliminarProducto(
  negocio: Negocio,
  indice: number,
): Promise<Resultado | null> {
  if (!permite(negocio, "catalogo"))
    return negado("eliminar_producto", "catalogo");
  const menu = negocio.menu ?? [];
  const item = menu[indice];
  if (!item) return null;

  const productoId = item.id ?? String(indice);
  const antes = { productoId, indice, item };
  const despues = { productoId };

  await escribirMenu(
    negocio,
    menu.filter((_, i) => i !== indice),
  );

  return {
    ok: true,
    accion: "eliminar_producto",
    antes,
    despues,
    texto: `${ICONO.listo} Listo: quité «${item.name}» de tu carta.`,
  };
}

async function ejecutarHorario(
  negocio: Negocio,
  texto: string,
): Promise<Resultado> {
  if (!permite(negocio, "ficha")) return negado("set_horario", "ficha");
  const horarioAntes = negocio.schedule ?? "";
  await db
    .update(places)
    .set({ schedule: texto })
    .where(eq(places.id, negocio.negocioId));
  invalidarCatalogo();

  return {
    ok: true,
    accion: "set_horario",
    antes: { schedule: horarioAntes },
    despues: { schedule: texto },
    texto: `${ICONO.listo} Listo: tu horario dice ahora «${texto}».`,
  };
}

/** Abierto o cerrado. Va sobre `places.status`, que es lo que dice el dueño
 * sobre hoy —`isActive` es lo que dice el sistema sobre si la ficha está
 * publicada, y no se toca desde aquí—. */
async function ejecutarAbrirCerrar(
  negocio: Negocio,
  abierto: boolean,
): Promise<Resultado> {
  if (!permite(negocio, "ficha")) return negado("abrir_cerrar_hoy", "ficha");
  const status: EstadoNegocio = abierto ? "active" : "closed";
  const antes = { status: negocio.status };
  /* «Abrir hoy» fuera de horario abre de verdad: la apertura manual gana al
     horario hasta su próxima apertura. Cerrar la quita. */
  const horario = await horarioConApertura(negocio.negocioId, {
    status,
    abrirAhora: abierto,
  });
  await db
    .update(places)
    .set({ status, ...(horario !== undefined ? { horario } : {}) })
    .where(eq(places.id, negocio.negocioId));
  invalidarCatalogo();

  return {
    ok: true,
    accion: "abrir_cerrar_hoy",
    antes,
    despues: { status },
    texto: abierto
      ? "Listo: tu ficha dice que hoy estás abierto."
      : "Listo: tu ficha dice que hoy estás cerrado.",
  };
}

/* ── deshacer ─────────────────────────────────────────────────────────────
   El Deshacer vuelve a escribir el `antes` que quedó guardado, sin volver a
   interpretar nada. `deshechoEn` es lo que evita que un botón viejo revierta un
   cambio posterior: si la fila ya se deshizo, no se toca. */

async function deshacer(logId: string, negocio: Negocio): Promise<string> {
  const [fila] = await db
    .select()
    .from(asistenteLog)
    .where(
      and(
        eq(asistenteLog.id, logId),
        eq(asistenteLog.negocioId, negocio.negocioId),
        sql`${asistenteLog.deshechoEn} is null`,
      ),
    )
    .limit(1);

  if (!fila) return "Ese cambio ya no se puede deshacer.";

  /* Deshacer escribe igual que la acción original: mismo permiso, y se mira
     ahora y no cuando se hizo el cambio. */
  const exigido = permisoDeAccion(fila.accion);
  if (!permite(negocio, exigido)) {
    return exigido === "catalogo"
      ? `${ICONO.aviso} El dueño no te dio permiso para cambiar el catálogo.`
      : `${ICONO.aviso} El dueño no te dio permiso para cambiar la ficha del negocio.`;
  }

  const antes = fila.antes as Record<string, unknown> | null;
  const despues = fila.despues as Record<string, unknown> | null;

  if (fila.accion === "agregar_productos" && despues) {
    /* Deshacer un alta es quitar lo que se añadió: los ids viajaron en el
       `despues` porque el `antes` de una carta que crece no tiene nada que
       devolver. */
    const ids = Array.isArray(despues.ids)
      ? new Set(despues.ids.map(String))
      : new Set<string>();
    await escribirMenu(
      negocio,
      (negocio.menu ?? []).filter((item, i) => !ids.has(item.id ?? String(i))),
    );
  } else if (fila.accion === "editar_producto" && antes) {
    const item = antes.item as ItemMenu | undefined;
    const productoId = String(antes.productoId ?? "");
    const menu = negocio.menu ?? [];
    const indice = menu.findIndex(
      (entrada, i) => (entrada.id ?? String(i)) === productoId,
    );
    if (indice !== -1 && item) {
      await escribirMenu(
        negocio,
        menu.map((entrada, i) => (i === indice ? item : entrada)),
      );
    }
  } else if (fila.accion === "eliminar_producto" && antes) {
    const item = antes.item as ItemMenu | undefined;
    if (item) {
      const menu = [...(negocio.menu ?? [])];
      const indice = Number(antes.indice);
      const donde =
        Number.isInteger(indice) && indice >= 0
          ? Math.min(indice, menu.length)
          : menu.length;
      menu.splice(donde, 0, item);
      await escribirMenu(negocio, menu);
    }
  } else if (fila.accion === "set_disponibilidad" && antes) {
    await setDisponibilidad(
      negocio.negocioId,
      String(antes.productoId),
      antes.estado as Disponibilidad,
      null,
    );
  } else if (fila.accion === "set_precio" && antes) {
    const menu = negocio.menu ?? [];
    const indice = menu.findIndex(
      (item, i) => (item.id ?? String(i)) === String(antes.productoId),
    );
    if (indice !== -1) {
      await escribirMenu(
        negocio,
        menu.map((item, i) =>
          i === indice ? { ...item, price: String(antes.precio) } : item,
        ),
      );
    }
  } else if (fila.accion === "set_horario" && antes) {
    await db
      .update(places)
      .set({ schedule: String(antes.schedule ?? "") })
      .where(eq(places.id, negocio.negocioId));
    invalidarCatalogo();
  } else if (fila.accion === "abrir_cerrar_hoy" && antes) {
    await db
      .update(places)
      .set({ status: antes.status as EstadoNegocio })
      .where(eq(places.id, negocio.negocioId));
    invalidarCatalogo();
  }

  await db
    .update(asistenteLog)
    .set({ deshechoEn: new Date() })
    .where(eq(asistenteLog.id, logId));

  return "Listo, quedó como estaba.";
}

/* ── estadísticas ───────────────────────────────────────────────────────── */

async function textoStats(negocioId: string): Promise<string> {
  const [stats, fila] = await Promise.all([
    placeStats(negocioId),
    db
      .select({ views: placeMetrics.views })
      .from(placeMetrics)
      .where(eq(placeMetrics.placeId, negocioId))
      .limit(1),
  ]);

  const vistas = fila[0]?.views ?? 0;
  return [
    `${ICONO.stats} Tu ficha, hoy`,
    `${ICONO.vistas} ${vistas} visitas · ${ICONO.guardados} ${stats.saved} guardados`,
    `${ICONO.resenas} ${stats.reviews} reseñas · ${ICONO.fotos} ${stats.photos} fotos`,
  ].join("\n");
}

/* ── entradas ─────────────────────────────────────────────────────────────
   Los textos que no dependen de nada. En constantes y no repartidos por las
   funciones para que se puedan corregir de una vez. */

const SIN_VINCULO = `${ICONO.enlace} Este chat todavía no está unido a ningún negocio. Abre el panel de tu negocio en La Verde, pulsa «Asistente de Telegram» y mándame el código así: /start CODIGO`;

/** La ayuda, en tres grupos de cinco líneas como mucho.
 *
 * Antes era una pared de once líneas que nadie leía entera. El reparto sale de
 * `A.COMANDOS` —no de una copia, así que un comando nuevo aparece solo— y se
 * filtra por permiso, para que un trabajador no vea lo que no puede hacer. */
const GRUPOS_AYUDA: Array<{
  clave: string;
  label: string;
  comandos: string[];
}> = [
  {
    clave: "carta",
    label: `${ICONO.carta} Carta`,
    comandos: ["carta", "catalogo", "nuevo", "agotado", "disponible"],
  },
  {
    clave: "negocio",
    label: `${ICONO.stats} Negocio`,
    comandos: ["abrir", "cerrar", "stats", "tasa", "start"],
  },
  {
    clave: "pedidos",
    label: `${ICONO.pedido} Pedidos`,
    comandos: ["cocina", "programados", "tarjeta", "sello"],
  },
];

/** Los comandos del grupo que este chat puede usar. */
function comandosDeAyuda(negocio: Negocio, comandos: string[]): string[] {
  return comandos.filter((comando) =>
    permite(negocio, permisoDeComando(comando)),
  );
}

/** «¿Qué puedo hacer?»: dos frases y tres botones, no una lista de comandos. */
async function enviarAyuda(
  negocio: Negocio,
  chatId: string,
  mensajeId?: number,
): Promise<void> {
  const grupos = GRUPOS_AYUDA.map((grupo) => ({
    ...grupo,
    comandos: comandosDeAyuda(negocio, grupo.comandos),
  })).filter((grupo) => grupo.comandos.length > 0);

  const filas: Boton[][] = [];
  for (let i = 0; i < grupos.length; i += 2) {
    filas.push(
      grupos.slice(i, i + 2).map((grupo) => ({
        text: grupo.label,
        callback_data: `ayuda:${grupo.clave}`,
      })),
    );
  }
  filas.push([BTN_MENU]);

  await pintarPantalla(
    chatId,
    `${ICONO.ayuda} ¿Qué puedo hacer?\nElige un grupo. Casi todo se deshace.`,
    filas,
    mensajeId,
  );
}

/** La lista de un grupo, generada desde `COMANDOS`: cinco líneas como mucho. */
async function enviarAyudaDe(
  negocio: Negocio,
  chatId: string,
  clave: string,
  mensajeId?: number,
): Promise<void> {
  const grupo = GRUPOS_AYUDA.find((g) => g.clave === clave);
  const comandos = grupo ? comandosDeAyuda(negocio, grupo.comandos) : [];

  if (!grupo || comandos.length === 0) {
    await pintarPantalla(
      chatId,
      `${ICONO.aviso} Ese grupo ya no tiene nada que enseñarte.`,
      soloMenu(),
      mensajeId,
    );
    return;
  }

  const lineas = comandos.map(
    (comando) => `/${comando} — ${A.COMANDOS[comando] ?? ""}`,
  );
  await pintarPantalla(
    chatId,
    lineas.join("\n"),
    [
      [{ text: `${ICONO.volver} Volver a la ayuda`, callback_data: "ayuda" }],
      [BTN_MENU],
    ],
    mensajeId,
  );
}

/** El menú de siempre, pegado a los mensajes donde el dueño no sabe qué hacer.
 *
 * Los botones apuntan a comandos que ya existen —`cmd:carta` es `/carta`— para
 * que no haya dos caminos que hagan lo mismo por separado. */
const MENU: Boton[][] = [
  [
    { text: `${ICONO.carta} Ver mi carta`, callback_data: "cmd:carta" },
    { text: `${ICONO.stats} Mis estadísticas`, callback_data: "cmd:stats" },
  ],
  [
    {
      text: `${ICONO.catalogo} Editar mi catálogo`,
      callback_data: "cmd:catalogo",
    },
  ],
  [{ text: `${ICONO.nuevo} Añadir productos`, callback_data: "cmd:nuevo" }],
  [
    { text: `${ICONO.agotado} Marcar agotado`, callback_data: "cmd:agotado" },
    {
      text: `${ICONO.disponible} Marcar disponible`,
      callback_data: "cmd:disponible",
    },
  ],
  [
    { text: `${ICONO.abrir} Abrir hoy`, callback_data: "cmd:abrir" },
    { text: `${ICONO.cerrar} Cerrar hoy`, callback_data: "cmd:cerrar" },
  ],
];

/** Volver al menú. **Todo** mensaje que termina lo lleva: una pantalla sin
 * botones obliga a subir a buscar el mensaje anterior o a mandar /start otra
 * vez. */
const BTN_MENU: Boton = {
  text: `${ICONO.menu} Menú principal`,
  callback_data: "m",
};

/** La fila mínima de salida para un mensaje suelto. */
function soloMenu(): Boton[][] {
  return [[BTN_MENU]];
}

/**
 * Lo que se contesta cuando lo que se pide no está en el pack del negocio.
 *
 * Antes decía en qué plan venía —planes que ya no existen— y ahí se acababa:
 * quien lo quería no tenía por dónde pedirlo. Ahora el botón abre el WhatsApp de
 * La Verde con el mensaje ya escrito, y lleva el nombre del negocio y la función
 * para que nadie tenga que explicarse desde cero.
 */
function pedirPack(
  nombre: string,
  funcion: string,
): { texto: string; botones: Boton[][] } {
  const mensaje = `Hola, soy de ${nombre} (La Verde). Quiero añadir a mi pack: ${funcion}.`;
  return {
    texto: `${ICONO.aviso} ${funcion} no está en tu pack. Si lo quieres, te lo añadimos.`,
    botones: [
      [
        {
          text: `${ICONO.whatsapp} Pedirlo por WhatsApp`,
          url: `${whatsappHref(SUPPORT_WHATSAPP)}?text=${encodeURIComponent(mensaje)}`,
        },
      ],
      [BTN_MENU],
    ],
  };
}

/** Lo que se contesta cuando no se entendió.
 *
 * Los ejemplos salen de la carta de ese negocio: «se acabó el jabón» en una
 * cafetería no le dice a nadie de qué se habla. Con la carta vacía se queda la
 * frase escueta, que sigue siendo verdad. */
function textoNoEntendi(negocio: Negocio): string {
  const nombres = productosDe(negocio.menu)
    .slice(0, 2)
    .map((producto) => A.recortarEtiqueta(producto.name, 30));

  const primero = nombres[0];
  const segundo = nombres[1] ?? primero;
  if (!primero || !segundo) {
    return `${ICONO.noEntendi} No te entendí. Prueba a decírmelo más corto o toca un botón:`;
  }

  return `${ICONO.noEntendi} No te entendí. Prueba «se acabó ${primero}» o «pon ${segundo} a 30», o toca un botón:`;
}

/** Los atajos de «No te entendí»: lo que más se hace, a un toque.
 *
 * Se filtran por permiso como la ayuda, para no enseñar a un trabajador un
 * botón que solo le va a contestar que el dueño no le dio permiso. `carta` y
 * `catalogo` no piden permiso, así que sus botones salen siempre. */
function botonesNoEntendi(negocio: Negocio): Boton[][] {
  const atajos = [
    { text: `${ICONO.carta} Ver carta`, comando: "carta" },
    { text: `${ICONO.agotado} Marcar agotado`, comando: "agotado" },
    { text: `${ICONO.precio} Cambiar un precio`, comando: "catalogo" },
  ].filter((atajo) => permite(negocio, permisoDeComando(atajo.comando)));

  /* De dos en dos: con los tres, dos filas y la última con uno solo. */
  const filas: Boton[][] = [];
  for (let i = 0; i < atajos.length; i += 2) {
    filas.push(
      atajos.slice(i, i + 2).map((atajo) => ({
        text: atajo.text,
        callback_data: `cmd:${atajo.comando}`,
      })),
    );
  }
  filas.push([BTN_MENU]);
  return filas;
}

/** Lo que se contesta a un saludo. Lleva el nombre del negocio porque es lo
 * primero que ve quien acaba de vincular el chat, y ahí conviene saber que el
 * bot ya sabe con quién habla. No gasta modelo: un «hola» no pide nada. */
function saludoDe(nombre: string): string {
  return `${ICONO.saludo} ¡Hola! Soy el asistente de ${nombre}.\nDime qué necesitas o toca un botón:`;
}

/* ── el update ──────────────────────────────────────────────────────────── */

/**
 * Atiende un update ya leído de Telegram.
 *
 * La idempotencia va **lo primero**: Telegram reenvía el mismo `update_id`
 * hasta que el webhook contesta 200, y el 200 se manda antes de procesar, así
 * que la ventana en la que el mismo mensaje llega dos veces es real. El
 * `insert … on conflict do nothing` es la valla: si no entró ninguna fila, este
 * update ya se atendió y aquí se acaba.
 *
 * `after()` puede cortar la ejecución en cualquier punto, así que esto se
 * escribe como si nadie fuera a leer el resultado: cada paso deja el estado
 * coherente por sí solo.
 */
export async function procesarUpdate(raw: unknown): Promise<void> {
  const update = A.leerTelegramUpdate(raw as A.RawMessageTelegram);
  if (!update) return;

  if (update.update_id !== undefined) {
    const metido = await db
      .insert(telegramUpdates)
      .values({ updateId: update.update_id })
      .onConflictDoNothing()
      .returning({ updateId: telegramUpdates.updateId });
    if (metido.length === 0) return;

    /* La purga, de vez en cuando y en el mismo camino del alta: pagar un
       `delete` en cada mensaje para borrar filas que caducan solas no sale a
       cuenta. */
    if (Math.random() < 0.02) void purgarAntiguos();
  }

  /* El menú del botón azul, junto al campo de texto. Va aquí y no en un paso de
     despliegue porque no existe tal paso: el webhook se registra a mano. */
  await registrarComandos();

  try {
    if (update.callback_query_id) {
      await manejarCallback(update);
    } else if (update.adjunto) {
      await manejarSinTexto(update);
    } else {
      await manejarTexto(update);
    }
  } catch (error) {
    /* Al dueño se le manda una frase; la traza se queda aquí. */
    console.error(
      "[asistente] falló el update:",
      error instanceof Error ? (error.stack ?? error.message) : error,
    );
    await enviarBotones(
      update.chat_id,
      `${ICONO.aviso} No pude hacerlo y no cambié nada. Prueba otra vez o usa un botón.`,
      soloMenu(),
    );
  }
}

/** Fuera los updates de más de 48 h: Telegram reintenta durante un rato corto,
 * así que pasado ese plazo la fila solo ocupa sitio. */
async function purgarAntiguos(): Promise<void> {
  try {
    await db
      .delete(telegramUpdates)
      .where(sql`${telegramUpdates.creado} < now() - interval '48 hours'`);
  } catch (error) {
    console.error(
      "[asistente] no se pudo purgar:",
      error instanceof Error ? error.message : error,
    );
  }
}

/* ── mensajes que no son texto ──────────────────────────────────────────── */

/** El aviso a las notas de voz y stickers: uno por chat y día. */
const avisoSinTexto = crearAvisoDiario();

/**
 * Una nota de voz o un sticker: el bot no los lee.
 *
 * Se contesta **una vez al día** y no en cada intento. Quien manda una nota de
 * voz suele repetirla o mandar un sticker detrás, y la misma frase tres veces
 * seguidas no le dice nada nuevo; al día siguiente, en cambio, puede haberla
 * olvidado. Lo que se propone es un mensaje de texto corto, con un ejemplo de
 * los que entiende, y el menú para seguir con botones.
 */
async function manejarSinTexto(update: A.ParsedTelegram): Promise<void> {
  if (!avisoSinTexto.toca(update.chat_id)) return;
  await enviarBotones(
    update.chat_id,
    "Por ahora solo leo texto. Escríbeme, por ejemplo, «se acabó el pan».",
    MENU,
  );
}

/* ── mensajes de texto ──────────────────────────────────────────────────── */

async function manejarTexto(update: A.ParsedTelegram): Promise<void> {
  const texto = update.texto;
  if (!texto) return;

  const parseo = A.parseComando(texto);
  const comando = parseo?.comando;
  const resto = parseo?.resto ?? "";

  /* Los códigos de administración se distinguen por el prefijo. Se atienden
     antes de resolver el vínculo del negocio: este chat puede no tener ninguno. */
  if (
    comando === "start" &&
    resto.trim().toLowerCase().startsWith(ADMIN_START_PREFIX)
  ) {
    await manejarStartAdmin(update.chat_id, resto);
    return;
  }

  /* Un chat de administración vinculado entra en modo admin antes de `baja` y
     antes de buscar negocio. El rol se comprueba en cada mensaje. */
  const admin = await cargarAdminTelegram(update.chat_id);
  if (admin) {
    if (comando === "start") {
      await manejarStartAdmin(update.chat_id, "");
      return;
    }
    /* Un administrador puede seguir negocios con el mismo chat: la baja sigue
       funcionando aunque el modo admin tenga prioridad para lo demás. */
    if (esBaja(texto)) {
      await manejarBaja(update.chat_id);
      return;
    }
    await manejarTextoAdmin(admin, update, comando, resto);
    return;
  }

  /* `/start` no pide vínculo: es justo el que lo crea, y en un chat de seguidor
     es el que lo da de alta. */
  if (comando === "start") {
    await manejarStart(update.chat_id, resto);
    return;
  }

  /* La baja se mira antes que cualquier comando y sin exigir vínculo: `/stop`,
     `/parar` y «baja» a secas son las formas en que la gente pide irse, y
     negarse por el sinónimo es la peor manera de cumplir una regla. */
  if (esBaja(texto)) {
    await manejarBaja(update.chat_id);
    return;
  }

  const negocio = await cargarNegocio(update.chat_id);
  if (!negocio) {
    await responderSinVinculo(update.chat_id);
    return;
  }

  /* Un trabajador puede tener el chat vinculado y, aun así, que le quiten el
     acceso al asistente: el permiso se mira en cada mensaje, no al vincular. */
  if (!permite(negocio, "telegram")) {
    await enviarTexto(
      update.chat_id,
      "El dueño te quitó el acceso al asistente. Pídele que te lo devuelva desde el panel.",
    );
    return;
  }

  if (comando) {
    /* Cualquier barra cancela la espera de un valor de campo: si el dueño toca
       otro sitio, el mensaje siguiente no es el valor de nada. */
    await limpiarCampoPendiente(update.chat_id);
  }

  if (comando && A.esComandoValido(comando)) {
    /* Los de la lista negra son comandos de otros bots: no se atienden ni se
       mandan al modelo —que cobraría por un «/help»—, solo se desvían. */
    if (A.ignorarComandoExterno(comando)) {
      await enviarTexto(
        update.chat_id,
        "Ese comando no es mío. Escribe /ayuda.",
      );
      return;
    }
    await manejarComando(negocio, update, comando, parseo?.resto ?? "");
    return;
  }

  /* Un campo esperando su valor va antes que el saludo y que la IA: el mensaje
     es el valor, no una orden. Lo mismo con el alta guiada. */
  if (await manejarCampoPendiente(negocio, update)) return;
  if (await manejarAltaPendiente(negocio, update)) return;

  await manejarTextoLibre(negocio, update);
}

/* ── vinculación ────────────────────────────────────────────────────────── */

/** Los fallos de `/start CODIGO` por chat. Ver `vinculacion-limite.ts`. */
const intentosVinculacion = crearContadorIntentos();

/** Qué pasó al canjear el código. Solo `codigo_invalido` gasta un intento. */
type ResultadoVinculacion = "vinculado" | "codigo_invalido" | "sin_plan";

async function manejarStart(chatId: string, resto: string): Promise<void> {
  const payload = resto.trim();

  /* `seg_<negocioId>` es el enlace de los seguidores: mismo bot, otra puerta.
     Se reusa la lógica de `seguidores-server`, que ya estaba. */
  const negocioSeguidor = negocioDeStart(payload);
  if (negocioSeguidor) {
    await altaSeguidor(chatId, negocioSeguidor);
    return;
  }

  if (!payload) {
    const negocio = await cargarNegocio(chatId);
    if (negocio) {
      await enviarBotones(
        chatId,
        `Ya estás unido a ${negocio.nombre}.\nEscribe /ayuda o toca un botón:`,
        MENU,
      );
    } else {
      await enviarTexto(chatId, SIN_VINCULO);
    }
    return;
  }

  /* El código es la credencial, y `/start CODIGO` era lo único del bot que se
     podía probar sin freno: el tope de veinte por minuto vive en el texto libre
     y el alta del vínculo se atiende antes de llegar ahí. El bloqueo se mira
     primero y sin tocar la base, así que un código bueno después del bloqueo
     también se rechaza: el freno no distingue. */
  if (intentosVinculacion.bloqueado(chatId)) {
    console.error("[asistente] vinculación bloqueada por intentos:", chatId);
    await enviarTexto(
      chatId,
      "Demasiados códigos incorrectos. Espera 15 minutos y genera uno nuevo en el panel.",
    );
    return;
  }

  const codigo = payload.toUpperCase();

  /* Un texto que no puede ser un código no se consulta. Contarlo como fallo
     mantiene el freno sirviendo también contra la basura. */
  if (!A.esCodigoVinculacion(codigo)) {
    intentosVinculacion.anotar(chatId);
    await enviarTexto(
      chatId,
      "Ese código no tiene la forma de los del panel: son seis caracteres, letras y números. Genera otro en tu panel.",
    );
    return;
  }

  /* Un código canjeado limpia la cuenta, aunque el negocio no tenga el plan: el
     código era legítimo y quien lo tecleó no se equivocó. */
  const resultado = await vincular(chatId, codigo);
  if (resultado === "codigo_invalido") intentosVinculacion.anotar(chatId);
  else intentosVinculacion.limpiar(chatId);
}

async function altaSeguidor(chatId: string, negocioId: string): Promise<void> {
  const [place] = await db
    .select({ name: places.name, isActive: places.isActive })
    .from(places)
    .where(eq(places.id, negocioId))
    .limit(1);

  if (!place || !place.isActive || !(await puede(negocioId, "seguidores"))) {
    await enviarTexto(chatId, "Ese negocio ya no tiene los avisos activados.");
    return;
  }

  await registrarSeguidor({ negocioId, destino: chatId });
  await enviarTexto(
    chatId,
    `Listo. Te avisaremos cuando ${place.name} publique una oferta o algo nuevo. Contesta /baja cuando no quieras recibir más.`,
  );
}

/**
 * La baja, por negocio.
 *
 * Antes apagaba **todas** las suscripciones del chat: quien seguía a tres
 * negocios y quería dejar uno se quedaba sin los otros dos sin haberlo pedido.
 * Ahora con una sola suscripción se da de baja directa, y con varias se pregunta
 * de cuál —con la opción de todos, porque ese caso también existe—.
 */
async function manejarBaja(chatId: string, negocioId?: string): Promise<void> {
  if (negocioId) {
    const cuantas = await darDeBajaDe(negocioId, chatId);
    await enviarTexto(
      chatId,
      cuantas > 0
        ? "Hecho: no volverás a recibir avisos de ese negocio."
        : "Ya no recibías avisos de ese negocio.",
    );
    return;
  }

  const suscripciones = await suscripcionesDe(chatId);
  if (suscripciones.length === 0) {
    await enviarTexto(
      chatId,
      "No estabas suscrito a ningún negocio, así que no hay nada que dar de baja.",
    );
    return;
  }

  if (suscripciones.length === 1) {
    const unica = suscripciones[0];
    if (!unica) return;
    await darDeBajaDe(unica.negocioId, chatId);
    await enviarTexto(
      chatId,
      `Hecho: no volverás a recibir avisos de ${unica.nombre}. Si cambias de idea, entra otra vez por su enlace.`,
    );
    return;
  }

  /* Varios negocios: una fila por negocio y, aparte, la de todos. El nombre es
     el botón: es lo único que distingue dos suscripciones del mismo chat. */
  const filas: Boton[][] = suscripciones.map((suscripcion) => [
    {
      text: A.recortarEtiqueta(suscripcion.nombre, 30),
      callback_data: `s:baja:${suscripcion.negocioId}`,
    },
  ]);
  filas.push([{ text: "De todos", callback_data: "s:bajatodo" }]);
  await enviarBotones(
    chatId,
    `${ICONO.avisos} Sigues a varios negocios. ¿De cuál quieres dejar de recibir avisos?`,
    filas,
  );
}

/**
 * Qué contestar a un chat sin negocio vinculado.
 *
 * Muchos son clientes que llegaron por el enlace de una ficha y pulsaron
 * «Iniciar»: para ellos «este chat no está unido a ningún negocio» suena a error
 * y no lo es. Si el chat sigue a alguien se le dice de quién recibe avisos y se
 * le ofrecen las dos únicas cosas que puede hacer: ver el negocio o irse.
 */
async function responderSinVinculo(chatId: string): Promise<void> {
  const suscripciones = await suscripcionesDe(chatId);
  if (suscripciones.length === 0) {
    await enviarTexto(chatId, SIN_VINCULO);
    return;
  }

  const nombres = suscripciones.map((suscripcion) => suscripcion.nombre);
  const deQuien =
    nombres.length === 1
      ? nombres[0]
      : `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;

  const filas: Boton[][] = suscripciones.slice(0, 3).map((suscripcion) => [
    {
      text: `Ver ${A.recortarEtiqueta(suscripcion.nombre, 30)}`,
      url: enlacePerfilDe(suscripcion.negocioId),
    },
  ]);
  filas.push([{ text: "No recibir más avisos", callback_data: "s:baja" }]);

  await enviarBotones(
    chatId,
    `${ICONO.avisos} Por aquí te avisamos de lo que publique ${deQuien}. No hace falta que escribas nada.`,
    filas,
  );
}

/** Los botones de un seguidor, que no dependen de ningún negocio vinculado. */
async function manejarCallbackSeguidor(
  update: A.ParsedTelegram,
  callbackId: string,
  resto: string[],
): Promise<void> {
  const chatId = update.chat_id;
  const accion = resto[0] ?? "";

  if (accion === "baja") {
    await responderCallback(callbackId, "");
    await manejarBaja(chatId, resto[1]);
    return;
  }

  if (accion === "bajatodo") {
    await responderCallback(callbackId, "");
    const cuantas = await darDeBaja(chatId);
    await enviarTexto(
      chatId,
      cuantas > 0
        ? "Hecho: no volverás a recibir avisos de ningún negocio."
        : "Ya no recibías avisos de ningún negocio.",
    );
    return;
  }

  await responderCallback(callbackId, "Ese botón ya no vale.", true);
}

/**
 * Canjea el código del panel y une el chat al negocio.
 *
 * El código **es** la credencial: hay que haber estado dentro del panel de ese
 * negocio para leerlo, caduca a los diez minutos y solo vale una vez. Se marca
 * como usado en la misma transacción que crea el vínculo para que dos chats no
 * puedan gastar el mismo.
 */
async function vincular(
  chatId: string,
  codigo: string,
): Promise<ResultadoVinculacion> {
  const ahora = new Date();

  /* `usado_en is null` y `expira_en > ahora` dentro del `update`: así el canje
     es atómico. Comprobar antes y marcar después deja una rendija por la que el
     mismo código entra dos veces. */
  const [canjeado] = await db
    .update(asistenteCodigos)
    .set({ usadoEn: ahora, usadoPor: chatId })
    .where(
      and(
        eq(asistenteCodigos.codigo, codigo.toUpperCase()),
        sql`${asistenteCodigos.usadoEn} is null`,
        gte(asistenteCodigos.expiraEn, ahora),
      ),
    )
    .returning({
      negocioId: asistenteCodigos.negocioId,
      userId: asistenteCodigos.userId,
    });

  if (!canjeado) {
    await enviarTexto(
      chatId,
      "Ese código no me vale: o ya se usó, o se le pasaron los diez minutos. Genera otro en el panel de tu negocio.",
    );
    return "codigo_invalido";
  }

  const negocioId = canjeado.negocioId;

  /* Dos puertas, una vinculación: `telegram_menu` sirve para todo lo que se
     hace con comandos y botones; `asistente_ia` añade la capa de frases
     libres. Son funciones del pack, y las dos se comprueban aquí. */
  const puedeMenu = await puede(negocioId, "telegram_menu");
  if (!puedeMenu && !(await puede(negocioId, "asistente_ia"))) {
    const [fila] = await db
      .select({ nombre: places.name })
      .from(places)
      .where(eq(places.id, negocioId));
    const pack = pedirPack(
      fila?.nombre ?? "un negocio",
      "El asistente de Telegram",
    );
    await enviarBotones(chatId, pack.texto, pack.botones);
    return "sin_plan";
  }

  /* El rol guardado es informativo: los permisos reales se leen de
     `business_owners` en cada mensaje, así que quitárselos a alguien surte
     efecto sin volver a vincular el chat. */
  const [staff] =
    canjeado.userId === null
      ? []
      : await db
          .select({ rol: businessOwners.role })
          .from(businessOwners)
          .where(
            and(
              eq(businessOwners.userId, canjeado.userId),
              eq(businessOwners.placeId, negocioId),
            ),
          )
          .limit(1);
  const rol = !canjeado.userId || staff?.rol === "owner" ? "dueno" : "empleado";

  /* `onConflictDoUpdate` sobre el `unique` de `chat_id`: un chat, un negocio. Si
     ese chat ya estaba unido a otro, se reescribe —que es lo que se quiere al
     cambiar de negocio—. */
  await db
    .insert(telegramVinculos)
    .values({
      id: generateId(),
      negocioId,
      chatId,
      userId: canjeado.userId,
      rol,
    })
    .onConflictDoUpdate({
      target: telegramVinculos.chatId,
      set: { negocioId, userId: canjeado.userId, rol, updatedAt: ahora },
    });

  const [place] = await db
    .select({ name: places.name })
    .from(places)
    .where(eq(places.id, negocioId))
    .limit(1);

  await enviarBotones(
    chatId,
    `Listo, ya soy el asistente de ${place?.name ?? "tu negocio"}.\nLlevo tu carta, tu ficha y tus pedidos.\nEscribe /ayuda o toca un botón:`,
    MENU,
  );
  return "vinculado";
}

/* ── capa 1: comandos y botones ─────────────────────────────────────────── */

/** El permiso que exige un comando. Los de lectura no exigen ninguno más. */
function permisoDeComando(comando: string): PermisoNegocio | null {
  switch (comando) {
    case "nuevo":
    case "agotado":
    case "disponible":
      return "catalogo";
    case "abrir":
    case "cerrar":
      return "ficha";
    case "cocina":
    case "programados":
    case "sello":
    case "tarjeta":
      return "pedidos";
    case "tasa":
      /* La tasa es una decisión comercial: solo el dueño. No está en
         `PERMISOS_NEGOCIO` —no se delega a trabajadores—, así que se
         comprueba directamente en el handler. */
      return null;
    default:
      return null;
  }
}

async function manejarComando(
  negocio: Negocio,
  update: A.ParsedTelegram,
  comando: string,
  resto: string,
): Promise<void> {
  const chatId = update.chat_id;
  /* Si se llegó por un botón, la pantalla reemplaza a ese mensaje en vez de
     apilar uno nuevo debajo. Con un comando escrito no hay nada que editar. */
  const mensajeId = update.callback_mensaje_id;

  const exigido = permisoDeComando(comando);
  if (!permite(negocio, exigido)) {
    await enviarTexto(
      chatId,
      exigido === "catalogo"
        ? `${ICONO.aviso} El dueño no te dio permiso para cambiar el catálogo.`
        : `${ICONO.aviso} El dueño no te dio permiso para cambiar la ficha del negocio.`,
    );
    return;
  }

  switch (comando) {
    case "ayuda":
    case "help":
      await enviarAyuda(negocio, chatId, mensajeId);
      return;

    case "stats":
      await pintarPantalla(
        chatId,
        await textoStats(negocio.negocioId),
        soloMenu(),
        mensajeId,
      );
      return;

    case "carta":
      await enviarPaginaCarta(negocio, chatId, 0, mensajeId);
      return;

    case "catalogo":
      await enviarCategoriasCatalogo(negocio, chatId, 0, mensajeId);
      return;

    case "nuevo":
      await enviarMenuAlta(chatId, mensajeId);
      return;

    case "abrir":
    case "cerrar": {
      const res = await ejecutarAbrirCerrar(negocio, comando === "abrir");
      const logId = await registrarLog({
        negocioId: negocio.negocioId,
        chatId,
        mensaje: `/${comando}`,
        accion: res.accion,
        antes: res.antes,
        despues: res.despues,
        via: "comando",
      });
      await responderConDeshacer(chatId, res, logId, mensajeId);
      return;
    }

    case "agotado":
    case "disponible": {
      const estado: Disponibilidad =
        comando === "agotado" ? "agotado" : "disponible";
      await enviarPaginaProductos(negocio, chatId, estado, 0, mensajeId);
      return;
    }

    case "tasa": {
      /* Solo el dueño cambia la tasa: es una decisión comercial. */
      if (!negocio.esDueno) {
        await enviarTexto(
          chatId,
          "Solo el dueño puede cambiar la tasa del día.",
        );
        return;
      }
      await manejarTasa(negocio.negocioId, chatId, resto.trim(), mensajeId);
      return;
    }

    case "cocina": {
      /* El plan es obligatorio: sin horario_cocina el comando no existe. */
      if (!(await puede(negocio.negocioId, "horario_cocina"))) {
        await enviarTexto(
          chatId,
          "El horario de cocina no está en tu plan. Entra con Reservas y pedidos desde el panel.",
        );
        return;
      }
      await manejarCocina(negocio, chatId, resto.trim(), mensajeId);
      return;
    }

    case "programados": {
      if (!(await puede(negocio.negocioId, "pedidos_programados"))) {
        await enviarTexto(
          chatId,
          "Los pedidos programados no están en tu plan.",
        );
        return;
      }
      await manejarProgramados(negocio.negocioId, chatId, mensajeId);
      return;
    }

    case "tarjeta":
    case "sello": {
      if (!(await puede(negocio.negocioId, "cliente_frecuente"))) {
        await enviarTexto(
          chatId,
          "La tarjeta de cliente frecuente no está en tu plan.",
        );
        return;
      }

      const telefono = resto.trim();
      if (!telefono) {
        await enviarTexto(
          chatId,
          `Escríbeme el teléfono del cliente. Ejemplo: /${comando} 51234567`,
        );
        return;
      }

      if (comando === "sello") {
        /* El «antes» se lee antes de sumar: es la mitad del rastro que deja el
           sello en el log, y después del UPDATE ya no se puede recuperar. */
        const antes = await tarjetaPorTelefono(negocio.negocioId, telefono);
        const res = await sellarAMano(
          negocio.negocioId,
          telefono,
          negocio.userId,
          "Sello desde Telegram",
        );
        if (res.estado === "telefono_invalido") {
          await enviarTexto(
            chatId,
            "Ese teléfono no es un número cubano de 8 dígitos.",
          );
          return;
        }
        if (res.estado !== "sumado") {
          await enviarTexto(
            chatId,
            "No pude dar el sello: la tarjeta no está activa.",
          );
          return;
        }
        /* Un sello es un premio que alguien regala: queda en el log con el chat
           que lo dio y la tarjeta antes y después, que es lo único que permite
           auditar quién dio qué. El teléfono va enmascarado, como en el mensaje. */
        await registrarLog({
          negocioId: negocio.negocioId,
          chatId,
          mensaje: "/sello",
          accion: "sello",
          antes: {
            cliente: enmascararTelefono(res.cliente.telefono) ?? "",
            sellos: antes?.tarjeta.sellos ?? 0,
            ciclo: antes?.tarjeta.ciclo ?? res.tarjeta.ciclo,
          },
          despues: {
            cliente: enmascararTelefono(res.cliente.telefono) ?? "",
            sellos: res.tarjeta.sellos,
            ciclo: res.tarjeta.ciclo,
            usuarioId: negocio.userId,
          },
          via: "comando",
        });

        await pintarPantalla(
          chatId,
          `${ICONO.sello} Sello sumado.\n${textoTarjeta(res.cliente.telefono, res.tarjeta)}`,
          soloMenu(),
          mensajeId,
        );
        return;
      }

      const data = await tarjetaPorTelefono(negocio.negocioId, telefono);
      if (!data) {
        await enviarTexto(
          chatId,
          `Ese teléfono no tiene tarjeta en este negocio. Puedes dársela con /sello ${telefono}.`,
        );
        return;
      }
      await pintarPantalla(
        chatId,
        textoTarjeta(data.cliente.telefono, data.tarjeta),
        soloMenu(),
        mensajeId,
      );
      return;
    }

    default:
      /* Comando conocido pero sin rama —`start` ya se atendió antes—. */
      await pintarPantalla(
        chatId,
        "Ese no lo tengo. Escribe /ayuda.",
        soloMenu(),
        mensajeId,
      );
  }
}

/**
 * La tarjeta de un cliente, en texto de Telegram.
 *
 * El teléfono va enmascarado: el chat del negocio lo lee el equipo, pero un
 * mensaje se reenvía sin querer y el número entero no hace falta para saber de
 * quién es. Los premios listos van primero porque es lo que se viene a mirar.
 */
function textoTarjeta(telefono: string, tarjeta: EstadoTarjeta): string {
  const lineas = [
    `${ICONO.tarjeta} Tarjeta de ${enmascararTelefono(telefono) ?? telefono}`,
    `${ICONO.sello} ${tarjeta.sellos} de ${tarjeta.metaFinal.sellos} sellos · ciclo ${tarjeta.ciclo}`,
  ];
  /* Tres metas como mucho: por debajo de eso la tarjeta deja de ser una tarjeta
     y pasa a ser una tabla, y el premio que importa es el siguiente. */
  for (const meta of tarjeta.metas.slice(0, 3)) {
    const estado = meta.canjeada
      ? " · canjeado"
      : meta.alcanzada
        ? ` · ${ICONO.premio} listo`
        : ` · faltan ${meta.faltan}`;
    lineas.push(`• ${meta.sellos} · ${meta.premio}${estado}`);
  }
  if (tarjeta.listas[0]) {
    lineas.push(
      "",
      `${ICONO.premio} Ya puede canjear: ${tarjeta.listas[0].premio}.`,
    );
  } else if (tarjeta.siguiente) {
    lineas.push(
      "",
      `Le faltan ${tarjeta.siguiente.faltan} para ${tarjeta.siguiente.premio}.`,
    );
  }
  return lineas.join("\n");
}

/**
 * Una página de la carta.
 *
 * Antes se mandaba la carta entera y, si no cabía, se cortaba con «…y N más.
 * Mándame /agotado»: un comando para marcar productos como salida de una lista
 * que solo se quería leer. Ahora son páginas de categorías completas, con «Ver
 * el resto» debajo y un enlace a la carta pública para verla de una vez.
 *
 * La página la decide el dueño con un botón, así que se pinta reemplazando el
 * mensaje: navegar la carta no deja cinco cartas sueltas en el chat.
 */
async function enviarPaginaCarta(
  negocio: Negocio,
  chatId: string,
  indice: number,
  mensajeId?: number,
): Promise<void> {
  const paginas = A.paginasCarta(negocio.menu ?? []);
  const pagina = Math.min(Math.max(indice, 0), paginas.length - 1);
  const texto = paginas[pagina] ?? paginas[0] ?? "";

  const filas: Boton[][] = [];
  if (pagina + 1 < paginas.length) {
    filas.push([
      {
        text: `${ICONO.carta} Ver el resto`,
        callback_data: `ca:${pagina + 1}`,
      },
    ]);
  }
  filas.push([
    {
      text: `${ICONO.enlace} Abrir mi carta`,
      url: enlacePerfilDe(negocio.negocioId),
    },
  ]);
  filas.push([BTN_MENU]);

  await pintarPantalla(chatId, texto, filas, mensajeId);
}

/** La lista paginada de productos, con un botón por producto.
 *
 * El `callback_data` lleva el **índice** y no el id: siete bytes frente a los
 * treinta y seis de un UUID, y el tope de Telegram son 64. El índice se resuelve
 * otra vez al pulsar, contra la carta que haya entonces. */
async function enviarPaginaProductos(
  negocio: Negocio,
  chatId: string,
  estado: Disponibilidad,
  desde: number,
  mensajeId?: number,
): Promise<void> {
  const productos = productosDe(negocio.menu);
  if (productos.length === 0) {
    await pintarPantalla(
      chatId,
      `${ICONO.carta} Tu carta todavía no tiene productos. Mándame /nuevo para añadirlos desde aquí y luego /carta para verla.`,
      [[{ text: "Añadir productos", callback_data: "cmd:nuevo" }], [BTN_MENU]],
      mensajeId,
    );
    return;
  }

  const pagina = productos.slice(desde, desde + A.TAMANO_PAGINA);
  const filas: Boton[][] = pagina.map((p) => [
    {
      text: A.recortarEtiqueta(p.name),
      callback_data: `d:${estado}:${p.id}`,
    },
  ]);

  /* Los de página van en una fila de dos, y solo aparecen si hay a dónde ir. */
  const navegacion: Boton[] = [];
  if (desde > 0) {
    navegacion.push({
      text: "Anterior",
      callback_data: `p:${estado}:${Math.max(0, desde - A.TAMANO_PAGINA)}`,
    });
  }
  if (desde + A.TAMANO_PAGINA < productos.length) {
    navegacion.push({
      text: "Siguiente",
      callback_data: `p:${estado}:${desde + A.TAMANO_PAGINA}`,
    });
  }
  if (navegacion.length > 0) filas.push(navegacion);
  filas.push([BTN_MENU]);

  const verbo = estado === "agotado" ? "se acabó" : "ya hay";
  await pintarPantalla(
    chatId,
    `${estado === "agotado" ? ICONO.agotado : ICONO.disponible} ¿Qué ${verbo}? Toca uno (${desde + 1}–${desde + pagina.length} de ${productos.length}):`,
    filas,
    mensajeId,
  );
}

/* ── el catálogo guiado: producto → campo → valor ─────────────────────────
   Todo lo que se puede hacer con la carta, sin escribir comandos ni pasar por el
   modelo: una lista con un botón por producto, una ficha con un botón por campo
   y un mensaje que pide solo el valor nuevo.

   Los callbacks nuevos llevan el **id** del producto y no su índice. El id de
   Telegram cabe en los 64 bytes (`f:<uuid>:p` son 40) y no se corre al borrar un
   producto de en medio, que es lo que sí le pasa al índice de las listas viejas.

   El valor que se espera no vive en memoria: se deja una fila `campo_producto`
   pendiente en `asistente_log`, igual que las confirmaciones, así que sobrevive a
   un arranque en frío. Al aplicarse se reescribe como `editar_producto`, y el
   Deshacer de siempre la lee sin saber que nació de un botón. */

const CAMPO_PENDIENTE_TTL_MS = 10 * 60_000;

function productoAgotado(negocio: Negocio, indice: number): boolean {
  const item = negocio.menu?.[indice];
  return item ? estaAgotado(item, Date.now()) : false;
}

/** Un producto de la carta por id, con el índice que hoy ocupa. */
function indicePorId(negocio: Negocio, productoId: string): number {
  return indiceDe(productosDe(negocio.menu), productoId);
}

function idDe(negocio: Negocio, indice: number): string {
  return negocio.menu?.[indice]?.id ?? String(indice);
}

/** El catálogo, primero por categorías. La lista se enseña siempre, aunque solo
 * haya una: es el paso desde el que se entra a sus productos y al que se vuelve
 * con «← Categorías». */
async function enviarCategoriasCatalogo(
  negocio: Negocio,
  chatId: string,
  desde: number,
  mensajeId?: number,
): Promise<void> {
  const productos = productosDe(negocio.menu);
  if (productos.length === 0) {
    const texto = `${ICONO.carta} Tu carta todavía no tiene productos. Mándame /nuevo para añadirlos y luego /catalogo para editarlos.`;
    const filas: Boton[][] = [
      [{ text: "Añadir productos", callback_data: "cmd:nuevo" }],
      [BTN_MENU],
    ];
    if (mensajeId) await editarTexto(chatId, mensajeId, texto, filas);
    else await enviarBotones(chatId, texto, filas);
    return;
  }

  const categorias = A.categoriasDe(negocio.menu ?? []);
  const pagina = categorias.slice(desde, desde + A.TAMANO_PAGINA);
  const filas: Boton[][] = pagina.map((categoria, i) => [
    {
      text: `${ICONO.categoria} ${A.recortarEtiqueta(categoria.nombre, 50)} (${categoria.indices.length})`,
      callback_data: `g:${desde + i}`,
    },
  ]);

  const nav: Boton[] = [];
  if (desde > 0) {
    nav.push({
      text: "Anterior",
      callback_data: `l:${Math.max(0, desde - A.TAMANO_PAGINA)}`,
    });
  }
  if (desde + A.TAMANO_PAGINA < categorias.length) {
    nav.push({
      text: "Siguiente",
      callback_data: `l:${desde + A.TAMANO_PAGINA}`,
    });
  }
  if (nav.length > 0) filas.push(nav);
  filas.push([BTN_MENU]);

  const texto = `${ICONO.catalogo} Tu catálogo (${desde + 1}–${desde + pagina.length} de ${categorias.length}). Elige una categoría:`;
  if (mensajeId) await editarTexto(chatId, mensajeId, texto, filas);
  else await enviarBotones(chatId, texto, filas);
}

/** Los productos de una categoría, cada uno con su estado delante. */
async function enviarProductosCategoria(
  negocio: Negocio,
  chatId: string,
  categoriaIndice: number,
  desde: number,
  mensajeId?: number,
): Promise<void> {
  const productos = productosDe(negocio.menu);
  const categorias = A.categoriasDe(negocio.menu ?? []);
  const categoria = categorias[categoriaIndice];

  /* La lista cambió entre que se pintó y el toque: se vuelve a empezar. */
  if (!categoria) {
    await enviarCategoriasCatalogo(negocio, chatId, 0, mensajeId);
    return;
  }

  const dentro = categoria.indices
    .map((i) => productos[i])
    .filter((p): p is Producto => p !== undefined);
  const pagina = dentro.slice(desde, desde + A.TAMANO_PAGINA);
  const filas: Boton[][] = pagina.map((p) => [
    {
      text: `${productoAgotado(negocio, p.indice) ? ICONO.agotado : ICONO.disponible} ${A.recortarEtiqueta(p.name, 52)}`,
      callback_data: `i:${p.id}`,
    },
  ]);

  const nav: Boton[] = [];
  if (desde > 0) {
    nav.push({
      text: "Anterior",
      callback_data: `g:${categoriaIndice}:${Math.max(0, desde - A.TAMANO_PAGINA)}`,
    });
  }
  if (desde + A.TAMANO_PAGINA < dentro.length) {
    nav.push({
      text: "Siguiente",
      callback_data: `g:${categoriaIndice}:${desde + A.TAMANO_PAGINA}`,
    });
  }
  if (nav.length > 0) filas.push(nav);

  filas.push([{ text: "Volver a las categorías", callback_data: "l" }]);

  const rango = `${desde + 1}–${desde + pagina.length} de ${dentro.length}`;
  const texto = `${ICONO.catalogo} «${A.recortarEtiqueta(categoria.nombre, 30)}» (${rango}). Toca uno para editarlo:`;
  if (mensajeId) await editarTexto(chatId, mensajeId, texto, filas);
  else await enviarBotones(chatId, texto, filas);
}

/** A dónde vuelve la ficha: a su categoría, en la página donde está el
 * producto. El botón nombra el destino, porque «Volver» a secas no dice a
 * dónde. */
function botonVolver(negocio: Negocio, indice: number): Boton {
  const categorias = A.categoriasDe(negocio.menu ?? []);
  const clave = A.sinAcento((negocio.menu?.[indice]?.category ?? "").trim());
  const categoria = categorias.find((c) => c.clave === clave);
  if (categoria) {
    const pos = categoria.indices.indexOf(indice);
    const desde =
      pos === -1 ? 0 : Math.floor(pos / A.TAMANO_PAGINA) * A.TAMANO_PAGINA;
    return {
      text: `Volver a ${A.recortarEtiqueta(categoria.nombre, 40)}`,
      callback_data: `g:${categorias.indexOf(categoria)}:${desde}`,
    };
  }
  return { text: "Volver a la carta", callback_data: "l" };
}

/** Los botones de la ficha. Sin permiso de catálogo solo queda «Volver»: es más
 * honesto que enseñar botones que van a contestar que no. */
function botonesFicha(negocio: Negocio, indice: number): Boton[][] {
  const id = idDe(negocio, indice);
  const filas: Boton[][] = [];

  if (permite(negocio, "catalogo")) {
    const campo = (codigo: string, label: string): Boton => ({
      text: label,
      callback_data: `f:${id}:${codigo}`,
    });
    filas.push([campo("n", "Nombre"), campo("d", "Descripción")]);
    filas.push([campo("p", "Precio"), campo("m", "Moneda")]);
    filas.push([campo("c", "Categoría"), campo("e", "Etiqueta")]);
    filas.push([
      {
        text: productoAgotado(negocio, indice)
          ? "Marcar disponible"
          : "Marcar agotado",
        callback_data: `t:${id}`,
      },
    ]);
    /* Solo si la carta ya tiene agregos y este producto no es uno: sin ellos el
       botón no llevaría a nada. */
    const item = negocio.menu?.[indice];
    if (
      item &&
      !esAgrego(item) &&
      agregosDisponibles(negocio.menu ?? []).length > 0
    ) {
      filas.push([
        {
          text: item.admiteAgregos ? "Quitar agregos" : "Permitir agregos",
          callback_data: `w:${id}`,
        },
      ]);
    }
    filas.push([{ text: "Quitar producto", callback_data: `x:${id}` }]);
  }

  filas.push([botonVolver(negocio, indice)]);
  return filas;
}

/** La ficha de un producto. `mensajeId` la escribe encima del mensaje anterior
 * —la lista, o la propia ficha— en vez de mandar otro mensaje. */
async function enviarFichaProducto(
  negocio: Negocio,
  chatId: string,
  productoId: string,
  mensajeId?: number,
  logId?: string | null,
): Promise<void> {
  const indice = indicePorId(negocio, productoId);
  const item = indice === -1 ? undefined : negocio.menu?.[indice];

  if (!item || indice === -1) {
    const texto =
      "Ese producto ya no está en tu carta. Abre /catalogo y elige otro.";
    const filas: Boton[][] = [
      [{ text: "Volver a la carta", callback_data: "l" }],
    ];
    if (mensajeId) await editarTexto(chatId, mensajeId, texto, filas);
    else await enviarBotones(chatId, texto, filas);
    return;
  }

  const sinPermiso = permite(negocio, "catalogo")
    ? ""
    : "\n\nNo tienes permiso para cambiar el catálogo.";
  const texto = `${A.textoFichaProducto(item, productoAgotado(negocio, indice))}${sinPermiso}`;
  const filas = botonesFicha(negocio, indice);
  if (logId) filas.push([{ text: "Deshacer", callback_data: `u:${logId}` }]);

  if (mensajeId) await editarTexto(chatId, mensajeId, texto, filas);
  else await enviarBotones(chatId, texto, filas);
}

/** Deja anotado qué campo se está esperando y pide el valor. */
async function pedirValorCampo(
  negocio: Negocio,
  chatId: string,
  productoId: string,
  codigo: string,
): Promise<void> {
  if (!permite(negocio, "catalogo")) {
    await enviarBotones(
      chatId,
      `${ICONO.aviso} El dueño no te dio permiso para cambiar el catálogo.`,
      soloMenu(),
    );
    return;
  }

  /* Editar un campo cancela un alta a medias: el mensaje siguiente es el valor
     del campo, no el nombre de un producto nuevo. */
  await limpiarAltaPendiente(chatId);

  const campo = A.campoDeCodigo(codigo);
  const indice = indicePorId(negocio, productoId);
  const item = indice === -1 ? undefined : negocio.menu?.[indice];
  if (!campo || !item) {
    await enviarBotones(
      chatId,
      "Ese producto ya no está en tu carta. Abre /catalogo y elige otro.",
      soloMenu(),
    );
    return;
  }

  const logId = await registrarLog({
    negocioId: negocio.negocioId,
    chatId,
    mensaje: null,
    accion: "campo_producto",
    antes: null,
    despues: { productoId, campo: campo.codigo },
    via: "comando",
    pendiente: true,
  });

  if (!logId) {
    await enviarBotones(
      chatId,
      "No pude dejar el cambio preparado. Prueba otra vez.",
      soloMenu(),
    );
    return;
  }

  /* Volver y cancelar, además del menú: quien abrió el campo por error no tiene
     que escribir nada para salir. */
  await enviarBotones(
    chatId,
    A.preguntaCampo(campo, item.name, A.valorDeCampo(item, campo.clave)),
    [
      [{ text: "Volver al producto", callback_data: `i:${productoId}` }],
      [{ text: "Cancelar", callback_data: `z:${logId}` }, BTN_MENU],
    ],
  );
}

/** La fila que espera el valor de un campo, si la hay y no ha caducado. */
async function campoPendiente(negocio: Negocio, chatId: string) {
  const [fila] = await db
    .select()
    .from(asistenteLog)
    .where(
      and(
        eq(asistenteLog.chatId, chatId),
        eq(asistenteLog.negocioId, negocio.negocioId),
        eq(asistenteLog.accion, "campo_producto"),
        eq(asistenteLog.pendiente, true),
      ),
    )
    .orderBy(desc(asistenteLog.ts))
    .limit(1);

  if (!fila) return null;
  if (Date.now() - fila.ts.getTime() > CAMPO_PENDIENTE_TTL_MS) {
    await db.delete(asistenteLog).where(eq(asistenteLog.id, fila.id));
    return null;
  }
  return fila;
}

/** Cualquier comando cancela la espera: si el dueño toca otro sitio, el mensaje
 * siguiente no es un valor de campo. */
async function limpiarCampoPendiente(chatId: string): Promise<void> {
  await db
    .delete(asistenteLog)
    .where(
      and(
        eq(asistenteLog.chatId, chatId),
        eq(asistenteLog.accion, "campo_producto"),
        eq(asistenteLog.pendiente, true),
      ),
    );
  await limpiarAltaPendiente(chatId);
}

/* ── el alta guiada: nombre → precio → categoría ──────────────────────────
   Añadir un producto sin escribir la plantilla: el bot pide un dato cada vez y
   los que se pueden elegir —la categoría— se tocan. El borrador vive en
   `asistente_log` como las demás esperas, así que aguanta un arranque en frío.
   Al final la fila se reescribe como `agregar_productos`, y el Deshacer de
   siempre la lee sin saber que nació de botones. */

type PasoAlta = "nombre" | "precio" | "categoria" | "agregos";

interface BorradorAlta {
  paso: PasoAlta;
  nombre?: string;
  precio?: string;
  /** La categoría ya elegida, mientras se pregunta por los agregos. */
  categoria?: string;
}

/** Borra el alta a medias del chat. Se usa al empezar otra y cuando cualquier
 * comando demuestra que el dueño se fue a otro sitio. */
function limpiarAltaPendiente(chatId: string): Promise<unknown> {
  return db
    .delete(asistenteLog)
    .where(
      and(
        eq(asistenteLog.chatId, chatId),
        eq(asistenteLog.accion, "alta_producto"),
        eq(asistenteLog.pendiente, true),
      ),
    );
}

/** La fila del alta a medias, si la hay y no ha caducado. */
async function altaPendiente(negocio: Negocio, chatId: string) {
  const [fila] = await db
    .select()
    .from(asistenteLog)
    .where(
      and(
        eq(asistenteLog.chatId, chatId),
        eq(asistenteLog.negocioId, negocio.negocioId),
        eq(asistenteLog.accion, "alta_producto"),
        eq(asistenteLog.pendiente, true),
      ),
    )
    .orderBy(desc(asistenteLog.ts))
    .limit(1);

  if (!fila) return null;
  if (Date.now() - fila.ts.getTime() > CAMPO_PENDIENTE_TTL_MS) {
    await db.delete(asistenteLog).where(eq(asistenteLog.id, fila.id));
    return null;
  }
  return fila;
}

/** La fila de un alta por su id, comprobando que es de este negocio. */
async function filaAlta(logId: string, negocio: Negocio) {
  const [fila] = await db
    .select()
    .from(asistenteLog)
    .where(
      and(
        eq(asistenteLog.id, logId),
        eq(asistenteLog.negocioId, negocio.negocioId),
        eq(asistenteLog.accion, "alta_producto"),
        eq(asistenteLog.pendiente, true),
      ),
    )
    .limit(1);
  return fila ?? null;
}

/** Guarda el borrador y pide el siguiente dato. */
async function pedirPasoAlta(
  negocio: Negocio,
  chatId: string,
  logId: string,
  borrador: BorradorAlta,
): Promise<void> {
  await db
    .update(asistenteLog)
    .set({ despues: borrador as never })
    .where(eq(asistenteLog.id, logId));

  const cancelar: Boton[][] = [
    [{ text: "Cancelar", callback_data: `z:${logId}` }],
    [BTN_MENU],
  ];

  if (borrador.paso === "precio") {
    await enviarBotones(
      chatId,
      `¿Cuánto cuesta «${borrador.nombre}»? Escríbelo como quieres que salga —«200 CUP»— o toca «Sin precio».`,
      [
        [{ text: "Sin precio", callback_data: `a:omitir:${logId}` }],
        ...cancelar,
      ],
    );
    return;
  }

  if (borrador.paso === "agregos") {
    await enviarBotones(
      chatId,
      `¿«${borrador.nombre}» puede llevar agregos? Si sí, el cliente elige entre tus agregos al pedirlo.`,
      [
        [
          { text: "Sí, lleva agregos", callback_data: `a:ag:${logId}:1` },
          { text: "No", callback_data: `a:ag:${logId}:0` },
        ],
        ...cancelar,
      ],
    );
    return;
  }

  /* La categoría se toca, no se escribe: son las que ya tiene la carta. Tocar
     una nueva es escribir su nombre, y también vale. */
  const categorias = A.categoriasDe(negocio.menu ?? []).filter(
    (c) => c.clave !== "",
  );
  const filas: Boton[][] = categorias.map((categoria, i) => [
    {
      text: A.recortarEtiqueta(categoria.nombre, 50),
      callback_data: `a:cat:${logId}:${i}`,
    },
  ]);
  filas.push([{ text: "Sin categoría", callback_data: `a:cat:${logId}:-1` }]);
  filas.push(...cancelar);

  await enviarBotones(
    chatId,
    `¿En qué categoría va «${borrador.nombre}»? Toca una, o escribe el nombre de una nueva.`,
    filas,
  );
}

/**
 * Tras la categoría: si la carta ya tiene agregos y el producto no es uno,
 * pregunta si puede llevarlos; si no, cierra el alta. Sin agregos en la carta
 * la pregunta no llevaría a nada y sería un toque de más en cada alta.
 */
async function trasCategoria(
  negocio: Negocio,
  chatId: string,
  logId: string,
  borrador: BorradorAlta,
  categoria: string,
): Promise<void> {
  const hayAgregos = agregosDisponibles(negocio.menu ?? []).length > 0;
  if (hayAgregos && !esAgrego({ category: categoria })) {
    await pedirPasoAlta(negocio, chatId, logId, {
      paso: "agregos",
      nombre: borrador.nombre,
      precio: borrador.precio,
      categoria,
    });
    return;
  }
  await cerrarAlta(negocio, chatId, logId, borrador, categoria, false);
}

/** Crea el producto con lo recogido y cierra el alta. */
async function cerrarAlta(
  negocio: Negocio,
  chatId: string,
  logId: string,
  borrador: BorradorAlta,
  categoria: string,
  admiteAgregos: boolean,
): Promise<void> {
  const res = await ejecutarAgregarProductos(negocio, [
    {
      nombre: borrador.nombre ?? "",
      descripcion: "",
      precio: borrador.precio ?? "",
      moneda: "",
      categoria,
      etiqueta: "",
      admiteAgregos,
    },
  ]);

  if (!res.ok) {
    await db.delete(asistenteLog).where(eq(asistenteLog.id, logId));
    await enviarBotones(chatId, res.texto, [
      [{ text: "Empezar de nuevo", callback_data: "a" }],
      [BTN_MENU],
    ]);
    return;
  }

  /* La fila pasa de «alta a medias» a «alta hecha», con el antes y el después de
     verdad: es lo que lee el Deshacer. */
  await db
    .update(asistenteLog)
    .set({
      accion: "agregar_productos",
      antes: res.antes as never,
      despues: res.despues as never,
      pendiente: false,
    })
    .where(eq(asistenteLog.id, logId));

  await enviarBotones(chatId, res.texto, [
    [{ text: "Añadir otro", callback_data: "a" }],
    [{ text: "Ver mi catálogo", callback_data: "cmd:catalogo" }],
    [{ text: "Deshacer", callback_data: `u:${logId}` }],
    [BTN_MENU],
  ]);
}

/** La puerta de añadir productos: guiada con botones o pegando una lista, a
 * elección. Antes solo existía la plantilla, y quien quería añadir uno tenía que
 * escribirla entera. */
async function enviarMenuAlta(
  chatId: string,
  mensajeId?: number,
): Promise<void> {
  await pintarPantalla(
    chatId,
    `${ICONO.nuevo} ¿Cómo quieres añadir productos?`,
    [
      [{ text: "Uno a paso, con botones", callback_data: "a" }],
      [{ text: "Varios de una vez, pegando una lista", callback_data: "a:p" }],
      [BTN_MENU],
    ],
    mensajeId,
  );
}

/** Arranca el alta guiada: borra lo que hubiera a medias y pide el nombre. */
async function iniciarAlta(negocio: Negocio, chatId: string): Promise<void> {
  if (!permite(negocio, "catalogo")) {
    await enviarBotones(
      chatId,
      `${ICONO.aviso} El dueño no te dio permiso para cambiar el catálogo.`,
      soloMenu(),
    );
    return;
  }

  await limpiarCampoPendiente(chatId);

  const logId = await registrarLog({
    negocioId: negocio.negocioId,
    chatId,
    mensaje: null,
    accion: "alta_producto",
    antes: null,
    despues: { paso: "nombre" },
    via: "comando",
    pendiente: true,
  });

  if (!logId) {
    await enviarBotones(
      chatId,
      "No pude dejar el alta preparada. Prueba otra vez.",
      soloMenu(),
    );
    return;
  }

  await enviarBotones(chatId, "Escribe el nombre del producto nuevo:", [
    [{ text: "Cancelar", callback_data: `z:${logId}` }],
    [BTN_MENU],
  ]);
}

/**
 * ¿El mensaje es un dato del alta guiada?
 *
 * Devuelve `true` cuando lo consumió —avanzó de paso o creó el producto— y
 * `false` cuando no había alta esperando y el mensaje sigue su camino normal.
 */
async function manejarAltaPendiente(
  negocio: Negocio,
  update: A.ParsedTelegram,
): Promise<boolean> {
  const fila = await altaPendiente(negocio, update.chat_id);
  if (!fila) return false;

  const borrador = (fila.despues ?? { paso: "nombre" }) as BorradorAlta;

  if (borrador.paso === "nombre") {
    const nombre = A.limpiarCampo("name", update.texto);
    if (!nombre) {
      await enviarBotones(
        update.chat_id,
        "El nombre no puede quedar vacío. Escribe otro, o toca «Cancelar».",
        [[{ text: "Cancelar", callback_data: `z:${fila.id}` }], [BTN_MENU]],
      );
      return true;
    }
    await pedirPasoAlta(negocio, update.chat_id, fila.id, {
      paso: "precio",
      nombre,
    });
    return true;
  }

  if (borrador.paso === "precio") {
    await pedirPasoAlta(negocio, update.chat_id, fila.id, {
      paso: "categoria",
      nombre: borrador.nombre,
      precio: A.limpiarCampo("price", update.texto),
    });
    return true;
  }

  if (borrador.paso === "agregos") {
    /* Se espera un toque, no texto: se repite la pregunta. */
    await pedirPasoAlta(negocio, update.chat_id, fila.id, borrador);
    return true;
  }

  await trasCategoria(
    negocio,
    update.chat_id,
    fila.id,
    borrador,
    A.limpiarCampo("category", update.texto),
  );
  return true;
}

/**
 * ¿El mensaje es el valor de un campo que se estaba esperando?
 *
 * Devuelve `true` cuando lo consumió —aplicado o rechazado con una frase—, y
 * `false` cuando no había nada esperando y el mensaje sigue su camino normal.
 *
 * La fila nace `campo_producto` y se reescribe como `editar_producto` al
 * aplicarse: así el Deshacer la trata como cualquier otra edición, con su estado
 * anterior y su producto.
 */
async function manejarCampoPendiente(
  negocio: Negocio,
  update: A.ParsedTelegram,
): Promise<boolean> {
  const fila = await campoPendiente(negocio, update.chat_id);
  if (!fila) return false;

  const guardado = (fila.despues ?? {}) as {
    productoId?: string;
    campo?: string;
  };
  const campo = A.campoDeCodigo(guardado.campo ?? "");
  const productoId = guardado.productoId ?? "";
  const indice = indicePorId(negocio, productoId);

  if (!campo || indice === -1) {
    await db.delete(asistenteLog).where(eq(asistenteLog.id, fila.id));
    await enviarBotones(
      update.chat_id,
      "Ese producto ya no está en tu carta. Abre /catalogo y elige otro.",
      soloMenu(),
    );
    return true;
  }

  const valor = A.limpiarCampo(campo.clave, update.texto);
  if (campo.clave === "name" && !valor) {
    await enviarBotones(
      update.chat_id,
      "El nombre no puede quedar vacío. Escribe otro, o toca «Cancelar» en el mensaje anterior.",
      soloMenu(),
    );
    return true;
  }

  const cambios: Parameters<typeof ejecutarEditarProducto>[2] = {};
  cambios[campo.clave] = valor;

  const res = await ejecutarEditarProducto(negocio, indice, cambios);
  if (!res || !res.ok) {
    await db.delete(asistenteLog).where(eq(asistenteLog.id, fila.id));
    await enviarBotones(
      update.chat_id,
      res?.texto ?? "Ese producto ya no está en tu carta.",
      soloMenu(),
    );
    return true;
  }

  await db
    .update(asistenteLog)
    .set({
      accion: "editar_producto",
      mensaje: update.texto,
      antes: res.antes as never,
      despues: res.despues as never,
      pendiente: false,
    })
    .where(eq(asistenteLog.id, fila.id));

  const recargado = (await cargarNegocio(update.chat_id)) ?? negocio;
  const indiceNuevo = indicePorId(recargado, productoId);
  const item = indiceNuevo === -1 ? undefined : recargado.menu?.[indiceNuevo];
  const ficha = item
    ? `\n\n${A.textoFichaProducto(item, estaAgotado(item, Date.now()))}`
    : "";

  const filas: Boton[][] = [];
  if (item)
    filas.push([{ text: "Ver opciones", callback_data: `i:${productoId}` }]);
  filas.push([{ text: "Deshacer", callback_data: `u:${fila.id}` }]);

  await enviarBotones(update.chat_id, `${res.texto}${ficha}`, filas);
  return true;
}

/* ── tasa del día ───────────────────────────────────────────────────────── */

/**
 * `/tasa 350` → actualiza la tasa y la activa si estaba apagada.
 * `/tasa`     → dice la tasa actual y cuándo se actualizó.
 */
async function manejarTasa(
  negocioId: string,
  chatId: string,
  resto: string,
  mensajeId?: number,
): Promise<void> {
  const valor = parseFloat(resto.replace(",", "."));

  if (!resto || !Number.isFinite(valor) || valor <= 0) {
    /* Sin número: informa la tasa actual. */
    const config = await configTasaDe(negocioId);
    if (!config) {
      await pintarPantalla(
        chatId,
        "No tienes los precios mixtos activos. Escribe /tasa 350 para activarlos (con el número que quieras).",
        soloMenu(),
        mensajeId,
      );
      return;
    }
    const actualizada = config.tasaActualizadaEn
      ? ` Actualizada el ${fechaHoraCuba(config.tasaActualizadaEn)}.`
      : "";
    await pintarPantalla(
      chatId,
      `Tu tasa está en ${new Intl.NumberFormat("en-US").format(config.tasaUsdCup)} CUP por USD.${actualizada}`,
      soloMenu(),
      mensajeId,
    );
    return;
  }

  const resultado = await actualizarTasa(
    negocioId,
    { tasa: valor, activa: true },
    "telegram",
  );

  if (!resultado.success) {
    await pintarPantalla(
      chatId,
      `No pude guardar la tasa. ${resultado.error}`,
      soloMenu(),
      mensajeId,
    );
    return;
  }

  await pintarPantalla(
    chatId,
    `Listo, tu tasa ahora es ${new Intl.NumberFormat("en-US").format(valor)} CUP por USD. Tu carta ya está actualizada.`,
    soloMenu(),
    mensajeId,
  );
}

/* ── cocina ─────────────────────────────────────────────────────────────── */

/**
 * `/cocina`      → estado actual + botones Abrir/Cerrar
 * `/cocina 1h`   → pausa de 1 hora
 * `/cocina 2h`   → pausa de 2 horas
 * `/cocina abrir` → quitar la pausa (abre la cocina)
 */
async function manejarCocina(
  negocio: Negocio,
  chatId: string,
  resto: string,
  mensajeId?: number,
): Promise<void> {
  const ahora = Date.now();
  const arg = resto.toLowerCase().trim();

  if (arg === "abrir" || arg === "open") {
    await actualizarPausa(negocio.negocioId, undefined);
    await pintarPantalla(
      chatId,
      `${ICONO.abrir} Listo: tu cocina está abierta.`,
      [
        [{ text: `${ICONO.cocina} Ver estado`, callback_data: "cmd:cocina" }],
        [BTN_MENU],
      ],
      mensajeId,
    );
    return;
  }

  /* Solo se aplican los argumentos que el bot entiende. Antes bastaba con que
     `arg` no estuviera vacío —`hasta` nunca era `undefined`— y un `/cocina 3h`,
     un `/cocina 30m` o una errata cerraban la cocina **sin fecha**, que es
     dejarla cerrada hasta que alguien se acuerde. */
  let hasta: number | null | undefined;
  if (arg === "1h" || arg === "1 hora") {
    hasta = ahora + 60 * 60_000;
  } else if (arg === "2h" || arg === "2 horas") {
    hasta = ahora + 2 * 60 * 60_000;
  } else if (arg === "cerrar" || arg === "close") {
    hasta = null; /* indefinido */
  } else {
    hasta = undefined;
  }

  if (hasta !== undefined) {
    await actualizarPausa(negocio.negocioId, { desde: ahora, hasta });
    const msg =
      hasta !== null
        ? `${ICONO.cerrar} Listo: cocina cerrada hasta las ${horaCuba(new Date(hasta))}.`
        : `${ICONO.cerrar} Listo: cocina cerrada hasta que la abras de nuevo.`;
    await pintarPantalla(
      chatId,
      msg,
      [
        [{ text: `${ICONO.abrir} Abrir ahora`, callback_data: "cocina:abrir" }],
        [BTN_MENU],
      ],
      mensajeId,
    );
    return;
  }

  /* Sin argumento, o con uno que no se entiende: mostrar estado + opciones.
     Con argumento se dice por qué no se hizo nada; sin él, el estado a secas. */
  const estado = await estadoCocinaDeNegocio(negocio.negocioId, ahora);
  const textoEstado = estado
    ? `${ICONO.cocina} Cocina: ${estado.texto}`
    : `${ICONO.cocina} No tienes horario de cocina configurado.`;
  const texto = arg
    ? `${ICONO.noEntendi} No entendí cuánto tiempo.\nElige una opción:\n${textoEstado}`
    : textoEstado;

  const botones: Boton[][] = [
    [
      { text: `${ICONO.abrir} Abrir cocina`, callback_data: "cocina:abrir" },
      { text: `${ICONO.cerrar} Cerrar 1 hora`, callback_data: "cocina:1h" },
    ],
    [
      { text: `${ICONO.cerrar} Cerrar 2 horas`, callback_data: "cocina:2h" },
      {
        text: `${ICONO.cerrar} Sin hora de vuelta`,
        callback_data: "cocina:cerrar",
      },
    ],
    [BTN_MENU],
  ];

  await pintarPantalla(chatId, texto, botones, mensajeId);
}

async function manejarProgramados(
  negocioId: string,
  chatId: string,
  mensajeId?: number,
): Promise<void> {
  const ahora = new Date();
  const inicioDia = new Date(ahora);
  inicioDia.setUTCHours(0, 0, 0, 0);
  const finDia = new Date(inicioDia);
  finDia.setUTCDate(finDia.getUTCDate() + 1);

  const filas = await db
    .select({
      codigo: pedidos.codigo,
      programadoPara: pedidos.programadoPara,
      estado: pedidos.estado,
      lineas: pedidos.lineas,
    })
    .from(pedidos)
    .where(
      and(
        eq(pedidos.placeId, negocioId),
        isNotNull(pedidos.programadoPara),
        gte(pedidos.programadoPara, ahora),
      ),
    )
    .orderBy(pedidos.programadoPara)
    .limit(20);

  if (filas.length === 0) {
    await pintarPantalla(
      chatId,
      `${ICONO.programados} No hay pedidos programados para hoy.`,
      soloMenu(),
      mensajeId,
    );
    return;
  }

  const lineas = filas.map((f) => {
    const hora = f.programadoPara ? horaCuba(new Date(f.programadoPara)) : "?";
    const productos = (
      f.lineas as Array<{
        name: string;
        qty: number;
        agregos?: { name: string }[];
      }>
    )
      .map((l) => `${nombreConAgregos(l)} ×${l.qty}`)
      .join(", ");
    const estadoTag = f.estado === "nuevo" ? "" : ` · ${f.estado}`;
    return `• ${hora} · #${f.codigo ?? "?"} · ${productos}${estadoTag}`;
  });

  /* Cuatro pedidos y la cuenta en el título: son cinco líneas antes del botón,
     que es el tope de una pantalla. La lista entera no cabe aquí y el panel la
     tiene completa. */
  const visibles = lineas.slice(0, 4);
  const titulo =
    lineas.length > visibles.length
      ? `${ICONO.programados} Programados (${visibles.length} de ${lineas.length}):`
      : `${ICONO.programados} Pedidos programados:`;

  await pintarPantalla(
    chatId,
    `${titulo}\n${visibles.join("\n")}`,
    soloMenu(),
    mensajeId,
  );
}

/* ── capa 2: texto libre sin modelo ─────────────────────────────────────── */

async function manejarTextoLibre(
  negocio: Negocio,
  update: A.ParsedTelegram,
): Promise<void> {
  const chatId = update.chat_id;

  /* El tope por chat va aquí y no en el webhook: lo que se limita es el trabajo
     —una carta, un modelo—, no que Telegram reenvíe un update. */
  const cupo = rateLimitKey(
    `tg:${chatId}`,
    A.RATE_CHAT_MAX,
    A.RATE_CHAT_VENTANA_MS,
  );
  if (!cupo.ok) {
    await enviarBotones(
      chatId,
      `Ve más despacio, que me aturullo. Prueba en ${cupo.retryAfterSeconds ?? 60} segundos.`,
      soloMenu(),
    );
    return;
  }

  /* El saludo va antes que todo: es lo más barato que hay y lo primero que
     escribe casi todo el mundo. Sin esto, un «hola» acabaría en el modelo
     —una llamada pagada por un mensaje que no pide nada— y la respuesta de la
     IA a un saludo es cualquiera menos la que el dueño espera. */
  if (A.esSaludo(update.texto)) {
    await enviarBotones(chatId, saludoDe(negocio.nombre), MENU);
    return;
  }

  /* La lista de la plantilla se lee aquí, sin modelo: es gratis y no adivina.
     Va antes que cualquier intención para que un mensaje con varios productos
     no acabe en la IA —ni en su cuota—. */
  const nuevos = A.parsearProductos(update.texto);
  if (nuevos) {
    const res = await ejecutarAgregarProductos(negocio, nuevos);
    await aplicarResultadoDirecto(negocio, chatId, update.texto, res, "regex");
    return;
  }
  if (update.texto.includes("|")) {
    /* Traía barras pero no se pudo leer: casi seguro que copió la plantilla
       entera o se saltó una línea. Mejor repetir el formato que pagar al
       modelo por adivinar. */
    await enviarBotones(
      chatId,
      "No pude leer esa lista. Cada producto tiene que ir en una línea, con los datos separados por «|».\n\n" +
        A.plantillaProductos(),
      soloMenu(),
    );
    return;
  }

  const intencion = A.intencionDeTexto(update.texto);
  if (intencion) {
    if (intencion.tipo === "nuevo_producto") {
      await enviarMenuAlta(chatId);
      return;
    }

    /* «el dólar está a 350», «tasa 350»: mismo camino que /tasa 350. */
    if (intencion.tipo === "tasa") {
      if (!negocio.esDueno) {
        await enviarTexto(
          chatId,
          "Solo el dueño puede cambiar la tasa del día.",
        );
        return;
      }
      await manejarTasa(negocio.negocioId, chatId, String(intencion.valor));
      return;
    }

    /* «se acabó» a secas: el dueño sabe qué se acabó y no lo escribió. La
       respuesta útil es la lista con botones, y esa ya existe. */
    if (intencion.tipo === "disponibilidad" && !intencion.producto) {
      await enviarPaginaProductos(negocio, chatId, intencion.estado, 0);
      return;
    }

    const productos = productosDe(negocio.menu);

    /* El borrado se resuelve por nombre contra la carta real. Si no hay un
       candidato claro —o dudoso— sigue al modelo, que también sabe borrar. */
    if (intencion.tipo === "eliminar_producto") {
      const busqueda = A.buscarProducto(intencion.producto, productos);
      if (busqueda.nivel === "claro" && busqueda.mejor) {
        await pedirConfirmacionEliminar({
          negocio,
          chatId,
          mensaje: update.texto,
          producto: busqueda.mejor.name,
          via: "regex",
        });
        return;
      }
      if (busqueda.nivel === "ambiguo") {
        await preguntarCual({
          negocio,
          chatId,
          mensaje: update.texto,
          frase: intencion.producto,
          accion: "eliminar_producto",
          propuesta: { producto: intencion.producto },
          candidatos: busqueda.lista,
          via: "regex",
        });
        return;
      }
    } else {
      const busqueda = A.buscarProducto(intencion.producto, productos);

      if (busqueda.nivel === "claro" && busqueda.mejor) {
        if (intencion.tipo === "precio") {
          const indiceProducto = indiceDe(productos, busqueda.mejor.id);
          const item =
            indiceProducto === -1 ? undefined : negocio.menu?.[indiceProducto];

          /* Solo se pregunta lo que asusta: otra moneda o más de la mitad. Una
             frase clara se aplica y se ofrece Deshacer. Si el producto ya no
             está, se pregunta igual: la confirmación lo dirá al pulsar. */
          if (
            !item ||
            A.cambioDePrecioRaro(
              { precio: item.price, moneda: item.currency ?? "" },
              intencion.precio,
            )
          ) {
            await pedirConfirmacionPrecio({
              negocio,
              chatId,
              mensaje: update.texto,
              producto: busqueda.mejor.name,
              precio: intencion.precio,
              anterior: item?.price ?? "",
              via: "regex",
            });
            return;
          }

          const res = await ejecutarAccionModelo(negocio, "set_precio", {
            producto: intencion.producto,
            precio: intencion.precio,
          });
          if (!res) {
            await enviarBotones(
              chatId,
              textoNoEntendi(negocio),
              botonesNoEntendi(negocio),
            );
            return;
          }
          await aplicarResultadoDirecto(
            negocio,
            chatId,
            update.texto,
            res,
            "regex",
          );
          return;
        }

        const indice = indiceDe(productos, busqueda.mejor.id);
        const res = await ejecutarDisponibilidad(
          negocio,
          indice,
          intencion.estado,
          null,
        );
        const logId = await registrarLog({
          negocioId: negocio.negocioId,
          chatId,
          mensaje: update.texto,
          accion: res.accion,
          antes: res.antes,
          despues: res.despues,
          via: "regex",
        });
        await responderConDeshacer(chatId, res, logId);
        return;
      }

      if (busqueda.nivel === "ambiguo") {
        await preguntarCual({
          negocio,
          chatId,
          mensaje: update.texto,
          frase: intencion.producto,
          accion:
            intencion.tipo === "precio" ? "set_precio" : "set_disponibilidad",
          propuesta:
            intencion.tipo === "precio"
              ? { producto: intencion.producto, precio: intencion.precio }
              : { producto: intencion.producto, estado: intencion.estado },
          candidatos: busqueda.lista,
          via: "regex",
        });
        return;
      }
      /* `ninguno`: no lo reconozco por texto. Sigue por el modelo. */
    }
  }

  await manejarConModelo(negocio, update);
}

/** Cierra una escritura que no pasó por el modelo: registra, contesta y, si
 * quedó aplicada, deja el botón de Deshacer. */
async function aplicarResultadoDirecto(
  negocio: Negocio,
  chatId: string,
  mensaje: string,
  res: Resultado,
  via: "regex",
): Promise<void> {
  const logId = await registrarLog({
    negocioId: negocio.negocioId,
    chatId,
    mensaje,
    accion: res.accion,
    antes: res.antes,
    despues: res.despues,
    via,
  });
  await responderConDeshacer(chatId, res, logId);
}

/** La respuesta de un cambio, con salida: Deshacer si quedó aplicado y el menú
 * siempre. Una pantalla sin botón obliga a subir a buscar el mensaje anterior. */
async function responderConDeshacer(
  chatId: string,
  res: Resultado,
  logId: string | null,
  mensajeId?: number,
): Promise<void> {
  const filas: Boton[][] = [];
  if (res.ok && logId) {
    filas.push([{ text: "Deshacer", callback_data: `u:${logId}` }]);
  }
  filas.push([BTN_MENU]);
  await pintarPantalla(chatId, res.texto, filas, mensajeId);
}

/* ── capa 3: el modelo ──────────────────────────────────────────────────── */

/**
 * El mensaje que no supieron leer ni los comandos ni el regex.
 *
 * Una sola llamada al modelo, y **sin segunda vuelta**: el modelo propone una
 * acción, se ejecuta aquí y la confirmación la escribe este archivo. Pedirle
 * después que redacte la respuesta costaría otra llamada para decir algo que ya
 * sabemos —que el pan quedó agotado—.
 *
 * La cadena de proveedores es la del `.env` —las claves `*_BOT` si están, la
 * general si no—: `chatJSON` trae el failover y el tope por proveedor, así que
 * aquí no hay que elegir modelo ni reintentar.
 */
async function manejarConModelo(
  negocio: Negocio,
  update: A.ParsedTelegram,
): Promise<void> {
  const chatId = update.chat_id;

  /* Entender una frase libre es la capa que paga modelo, y va aparte: sin ella
     el bot sigue trabajando con comandos y botones, que cuestan cero. */
  if (!(await puede(negocio.negocioId, "asistente_ia"))) {
    const pack = pedirPack(negocio.nombre, "Entender frases libres");
    await enviarBotones(chatId, pack.texto, pack.botones);
    return;
  }

  const cuota = await cuotaIaDisponible(negocio.negocioId);
  if (!cuota) {
    await enviarBotones(
      chatId,
      "Por hoy ya gastaste las respuestas libres de tu asistente, y se renuevan mañana. Los botones y los comandos siguen funcionando:",
      MENU,
    );
    return;
  }

  const productos = productosDe(negocio.menu);
  const usarCache = A.puedeUsarCache();
  const { system } = A.promptParaLLM(usarCache);

  /* La carta va en el mensaje de usuario, no en el sistema: cambia en cada
     llamada, y como datos —«estos son los productos que existen»—, no como
     instrucciones. */
  const catalogo =
    productos.length > 0
      ? productos.map((p, i) => `${i + 1}. ${p.name}`).join("\n")
      : "(sin productos en la carta)";

  let propuesta: unknown;
  let tokensIn = 0;
  let tokensOut = 0;

  /* Antes de la llamada más lenta del bot: si el modelo tarda, el chat al menos
     enseña «escribiendo…». Telegram lo pinta unos segundos y lo quita solo, así
     que no hay que apagarlo después. */
  await enviarEscribiendo(chatId);

  try {
    /* Sin historial: cada mensaje del dueño se entiende solo —«se acabó el pan»
       no necesita el anterior— y arrastrar cuatro turnos costaría tokens en
       todas las llamadas para ayudar en muy pocas. El tope de la spec es un
       máximo, no un mínimo. */
    const respuesta = await chatJSON<Record<string, unknown>>({
      system,
      user: `Productos del negocio:\n${catalogo}\n\nMensaje del dueño:\n"""\n${update.texto}\n"""`,
      maxTokens: A.IA_MAX_TOKENS,
      temperature: 0,
      providers: resolveBotProviders(),
    });
    propuesta = respuesta.data;
    tokensIn = respuesta.tokensIn;
    tokensOut = respuesta.tokensOut;
  } catch (error) {
    console.error(
      "[asistente] el modelo no contestó:",
      error instanceof Error ? error.message : error,
    );
    await enviarBotones(
      chatId,
      textoNoEntendi(negocio),
      botonesNoEntendi(negocio),
    );
    return;
  }

  const p = (propuesta ?? {}) as Record<string, unknown>;
  const accion = typeof p.accion === "string" ? p.accion : "";

  if (!A.esAccionValida(accion)) {
    await registrarLog({
      negocioId: negocio.negocioId,
      chatId,
      mensaje: update.texto,
      accion: "ninguna",
      antes: null,
      despues: null,
      via: "llm",
      tokensIn,
      tokensOut,
    });
    await enviarBotones(
      chatId,
      textoNoEntendi(negocio),
      botonesNoEntendi(negocio),
    );
    return;
  }

  /* Las dos que solo leen: se resuelven aparte, que no escriben nada y no hay
     confirmación que pedir. */
  if (accion === "consultar_stats" || accion === "ver_carta") {
    const texto =
      accion === "consultar_stats"
        ? await textoStats(negocio.negocioId)
        : A.textoCarta(negocio.menu ?? []);
    await registrarLog({
      negocioId: negocio.negocioId,
      chatId,
      mensaje: update.texto,
      accion,
      antes: null,
      despues: null,
      via: "llm",
      tokensIn,
      tokensOut,
    });
    await enviarBotones(
      chatId,
      texto,
      accion === "ver_carta" ? MENU : soloMenu(),
    );
    return;
  }

  /* Las acciones que van contra un producto se resuelven aquí una sola vez, y el
     nivel decide el camino.

     Cuando el nombre sonaba a varios, el camino acababa en «no encontré ese
     producto», que es justo lo contrario de lo que hay que hacer: el dueño dijo
     «el café» y en su carta hay tres que empiezan así —el problema es del bot,
     no suyo—. Ahora se pregunta, con botones. */
  if (
    accion === "set_disponibilidad" ||
    accion === "set_precio" ||
    accion === "editar_producto" ||
    accion === "eliminar_producto"
  ) {
    const nombre = typeof p.producto === "string" ? p.producto : "";
    const busqueda = A.buscarProducto(nombre, productos);

    if (busqueda.nivel === "ambiguo") {
      await preguntarCual({
        negocio,
        chatId,
        mensaje: update.texto,
        frase: nombre,
        accion,
        propuesta: p,
        candidatos: busqueda.lista,
        via: "llm",
        tokensIn,
        tokensOut,
      });
      return;
    }

    if (busqueda.nivel === "claro" && busqueda.mejor) {
      /* Borrar es destructivo: se pregunta siempre, como el precio. Lo que se
         guarda es el nombre que hay en la carta, así que al pulsar «Sí» se
         vuelve a resolver solo. */
      if (accion === "eliminar_producto") {
        await pedirConfirmacionEliminar({
          negocio,
          chatId,
          mensaje: update.texto,
          producto: busqueda.mejor.name,
          via: "llm",
          tokensIn,
          tokensOut,
        });
        return;
      }

      /* Igual que en el camino de texto: solo se pregunta lo que asusta. La
         confirmación va **antes** de escribir, y lo que se guarda es el nombre
         que hay en la carta, así que al pulsar «Sí» se vuelve a pasar por
         `ejecutarAccionModelo` —el único que resuelve el producto— y acierta. */
      if (accion === "set_precio") {
        const precio =
          typeof p.precio === "string" ? p.precio.trim().slice(0, 40) : "";
        const indice = indiceDe(productos, busqueda.mejor.id);
        const item = indice === -1 ? undefined : negocio.menu?.[indice];
        if (
          precio &&
          item &&
          A.cambioDePrecioRaro(
            { precio: item.price, moneda: item.currency ?? "" },
            precio,
          )
        ) {
          await pedirConfirmacionPrecio({
            negocio,
            chatId,
            mensaje: update.texto,
            producto: busqueda.mejor.name,
            precio,
            anterior: item.price ?? "",
            via: "llm",
            tokensIn,
            tokensOut,
          });
          return;
        }
        /* Precio pequeño sobre un producto que sigue ahí: se aplica abajo, con
           Deshacer. Sin precio, también: no hay nada que preguntar. */
      }
    }
    /* `ninguno`: tampoco se resuelve, y también cae al camino de siempre, que
       contesta que no encontró el producto. */
  }

  /* El negocio del vínculo, nunca el del texto. Y el producto, resuelto contra
     la carta real por parecido: el modelo devuelve un nombre, no un id. */
  const res = await ejecutarAccionModelo(negocio, accion, p);

  if (!res) {
    await enviarBotones(
      chatId,
      "No encontré ese producto en tu carta. Mírala y mándame el nombre tal como aparece ahí:",
      MENU,
    );
    return;
  }

  if (!res.ok) {
    await registrarLog({
      negocioId: negocio.negocioId,
      chatId,
      mensaje: update.texto,
      accion: res.accion,
      antes: res.antes,
      despues: res.despues,
      via: "llm",
      tokensIn,
      tokensOut,
    });
    await responderConDeshacer(chatId, res, null);
    return;
  }

  const logId = await registrarLog({
    negocioId: negocio.negocioId,
    chatId,
    mensaje: update.texto,
    accion: res.accion,
    antes: res.antes,
    despues: res.despues,
    via: "llm",
    tokensIn,
    tokensOut,
  });
  await responderConDeshacer(chatId, res, logId);
}

/** El índice del producto que propuso el modelo, resuelto por parecido contra la
 * carta real y exigiéndole candidato **claro**: si el modelo duda, se pregunta en
 * vez de acertar por suerte con el producto equivocado. `null` = no se resuelve. */
function resolverPropuesta(
  productos: Producto[],
  nombre: unknown,
): number | null {
  if (typeof nombre !== "string" || !nombre.trim()) return null;
  const b = A.buscarProducto(nombre, productos);
  if (b.nivel !== "claro" || !b.mejor) return null;
  const indice = indiceDe(productos, b.mejor.id);
  return indice === -1 ? null : indice;
}

/** Los botones de una confirmación.
 *
 * El texto dice qué hace cada uno: «Sí» y «No» a secas obligan a recordar la
 * pregunta, y en un chat con varios mensajes ya no se sabe a qué se dice que sí.
 * Con el menú debajo, porque una confirmación también es una pantalla.
 */
function botonesSiNo(logId: string, si: string, no: string): Boton[][] {
  return [
    [
      { text: si, callback_data: `y:${logId}` },
      { text: no, callback_data: `n:${logId}` },
    ],
    [BTN_MENU],
  ];
}

/** Un botón por candidato.
 *
 * Lo que viaja en el `callback_data` es **el índice y el id de la fila** —unos
 * diecisiete bytes— y no el nombre del producto, que no cabe ni de lejos en los
 * 64 de Telegram. El id es lo que devuelve el clic a la propuesta que esperaba:
 * sin él habría que adivinar qué se iba a cambiar. */
function botonesCandidatos(
  candidatos: Array<{ id: string; name: string }>,
  productos: Producto[],
  logId: string,
): Boton[][] {
  return candidatos
    .map((c) => ({ id: c.id, indice: indiceDe(productos, c.id), name: c.name }))
    .filter((c) => c.indice !== -1)
    .slice(0, 6)
    .map((c) => [
      {
        text: A.recortarEtiqueta(c.name),
        callback_data: `c:${logId}:${c.id}`,
      },
    ]);
}

/**
 * «¿A cuál te refieres?»: deja la propuesta esperando y enseña los candidatos.
 *
 * La fila guarda **lo que se va a aplicar**, no un puntero al mensaje. Al tocar
 * un candidato se re-ejecuta por el mismo camino que si el nombre hubiera estado
 * bien escrito, así que no hay una segunda ruta que aplique cambios.
 *
 * `via` se guarda para que el techo diario de IA cuente lo que de verdad costó:
 * una pregunta nacida del modelo gastó su llamada. */
async function preguntarCual(args: {
  negocio: Negocio;
  chatId: string;
  /** El mensaje del dueño, tal cual: va al registro. */
  mensaje: string;
  /** La frase del producto que no se supo resolver; es la que se repite. */
  frase: string;
  accion: string;
  propuesta: Record<string, unknown>;
  candidatos: Array<{ id: string; name: string }>;
  via: "regex" | "llm";
  tokensIn?: number;
  tokensOut?: number;
}): Promise<void> {
  const productos = productosDe(args.negocio.menu);
  const logId = await registrarLog({
    negocioId: args.negocio.negocioId,
    chatId: args.chatId,
    mensaje: args.mensaje,
    accion: args.accion,
    antes: null,
    despues: args.propuesta,
    via: args.via,
    tokensIn: args.tokensIn,
    tokensOut: args.tokensOut,
    pendiente: true,
  });

  if (!logId) {
    await enviarBotones(
      args.chatId,
      "No pude dejar el cambio preparado. Prueba otra vez.",
      soloMenu(),
    );
    return;
  }

  const filas = botonesCandidatos(args.candidatos, productos, logId);
  if (filas.length === 0) {
    /* Ningún candidato sigue en la carta: no hay nada que preguntar, así que la
       fila sobra y se va. */
    await db.delete(asistenteLog).where(eq(asistenteLog.id, logId));
    await enviarBotones(
      args.chatId,
      textoNoEntendi(args.negocio),
      botonesNoEntendi(args.negocio),
    );
    return;
  }

  /* Cancelar y el menú, para que la pregunta no sea un callejón: el «No» de
     siempre borra la fila pendiente, así que sirve igual de cancelar. */
  filas.push([{ text: "Cancelar", callback_data: `n:${logId}` }]);
  filas.push([BTN_MENU]);

  await enviarBotones(args.chatId, A.preguntaCandidatos(args.frase), filas);
}

/** Deja el cambio de precio esperando el «Sí» y lo pregunta.
 *
 * Se guarda el nombre del producto **tal como está en la carta**, no como se
 * escribió: al volver a resolverlo para aplicarlo acierta solo, sin volver a
 * depender del parecido. */
async function pedirConfirmacionPrecio(args: {
  negocio: Negocio;
  chatId: string;
  mensaje: string;
  producto: string;
  precio: string;
  /** El precio que hay hoy, para poder decir qué se deja al decir que no. */
  anterior: string;
  via: "regex" | "llm";
  tokensIn?: number;
  tokensOut?: number;
}): Promise<void> {
  const logId = await registrarLog({
    negocioId: args.negocio.negocioId,
    chatId: args.chatId,
    mensaje: args.mensaje,
    accion: "set_precio",
    antes: null,
    despues: { producto: args.producto, precio: args.precio },
    via: args.via,
    tokensIn: args.tokensIn,
    tokensOut: args.tokensOut,
    pendiente: true,
  });

  if (!logId) {
    await enviarBotones(
      args.chatId,
      "No pude dejar el cambio preparado. Prueba otra vez.",
      soloMenu(),
    );
    return;
  }

  const si = `Sí, cambiar a ${A.recortarEtiqueta(args.precio, 30)}`;
  const no = args.anterior.trim()
    ? `No, dejarlo en ${A.recortarEtiqueta(args.anterior, 30)}`
    : "No, dejarlo";

  await enviarBotones(
    args.chatId,
    `Cambio «${args.producto}» a ${args.precio}.\n¿Lo aplico?`,
    botonesSiNo(logId, si, no),
  );
}

/** Deja el borrado esperando el «Sí»: quitar un producto no se deshace con un
 * toque si el dueño no lo esperaba, así que se pregunta antes. */
async function pedirConfirmacionEliminar(args: {
  negocio: Negocio;
  chatId: string;
  mensaje: string;
  producto: string;
  via: "comando" | "regex" | "llm";
  tokensIn?: number;
  tokensOut?: number;
}): Promise<void> {
  const logId = await registrarLog({
    negocioId: args.negocio.negocioId,
    chatId: args.chatId,
    mensaje: args.mensaje,
    accion: "eliminar_producto",
    antes: null,
    despues: { producto: args.producto },
    via: args.via,
    tokensIn: args.tokensIn,
    tokensOut: args.tokensOut,
    pendiente: true,
  });

  if (!logId) {
    await enviarBotones(
      args.chatId,
      "No pude dejar el cambio preparado. Prueba otra vez.",
      soloMenu(),
    );
    return;
  }

  await enviarBotones(
    args.chatId,
    `Voy a quitar «${args.producto}» de tu carta.\n¿Lo hago?`,
    botonesSiNo(
      logId,
      `Sí, quitar «${A.recortarEtiqueta(args.producto, 24)}»`,
      "No, dejarlo",
    ),
  );
}

/** Traduce lo que propuso el modelo a una escritura, sin creerse nada.
 *
 * `producto` llega como nombre escrito por el modelo, así que se resuelve por
 * parecido contra la carta y se exige un candidato claro: si el modelo duda, se
 * pregunta en vez de acertar por suerte con el producto equivocado. */
async function ejecutarAccionModelo(
  negocio: Negocio,
  accion: string,
  p: Record<string, unknown>,
): Promise<Resultado | null> {
  const productos = productosDe(negocio.menu);
  const resolver = (nombre: unknown) => resolverPropuesta(productos, nombre);

  switch (accion) {
    case "set_disponibilidad": {
      const indice = resolver(p.producto);
      if (indice === null) return null;
      const estado: Disponibilidad =
        p.estado === "agotado" ? "agotado" : "disponible";
      /* «hasta» es texto libre («mañana», «el lunes»). Lo único que sabemos
         interpretar es «mañana», y solo cuando lo dice; cualquier otra cosa se
         marca sin fecha de vuelta, que es el caso normal. */
      const hasta =
        typeof p.hasta === "string" && /ma[ñn]ana/i.test(p.hasta)
          ? hastaManana()
          : null;
      return ejecutarDisponibilidad(negocio, indice, estado, hasta);
    }

    case "set_precio": {
      const indice = resolver(p.producto);
      if (indice === null) return null;
      /* El precio es texto libre en la carta («3–5 USD»), así que no se convierte
         a número: lo que escriba el modelo se guarda tal cual, recortado. */
      const precio =
        typeof p.precio === "string" ? p.precio.trim().slice(0, 40) : "";
      if (!precio) return null;
      return ejecutarPrecio(negocio, indice, precio);
    }

    case "agregar_productos": {
      const lista = Array.isArray(p.productos) ? p.productos : [];
      const texto = (valor: unknown, max: number) =>
        typeof valor === "string" ? valor.trim().slice(0, max) : "";
      const nuevos = lista
        .map((crudo) => {
          const o = (crudo ?? {}) as Record<string, unknown>;
          return {
            nombre: texto(o.nombre ?? o.name, 120),
            descripcion: texto(o.descripcion ?? o.description, 300),
            precio: texto(o.precio ?? o.price, 40),
            moneda: texto(o.moneda ?? o.currency, 10),
            categoria: texto(o.categoria ?? o.category, 60),
            etiqueta: texto(o.etiqueta ?? o.tag, 20),
          };
        })
        .filter((nuevo) => nuevo.nombre);
      if (nuevos.length === 0) return null;
      return ejecutarAgregarProductos(negocio, nuevos);
    }

    case "editar_producto": {
      const indice = resolver(p.producto);
      if (indice === null) return null;

      /* Solo se cambia lo que llegó: `undefined` es «no lo menciones», cadena
         vacía es «déjalo vacío». El nombre vacío se ignora, que un producto sin
         nombre no se puede enseñar. */
      const campo = (claves: string[], max: number): string | undefined => {
        for (const clave of claves) {
          const valor = p[clave];
          if (typeof valor === "string") return valor.trim().slice(0, max);
        }
        return undefined;
      };
      const cambios: Parameters<typeof ejecutarEditarProducto>[2] = {};
      const nombre = campo(["nombre", "name"], 120);
      if (nombre) cambios.name = nombre;
      const descripcion = campo(["descripcion", "description"], 300);
      if (descripcion !== undefined) cambios.description = descripcion;
      const precio = campo(["precio", "price"], 40);
      if (precio !== undefined) cambios.price = precio;
      const moneda = campo(["moneda", "currency"], 10);
      if (moneda !== undefined) cambios.currency = moneda;
      const categoria = campo(["categoria", "category"], 60);
      if (categoria !== undefined) cambios.category = categoria;
      const etiqueta = campo(["etiqueta", "tag"], 20);
      if (etiqueta !== undefined) cambios.tag = etiqueta;

      return ejecutarEditarProducto(negocio, indice, cambios);
    }

    case "eliminar_producto": {
      const indice = resolver(p.producto);
      if (indice === null) return null;
      return ejecutarEliminarProducto(negocio, indice);
    }

    case "set_horario": {
      const texto =
        typeof p.texto === "string" ? p.texto.trim().slice(0, 120) : "";
      if (!texto) return null;
      return ejecutarHorario(negocio, texto);
    }

    case "abrir_cerrar_hoy":
      return ejecutarAbrirCerrar(negocio, p.abierto !== false);

    case "consultar_stats":
    case "ver_carta":
      /* Se resuelven fuera, que necesitan otra consulta. */
      return { ok: true, accion, antes: null, despues: null, texto: "" };

    default:
      return null;
  }
}

/** Cuántos mensajes de IA lleva hoy este negocio. Los comandos y los botones no
 * cuentan: solo lo que se paga. */
async function cuotaIaDisponible(negocioId: string): Promise<boolean> {
  try {
    /* Medianoche de Cuba, no la del servidor: con el proceso en UTC, cortar por
       `setHours(0, 0, 0, 0)` renovaba la cuota a las 20:00 de La Habana. */
    const inicioDelDia = inicioDelDiaCuba();

    const [fila] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(asistenteLog)
      .where(
        and(
          eq(asistenteLog.negocioId, negocioId),
          eq(asistenteLog.via, "llm"),
          gte(asistenteLog.ts, inicioDelDia),
        ),
      );

    return (fila?.total ?? 0) < A.IA_MENSAJES_POR_DIA;
  } catch (error) {
    /* Si el contador no se puede leer se deja pasar: dejar al dueño sin
       asistente por un fallo de lectura es peor que gastar unos mensajes de
       más. El tope está para el abuso, no para el accidente. */
    console.error(
      "[asistente] no se pudo contar la cuota de IA:",
      error instanceof Error ? error.message : error,
    );
    return true;
  }
}

/* ── botones ────────────────────────────────────────────────────────────── */

async function manejarCallback(update: A.ParsedTelegram): Promise<void> {
  const data = update.callback_data ?? "";
  const chatId = update.chat_id;
  const callbackId = update.callback_query_id ?? "";
  const [tipo, ...resto] = data.split(":");

  /* Los botones del seguidor van antes que el vínculo: los pulsa un chat que no
     está unido a ningún negocio, y resolver el vínculo primero los mataría con
     «este chat ya no está unido» —justo en el botón para irse—. */
  if (tipo === "s") {
    await manejarCallbackSeguidor(update, callbackId, resto);
    return;
  }

  /* Los botones del modo admin no dependen de ningún negocio vinculado. */
  if (tipo === "adm") {
    await manejarCallbackAdmin(update, callbackId, resto);
    return;
  }

  /* El vínculo se resuelve antes de tocar nada, incluso para `u` y `y`: un
     botón de un chat sin negocio no tiene a quién referirse. */
  const negocio = await cargarNegocio(chatId);
  if (!negocio) {
    await responderCallback(
      callbackId,
      "Este chat ya no está unido a ningún negocio.",
      true,
    );
    return;
  }

  if (!permite(negocio, "telegram")) {
    await responderCallback(
      callbackId,
      "El dueño te quitó el acceso al asistente.",
      true,
    );
    return;
  }

  switch (tipo) {
    case "ayuda": {
      /* La ayuda son tres pantallas: el botón del grupo la reescribe y «Volver a
         la ayuda» la devuelve. Un comando no cabe aquí: `cmd:` ya resuelve esos. */
      await responderCallback(callbackId, "");
      if (resto[0]) {
        await enviarAyudaDe(
          negocio,
          chatId,
          resto[0],
          update.callback_mensaje_id,
        );
      } else {
        await enviarAyuda(negocio, chatId, update.callback_mensaje_id);
      }
      return;
    }

    case "cmd": {
      /* Un botón del menú es un comando con otro nombre: `cmd:carta` y `/carta`
         acaban en la misma función, así que no hay dos caminos que mantener. */
      const cmd = resto[0] ?? "";
      if (!A.esComandoValido(cmd) || cmd === "start") {
        await responderCallback(callbackId, "Ese botón ya no vale.", true);
        return;
      }
      await responderCallback(callbackId, "");
      await manejarComando(negocio, update, cmd, "");
      return;
    }

    case "a": {
      /* El alta guiada: `a` arranca, `a:p` manda la plantilla, `a:omitir` salta
         el precio y `a:cat` elige la categoría de la fila que espera. */
      if (!permite(negocio, "catalogo")) {
        await responderCallback(
          callbackId,
          `${ICONO.aviso} El dueño no te dio permiso para cambiar el catálogo.`,
          true,
        );
        return;
      }

      const pasoAlta = resto[0] ?? "";

      if (pasoAlta === "p") {
        await responderCallback(callbackId, "");
        await enviarBotones(chatId, A.plantillaProductos(), soloMenu());
        return;
      }

      if (pasoAlta === "omitir") {
        const fila = await filaAlta(resto[1] ?? "", negocio);
        if (!fila) {
          await responderCallback(callbackId, "Ese botón ya no vale.", true);
          return;
        }
        const borrador = (fila.despues ?? {}) as BorradorAlta;
        await responderCallback(callbackId, "");
        await pedirPasoAlta(negocio, chatId, fila.id, {
          paso: "categoria",
          nombre: borrador.nombre,
          precio: "",
        });
        return;
      }

      if (pasoAlta === "cat") {
        const fila = await filaAlta(resto[1] ?? "", negocio);
        if (!fila) {
          await responderCallback(callbackId, "Ese botón ya no vale.", true);
          return;
        }
        const borrador = (fila.despues ?? {}) as BorradorAlta;
        const indiceCategoria = Number.parseInt(resto[2] ?? "-1", 10);
        const categorias = A.categoriasDe(negocio.menu ?? []).filter(
          (c) => c.clave !== "",
        );
        const categoria =
          Number.isInteger(indiceCategoria) && indiceCategoria >= 0
            ? (categorias[indiceCategoria]?.nombre ?? "")
            : "";
        await responderCallback(callbackId, "");
        await trasCategoria(negocio, chatId, fila.id, borrador, categoria);
        return;
      }

      if (pasoAlta === "ag") {
        const fila = await filaAlta(resto[1] ?? "", negocio);
        if (!fila) {
          await responderCallback(callbackId, "Ese botón ya no vale.", true);
          return;
        }
        const borrador = (fila.despues ?? {}) as BorradorAlta;
        await responderCallback(callbackId, "");
        await cerrarAlta(
          negocio,
          chatId,
          fila.id,
          borrador,
          borrador.categoria ?? "",
          resto[2] === "1",
        );
        return;
      }

      await responderCallback(callbackId, "");
      await iniciarAlta(negocio, chatId);
      return;
    }

    case "l": {
      /* Las categorías del catálogo. Paginar no escribe: solo se reescribe el
         mensaje. */
      const desde = Math.max(0, Number.parseInt(resto[0] ?? "0", 10) || 0);
      await responderCallback(callbackId, "");
      await enviarCategoriasCatalogo(
        negocio,
        chatId,
        desde,
        update.callback_mensaje_id,
      );
      return;
    }

    case "g": {
      /* Los productos de una categoría del catálogo. */
      const categoria = Math.max(0, Number.parseInt(resto[0] ?? "0", 10) || 0);
      const desde = Math.max(0, Number.parseInt(resto[1] ?? "0", 10) || 0);
      await responderCallback(callbackId, "");
      await enviarProductosCategoria(
        negocio,
        chatId,
        categoria,
        desde,
        update.callback_mensaje_id,
      );
      return;
    }

    case "m": {
      /* Volver al menú **en el mismo mensaje**: es el botón que más se pulsa, y
         mandar uno nuevo por cada toque llenaba el chat de menús iguales. */
      await responderCallback(callbackId, "");
      await pintarPantalla(
        chatId,
        `${ICONO.menu} ¿Qué quieres hacer?`,
        MENU,
        update.callback_mensaje_id,
      );
      return;
    }

    case "pa": {
      /* Aceptar el pedido desde el aviso. Es el mismo cambio que hace el panel al
         completarlo —estado y sello—, y por eso se apoya en las mismas piezas:
         un camino propio acabaría dejando pedidos con sello y otros sin él. */
      if (!permite(negocio, "pedidos")) {
        await responderCallback(
          callbackId,
          "El dueño no te dio permiso para atender pedidos.",
          true,
        );
        return;
      }

      const pedidoId = resto[0] ?? "";
      /* Las dos condiciones en el mismo `where`: con el id basta para tocar un
         pedido de otro negocio. */
      const cambiados = pedidoId
        ? await db
            .update(pedidos)
            .set({ estado: "completado" })
            .where(
              and(
                eq(pedidos.id, pedidoId),
                eq(pedidos.placeId, negocio.negocioId),
              ),
            )
            .returning({ codigo: pedidos.codigo })
        : [];

      const fila = cambiados[0];
      if (!fila) {
        await responderCallback(callbackId, "Ese pedido ya no está.", true);
        return;
      }

      await alCompletarPedido(negocio.negocioId, pedidoId, negocio.userId);
      await responderCallback(callbackId, `Pedido #${fila.codigo} completado.`);
      await enviarBotones(
        chatId,
        `Pedido #${fila.codigo} marcado como completado.`,
        soloMenu(),
      );
      return;
    }

    case "i": {
      await responderCallback(callbackId, "");
      await enviarFichaProducto(
        negocio,
        chatId,
        resto[0] ?? "",
        update.callback_mensaje_id,
      );
      return;
    }

    case "f": {
      if (!permite(negocio, "catalogo")) {
        await responderCallback(
          callbackId,
          `${ICONO.aviso} El dueño no te dio permiso para cambiar el catálogo.`,
          true,
        );
        return;
      }
      await responderCallback(callbackId, "");
      await pedirValorCampo(negocio, chatId, resto[0] ?? "", resto[1] ?? "");
      return;
    }

    case "t": {
      /* Agotado ↔ disponible en un solo toque: es el cambio más frecuente y no
         tiene sentido pedir que lo escriba. */
      const productoId = resto[0] ?? "";
      const indice = indicePorId(negocio, productoId);
      if (indice === -1) {
        await responderCallback(
          callbackId,
          "Ese producto ya no está en tu carta.",
          true,
        );
        return;
      }

      const estado: Disponibilidad = productoAgotado(negocio, indice)
        ? "disponible"
        : "agotado";
      const res = await ejecutarDisponibilidad(negocio, indice, estado, null);
      const logId = await registrarLog({
        negocioId: negocio.negocioId,
        chatId,
        mensaje: null,
        accion: res.accion,
        antes: res.antes,
        despues: res.despues,
        via: "comando",
      });

      await responderCallback(callbackId, res.texto, !res.ok);
      if (res.ok && update.callback_mensaje_id) {
        const recargado = (await cargarNegocio(chatId)) ?? negocio;
        await enviarFichaProducto(
          recargado,
          chatId,
          productoId,
          update.callback_mensaje_id,
          logId,
        );
      }
      return;
    }

    case "w": {
      /* Permitir o quitar agregos de un producto en un toque. Pasa por
         `ejecutarEditarProducto` y deja su fila, así que el Deshacer de
         siempre lo revierte. */
      const productoId = resto[0] ?? "";
      const indice = indicePorId(negocio, productoId);
      const item = indice === -1 ? undefined : negocio.menu?.[indice];
      if (!item) {
        await responderCallback(
          callbackId,
          "Ese producto ya no está en tu carta.",
          true,
        );
        return;
      }
      const res = await ejecutarEditarProducto(negocio, indice, {
        admiteAgregos: item.admiteAgregos ? undefined : true,
      });
      if (!res) {
        await responderCallback(
          callbackId,
          "Ese producto ya no está en tu carta.",
          true,
        );
        return;
      }
      const logId = await registrarLog({
        negocioId: negocio.negocioId,
        chatId,
        mensaje: null,
        accion: res.accion,
        antes: res.antes,
        despues: res.despues,
        via: "comando",
      });
      await responderCallback(
        callbackId,
        res.ok
          ? item.admiteAgregos
            ? "Ya no lleva agregos."
            : "Ahora puede llevar agregos."
          : res.texto,
        !res.ok,
      );
      if (res.ok && update.callback_mensaje_id) {
        const recargado = (await cargarNegocio(chatId)) ?? negocio;
        await enviarFichaProducto(
          recargado,
          chatId,
          productoId,
          update.callback_mensaje_id,
          logId,
        );
      }
      return;
    }

    case "x": {
      if (!permite(negocio, "catalogo")) {
        await responderCallback(
          callbackId,
          `${ICONO.aviso} El dueño no te dio permiso para cambiar el catálogo.`,
          true,
        );
        return;
      }
      const indice = indicePorId(negocio, resto[0] ?? "");
      const item = indice === -1 ? undefined : negocio.menu?.[indice];
      if (!item) {
        await responderCallback(
          callbackId,
          "Ese producto ya no está en tu carta.",
          true,
        );
        return;
      }
      await responderCallback(callbackId, "");
      /* Quitar se pregunta siempre: es el único gesto del catálogo que no se
         arregla con un botón si el dueño no lo esperaba. */
      await pedirConfirmacionEliminar({
        negocio,
        chatId,
        mensaje: "",
        producto: item.name,
        via: "comando",
      });
      return;
    }

    case "z": {
      /* Cancelar la espera de un valor: se borra la fila y se acaba —con la
         puerta de vuelta al producto si se sabe cuál era—. */
      const logId = resto[0] ?? "";
      /* El id viaja en el botón y no basta: sin el negocio, un botón viejo de
         otro chat borraría una espera ajena. */
      const [fila] = await db
        .select()
        .from(asistenteLog)
        .where(
          and(
            eq(asistenteLog.id, logId),
            eq(asistenteLog.negocioId, negocio.negocioId),
          ),
        )
        .limit(1);

      if (!fila) {
        await responderCallback(callbackId, "Ese botón ya no vale.", true);
        return;
      }

      await db
        .delete(asistenteLog)
        .where(
          and(
            eq(asistenteLog.id, logId),
            eq(asistenteLog.negocioId, negocio.negocioId),
          ),
        );

      const productoId = (fila?.despues as { productoId?: string } | null)
        ?.productoId;
      const filas: Boton[][] = productoId
        ? [[{ text: "Volver al producto", callback_data: `i:${productoId}` }]]
        : [];
      filas.push([BTN_MENU]);

      await responderCallback(callbackId, "Cancelado.");
      if (update.callback_mensaje_id) {
        await editarTexto(
          chatId,
          update.callback_mensaje_id,
          "Cancelado. No cambié nada.",
          filas,
        );
      }
      return;
    }

    case "p": {
      /* Paginar no escribe: no se responde con alerta, solo se cambia el
         mensaje que ya está en pantalla. */
      const estado: Disponibilidad =
        resto[0] === "agotado" ? "agotado" : "disponible";
      const desde = Number.parseInt(resto[1] ?? "0", 10) || 0;
      await responderCallback(callbackId, "");
      const productos = productosDe(negocio.menu);
      const pagina = productos.slice(desde, desde + A.TAMANO_PAGINA);
      const filas: Boton[][] = pagina.map((prod) => [
        {
          text: A.recortarEtiqueta(prod.name),
          callback_data: `d:${estado}:${prod.id}`,
        },
      ]);
      const nav: Boton[] = [];
      if (desde > 0)
        nav.push({
          text: "Anterior",
          callback_data: `p:${estado}:${Math.max(0, desde - A.TAMANO_PAGINA)}`,
        });
      if (desde + A.TAMANO_PAGINA < productos.length) {
        nav.push({
          text: "Siguiente",
          callback_data: `p:${estado}:${desde + A.TAMANO_PAGINA}`,
        });
      }
      if (nav.length > 0) filas.push(nav);
      filas.push([BTN_MENU]);
      if (update.callback_mensaje_id) {
        const verbo = estado === "agotado" ? "se acabó" : "ya hay";
        await editarTexto(
          chatId,
          update.callback_mensaje_id,
          `${estado === "agotado" ? ICONO.agotado : ICONO.disponible} ¿Qué ${verbo}? Toca uno (${desde + 1}–${desde + pagina.length} de ${productos.length}):`,
          filas,
        );
      }
      return;
    }

    case "d": {
      const estado: Disponibilidad =
        resto[0] === "agotado" ? "agotado" : "disponible";
      /* El botón lleva el id del producto, no su posición: entre que se pinta
         la lista y se toca, la carta puede haber cambiado desde el panel. */
      const indice = indicePorId(negocio, resto[1] ?? "");
      const res = await ejecutarDisponibilidad(negocio, indice, estado, null);
      const logId = await registrarLog({
        negocioId: negocio.negocioId,
        chatId,
        mensaje: null,
        accion: res.accion,
        antes: res.antes,
        despues: res.despues,
        via: "comando",
      });
      await responderCallback(callbackId, res.texto);
      if (update.callback_mensaje_id) {
        const filas: Boton[][] = [];
        if (logId) {
          filas.push([{ text: "Deshacer", callback_data: `u:${logId}` }]);
        }
        filas.push([BTN_MENU]);
        await editarTexto(chatId, update.callback_mensaje_id, res.texto, filas);
      }
      return;
    }

    case "ca": {
      /* «Ver el resto» de la carta: la página siguiente, con las categorías
         completas. El índice se acota contra la carta de ahora, que puede haber
         cambiado entre un toque y otro. */
      await responderCallback(callbackId, "");
      await enviarPaginaCarta(
        negocio,
        chatId,
        Number(resto[0] ?? "0") || 0,
        update.callback_mensaje_id,
      );
      return;
    }

    case "c": {
      /* El dueño eligió, entre los candidatos, a cuál se refería. */
      /* El botón lleva el id del candidato, no su posición en la carta. */
      const elegido = await elegirCandidato(
        resto[0] ?? "",
        negocio,
        indicePorId(negocio, resto[1] ?? ""),
      );
      await responderCallback(callbackId, elegido.aviso, elegido.alerta);
      if (update.callback_mensaje_id) {
        /* El menú siempre detrás: una pregunta que se queda sin salida obliga a
           subir a buscar el mensaje anterior. */
        const filas = [...(elegido.botones ?? []), [BTN_MENU]];
        await editarTexto(
          chatId,
          update.callback_mensaje_id,
          elegido.texto,
          filas,
        );
      }
      return;
    }

    case "u": {
      const texto = await deshacer(resto[0] ?? "", negocio);
      await responderCallback(callbackId, texto);
      if (update.callback_mensaje_id) {
        await editarTexto(
          chatId,
          update.callback_mensaje_id,
          texto,
          soloMenu(),
        );
      }
      return;
    }

    case "n": {
      /* Un «no» borra la fila: una confirmación rechazada no es historia que
         valga la pena guardar. */
      const borradas = await db
        .delete(asistenteLog)
        .where(
          and(
            eq(asistenteLog.id, resto[0] ?? ""),
            eq(asistenteLog.negocioId, negocio.negocioId),
          ),
        )
        .returning({ id: asistenteLog.id });

      /* Sin fila borrada, el botón es de otro negocio o ya se gastó: no se
         edita el mensaje como si se hubiera cancelado algo. */
      if (borradas.length === 0) {
        await responderCallback(callbackId, "Ese botón ya no vale.", true);
        return;
      }

      await responderCallback(callbackId, "Vale, no toco nada.");
      if (update.callback_mensaje_id) {
        await editarTexto(
          chatId,
          update.callback_mensaje_id,
          "Vale, no toco nada.",
          soloMenu(),
        );
      }
      return;
    }

    case "y": {
      const aplicado = await aplicarPendiente(resto[0] ?? "", negocio);
      await responderCallback(callbackId, aplicado.texto);
      if (update.callback_mensaje_id) {
        /* Con Deshacer si quedó aplicado: un cambio confirmado sigue siendo un
           cambio, y la promesa del asistente es que todo se puede deshacer. */
        const filas: Boton[][] = [];
        if (aplicado.logId) {
          filas.push([
            { text: "Deshacer", callback_data: `u:${aplicado.logId}` },
          ]);
        }
        filas.push([BTN_MENU]);
        await editarTexto(
          chatId,
          update.callback_mensaje_id,
          aplicado.texto,
          filas,
        );
      }
      return;
    }

    case "cocina": {
      /* `cocina:abrir` | `cocina:1h` | `cocina:2h` | `cocina:cerrar` */
      if (!permite(negocio, "pedidos")) {
        await responderCallback(
          callbackId,
          "El dueño no te dio permiso para cambiar el estado de la cocina.",
          true,
        );
        return;
      }
      if (!(await puede(negocio.negocioId, "horario_cocina"))) {
        await responderCallback(
          callbackId,
          "El horario de cocina no está en tu plan.",
          true,
        );
        return;
      }
      const ahora = Date.now();
      const accionCocina = resto[0] ?? "";
      await responderCallback(callbackId, "");
      if (accionCocina === "abrir") {
        await actualizarPausa(negocio.negocioId, undefined);
        await manejarCocina(negocio, chatId, "", update.callback_mensaje_id);
      } else if (accionCocina === "1h") {
        await actualizarPausa(negocio.negocioId, {
          desde: ahora,
          hasta: ahora + 60 * 60_000,
        });
        await manejarCocina(negocio, chatId, "", update.callback_mensaje_id);
      } else if (accionCocina === "2h") {
        await actualizarPausa(negocio.negocioId, {
          desde: ahora,
          hasta: ahora + 2 * 60 * 60_000,
        });
        await manejarCocina(negocio, chatId, "", update.callback_mensaje_id);
      } else if (accionCocina === "cerrar") {
        await actualizarPausa(negocio.negocioId, { desde: ahora, hasta: null });
        await manejarCocina(negocio, chatId, "", update.callback_mensaje_id);
      }
      return;
    }

    default:
      await responderCallback(callbackId, "Ese botón ya no vale.", true);
  }
}

/** Lo que se cuenta al pulsar «Sí». `logId` va puesto solo si quedó aplicado —y
 * por tanto se puede deshacer—; `null` en un «no se pudo», que no da Deshacer. */
interface Aplicado {
  texto: string;
  logId: string | null;
}

/**
 * El dueño tocó un candidato de la lista.
 *
 * Se anota **cuál** en la fila que ya estaba esperando y se sigue el camino de
 * siempre: un precio todavía pregunta —y ahora la frase se puede escribir con el
 * nombre bueno—; lo demás se aplica y se ofrece deshacer.
 *
 * Se reescribe la fila en vez de aplicar ahí mismo para no abrir un segundo
 * camino de escritura: `aplicarPendiente` es el único que aplica, y el producto
 * del modelo vuelve a pasar por la resolución contra la carta como cualquier
 * otro. */
async function elegirCandidato(
  logId: string,
  negocio: Negocio,
  indice: number,
): Promise<{
  aviso: string;
  alerta: boolean;
  texto: string;
  botones?: Boton[][];
}> {
  const [fila] = await db
    .select()
    .from(asistenteLog)
    .where(
      and(
        eq(asistenteLog.id, logId),
        eq(asistenteLog.negocioId, negocio.negocioId),
        eq(asistenteLog.pendiente, true),
      ),
    )
    .limit(1);

  if (!fila) {
    return {
      aviso: "Ese botón ya no vale.",
      alerta: true,
      texto: "Ese botón ya no vale.",
    };
  }

  const producto = productosDe(negocio.menu)[indice];
  if (!producto) {
    await db.delete(asistenteLog).where(eq(asistenteLog.id, logId));
    return {
      aviso: "Ese producto ya no está en tu carta.",
      alerta: true,
      texto: `${ICONO.aviso} Ese producto ya no está en tu carta.`,
    };
  }

  const intencion: Record<string, unknown> = {
    ...((fila.despues ?? {}) as Record<string, unknown>),
    producto: producto.name,
  };
  await db
    .update(asistenteLog)
    .set({ despues: intencion as never })
    .where(eq(asistenteLog.id, logId));

  if (fila.accion === "set_precio") {
    const precio = typeof intencion.precio === "string" ? intencion.precio : "";
    /* El precio de hoy se lee del jsonb: `Producto` es la vista normalizada y no
       lleva el texto tal cual. */
    const precioActual = negocio.menu?.[indice]?.price ?? "";
    return {
      aviso: "",
      alerta: false,
      texto: `${ICONO.precio} Cambio «${producto.name}» a ${precio}.`,
      botones: botonesSiNo(
        logId,
        `Sí, cambiar a ${A.recortarEtiqueta(precio, 30)}`,
        precioActual.trim()
          ? `No, dejarlo en ${A.recortarEtiqueta(precioActual, 30)}`
          : "No, dejarlo",
      ),
    };
  }

  /* Elegir el candidato no es confirmar el borrado: después de «¿a cuál?»
     todavía falta el «¿lo hago?», como en el camino sin ambigüedad. */
  if (fila.accion === "eliminar_producto") {
    return {
      aviso: "",
      alerta: false,
      texto: `${ICONO.aviso} Voy a quitar «${producto.name}» de tu carta.\n¿Lo hago?`,
      botones: botonesSiNo(
        logId,
        `Sí, quitar «${A.recortarEtiqueta(producto.name, 24)}»`,
        "No, dejarlo",
      ),
    };
  }

  const aplicado = await aplicarPendiente(logId, negocio);
  return {
    aviso: aplicado.texto,
    alerta: false,
    texto: aplicado.texto,
    ...(aplicado.logId
      ? {
          botones: [
            [{ text: "Deshacer", callback_data: `u:${aplicado.logId}` }],
          ],
        }
      : {}),
  };
}

/** Aplica un cambio que estaba esperando el «Sí».
 *
 * Re-ejecuta **la intención que se guardó al preguntar** —lo que propuso el
 * modelo— por el mismo camino que la habría aplicado sin confirmación, que es el
 * que resuelve el producto contra la carta. Si algo falla, la fila se borra: una
 * confirmación que no llegó a nada no es historia que valga la pena guardar. */
async function aplicarPendiente(
  logId: string,
  negocio: Negocio,
): Promise<Aplicado> {
  const [fila] = await db
    .select()
    .from(asistenteLog)
    .where(
      and(
        eq(asistenteLog.id, logId),
        eq(asistenteLog.negocioId, negocio.negocioId),
        eq(asistenteLog.pendiente, true),
      ),
    )
    .limit(1);

  if (!fila) return { texto: "Ese cambio ya no está esperando.", logId: null };

  const intencion = (fila.despues ?? {}) as Record<string, unknown>;
  const res = await ejecutarAccionModelo(negocio, fila.accion, intencion);

  if (!res || !res.ok) {
    await db.delete(asistenteLog).where(eq(asistenteLog.id, logId));
    return {
      texto: res?.texto ?? "No pude aplicarlo. Prueba otra vez.",
      logId: null,
    };
  }

  /* La fila pasa de «pendiente» a «hecha», y se le escriben el antes y el
     después de verdad: es lo que el Deshacer va a leer. */
  await db
    .update(asistenteLog)
    .set({
      antes: res.antes as never,
      despues: res.despues as never,
      pendiente: false,
    })
    .where(eq(asistenteLog.id, logId));

  return { texto: res.texto, logId };
}
