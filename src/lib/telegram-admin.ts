/**
 * Reglas puras del modo administración del bot de Telegram.
 *
 * El bot es el mismo que usan los dueños: lo que cambia es el vínculo del chat.
 * Un chat de `telegram_admin_vinculos` entra aquí antes de resolver ningún
 * negocio, así que puede consultar el panel sin tener una ficha asignada.
 *
 * Este archivo no toca la base ni la red. Lo que se puede probar sin levantar
 * nada —qué comando es, cómo se lee el `/start` de administración y cómo se
 * recortan las alertas— vive aquí; las consultas están en
 * `telegram-admin-server.ts`.
 */

import { limpiarMensaje, limpiarRuta } from "@/lib/diagnostico/errores";

/** Prefijo del payload de `/start`: distingue un código de admin de uno de negocio. */
export const ADMIN_START_PREFIX = "adm_";

/** Tope de Telegram, con margen para no rozar los 4096 bytes. */
export const ADMIN_MAX_CHARS = 3900;

/** Lo que puede hacer el agente, en el orden en que se enseña. */
export const COMANDOS_ADMIN = {
  panel: "Resumen del día: pendientes, dinero y fallos.",
  pendientes: "La bandeja de lo que espera a una persona.",
  solicitudes: "Altas de negocios y proyectos sin revisar.",
  prospectos: "El embudo y la ficha de cada prospecto.",
  usuarios: "Busca cuentas por nombre, correo o teléfono.",
  negocios: "Fichas, planes y estado de pago.",
  ingresos: "Facturado, recurrente y cobros pendientes.",
  facturas: "Propuestas, facturas y su estado.",
  soporte: "Conversaciones abiertas.",
  diagnostico: "Fallos recientes con su detalle.",
  publicaciones: "La cola de publicaciones de la semana.",
  analytics: "Visitas y búsquedas de los últimos días.",
  afiliados: "Referidos y comisiones del mes.",
  planes: "El catálogo y los precios vigentes.",
  actividad: "Los últimos cambios del equipo.",
  secciones: "Todas las secciones del panel, con su enlace.",
  ayuda: "Esta lista.",
} as const;

export type ComandoAdmin = keyof typeof COMANDOS_ADMIN;

export function esComandoAdmin(valor: string): valor is ComandoAdmin {
  return valor in COMANDOS_ADMIN;
}

/**
 * La lista que Telegram pinta en el menú del chat de administración.
 *
 * Se registra con ámbito de chat al vincular, no global: los dueños siguen
 * viendo sus comandos de carta y los administradores ven estos. `start` no va
 * en la lista porque Telegram ya lo trae.
 */
export function comandosTelegramAdmin(): Array<{
  command: string;
  description: string;
}> {
  return Object.entries(COMANDOS_ADMIN).map(([command, description]) => ({
    command,
    description,
  }));
}

/** El comando escrito con barra, sin mencionar el bot. */
export function parseComandoAdmin(
  texto: string,
): { comando: string; resto: string } | null {
  const partes = texto.trim().split(/\s+/);
  const primero = partes[0];
  if (!primero?.startsWith("/")) return null;
  const comando = (primero.slice(1).split("@")[0] ?? "").toLowerCase();
  if (!comando) return null;
  return {
    comando,
    resto: texto.trim().slice(primero.length).trim(),
  };
}

/** Sin acentos, en minúsculas y con un solo espacio: para leer texto libre. */
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Un mensaje sin barra que en realidad es una consulta del panel.
 *
 * El administrador escribe «pendientes» o «cómo va el dinero» mucho más de lo
 * que recuerda comandos. Se reconocen frases cortas y claras; lo que no esté
 * aquí recibe la ayuda, no una llamada al modelo.
 */
export function comandoAdminDeTexto(texto: string): ComandoAdmin | null {
  const t = normalizar(texto);
  if (!t) return null;

  if (/^(menu|ayuda|comandos|que puedes hacer|opciones)$/.test(t)) return "ayuda";
  if (/^(panel|inicio|resumen|hoy|como va todo|como vamos|estado)$/.test(t)) {
    return "panel";
  }
  if (/^(pendientes|bandeja|que hay pendiente|que toca hoy)$/.test(t)) {
    return "pendientes";
  }
  if (/^(solicitudes|altas|negocios pendientes|por aprobar)$/.test(t)) {
    return "solicitudes";
  }
  if (/^(prospectos|embudo|leads)$/.test(t)) return "prospectos";
  if (/^(usuarios|cuentas|clientes)$/.test(t)) return "usuarios";
  if (/^(negocios|fichas|negocios activos)$/.test(t)) return "negocios";
  if (
    /^(ingresos|dinero|pagos|cobros|facturacion|como va el dinero|como va la caja)$/.test(
      t,
    )
  ) {
    return "ingresos";
  }
  if (/^(facturas|propuestas)$/.test(t)) return "facturas";
  if (/^(soporte|tickets|conversaciones)$/.test(t)) return "soporte";
  if (
    /^(diagnostico|fallos|errores|alertas|problemas|hay fallos|que falla|algo falla)$/.test(
      t,
    )
  ) {
    return "diagnostico";
  }
  if (/^(publicaciones|cola|semana)$/.test(t)) return "publicaciones";
  if (/^(analytics|analitica|visitas|busquedas|estadisticas)$/.test(t)) {
    return "analytics";
  }
  if (/^(afiliados|referidos|comisiones)$/.test(t)) return "afiliados";
  if (/^(planes|precios|catalogo)$/.test(t)) return "planes";
  if (/^(actividad|historial|cambios)$/.test(t)) return "actividad";
  if (/^(secciones|todo|indice|navegacion)$/.test(t)) return "secciones";
  return null;
}

/**
 * El código de un `/start adm_XXXXXX`. Devuelve `null` si el payload no es de
 * administración o no tiene la forma de un código.
 *
 * No se consulta la base aquí: un texto que no puede ser un código no merece
 * una consulta. La forma se valida otra vez al canjearlo.
 */
export function codigoAdminDeStart(payload: string): string | null {
  const limpio = payload.trim();
  if (!limpio.toLowerCase().startsWith(ADMIN_START_PREFIX)) return null;
  const codigo = limpio.slice(ADMIN_START_PREFIX.length).trim().toUpperCase();
  if (codigo.length !== 6) return null;
  /* Sin I ni O: se confunden con 1 y 0 al teclearlos en el móvil. */
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(codigo)) return null;
  return codigo;
}

/** Recorta por puntos de código para no partir un emoji por la mitad. */
export function recortarAdmin(texto: string, max = ADMIN_MAX_CHARS): string {
  const puntos = Array.from(texto);
  if (puntos.length <= max) return texto;
  return `${puntos.slice(0, max - 1).join("")}…`;
}

/** El saludo del chat recién vinculado. */
export function textoBienvenidaAdmin(nombre: string): string {
  return [
    "✅ Chat de administración vinculado",
    "",
    `Hola, ${nombre}. Desde aquí puedes consultar el panel sin abrir el navegador.`,
    "",
    "Te llegarán solas las alertas de fallos y las solicitudes nuevas.",
    "Escribe /ayuda para ver todo lo que puedo darte, o toca un botón.",
  ].join("\n");
}

/** La ayuda, agrupada como la navegación del panel. */
export function textoAyudaAdmin(): string {
  return [
    "🛠 AGENTE DE ADMINISTRACIÓN",
    "",
    "HOY",
    "• /panel — resumen de pendientes, dinero y fallos",
    "• /pendientes — la bandeja de lo que espera a una persona",
    "• /solicitudes — altas de negocios y proyectos sin revisar",
    "",
    "NEGOCIO",
    "• /negocios — fichas, planes y estado de pago",
    "• /ingresos — facturado, recurrente y cobros",
    "• /facturas — propuestas y facturas",
    "• /afiliados — referidos y comisiones",
    "",
    "CRECIMIENTO",
    "• /prospectos — embudo y fichas",
    "• /usuarios — busca cuentas",
    "• /analytics — visitas y búsquedas",
    "• /publicaciones — cola de la semana",
    "",
    "SISTEMA",
    "• /diagnostico — fallos con su detalle",
    "• /actividad — últimos cambios del equipo",
    "• /planes — catálogo y precios",
    "• /secciones — todas las secciones con enlace",
    "",
    "También entiendo «pendientes», «cómo va el dinero» o «hay fallos».",
  ].join("\n");
}

/** La portada del bot: botones que llevan a los comandos más usados. */
export const BOTONES_ADMIN: ReadonlyArray<
  ReadonlyArray<
    { text: string; callback_data: string } | { text: string; url: string }
  >
> = [
  [
    { text: "📊 Panel", callback_data: "adm:cmd:panel" },
    { text: "📥 Pendientes", callback_data: "adm:cmd:pendientes" },
  ],
  [
    { text: "🏢 Negocios", callback_data: "adm:cmd:negocios" },
    { text: "💰 Ingresos", callback_data: "adm:cmd:ingresos" },
  ],
  [
    { text: "🧾 Facturas", callback_data: "adm:cmd:facturas" },
    { text: "🚨 Diagnóstico", callback_data: "adm:cmd:diagnostico" },
  ],
  [
    { text: "👥 Usuarios", callback_data: "adm:cmd:usuarios" },
    { text: "🎯 Prospectos", callback_data: "adm:cmd:prospectos" },
  ],
  [{ text: "☰ Todas las secciones", callback_data: "adm:cmd:secciones" }],
];

/* ── alertas ────────────────────────────────────────────────────────────── */

export interface DatosFalloAdmin {
  tipo: "servidor" | "api" | "cliente" | "mapa";
  mensaje: string;
  ruta?: string | null;
  metodo?: string | null;
  usuario?: string | null;
  negocio?: string | null;
  plataforma?: string | null;
  version?: string | null;
  pila?: string | null;
  casos?: number | null;
}

const ETIQUETA_FALLO: Record<DatosFalloAdmin["tipo"], string> = {
  servidor: "SERVIDOR",
  api: "PETICIÓN",
  cliente: "CLIENTE",
  mapa: "MAPA",
};

/**
 * El mensaje que recibe el administrador cuando algo falla.
 *
 * Va en texto plano —sin `parse_mode`— porque los mensajes de error traen
 * `<`, `>` y `&` con facilidad. Se limpia con las mismas reglas que
 * `diagnosticos` para no mandar correos, teléfonos ni tokens al chat.
 */
export function textoAlertaFallo(datos: DatosFalloAdmin): string {
  const lineas = [
    `🚨 FALLO · ${ETIQUETA_FALLO[datos.tipo]}`,
    "",
    datos.metodo && datos.ruta
      ? `${datos.metodo.toUpperCase()} ${limpiarRuta(datos.ruta)}`
      : datos.ruta
        ? limpiarRuta(datos.ruta)
        : "Sin ruta",
    limpiarMensaje(datos.mensaje, 900),
  ];

  if (datos.casos && datos.casos > 1) {
    lineas.push(`Se repitió ${datos.casos} veces en la última hora.`);
  }

  const contexto: string[] = [];
  if (datos.usuario) contexto.push(`Usuario: ${datos.usuario}`);
  if (datos.negocio) contexto.push(`Negocio: ${datos.negocio}`);
  if (datos.plataforma) contexto.push(`Plataforma: ${datos.plataforma}`);
  if (datos.version) contexto.push(`Versión: ${datos.version}`);
  if (contexto.length > 0) lineas.push("", ...contexto);

  if (datos.pila) {
    const pila = datos.pila
      .split("\n")
      .slice(0, 8)
      .map((linea) => linea.trim())
      .filter(Boolean)
      .join("\n");
    if (pila) lineas.push("", "Pila:", recortarAdmin(pila, 1200));
  }

  lineas.push("", "Míralo en el panel → Diagnóstico");
  return recortarAdmin(lineas.join("\n"));
}

export interface DatosSolicitudAdmin {
  tipo: "negocio" | "proyecto" | "soporte" | "pago" | "landing";
  titulo: string;
  detalle: string;
  enlace?: string | null;
}

const ETIQUETA_SOLICITUD: Record<DatosSolicitudAdmin["tipo"], string> = {
  negocio: "NUEVO NEGOCIO",
  proyecto: "NUEVO PROYECTO",
  soporte: "NUEVO TICKET DE SOPORTE",
  pago: "PAGO POR CONFIRMAR",
  landing: "SOLICITUD DESDE LA LANDING",
};

/** El aviso de una solicitud nueva, con el enlace directo a su sección. */
export function textoNuevaSolicitud(datos: DatosSolicitudAdmin): string {
  return recortarAdmin(
    [
      `📥 ${ETIQUETA_SOLICITUD[datos.tipo]}`,
      "",
      datos.titulo,
      datos.detalle,
      ...(datos.enlace ? ["", datos.enlace] : []),
    ].join("\n"),
  );
}
