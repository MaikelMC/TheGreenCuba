import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  isNull,
  or,
  sql,
} from "drizzle-orm";

import { siteConfig } from "@/config/site";
import { ADMIN_NAV } from "@/lib/admin-nav";
import { cargarBandejaAdmin } from "@/lib/admin-pendientes";
import { cargarIngresosAdmin } from "@/lib/admin-ingresos";
import { cargarNegociosAdmin } from "@/lib/admin-negocios";
import { cargarSoporteAdmin } from "@/lib/admin-soporte";
import { cargarRevisionesSolicitudes } from "@/lib/admin-solicitudes";
import { listarAfiliados } from "@/lib/afiliados";
import { cargarCatalogo } from "@/lib/catalogo-server";
import { db } from "@/lib/db";
import {
  adminActividad,
  businessOwners,
  diagnosticos,
  pagos,
  places,
  projectRequests,
  publicaciones as publicacionesTabla,
  supportTickets,
  telegramAdminCodigos,
  telegramAdminVinculos,
  users,
} from "@/lib/db/schema";
import { agruparErrores } from "@/lib/diagnostico/errores";
import { FACTURA_ESTADO } from "@/lib/facturas";
import { listarFacturas } from "@/lib/facturas-server";
import { listarProspectosAdmin } from "@/lib/prospectos-server";
import { semanaDe } from "@/lib/publicaciones";
import {
  generarCodigo,
  LARGO_CODIGO,
} from "@/lib/asistente";
import {
  responderCallbackTelegram,
  apiTelegram,
} from "@/lib/telegram-bot-api";
import { generateId } from "@/lib/utils";
import type { ParsedTelegram } from "@/lib/asistente";
import { responderTelegramConBotones } from "@/lib/seguidores-server";
import type { BotonAviso } from "@/lib/seguidores";
import { ETAPA_LABEL } from "@/lib/prospectos";
import { cupDeCentavos } from "@/lib/cup";
import * as A from "@/lib/telegram-admin";

/* ── envío ─────────────────────────────────────────────────────────────── */

const MENU_ADMIN: BotonAviso[][] = A.BOTONES_ADMIN.map((fila) =>
  fila.map((boton) => ({ ...boton })),
);

function urlAdmin(ruta: string): string {
  return `${siteConfig.url.replace(/\/+$/, "")}${ruta}`;
}

function botonesUrl(
  enlaces: Array<{ texto: string; ruta: string }>,
): BotonAviso[][] {
  return enlaces.map((enlace) => [
    { text: enlace.texto, url: urlAdmin(enlace.ruta) },
  ]);
}

async function enviarAdmin(
  chatId: string,
  texto: string,
  botones: BotonAviso[][] = MENU_ADMIN,
): Promise<void> {
  await responderTelegramConBotones(chatId, A.recortarAdmin(texto), botones);
}

/* ── fechas y dinero ───────────────────────────────────────────────────── */

const FECHA = new Intl.DateTimeFormat("es-CU", {
  day: "numeric",
  month: "short",
  timeZone: "America/Havana",
});

const FECHA_HORA = new Intl.DateTimeFormat("es-CU", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Havana",
});

const USD = new Intl.NumberFormat("es-CU", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function usd(centavos: number): string {
  return `${USD.format(centavos / 100)} USD`;
}

function cup(centavos: number, tasa: number): string {
  return `${Math.round(cupDeCentavos(centavos, tasa)).toLocaleString("es-CU")} CUP`;
}

function fecha(iso: string | Date | null | undefined): string {
  if (!iso) return "sin fecha";
  const d = iso instanceof Date ? iso : new Date(iso);
  return Number.isNaN(d.getTime()) ? "sin fecha" : FECHA.format(d);
}

function fechaHora(iso: string | Date | null | undefined): string {
  if (!iso) return "sin fecha";
  const d = iso instanceof Date ? iso : new Date(iso);
  return Number.isNaN(d.getTime()) ? "sin fecha" : FECHA_HORA.format(d);
}

/* ── vínculo ───────────────────────────────────────────────────────────── */

export interface AdminTelegram {
  chatId: string;
  userId: string;
  nombre: string;
  email: string;
}

/**
 * El administrador dueño de un chat, si lo hay.
 *
 * Se comprueba el rol en cada mensaje y no solo al vincular: quitarle el rol a
 * alguien tiene que cerrarle el modo admin en el acto. Un vínculo huérfano no
 * autoriza nada.
 */
export async function cargarAdminTelegram(
  chatId: string,
): Promise<AdminTelegram | null> {
  const [fila] = await db
    .select({
      userId: users.id,
      nombre: users.name,
      email: users.email,
      role: users.role,
    })
    .from(telegramAdminVinculos)
    .innerJoin(users, eq(users.id, telegramAdminVinculos.userId))
    .where(eq(telegramAdminVinculos.chatId, chatId))
    .limit(1);

  if (!fila || fila.role !== "admin") return null;

  void db
    .update(telegramAdminVinculos)
    .set({ ultimoUsoEn: new Date() })
    .where(eq(telegramAdminVinculos.chatId, chatId))
    .catch(() => undefined);

  return {
    chatId,
    userId: fila.userId,
    nombre: fila.nombre?.trim() || fila.email.split("@")[0] || fila.email,
    email: fila.email,
  };
}

export type ResultadoVinculoAdmin =
  | "vinculado"
  | "codigo_invalido"
  | "sin_permiso";

/**
 * Canjea `adm_XXXXXX`. El `update` del código es la valla atómica: dos chats no
 * pueden gastar el mismo código aunque lleguen a la vez.
 */
export async function vincularAdmin(
  chatId: string,
  codigo: string,
): Promise<ResultadoVinculoAdmin> {
  const ahora = new Date();
  try {
    return await db.transaction(async (tx) => {
      const [canjeado] = await tx
        .update(telegramAdminCodigos)
        .set({ usadoEn: ahora, usadoPor: chatId })
        .where(
          and(
            eq(telegramAdminCodigos.codigo, codigo.toUpperCase()),
            isNull(telegramAdminCodigos.usadoEn),
            gt(telegramAdminCodigos.expiraEn, ahora),
          ),
        )
        .returning({ userId: telegramAdminCodigos.userId });

      if (!canjeado) return "codigo_invalido";

      const [cuenta] = await tx
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, canjeado.userId))
        .limit(1);

      if (!cuenta || cuenta.role !== "admin") return "sin_permiso";

      await tx
        .insert(telegramAdminVinculos)
        .values({
          id: generateId(),
          userId: canjeado.userId,
          chatId,
          ultimoUsoEn: ahora,
        })
        .onConflictDoUpdate({
          target: telegramAdminVinculos.chatId,
          set: { userId: canjeado.userId, ultimoUsoEn: ahora },
        });

      return "vinculado";
    });
  } catch (error) {
    console.error(
      "[admin-telegram] no se pudo vincular:",
      error instanceof Error ? error.message : error,
    );
    return "codigo_invalido";
  }
}

/** Genera un código nuevo e invalida los anteriores sin usar de esa persona. */
export async function crearCodigoAdmin(
  userId: string,
): Promise<{ codigo: string; enlace: string; expiraEn: string } | null> {
  const bot = siteConfig.telegramBot;
  if (!bot || !process.env.TELEGRAM_BOT_TOKEN?.trim()) return null;

  const codigo = generarCodigo(LARGO_CODIGO);
  const expiraEn = new Date(Date.now() + 10 * 60 * 1000);

  await db.transaction(async (tx) => {
    await tx
      .delete(telegramAdminCodigos)
      .where(
        and(
          eq(telegramAdminCodigos.userId, userId),
          isNull(telegramAdminCodigos.usadoEn),
        ),
      );
    await tx.insert(telegramAdminCodigos).values({
      id: generateId(),
      userId,
      codigo,
      expiraEn,
    });
  });

  return {
    codigo,
    enlace: `https://t.me/${bot}?start=${A.ADMIN_START_PREFIX}${codigo}`,
    expiraEn: expiraEn.toISOString(),
  };
}

export interface VinculoAdminListado {
  id: string;
  userId: string;
  nombre: string;
  email: string;
  chatId: string;
  creadoEn: string;
  ultimoUsoEn: string;
}

export interface EstadoAgenteAdmin {
  configurado: boolean;
  botUsuario: string | null;
  vinculos: VinculoAdminListado[];
  admins: number;
  fallos24h: number;
}

export async function estadoAgenteAdmin(): Promise<EstadoAgenteAdmin> {
  const desde = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [vinculos, resumen] = await Promise.all([
    db
      .select({
        id: telegramAdminVinculos.id,
        userId: telegramAdminVinculos.userId,
        nombre: users.name,
        email: users.email,
        chatId: telegramAdminVinculos.chatId,
        creadoEn: telegramAdminVinculos.creadoEn,
        ultimoUsoEn: telegramAdminVinculos.ultimoUsoEn,
      })
      .from(telegramAdminVinculos)
      .innerJoin(users, eq(users.id, telegramAdminVinculos.userId))
      .orderBy(desc(telegramAdminVinculos.creadoEn)),
    db.execute<{ admins: number; fallos: number }>(sql`
      SELECT
        (SELECT count(*) FROM users WHERE role = 'admin')::int AS admins,
        (SELECT count(*) FROM diagnosticos
          WHERE tipo IN ('error','api_error','servidor','mapa_error') AND creado_en >= ${desde})::int AS fallos
    `),
  ]);

  const fila = resumen.rows[0];
  const bot = siteConfig.telegramBot;

  return {
    configurado: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim() && bot),
    botUsuario: bot || null,
    vinculos: vinculos.map((vinculo) => ({
      ...vinculo,
      nombre:
        vinculo.nombre?.trim() ||
        vinculo.email.split("@")[0] ||
        vinculo.email,
      creadoEn: vinculo.creadoEn.toISOString(),
      ultimoUsoEn: vinculo.ultimoUsoEn.toISOString(),
    })),
    admins: fila?.admins ?? 0,
    fallos24h: fila?.fallos ?? 0,
  };
}

export async function revocarAdmin(id: string): Promise<void> {
  await db.delete(telegramAdminVinculos).where(eq(telegramAdminVinculos.id, id));
}

/* ── alertas ───────────────────────────────────────────────────────────── */

const alertasRecientes = new Map<string, number>();
const VENTANA_ALERTA_MS = 5 * 60 * 1000;

/** Un fallo que se repite cada minuto no puede convertirse en cien mensajes. */
function repetida(clave: string): boolean {
  const ahora = Date.now();
  for (const [vieja, ts] of alertasRecientes) {
    if (ahora - ts > VENTANA_ALERTA_MS) alertasRecientes.delete(vieja);
  }
  const ultima = alertasRecientes.get(clave);
  if (ultima && ahora - ultima < VENTANA_ALERTA_MS) return true;
  alertasRecientes.set(clave, ahora);
  return false;
}

async function chatsAdmin(): Promise<string[]> {
  const filas = await db
    .select({ chatId: telegramAdminVinculos.chatId })
    .from(telegramAdminVinculos)
    .innerJoin(users, eq(users.id, telegramAdminVinculos.userId))
    .where(eq(users.role, "admin"));
  return filas.map((fila) => fila.chatId);
}

async function enviarATodos(
  texto: string,
  botones: BotonAviso[][],
): Promise<void> {
  const chats = await chatsAdmin();
  await Promise.all(
    chats.map((chatId) =>
      responderTelegramConBotones(chatId, A.recortarAdmin(texto), botones).catch(
        () => undefined,
      ),
    ),
  );
}

/**
 * Avisa de un fallo a todos los administradores vinculados.
 *
 * Best-effort y sin bloquear la petición que falló: si Telegram no contesta,
 * el error ya está guardado en `diagnosticos`. Un mismo fallo se silencia cinco
 * minutos para que una tormenta de errores no inunde el chat.
 */
export async function avisarFalloAdmin(
  datos: A.DatosFalloAdmin,
): Promise<void> {
  try {
    const clave = `${datos.tipo}:${datos.ruta ?? ""}:${datos.mensaje.slice(0, 120)}`;
    if (repetida(clave)) return;
    await enviarATodos(
      A.textoAlertaFallo(datos),
      botonesUrl([{ texto: "Abrir Diagnóstico", ruta: "/admin/diagnostico" }]),
    );
  } catch (error) {
    console.error(
      "[admin-telegram] no se pudo avisar del fallo:",
      error instanceof Error ? error.message : error,
    );
  }
}

export async function avisarSolicitudAdmin(
  datos: A.DatosSolicitudAdmin,
): Promise<void> {
  try {
    const ruta =
      datos.enlace ??
      (datos.tipo === "negocio" || datos.tipo === "landing"
        ? "/admin/solicitudes"
        : datos.tipo === "proyecto"
          ? "/admin/proyectos"
          : datos.tipo === "soporte"
            ? "/admin/soporte"
            : "/admin/ingresos");
    await enviarATodos(
      A.textoNuevaSolicitud(datos),
      botonesUrl([{ texto: "Abrir sección", ruta }]),
    );
  } catch (error) {
    console.error(
      "[admin-telegram] no se pudo avisar de la solicitud:",
      error instanceof Error ? error.message : error,
    );
  }
}

/* ── comandos ──────────────────────────────────────────────────────────── */

export async function manejarStartAdmin(
  chatId: string,
  payload: string,
): Promise<void> {
  if (!payload.trim()) {
    const yaVinculado = await cargarAdminTelegram(chatId);
    await enviarAdmin(
      chatId,
      yaVinculado
        ? A.textoBienvenidaAdmin(yaVinculado.nombre)
        : [
            "Este chat no está vinculado a una cuenta de administración.",
            "Genera un enlace en el panel: Administración → Agente de Telegram.",
          ].join("\n"),
      yaVinculado ? MENU_ADMIN : [],
    );
    return;
  }

  const codigo = A.codigoAdminDeStart(payload);
  if (!codigo) {
    await enviarAdmin(
      chatId,
      [
        "Ese enlace no es de administración o el código no tiene la forma correcta.",
        "Genera uno nuevo en el panel: Administración → Agente de Telegram.",
      ].join("\n"),
      [],
    );
    return;
  }

  const resultado = await vincularAdmin(chatId, codigo);
  if (resultado !== "vinculado") {
    await enviarAdmin(
      chatId,
      resultado === "sin_permiso"
        ? "Ese código no pertenece a una cuenta de administración."
        : "El código no vale: caducó, ya se usó o no existe. Genera otro en el panel.",
      [],
    );
    return;
  }

  const admin = await cargarAdminTelegram(chatId);
  await apiTelegram("setMyCommands", {
    commands: A.comandosTelegramAdmin(),
    scope: { type: "chat", chat_id: chatId },
  });
  await enviarAdmin(chatId, A.textoBienvenidaAdmin(admin?.nombre ?? "administración"));
}

export async function manejarTextoAdmin(
  admin: AdminTelegram,
  update: ParsedTelegram,
  comando: string | undefined,
  resto: string,
): Promise<void> {
  const pedido =
    comando && A.esComandoAdmin(comando)
      ? comando
      : comando === "prospecto" || comando === "usuario"
        ? comando
        : A.comandoAdminDeTexto(update.texto);

  if (!pedido) {
    await enviarAdmin(
      admin.chatId,
      [
        "No entendí eso como una consulta del panel.",
        "",
        A.textoAyudaAdmin(),
      ].join("\n"),
    );
    return;
  }

  try {
    const { texto, botones } = await responderComando(pedido, resto);
    await enviarAdmin(admin.chatId, texto, botones);
  } catch (error) {
    console.error(
      "[admin-telegram] falló el comando:",
      error instanceof Error ? (error.stack ?? error.message) : error,
    );
    await enviarAdmin(
      admin.chatId,
      "⚠️ No pude consultar eso ahora mismo. Prueba otra vez en un momento.",
    );
  }
}

export async function manejarCallbackAdmin(
  update: ParsedTelegram,
  callbackId: string,
  resto: string[],
): Promise<void> {
  const admin = await cargarAdminTelegram(update.chat_id);
  if (!admin) {
    await responderCallbackTelegram(
      callbackId,
      "Este chat no tiene acceso de administración.",
      true,
    );
    return;
  }

  if (resto[0] !== "cmd") {
    await responderCallbackTelegram(callbackId, "Ese botón ya no vale.", true);
    return;
  }

  const comando = resto[1] ?? "";
  const pedido = A.esComandoAdmin(comando) ? comando : "ayuda";
  await responderCallbackTelegram(callbackId, "");
  const { texto, botones } = await responderComando(pedido, "");
  await enviarAdmin(admin.chatId, texto, botones);
}

async function responderComando(
  comando: string,
  resto: string,
): Promise<{ texto: string; botones: BotonAviso[][] }> {
  switch (comando) {
    case "panel":
      return panel();
    case "pendientes":
      return pendientes();
    case "solicitudes":
      return solicitudes();
    case "prospectos":
      return prospectos(resto);
    case "prospecto":
      return prospecto(resto);
    case "usuarios":
      return usuarios(resto);
    case "usuario":
      return usuario(resto);
    case "negocios":
      return negocios(resto);
    case "ingresos":
      return ingresos();
    case "facturas":
      return facturas(resto);
    case "soporte":
      return soporte();
    case "diagnostico":
      return diagnostico();
    case "publicaciones":
      return publicaciones();
    case "analytics":
      return analytics();
    case "afiliados":
      return afiliados();
    case "planes":
      return planes();
    case "actividad":
      return actividad();
    case "secciones":
      return secciones();
    default:
      return { texto: A.textoAyudaAdmin(), botones: MENU_ADMIN };
  }
}

/* ── cada sección ──────────────────────────────────────────────────────── */

async function panel(): Promise<{ texto: string; botones: BotonAviso[][] }> {
  const [bandeja, fallos] = await Promise.all([
    cargarBandejaAdmin(),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(diagnosticos)
      .where(
        and(
          inArray(diagnosticos.tipo, [
            "error",
            "api_error",
            "servidor",
            "mapa_error",
          ]),
          gte(diagnosticos.creadoEn, new Date(Date.now() - 24 * 60 * 60 * 1000)),
        ),
      ),
  ]);

  const { cifras, porTipo } = bandeja;
  const texto = [
    `📊 PANEL · ${fechaHora(new Date())}`,
    "",
    `Pendientes: ${bandeja.total}`,
    `Soporte ${porTipo.soporte} · Solicitudes ${porTipo.solicitud} · Pagos ${porTipo.pago}`,
    `Cobros ${porTipo.cobro} · Pruebas ${porTipo.prueba} · Fichas ${porTipo.ficha}`,
    "",
    `Ingreso del mes: ${usd(cifras.ingresoCentavos)}`,
    cifras.ingresoCup !== null
      ? `≈ ${Math.round(cifras.ingresoCup).toLocaleString("es-CU")} CUP · tasa ${cifras.tasaUsdCup}`
      : "Sin tasa de cambio disponible",
    `Negocios pagando: ${cifras.negociosPagando}`,
    "",
    `Fallos últimas 24 h: ${fallos[0]?.total ?? 0}`,
    cifras.busquedasSinResultado > 0
      ? `Búsquedas sin resultado (30 d): ${cifras.busquedasSinResultado}`
      : "Sin búsquedas vacías este mes",
  ].join("\n");

  return {
    texto,
    botones: [
      [
        { text: "📥 Pendientes", callback_data: "adm:cmd:pendientes" },
        { text: "🚨 Fallos", callback_data: "adm:cmd:diagnostico" },
      ],
      [
        { text: "💰 Ingresos", callback_data: "adm:cmd:ingresos" },
        { text: "☰ Secciones", callback_data: "adm:cmd:secciones" },
      ],
    ],
  };
}

async function pendientes(): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const bandeja = await cargarBandejaAdmin();
  const lineas = bandeja.pendientes.slice(0, 10).map((p, i) =>
    [
      `${i + 1}. ${p.etiquetaTipo} · ${p.titulo}`,
      `   ${p.detalle}`,
    ].join("\n"),
  );

  const texto = [
    `📥 PENDIENTES · ${bandeja.total}`,
    "",
    ...(lineas.length > 0
      ? lineas
      : ["Nada pendiente. La bandeja está vacía."]),
    ...(bandeja.pendientes.length > 10
      ? ["", `…y ${bandeja.pendientes.length - 10} más en el panel.`]
      : []),
    "",
    `Soporte ${bandeja.porTipo.soporte} · Solicitudes ${bandeja.porTipo.solicitud} · Pagos ${bandeja.porTipo.pago}`,
  ].join("\n");

  return {
    texto,
    botones: botonesUrl([{ texto: "Abrir bandeja", ruta: "/admin" }]),
  };
}

async function solicitudes(): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const [negocios, proyectos, revisiones] = await Promise.all([
    db
      .select({
        id: places.id,
        name: places.name,
        city: places.city,
        province: places.province,
        phone: places.phone,
        createdAt: places.createdAt,
      })
      .from(places)
      .where(eq(places.reviewStatus, "pending"))
      .orderBy(asc(places.createdAt))
      .limit(10),
    db
      .select({
        id: projectRequests.id,
        name: projectRequests.name,
        contact: projectRequests.contact,
        provinces: projectRequests.provinces,
        createdAt: projectRequests.createdAt,
      })
      .from(projectRequests)
      .where(eq(projectRequests.status, "pending"))
      .orderBy(asc(projectRequests.createdAt))
      .limit(5),
    cargarRevisionesSolicitudes(),
  ]);

  const revisionPorId = new Map(revisiones.map((r) => [r.id, r.revision]));
  const bloques: string[] = [];

  if (negocios.length > 0) {
    bloques.push("NEGOCIOS");
    negocios.forEach((negocio, i) => {
      const revision = revisionPorId.get(negocio.id);
      bloques.push(
        [
          `${i + 1}. ${negocio.name}`,
          `${negocio.city}, ${negocio.province} · ${negocio.phone ?? "sin teléfono"}`,
          revision && revision.faltan.length > 0
            ? `Falta: ${revision.faltan.join(", ")}`
            : "Revisión automática completa",
          `Alta: ${fecha(negocio.createdAt)}`,
        ].join("\n"),
      );
    });
  }

  if (proyectos.length > 0) {
    bloques.push("", "PROYECTOS");
    proyectos.forEach((proyecto, i) => {
      bloques.push(
        [
          `${i + 1}. ${proyecto.name}`,
          `${proyecto.provinces.join(", ") || "sin provincia"} · ${proyecto.contact}`,
          `Alta: ${fecha(proyecto.createdAt)}`,
        ].join("\n"),
      );
    });
  }

  if (bloques.length === 0) bloques.push("No hay solicitudes pendientes.");

  return {
    texto: [
      `📝 SOLICITUDES · ${negocios.length + proyectos.length}`,
      "",
      ...bloques,
    ].join("\n"),
    botones: [
      [
        { text: "Solicitudes", url: urlAdmin("/admin/solicitudes") },
        { text: "Proyectos", url: urlAdmin("/admin/proyectos") },
      ],
    ],
  };
}

async function prospectos(resto: string): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const todos = await listarProspectosAdmin();
  const q = resto.trim().toLowerCase();
  const filtrados = q
    ? todos.filter(
        (p) =>
          p.nombre.toLowerCase().includes(q) ||
          p.provincia.toLowerCase().includes(q) ||
          p.contacto.toLowerCase().includes(q),
      )
    : todos;

  const porEtapa = new Map<string, number>();
  for (const p of todos) {
    porEtapa.set(p.etapa, (porEtapa.get(p.etapa) ?? 0) + 1);
  }

  const lineas = filtrados.slice(0, 12).map(
    (p, i) =>
      `${i + 1}. ${p.nombre} · ${ETAPA_LABEL[p.etapa]}\n   ${p.provincia} · ${p.contacto || "sin contacto"}`,
  );

  return {
    texto: [
      `🎯 PROSPECTOS · ${todos.length}`,
      "",
      [...porEtapa.entries()]
        .map(([etapa, total]) => `${ETAPA_LABEL[etapa as keyof typeof ETAPA_LABEL] ?? etapa}: ${total}`)
        .join(" · "),
      "",
      ...(lineas.length > 0 ? lineas : ["No hay prospectos que coincidan."]),
      "",
      "Escribe /prospecto y un nombre para ver la ficha completa.",
    ].join("\n"),
    botones: botonesUrl([{ texto: "Abrir prospectos", ruta: "/admin/prospectos" }]),
  };
}

async function prospecto(resto: string): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const q = resto.trim().toLowerCase();
  if (!q) {
    return {
      texto: "Escribe /prospecto y el nombre o el id. Por ejemplo: /prospecto El Palmar",
      botones: MENU_ADMIN,
    };
  }

  const todos = await listarProspectosAdmin();
  const p =
    todos.find((fila) => fila.id === resto.trim()) ??
    todos.find(
      (fila) =>
        fila.nombre.toLowerCase().includes(q) ||
        fila.contacto.toLowerCase().includes(q),
    );

  if (!p) {
    return {
      texto: `No encontré un prospecto que coincida con «${resto.trim()}».`,
      botones: MENU_ADMIN,
    };
  }

  return {
    texto: [
      `🎯 ${p.nombre}`,
      "",
      `Etapa: ${ETAPA_LABEL[p.etapa]}`,
      `Provincia: ${p.provincia}`,
      `Contacto: ${p.contacto || "sin contacto"}`,
      `Origen: ${p.origen}${p.origenDetalle ? ` · ${p.origenDetalle}` : ""}`,
      `Responsable: ${p.adminResponsableNombre ?? "sin asignar"}`,
      p.negocioNombre ? `Negocio: ${p.negocioNombre}` : "Sin negocio vinculado",
      "",
      `Próximo paso: ${p.proximoPaso || "sin definir"}`,
      p.proximoPasoEn ? `Para: ${fecha(p.proximoPasoEn)}` : "",
      p.notas ? `\nNotas:\n${p.notas.slice(0, 600)}` : "",
      `\nActualizado: ${fechaHora(p.updatedAt)}`,
    ]
      .filter(Boolean)
      .join("\n"),
    botones: botonesUrl([
      { texto: "Abrir prospectos", ruta: "/admin/prospectos" },
    ]),
  };
}

async function usuarios(resto: string): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const q = resto.trim();
  const where = q
    ? or(
        ilike(users.name, `%${q}%`),
        ilike(users.email, `%${q}%`),
        ilike(users.phone, `%${q}%`),
      )
    : undefined;

  const [filas, resumen] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        phone: users.phone,
        city: users.locationCity,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(10),
    db.execute<{ total: number; admins: number; owners: number }>(sql`
      SELECT count(*)::int AS total,
        count(*) FILTER (WHERE role = 'admin')::int AS admins,
        count(*) FILTER (WHERE role = 'owner')::int AS owners
      FROM users
    `),
  ]);

  const total = resumen.rows[0];
  const lineas = filas.map((u, i) => {
    const rol = u.role === "admin" ? "Admin" : u.role === "owner" ? "Negocio" : "Usuario";
    return `${i + 1}. ${u.name || "Sin nombre"} · ${rol}\n   ${u.email}${u.phone ? ` · ${u.phone}` : ""}`;
  });

  return {
    texto: [
      `👥 USUARIOS${q ? ` · «${q}»` : ""}`,
      "",
      `${total?.total ?? 0} cuentas · ${total?.owners ?? 0} negocios · ${total?.admins ?? 0} admins`,
      "",
      ...(lineas.length > 0 ? lineas : ["No hay cuentas que coincidan."]),
      "",
      "Escribe /usuario y un correo para ver el detalle.",
    ].join("\n"),
    botones: botonesUrl([{ texto: "Abrir usuarios", ruta: "/admin/usuarios" }]),
  };
}

async function usuario(resto: string): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const q = resto.trim();
  if (!q) {
    return {
      texto: "Escribe /usuario y un correo, nombre o teléfono.",
      botones: MENU_ADMIN,
    };
  }

  const [fila] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      phone: users.phone,
      city: users.locationCity,
      createdAt: users.createdAt,
      onboardingCompleted: users.onboardingCompleted,
      referralCode: users.referralCode,
      negocioId: places.id,
      negocio: places.name,
      reviewStatus: places.reviewStatus,
    })
    .from(users)
    .leftJoin(
      businessOwners,
      and(
        eq(businessOwners.userId, users.id),
        eq(businessOwners.role, "owner"),
      ),
    )
    .leftJoin(places, eq(places.id, businessOwners.placeId))
    .where(
      or(
        eq(users.email, q.toLowerCase()),
        ilike(users.name, `%${q}%`),
        ilike(users.phone, `%${q}%`),
      ),
    )
    .limit(1);

  if (!fila) {
    return {
      texto: `No encontré una cuenta que coincida con «${q}».`,
      botones: MENU_ADMIN,
    };
  }

  let pagado = 0;
  if (fila.negocioId) {
    const [suma] = await db
      .select({
        total: sql<number>`coalesce(sum(${pagos.montoCentavos}), 0)::int`,
      })
      .from(pagos)
      .where(
        and(eq(pagos.negocioId, fila.negocioId), eq(pagos.estado, "pagado")),
      );
    pagado = suma?.total ?? 0;
  }

  return {
    texto: [
      `👤 ${fila.name || "Sin nombre"}`,
      "",
      `${fila.email}`,
      `Rol: ${fila.role === "admin" ? "Administrador" : fila.role === "owner" ? "Dueño de negocio" : "Usuario"}`,
      fila.phone ? `Teléfono: ${fila.phone}` : "Sin teléfono",
      `Ciudad: ${fila.city || "sin ubicación"}`,
      `Alta: ${fechaHora(fila.createdAt)}`,
      `Onboarding: ${fila.onboardingCompleted ? "completo" : "pendiente"}`,
      fila.referralCode ? `Afiliado: ${fila.referralCode}` : "",
      "",
      fila.negocio
        ? `Negocio: ${fila.negocio} (${fila.reviewStatus ?? "sin estado"})`
        : "Sin negocio vinculado",
      fila.negocioId
        ? `Pagado histórico: ${usd(pagado)}`
        : "",
    ]
      .filter(Boolean)
      .join("\n"),
    botones: fila.negocioId
      ? botonesUrl([
          {
            texto: "Abrir negocio",
            ruta: `/admin/negocios/${fila.negocioId}/editar`,
          },
        ])
      : botonesUrl([{ texto: "Abrir usuarios", ruta: "/admin/usuarios" }]),
  };
}

async function negocios(resto: string): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const datos = await cargarNegociosAdmin({
    q: resto.trim(),
    pagina: "1",
  });

  const lineas = datos.filas.slice(0, 10).map(
    (n, i) =>
      [
        `${i + 1}. ${n.name} · ${n.plan.nombre}`,
        `${n.ubicacion} · ${n.pago.etiqueta}`,
        `Ficha ${n.ficha.pct} % · ${n.visitas30} visitas (30 d)`,
      ].join("\n"),
  );

  return {
    texto: [
      `🏢 NEGOCIOS${resto.trim() ? ` · «${resto.trim()}»` : ""}`,
      "",
      `${datos.total} en total${datos.paginas > 1 ? ` · página 1 de ${datos.paginas}` : ""}`,
      "",
      ...(lineas.length > 0 ? lineas : ["No hay negocios que coincidan."]),
    ].join("\n"),
    botones: botonesUrl([{ texto: "Abrir negocios", ruta: "/admin/negocios" }]),
  };
}

async function ingresos(): Promise<{ texto: string; botones: BotonAviso[][] }> {
  const d = await cargarIngresosAdmin();
  const cobros = d.cobros.slice(0, 5).map(
    (c, i) => `${i + 1}. ${c.negocio} · ${c.detalle}`,
  );

  return {
    texto: [
      `💰 INGRESOS · ${d.mes}`,
      "",
      `Facturado: ${usd(d.facturadoCentavos)}`,
      `≈ ${cup(d.facturadoCentavos, d.tasaCup)} · tasa ${d.tasaCup}`,
      `Recurrente esperado: ${usd(d.recurrenteCentavos)}`,
      `Comisiones: ${usd(d.comisionesCentavos)}`,
      `Neto: ${usd(d.netoCentavos)}`,
      "",
      `Negocios pagando: ${d.negociosPagando}`,
      ...d.porPlan.map(
        (p) => `• ${p.nombre}: ${p.negocios} · ${usd(p.montoCentavos)}`,
      ),
      ...(cobros.length > 0
        ? ["", `COBROS PENDIENTES (${d.cobros.length})`, ...cobros]
        : ["", "Sin cobros pendientes."]),
      d.afiliados.descuadre
        ? "\n⚠️ Las comisiones de afiliados no cuadran con los pagos referidos."
        : "",
    ]
      .filter(Boolean)
      .join("\n"),
    botones: botonesUrl([
      { texto: "Abrir ingresos", ruta: "/admin/ingresos" },
      { texto: "Abrir facturas", ruta: "/admin/facturas" },
    ]),
  };
}

async function facturas(resto: string): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const todas = await listarFacturas(resto.trim());
  const lineas = todas.slice(0, 8).map(
    (f, i) =>
      [
        `${i + 1}. ${f.negocioNombre} · ${f.precioUsd} USD`,
        `${FACTURA_ESTADO[f.estado]?.etiqueta ?? f.estado} · ${fecha(f.creadoEn)}`,
        f.numeroFactura ? `Factura #${f.numeroFactura}` : "Sin número",
      ].join("\n"),
  );

  return {
    texto: [
      `🧾 FACTURAS${resto.trim() ? ` · «${resto.trim()}»` : ""}`,
      "",
      ...(lineas.length > 0
        ? lineas
        : ["No hay facturas que coincidan."]),
      "",
      `${todas.length} en total.`,
    ].join("\n"),
    botones: botonesUrl([{ texto: "Abrir facturas", ruta: "/admin/facturas" }]),
  };
}

async function soporte(): Promise<{ texto: string; botones: BotonAviso[][] }> {
  const datos = await cargarSoporteAdmin();
  const lineas = datos.tickets.slice(0, 8).map(
    (t, i) =>
      [
        `${i + 1}. ${t.subject}`,
        `${t.userSnapshot?.name ?? t.email} · ${t.status === "open" ? "abierto" : "en curso"} · ${fechaHora(t.createdAt)}`,
      ].join("\n"),
  );

  return {
    texto: [
      "🎧 SOPORTE",
      "",
      `Abiertas: ${datos.abiertas} · Sin asignar: ${datos.sinAsignar} · Mías: ${datos.mias}`,
      datos.tiempoMedioRespuesta
        ? `Tiempo medio de respuesta: ${datos.tiempoMedioRespuesta.minutos} min`
        : "Sin datos de tiempo de respuesta",
      "",
      ...(lineas.length > 0
        ? lineas
        : ["No hay conversaciones abiertas."]),
    ].join("\n"),
    botones: botonesUrl([{ texto: "Abrir soporte", ruta: "/admin/soporte" }]),
  };
}

async function diagnostico(): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const desde = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const filas = await db
    .select({
      id: diagnosticos.id,
      datos: diagnosticos.datos,
      creadoEn: diagnosticos.creadoEn,
      tipo: diagnosticos.tipo,
    })
    .from(diagnosticos)
    .where(
      and(
        inArray(diagnosticos.tipo, ["error", "api_error", "servidor", "mapa_error"]),
        gte(diagnosticos.creadoEn, desde),
      ),
    )
    .orderBy(desc(diagnosticos.creadoEn))
    .limit(400);

  const grupos = agruparErrores(
    filas
      .filter((f) => f.tipo !== "mapa_error")
      .map((f) => ({
        id: f.id,
        datos: f.datos ?? {},
        creadoEn: f.creadoEn,
      })),
  );

  const porTipo = new Map<string, number>();
  for (const fila of filas) {
    porTipo.set(fila.tipo, (porTipo.get(fila.tipo) ?? 0) + 1);
  }

  const bloques = grupos.slice(0, 6).map((g, i) =>
    [
      `${i + 1}. ${g.severidad === "alta" ? "🔴" : g.severidad === "media" ? "🟠" : "🟡"} ${g.titulo}`,
      `${g.casos} casos · ${g.sesiones} sesiones · ${g.ultima ? fechaHora(g.ultima) : "sin fecha"}`,
      g.rutas.length > 0 ? `Ruta: ${g.rutas.join(", ")}` : "",
      `Causa: ${g.causa}`,
      ...g.pilas.slice(0, 1).map((p) => `Pila: ${p.split("\n").slice(0, 3).join(" | ")}`),
    ]
      .filter(Boolean)
      .join("\n"),
  );

  return {
    texto: [
      "🚨 DIAGNÓSTICO · últimas 24 h",
      "",
      `Errores ${porTipo.get("error") ?? 0} · Peticiones ${porTipo.get("api_error") ?? 0} · Servidor ${porTipo.get("servidor") ?? 0} · Mapa ${porTipo.get("mapa_error") ?? 0}`,
      `Total: ${filas.length}`,
      "",
      ...(bloques.length > 0
        ? bloques
        : ["Sin fallos registrados en las últimas 24 horas."]),
      "",
      "El detalle completo y las pilas están en Diagnóstico.",
    ].join("\n"),
    botones: botonesUrl([
      { texto: "Abrir Diagnóstico", ruta: "/admin/diagnostico" },
    ]),
  };
}

async function publicaciones(): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const semana = semanaDe(new Date());
  const filas = await db
    .select({
      id: publicacionesTabla.id,
      estado: publicacionesTabla.estado,
      createdAt: publicacionesTabla.createdAt,
      negocio: places.name,
    })
    .from(publicacionesTabla)
    .innerJoin(places, eq(places.id, publicacionesTabla.negocioId))
    .where(eq(publicacionesTabla.semana, semana))
    .orderBy(desc(publicacionesTabla.createdAt));

  const pendientes = filas.filter((f) => f.estado !== "publicada");
  const lineas = pendientes.slice(0, 8).map(
    (f, i) => `${i + 1}. ${f.negocio} · ${f.estado} · ${fecha(f.createdAt)}`,
  );

  return {
    texto: [
      `📣 PUBLICACIONES · semana ${semana}`,
      "",
      `${filas.length} en la semana · ${pendientes.length} sin publicar`,
      "",
      ...(lineas.length > 0 ? lineas : ["Todo publicado esta semana."]),
    ].join("\n"),
    botones: botonesUrl([
      { texto: "Abrir publicaciones", ruta: "/admin/publicaciones" },
    ]),
  };
}

async function analytics(): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const desde = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const resumen = await db.execute<{
    busquedas: number;
    sin_resultado: number;
    visitas: number;
    impresiones: number;
    usuarios: number;
  }>(sql`
    SELECT
      coalesce(sum(searches), 0)::int AS busquedas,
      coalesce(sum(no_result_searches), 0)::int AS sin_resultado,
      coalesce(sum(business_views), 0)::int AS visitas,
      coalesce(sum(business_impressions), 0)::int AS impresiones,
      coalesce(sum(new_users), 0)::int AS usuarios
    FROM analytics_daily
    WHERE day >= ${desde}
  `);
  const r = resumen.rows[0];

  return {
    texto: [
      "📈 ANALYTICS · últimos 7 días",
      "",
      `Búsquedas: ${r?.busquedas ?? 0}`,
      `Sin resultado: ${r?.sin_resultado ?? 0}`,
      `Visitas a fichas: ${r?.visitas ?? 0}`,
      `Impresiones: ${r?.impresiones ?? 0}`,
      `Usuarios nuevos: ${r?.usuarios ?? 0}`,
      "",
      "El desglose por provincia, categoría y embudo está en Analytics.",
    ].join("\n"),
    botones: botonesUrl([{ texto: "Abrir Analytics", ruta: "/admin/analytics" }]),
  };
}

async function afiliados(): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const lista = await listarAfiliados();
  const lineas = lista.slice(0, 8).map(
    (a, i) =>
      `${i + 1}. ${a.nombre || a.email} · ${a.codigo ?? "sin código"}\n   ${a.ciudad || "sin ciudad"} · alta ${fecha(a.creado)}`,
  );

  return {
    texto: [
      `🤝 AFILIADOS · ${lista.length}`,
      "",
      ...(lineas.length > 0 ? lineas : ["Todavía no hay afiliados."]),
      "",
      "Comisiones y pagos por referido están en Afiliados.",
    ].join("\n"),
    botones: botonesUrl([{ texto: "Abrir afiliados", ruta: "/admin/afiliados" }]),
  };
}

async function planes(): Promise<{ texto: string; botones: BotonAviso[][] }> {
  const cat = await cargarCatalogo();
  const packs = Object.values(cat.packs).sort((a, b) => a.orden - b.orden);
  const lineas = packs.map(
    (p) =>
      `• ${p.nombre}: ${USD.format(p.usd)} USD · ${cupDeCentavos(
        Math.round(p.usd * 100),
        cat.tasaCup,
      ).toLocaleString("es-CU")} CUP`,
  );

  return {
    texto: [
      "💵 PLANES Y PRECIOS",
      "",
      ...lineas,
      "",
      `Tasa: ${cat.tasaCup} CUP/USD (${cat.tasaCupFuente})`,
      `Prueba: ${cat.ofertas.pruebaGratis.dias} días`,
      `Límite de productos en Gratis: ${cat.limiteProductos}`,
      "",
      "El editor completo está en Planes y precios.",
    ].join("\n"),
    botones: botonesUrl([{ texto: "Abrir planes", ruta: "/admin/planes" }]),
  };
}

async function actividad(): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const filas = await db
    .select({
      resumen: adminActividad.resumen,
      admin: adminActividad.adminNombre,
      creadoEn: adminActividad.creadoEn,
    })
    .from(adminActividad)
    .orderBy(desc(adminActividad.creadoEn))
    .limit(10);

  return {
    texto: [
      "🕘 ACTIVIDAD · últimos cambios",
      "",
      ...(filas.length > 0
        ? filas.map(
            (f, i) =>
              `${i + 1}. ${f.resumen}\n   ${f.admin} · ${fechaHora(f.creadoEn)}`,
          )
        : ["Sin actividad registrada."]),
    ].join("\n"),
    botones: botonesUrl([{ texto: "Abrir actividad", ruta: "/admin/actividad" }]),
  };
}

async function secciones(): Promise<{
  texto: string;
  botones: BotonAviso[][];
}> {
  const lineas: string[] = [];
  const botones: BotonAviso[][] = [];
  for (const grupo of ADMIN_NAV) {
    lineas.push(grupo.titulo.toUpperCase());
    for (const item of grupo.items) {
      lineas.push(`• ${item.label}: ${urlAdmin(item.href)}`);
    }
    lineas.push("");
  }

  const principales = ADMIN_NAV.flatMap((grupo) => grupo.items).slice(0, 10);
  for (let i = 0; i < principales.length; i += 2) {
    const fila = principales.slice(i, i + 2).map((item) => ({
      text: item.label,
      url: urlAdmin(item.href),
    }));
    botones.push(fila);
  }

  return {
    texto: [
      "☰ TODAS LAS SECCIONES",
      "",
      ...lineas,
      "También puedes escribir el nombre de una sección.",
    ].join("\n"),
    botones,
  };
}
