import { NextRequest, NextResponse, after } from "next/server";
import { avisarPedidoNuevo } from "@/lib/pedidos-aviso-server";
import { avisarPedidoAlBot } from "@/lib/pedidos-bot-server";
import { and, desc, eq, lt } from "drizzle-orm";
import { canManagePlace } from "@/lib/admin-server";
import { getAppUser } from "@/lib/auth/user";
import { db } from "@/lib/db";
import { ofertas, pedidos, places } from "@/lib/db/schema";
import { revisarPedido } from "@/lib/pedido-servidor";
import { whatsappDePedido } from "@/lib/contact-links";
import { DEV_PLACE_ID } from "@/lib/dev-place";
import { rateLimit } from "@/lib/rate-limit";
import { tieneFuncion } from "@/lib/plans-server";
import { generateId } from "@/lib/utils";
import { precioUnitario, type LineaPedido } from "@/lib/pedido";
import { MAX_AGREGOS_POR_LINEA, type AgregoPedido } from "@/lib/agregos";
import { calcularEntrega } from "@/lib/entrega-calculo";
import type { EntregaConfig } from "@/lib/ficha/entrega";
import { estadoCocina } from "@/lib/ficha/cocina";
import type { Horario } from "@/lib/ficha/horario";
import { franjasDisponibles } from "@/lib/ficha/programados";
import { esFidelidadConfig } from "@/lib/fidelidad";
import {
  alCancelarPedido,
  alCompletarPedido,
  configFidelidadDe,
  negocioPublico,
  resumenesPorTelefono,
  type ResultadoSello,
} from "@/lib/fidelidad-server";
import { productosDe } from "@/lib/productos-server";
import { normalizarTelefono } from "@/lib/telefono";

/**
 * El historial de pedidos del catálogo.
 *
 * `POST` es **público**, como el cupo de reservas: lo llama el carrito de la
 * carta, que abre cualquiera sin cuenta. Por eso lo que entra se filtra antes
 * de tocar la base —tope por IP, forma de cada línea y que el negocio reciba
 * pedidos de verdad— y las líneas se contrastan con la carta actual: un id que
 * no está en el menú no entra al historial.
 *
 * `GET` y `PATCH` son del dueño y pasan por `canManagePlace`, el mismo candado
 * que el resto del panel. El historial se lee aunque el plan se haya caído: los
 * pedidos que ya entraron son suyos.
 *
 * El resultado del `POST` no se espera en el navegador —el clic tiene que abrir
 * WhatsApp igual que antes—, así que un fallo aquí no puede romper el pedido.
 */

const LIMITE = 20;
const VENTANA_MS = 60_000;
const MAX_LINEAS = 50;
const MAX_DIRECCION = 200;
/** Pedidos por página del historial del panel. */
const PAGINA = 100;

const ESTADOS = ["nuevo", "completado", "cancelado"] as const;
type EstadoPedido = (typeof ESTADOS)[number];

function esEstado(valor: unknown): valor is EstadoPedido {
  return ESTADOS.includes(valor as EstadoPedido);
}

/** Texto recortado a un tope, o `null` si no es una cadena con algo dentro. */
function texto(valor: unknown, max: number): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  return limpio ? limpio.slice(0, max) : null;
}

/**
 * Los agregos de una línea, o `null` si la forma no cuadra. Ausente o vacío =
 * sin agregos. Aquí solo se normaliza la forma: que existan, que el producto
 * los admita y su precio lo comprueba `revisarPedido` contra la carta.
 */
function leerAgregos(valor: unknown): AgregoPedido[] | null {
  if (valor === undefined || valor === null) return [];
  if (!Array.isArray(valor) || valor.length > MAX_AGREGOS_POR_LINEA) return null;
  const salida: AgregoPedido[] = [];
  for (const crudo of valor) {
    if (typeof crudo !== "object" || crudo === null) return null;
    const agrego = crudo as Record<string, unknown>;
    const id = texto(agrego.id, 120);
    const name = texto(agrego.name, 200);
    if (!id || !name) return null;
    salida.push({
      id,
      name,
      price: typeof agrego.price === "string" ? agrego.price.trim().slice(0, 40) : "",
      currency:
        typeof agrego.currency === "string" ? agrego.currency.trim().slice(0, 8) : "",
    });
  }
  return salida;
}

/**
 * Las líneas del pedido, ya normalizadas, o `null` si la forma no cuadra.
 *
 * `price` puede quedar vacío —un producto sin cifra—; lo que no puede faltar es
 * el nombre y la cantidad. El tope de cada campo es el mismo que se pinta, así
 * que recortar no cambia un pedido legítimo.
 */
function leerLineas(valor: unknown): LineaPedido[] | null {
  if (!Array.isArray(valor) || valor.length < 1 || valor.length > MAX_LINEAS) {
    return null;
  }

  const lineas: LineaPedido[] = [];
  for (const crudo of valor) {
    if (typeof crudo !== "object" || crudo === null) return null;
    const linea = crudo as Record<string, unknown>;
    const id = texto(linea.id, 120);
    const name = texto(linea.name, 200);
    const qty = linea.qty;

    if (
      !id ||
      !name ||
      !Number.isInteger(qty) ||
      (qty as number) < 1 ||
      (qty as number) > 999
    ) {
      return null;
    }

    const agregos = leerAgregos(linea.agregos);
    if (agregos === null) return null;

    lineas.push({
      id,
      name,
      price: typeof linea.price === "string" ? linea.price.trim().slice(0, 40) : "",
      currency:
        typeof linea.currency === "string"
          ? linea.currency.trim().slice(0, 8)
          : "",
      qty: qty as number,
      ...(agregos.length > 0 ? { agregos } : {}),
    });
  }
  return lineas;
}

/** Para contrastar nombres sin que «Café» y «cafe» cuenten como distintos. */
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * Guarda el pedido que el cliente acaba de mandar por WhatsApp.
 *
 * El id lo manda el navegador para que un reintento del mismo clic no deje dos
 * filas; si falta o no tiene forma, se genera aquí.
 */
export async function POST(req: NextRequest) {
  const limitado = rateLimit(req, LIMITE, VENTANA_MS);
  if (!limitado.ok) {
    return NextResponse.json({ error: "Demasiadas peticiones." }, { status: 429 });
  }

  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido." }, { status: 400 });
  }

  const body = (cuerpo ?? {}) as Record<string, unknown>;
  const negocioId =
    typeof body.negocioId === "string" ? body.negocioId.trim().slice(0, 64) : "";
  let lineas = leerLineas(body.lineas);

  if (!negocioId) {
    return NextResponse.json({ error: "Falta el negocio." }, { status: 400 });
  }
  if (!lineas) {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }

  /* El negocio de prueba no tiene fila en `places` y, como en las reservas, no
     hay dónde apuntar el pedido. Su carrito sigue funcionando: solo no deja
     historial. */
  if (negocioId === DEV_PLACE_ID) return NextResponse.json({ ok: true });

  const [place] = await db
    .select({
      pedidosWhatsapp: places.pedidosWhatsapp,
      whatsapp: places.whatsapp,
      phone: places.phone,
      entrega: places.entrega,
      fidelidad: places.fidelidad,
      horario: places.horario,
      tasaUsdCup: places.tasaUsdCup,
      tasaRedondeo: places.tasaRedondeo,
      tasaActiva: places.tasaActiva,
    })
    .from(places)
    .where(eq(places.id, negocioId))
    .limit(1);

  /* Los mismos tres síes que decide la carta al montar el carrito: el plan, el
     interruptor del dueño y un número al que mandar el pedido. Comprobar aquí
     algo distinto dejaría pedidos que salen por WhatsApp y no llegan al
     historial, que es peor que no tener historial. */
  if (
    !place ||
    !place.pedidosWhatsapp ||
    /* El número con el mismo criterio que el carrito (`whatsappDePedido`): sin
       WhatsApp aparte vale el teléfono. Antes se exigía `whatsapp` a secas, y
       un negocio que solo tenía teléfono —PQTT? Pizzería— recibía el pedido
       por WhatsApp pero el 409 lo dejaba fuera del panel. */
    whatsappDePedido(place.whatsapp, place.phone) === null ||
    !(await tieneFuncion(negocioId, "whatsapp_pedido"))
  ) {
    return NextResponse.json(
      { error: "Este negocio no recibe pedidos." },
      { status: 409 },
    );
  }

  /* Fase C: cada línea se contrasta con la carta de la tabla y el precio que
     se guarda es **el del servidor** (el numérico del producto o el de su
     oferta viva), no el que mandó el navegador. Nada se rechaza: el pedido ya
     salió por WhatsApp, y un 400 solo lo dejaría fuera del panel. Lo raro
     —producto que ya no existe, oculto, agotado, precio distinto o sin
     número— se guarda y se marca para revisar. Ver `revisarPedido`. */
  const ahora = Date.now();
  const [carta, ofertasNegocio] = await Promise.all([
    productosDe(negocioId),
    db
      .select()
      .from(ofertas)
      .where(eq(ofertas.negocioId, negocioId)),
  ]);
  const revision = revisarPedido(
    lineas,
    carta,
    ofertasNegocio.map((o) => ({
      id: o.id,
      productoId: o.productoId,
      titulo: o.titulo,
      precioOferta: o.precioOferta ?? undefined,
      descuentoPct: o.descuentoPct ?? undefined,
      inicia: o.inicia.getTime(),
      termina: o.termina.getTime(),
    })),
    ahora,
  );
  lineas = revision.lineas;
  const revisarMotivos: string[] = [...revision.motivos];

  /* El teléfono solo se guarda si el negocio tiene la tarjeta activa. Un
     negocio sin la función no cambia en nada: no se pide y no se apunta. Y si
     lo que llega no es un cubano de ocho dígitos, se ignora: el teléfono es
     opcional y no puede bloquear el pedido. */
  let telefonoCliente: string | null = null;
  if (
    place.fidelidad &&
    esFidelidadConfig(place.fidelidad) &&
    place.fidelidad.activo &&
    (await tieneFuncion(negocioId, "cliente_frecuente")) &&
    typeof body.telefonoCliente === "string"
  ) {
    telefonoCliente = normalizarTelefono(body.telefonoCliente);
  }

  const idCliente =
    typeof body.id === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(body.id)
      ? body.id
      : generateId();

  /* El código lo genera el cliente (5 chars). Si falta o tiene mala forma,
     se genera uno aquí —no debería pasar con clientes actualizados—. */
  const codigoCliente =
    typeof body.codigo === "string" && /^[A-Z2-9]{5}$/.test(body.codigo)
      ? body.codigo
      : Array.from({ length: 5 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join("");

  /* Hora programada: llega como ISO string desde el cliente. */
  let programadoPara: Date | null = null;
  if (typeof body.programadoPara === "string") {
    const dt = new Date(body.programadoPara);
    if (Number.isFinite(dt.getTime())) programadoPara = dt;
  }

  const tasaUsada =
    typeof body.tasaUsada === "number" &&
    Number.isFinite(body.tasaUsada) &&
    body.tasaUsada > 0
      ? body.tasaUsada
      : null;

  /* ── Entrega: recalcular en el servidor, no confiar en el cliente ────── */
  let modoEntrega: "recogida" | "domicilio" | null = null;
  let zonaNombre: string | null = null;
  let costoEnvio: number | null = null;
  let costoEnvioMoneda: string | null = null;

  const entregaConfig = place.entrega as EntregaConfig | null;
  const modoCliente = body.modoEntrega;
  const zonaIdCliente = typeof body.zonaId === "string" ? body.zonaId.trim().slice(0, 64) : undefined;

  if (
    entregaConfig &&
    entregaConfig.costo.modo === "zonas" &&
    await tieneFuncion(negocioId, "zonas_domicilio") &&
    (modoCliente === "recogida" || modoCliente === "domicilio")
  ) {
    modoEntrega = modoCliente;
    // La moneda dominante del carrito (primera línea, como en totalDePedido)
    const subtotalMoneda = lineas[0]?.currency ?? "CUP";
    /* Producto más agregos: lo que de verdad se cobra por unidad. */
    const subtotal = lineas.reduce((acc, l) => acc + (precioUnitario(l) ?? 0) * l.qty, 0);
    const configTasa =
      place.tasaActiva && place.tasaUsdCup
        ? { tasaUsdCup: place.tasaUsdCup, tasaRedondeo: place.tasaRedondeo ?? 5, tasaActualizadaEn: null }
        : null;
    const resultado = calcularEntrega({
      subtotal,
      subtotalMoneda,
      modo: modoEntrega,
      zonaId: zonaIdCliente,
      entrega: entregaConfig,
      configTasa,
    });
    zonaNombre = resultado.zonaNombre;
    costoEnvio = resultado.costoEnvio;
    costoEnvioMoneda = resultado.costoEnvioMoneda;
  }

  /* Marcar si llegó fuera del horario de cocina. No bloquea el pedido:
     es informativo para que el dueño sepa que llegó cuando no atendía. */
  const placeHorario = place.horario as Horario | null;
  const estadoCocinaActual = estadoCocina(entregaConfig, placeHorario, Date.now());
  const fueraDeHorario = !estadoCocinaActual.abierta;

  /* Validación no bloqueante de la franja programada. Los motivos van al
     array `revisar_motivos` (decisión D2): `revisar_hora` y `revisar_motivo`
     quedan solo por los pedidos anteriores. */
  let revisarMotivo: string | null = null;

  if (programadoPara) {
    const pgConfig = entregaConfig?.programados;
    const horarioCocina = entregaConfig?.horario ?? placeHorario;
    if (!pgConfig?.activo) {
      revisarMotivo = "sin_funcion";
    } else {
      /* Comprobar que la franja todavía existe y tiene cupo. */
      const ocupacion = new Map<string, number>();
      /* ponytail: sin consulta de ocupación aquí para no añadir un viaje a
         la DB en el hot path público. La franja se valida por existencia,
         no por cupo; el panel ya muestra la alerta si revisar_hora es true. */
      const dias = franjasDisponibles(pgConfig, horarioCocina, new Date(), ocupacion);
      const ahora = Date.now();
      const msInicio = programadoPara.getTime();
      const franjaMatch = dias
        .flatMap((d) => d.franjas)
        .find((f) => f.inicio.getTime() === msInicio);
      if (!franjaMatch) {
        /* ¿Es porque está fuera del horario? ¿Sin antelación? ¿Fuera de los días? */
        if (msInicio < ahora + (pgConfig.antelacionMin * 60_000)) {
          revisarMotivo = "sin_antelacion";
        } else if (msInicio > ahora + pgConfig.diasMax * 24 * 3600_000) {
          revisarMotivo = "fuera_de_dias";
        } else {
          revisarMotivo = "fuera_de_horario";
        }
      }
    }
  }

  /* Intentar insertar. En colisión de código (raro, mismo código + negocio),
     añadir un sufijo numérico y reintentar una vez. */
  const valoresBase = {
    placeId: negocioId,
    lineas,
    direccion: texto(body.direccion, MAX_DIRECCION),
    telefonoCliente,
    modoEntrega,
    zonaNombre,
    costoEnvio,
    costoEnvioMoneda,
    tasaUsada,
    fueraDeHorario,
    revisarMotivos: revisarMotivo ? [...revisarMotivos, revisarMotivo] : revisarMotivos,
    programadoPara,
  };

  /* El código con el que quedó guardado, o `null` si no se insertó nada (el
     mismo pedido reenviado: `onConflictDoNothing` no devuelve fila). Solo un
     pedido nuevo de verdad avisa por push. */
  let guardadoCon: string | null = null;
  try {
    const filas = await db
      .insert(pedidos)
      .values({ id: idCliente, codigo: codigoCliente, ...valoresBase })
      .onConflictDoNothing({ target: pedidos.id })
      .returning({ id: pedidos.id });
    if (filas.length > 0) guardadoCon = codigoCliente;
  } catch (err) {
    /* Colisión del unique index (place_id, codigo): añadir sufijo y reintentar. */
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("pedidos_place_codigo_idx")) {
      const codigoAlt = `${codigoCliente.slice(0, 4)}${Math.floor(Math.random() * 10)}`;
      const filas = await db
        .insert(pedidos)
        .values({ id: idCliente, codigo: codigoAlt, ...valoresBase })
        .onConflictDoNothing({ target: pedidos.id })
        .returning({ id: pedidos.id });
      if (filas.length > 0) guardadoCon = codigoAlt;
    }
    /* Cualquier otro error: el pedido salió por WhatsApp igual; no romper.
       Pero sí dejar rastro: antes se tragaba sin más y un pedido que no
       llegaba al panel no se podía diagnosticar. Sin datos del cliente en el
       log, solo el negocio, el id y el error. */
    else {
      console.error("[pedidos] no se pudo guardar el pedido", {
        negocioId,
        pedidoId: idCliente,
        error: msg,
      });
    }
  }

  /* El aviso al dueño va **después** de contestar: el cliente ya mandó su
     pedido por WhatsApp y no puede esperar a que salgan los push, ni quedarse
     sin respuesta si fallan. `avisarPedidoNuevo` no lanza nunca. */
  if (guardadoCon) {
    const codigoGuardado = guardadoCon;
    after(() => avisarPedidoNuevo(negocioId, idCliente, codigoGuardado));
    /* El del bot espera unos segundos a que se junte una ráfaga, así que va en
       su propio `after()`: no retrasa la respuesta ni el push. */
    after(() => avisarPedidoAlBot(negocioId, idCliente));
  }

  return NextResponse.json({ ok: true });
}

/** Los últimos pedidos del negocio. Solo su dueño o un administrador. */
export async function GET(req: NextRequest) {
  const placeId = (req.nextUrl.searchParams.get("placeId") ?? "")
    .trim()
    .slice(0, 64);
  if (!placeId) {
    return NextResponse.json({ error: "Falta el negocio." }, { status: 400 });
  }
  if (!(await canManagePlace(req, placeId, "pedidos"))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  /* El fixture no tiene pedidos guardados; su plan sí se puede resolver. */
  const puede = await tieneFuncion(placeId, "whatsapp_pedido");
  if (placeId === DEV_PLACE_ID) return NextResponse.json({ pedidos: [], puede, hayMas: false });

  /* Paginación por fecha: `antes` es la `createdAt` del último pedido que ya
     tiene el panel. Antes el historial se cortaba en los 100 últimos sin forma
     de ver los anteriores. Cursor y no `offset`: un pedido nuevo entre dos
     páginas no desplaza ni duplica nada. */
  const antesTexto = req.nextUrl.searchParams.get("antes");
  const antes = antesTexto ? new Date(antesTexto) : null;
  const condicion =
    antes && Number.isFinite(antes.getTime())
      ? and(eq(pedidos.placeId, placeId), lt(pedidos.createdAt, antes))
      : eq(pedidos.placeId, placeId);

  const filasMas = await db
    .select({
      id: pedidos.id,
      codigo: pedidos.codigo,
      lineas: pedidos.lineas,
      direccion: pedidos.direccion,
      modoEntrega: pedidos.modoEntrega,
      zonaNombre: pedidos.zonaNombre,
      costoEnvio: pedidos.costoEnvio,
      costoEnvioMoneda: pedidos.costoEnvioMoneda,
      estado: pedidos.estado,
      tasaUsada: pedidos.tasaUsada,
      fueraDeHorario: pedidos.fueraDeHorario,
      revisarHora: pedidos.revisarHora,
      revisarMotivo: pedidos.revisarMotivo,
      revisarMotivos: pedidos.revisarMotivos,
      programadoPara: pedidos.programadoPara,
      telefonoCliente: pedidos.telefonoCliente,
      createdAt: pedidos.createdAt,
    })
    .from(pedidos)
    .where(condicion)
    .orderBy(desc(pedidos.createdAt))
    /* Uno de más para saber si hay otra página sin una consulta aparte. */
    .limit(PAGINA + 1);

  const hayMas = filasMas.length > PAGINA;
  const filas = filasMas.slice(0, PAGINA);

  /* La tarjeta de cada pedido, para la etiqueta «Tiene premio» y el «4 de 5
     sellos» de la ficha. Se resuelve en dos consultas, no una por pedido. */
  const config = puede ? await configFidelidadDe(placeId) : null;
  const activa =
    Boolean(config?.activo) &&
    puede &&
    (await tieneFuncion(placeId, "cliente_frecuente"));

  const resumenes =
    activa && config
      ? await resumenesPorTelefono(
          placeId,
          config,
          filas
            .map((f) => f.telefonoCliente)
            .filter((t): t is string => Boolean(t)),
        )
      : new Map();

  const negocio = activa ? await negocioPublico(placeId) : null;

  return NextResponse.json({
    pedidos: filas.map((fila) => ({
      ...fila,
      tarjeta: fila.telefonoCliente
        ? (resumenes.get(fila.telefonoCliente) ?? null)
        : null,
    })),
    puede,
    hayMas,
    fidelidad:
      activa && config && negocio
        ? {
            activa: true,
            nombre: config.nombre,
            negocioNombre: negocio.nombre,
            slug: negocio.slug,
          }
        : { activa: false },
  });
}

/** Marca un pedido como completado o cancelado. Solo el dueño. */
export async function PATCH(req: NextRequest) {
  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido." }, { status: 400 });
  }

  const body = (cuerpo ?? {}) as Record<string, unknown>;
  const placeId =
    typeof body.placeId === "string" ? body.placeId.trim().slice(0, 64) : "";
  const id = typeof body.id === "string" ? body.id.trim().slice(0, 64) : "";
  const estado = body.estado;

  if (!placeId || !id || !esEstado(estado)) {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }
  if (!(await canManagePlace(req, placeId, "pedidos"))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  if (placeId === DEV_PLACE_ID) return NextResponse.json({ ok: true });

  await db
    .update(pedidos)
    .set({ estado })
    /* Las dos condiciones en **un solo** `where`: encadenar dos los reemplaza y
       dejaría cambiar el pedido de otro negocio conociendo su id. */
    .where(and(eq(pedidos.id, id), eq(pedidos.placeId, placeId)));

  /* Aquí, y solo aquí, se suma o se revierte el sello: es el punto único por
     el que pasa cualquier cambio de estado de un pedido. La respuesta lleva el
     resultado para que el panel pueda decir qué pasó con la tarjeta. */
  const usuario = await getAppUser();
  const usuarioId = usuario?.id ?? null;

  let sello: ResultadoSello | undefined;
  let revertido: boolean | undefined;

  if (estado === "completado") {
    sello = await alCompletarPedido(placeId, id, usuarioId);
  } else if (estado === "cancelado") {
    revertido = await alCancelarPedido(placeId, id, usuarioId);
  }

  return NextResponse.json({ ok: true, sello, revertido });
}
