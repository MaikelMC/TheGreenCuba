/**
 * Planes, módulos y permisos: la **única** fuente de verdad.
 *
 * Este archivo es puro a propósito —no importa la base de datos— porque lo leen
 * los dos lados: el servidor para decidir qué se permite, y el navegador para
 * pintar el candado sobre lo que no. Si el mapa viviera en dos sitios, el día
 * que uno cambie el otro seguiría enseñando una cerradura que ya no
 * corresponde, o —peor— dejaría de enseñarla sobre algo que sí está cerrado.
 *
 * El modelo tiene **tres piezas**, no una escalera de planes:
 *
 * - **Gratis**: lo que ya tiene cualquiera que aparezca en La Verde.
 * - **Módulos sueltos**: cada uno se contrata por su cuenta y trae sus
 *   funciones. Se pagan al mes y cada uno tiene su propia vigencia.
 * - **Packs**: una lista de funciones con descuento. `pro` es todo lo de
 *   Esencial y Publicidad Max más el asistente. Cada pack **nombra sus
 *   funciones** en vez de componerse de módulos.
 *
 * Un pack y un módulo no se excluyen: un negocio puede tener Esencial y además
 * contratar Facebook o el asistente suelto. La función entra si **cualquiera**
 * de las piezas contratadas la trae.
 *
 * La regla que gobierna todo esto: **un plan no borra datos**. Bajar de plan
 * solo deja de permitir y de enseñar; lo que el negocio ya escribió se queda
 * donde está y vuelve a aparecer si vuelve a subir.
 *
 * ── El catálogo ──────────────────────────────────────────────────────────────
 *
 * Lo que sigue son los **valores por defecto** de todo esto —precios, nombres,
 * lemas, textos, qué funciones trae cada pieza—. Viven aquí en código y
 * `CATALOGO` los expone como un objeto plano; la administración puede pisarlos
 * desde `/admin/planes` y lo que llega entonces es ese mismo objeto con los
 * campos cambiados (`src/lib/catalogo-server.ts`).
 *
 * Lo que **no** se puede pisar son las **claves**: `Funcion`, `ClaveModulo` y
 * `Pack` siguen siendo uniones literales derivadas de estos literales, porque
 * cada clave tiene código detrás (`qr_sin_marca` existe porque hay una consulta
 * que la mira). Solo se editan sus valores.
 *
 * Todas las funciones puras reciben el catálogo como **último parámetro con
 * valor por defecto `CATALOGO`**, así que quien no lo pase sigue leyendo el de
 * por defecto y no hay que tocar ni una llamada para que compile.
 */

/* ── Las funciones ──────────────────────────────────────────────────────────
   El catálogo entero, cada una con su texto —para el dueño— y su bandera
   `disponible`. Una función con `disponible: false` se sigue enseñando en la
   tarjeta, con la etiqueta «Próximamente»: se vende desde ya, pero el candado
   no se abre hasta que exista de verdad. */

export const FUNCIONES = {
  /* Gratis: lo que ya tiene cualquiera que aparezca en La Verde. */
  pin: { texto: "Pin en el mapa de La Verde", disponible: true, beneficio: "Te encuentran en el mapa quienes buscan cerca de ti." },
  perfil: { texto: "Ficha de negocio completa", disponible: true, beneficio: "Horario, contacto, monedas y reseñas a la vista, sin que te pregunten." },
  menu_qr: {
    texto: "Catálogo online (limitado a 15 productos)",
    disponible: true,
    beneficio: "Enseñas lo que vendes con una carta online, hasta 15 productos.",
  },
  fotos_productos: { texto: "Fotos en tus productos y servicios", disponible: true, beneficio: "Ven el producto antes de pedirlo." },
  busqueda_ia: {
    texto: "Búsquedas con IA para encontrar tu negocio",
    disponible: true,
    beneficio: "Apareces cuando alguien le pregunta a la IA qué hay cerca.",
  },
  energia_respaldo: {
    texto: "Indicador si tienes respaldo energético",
    disponible: true,
    beneficio: "Quien busca dónde hay corriente sabe que contigo sí.",
  },
  stats_resumen: { texto: "Contador de visitas del mes", disponible: true, beneficio: "Sabes cuánta gente miró tu ficha este mes." },

  /* Menú Pro. */
  qr_sin_marca: {
    texto: "QR con tu nombre, sin la marca de La Verde",
    disponible: true,
    beneficio: "Un QR con tu nombre para pegar en la mesa o en la puerta.",
  },
  fotos_ilimitadas: {
    texto: "Productos y fotos ilimitados",
    disponible: true,
    beneficio: "Toda tu carta online, sin tope de productos ni de fotos.",
  },
  hoy_hay: { texto: "«Hoy hay»: marca lo agotado o lo disponible", disponible: true, beneficio: "Marcas lo agotado y nadie te pide lo que no tienes." },
  tasa_del_dia: {
    texto: "Precios con tasa del día en CUP",
    disponible: true,
    beneficio: "Pones el precio en USD y el CUP se ajusta solo a la tasa.",
  },

  /* Pedidos y reservas. */
  whatsapp_pedido: {
    texto: "Pedidos conectados al catálogo online",
    disponible: true,
    beneficio: "El pedido te llega por WhatsApp ya escrito, con la dirección.",
  },
  reservas_whatsapp: {
    texto: "Reservas conectadas al catálogo online",
    disponible: true,
    beneficio: "Las reservas te llegan ordenadas y sin pasarte del aforo.",
  },
  zonas_domicilio: {
    texto: "Zonas y costo de domicilio",
    disponible: true,
    beneficio: "El cliente sabe cuánto cuesta el envío antes de pedir.",
  },
  horario_cocina: {
    texto: "Horario y pausa de cocina para pedidos a domicilio",
    disponible: true,
    beneficio: "Los pedidos entran solo cuando puedes atenderlos.",
  },
  pedidos_programados: {
    texto: "Pedidos programados por franja horaria",
    disponible: true,
    beneficio: "Te piden para mañana o para la hora que te conviene.",
  },
  cliente_frecuente: {
    texto: "Tarjeta de sellos para clientes frecuentes",
    disponible: true,
    beneficio: "Los que repiten tienen un motivo para volver.",
  },

  /* Visibilidad. */
  verificado: { texto: "Sello de negocio verificado", disponible: true, beneficio: "Un sello que da confianza a quien todavía no te conoce." },
  prioridad_ia: {
    texto: "Prioridad en las recomendaciones con IA",
    disponible: true,
    beneficio: "Sales antes cuando la IA recomienda negocios.",
  },
  stats_basicas: { texto: "Estadísticas de visitas y llamadas", disponible: true, beneficio: "Ves cuántos miran tu ficha y cuántos te llaman." },

  /* Facebook. La segunda es el mismo permiso con otro ritmo: quien tiene tres a
     la semana publica igual que quien tiene una, así que la trae también, y lo
     que cambia es el tope. Se enseña una sola vez —ver `ListaFunciones`—. */
  publicaciones_fb: {
    texto: "1 publicación a la semana en grupos de Facebook",
    disponible: true,
    beneficio: "Tu negocio en los grupos de tu zona cada semana, sin escribir el post.",
  },
  publicaciones_fb_3: {
    texto: "3 publicaciones a la semana en grupos de Facebook",
    disponible: true,
    beneficio: "Tres veces por semana en los grupos de tu zona.",
  },

  /* Eventos. Todavía no existe: se enseña con «Próximamente». */
  eventos: { texto: "Crear o promocionar eventos", disponible: false },

  /* Marketing activo. */
  flyers: { texto: "Flyers automáticos, hasta 10 al mes", disponible: false },
  ofertas_flash: {
    texto: "Sección de Ofertas/Nuevos productos dentro del catálogo",
    disponible: true,
    beneficio: "Tus ofertas y novedades salen primero en la carta.",
  },
  seguidores: {
    texto: "Avisos a los usuarios conectados con tu negocio sobre tus novedades",
    disponible: true,
    beneficio: "Quien sigue tu negocio se entera de lo nuevo sin buscarte.",
  },

  /* Asistente. Las dos puertas van separadas: el bot se vincula y actualiza la
     carta con comandos y botones sin gastar modelo (`telegram_menu`), y la capa
     de IA —entender frases libres— es lo que suma `asistente_ia`. */
  telegram_menu: {
    texto: "Actualiza tu menú desde Telegram en tiempo real",
    disponible: true,
    beneficio: "Cambias la carta desde el móvil, con botones.",
  },
  asistente_ia: {
    texto: "Asistente de IA por Telegram conectado a tu negocio",
    disponible: true,
    beneficio: "Le escribes «se acabó el pan» y la carta se actualiza.",
  },

  /* Exclusivo de Pro. `ranking` y `stats_completas` no tienen código detrás:
     ninguna consulta ni pantalla las mira. Hasta que existan son
     «Próximamente» y no entran en ningún pack: no se cobra lo que no se da. */
  ranking: { texto: "Ranking mensual con descuento", disponible: false },
  stats_completas: {
    texto: "Estadísticas completas y comparativas",
    disponible: false,
  },
  soporte_prioritario: {
    texto: "Soporte prioritario por WhatsApp",
    disponible: true,
    beneficio: "Te atendemos primero por WhatsApp.",
  },

  /* Se vende con Eventos; todavía no existe. */
  destacado_semana: {
    texto: "Destacar tu pin en el mapa durante el evento",
    disponible: false,
  },
  cupones_whatsapp: { texto: "Cupones por WhatsApp", disponible: false },
  reporte_mensual: {
    texto: "Reporte mensual de resultados",
    disponible: false,
  },
} as const satisfies Record<
  string,
  { texto: string; disponible: boolean; beneficio?: string }
>;

/** Cualquier función del catálogo. */
export type Funcion = keyof typeof FUNCIONES;

/** Lo que ya tiene cualquiera que aparezca en La Verde. */
export const GRATIS: readonly Funcion[] = [
  "pin",
  "perfil",
  "menu_qr",
  /* Gratis enseña fotos: el tope son 10 (`FOTOS_GRATIS`). Sin esta función en
     la lista, la ficha perdía las fotos de los productos en el plan gratuito. */
  "fotos_productos",
  "busqueda_ia",
  "energia_respaldo",
  /* «Contador de visitas del mes»: también es de Gratis, y sin estar en la
     lista no lo veía ningún negocio. */
  "stats_resumen",
];

/* ── Los módulos sueltos ────────────────────────────────────────────────────
   Cada uno con su precio y sus funciones. Se contrata uno a uno y no dependen
   entre ellos: nada de «para tener X hace falta Y». */

export const MODULOS = {
  menu_pro: {
    nombre: "Menú Pro",
    lema: "Tu carta, sin nuestra marca.",
    texto: [
      "QR listo para imprimir como sticker",
      "Productos ilimitados",
      "Sección de Ofertas/Nuevos productos dentro del catálogo",
    ].join("\n"),
    usd: 1,
    /* `hoy_hay` va aquí: el bloque de arriba lo agrupa con estas dos bajo «Menú
       Pro» y `disponibilidad-server` lo dice al comprobar el plan. Faltaba en la
       lista, y eso dejaba la función sin concederla nadie: el candado no se
       abría ni contratando el módulo. */
    funciones: ["qr_sin_marca", "fotos_ilimitadas", "ofertas_flash", "hoy_hay", "tasa_del_dia"],
  },
  pedidos_reservas: {
    nombre: "Reservas y pedidos",
    lema: "Que te pidan sin preguntar.",
    texto: [
      "Todo el Menú Pro",
      "Flujo de pedidos por WhatsApp conectados a tu Menú",
      "Apartado de reservas por capacidad en tu local",
      "Horario de cocina y pausa manual para pedidos",
    ].join("\n"),
    usd: 1.5,
    funciones: [
      "qr_sin_marca",
      "fotos_ilimitadas",
      "ofertas_flash",
      "hoy_hay",
      "tasa_del_dia",
      "whatsapp_pedido",
      "reservas_whatsapp",
      "zonas_domicilio",
      "horario_cocina",
    ],
  },
  facebook: {
    nombre: "Facebook",
    lema: "Tu negocio en los grupos de tu zona.",
    texto: [
      "Generar texto del post con IA",
      "Utilizar los productos de tu catálogo como referencia para el contenido del post",
      "1 publicación por semana",
    ].join("\n"),
    usd: 1,
    /* Sin `flyers`: sigue en «Próximamente» y un módulo no cobra lo que no da. */
    funciones: ["publicaciones_fb"],
  },
  facebook_3: {
    nombre: "Facebook ×3",
    lema: "Tres veces más veces visto.",
    texto: [
      "Generar texto del post con IA",
      "Utilizar los productos de tu catálogo como referencia para el contenido del post",
      "3 publicaciones por semana",
    ].join("\n"),
    usd: 3,
    funciones: ["publicaciones_fb", "publicaciones_fb_3"],
  },
  eventos: {
    nombre: "Eventos",
    lema: "Llena lo que montes.",
    texto: [
      "Crea eventos de tu negocio por rango de fechas",
      "Promoción por nuestros canales oficiales",
      "Avisos a tus usuarios recurrentes",
      "Destacar pin en el mapa durante el evento",
    ].join("\n"),
    usd: 3,
    funciones: ["eventos", "seguidores", "destacado_semana"],
  },
  pedidos_programados: {
    nombre: "Pedidos programados",
    lema: "Que te pidan para cuando puedes.",
    texto: [
      "Programa pedidos por franja horaria (hoy y días siguientes)",
      "Código corto en cada pedido para cruzar con WhatsApp",
      "Recordatorio por Telegram antes de cada pedido",
      "Requiere el módulo Reservas y pedidos",
    ].join("\n"),
    usd: 1,
    funciones: ["pedidos_programados"] as const,
  },
  cliente_frecuente: {
    nombre: "Cliente frecuente",
    lema: "Su tarjeta de sellos, ahora en el móvil.",
    texto: [
      "Tarjeta de sellos digital para tus clientes de siempre",
      "Sellos desde el panel para quien compra en tu local",
      "Con Reservas y pedidos, el sello se suma solo al entregar el pedido",
      "Premios por cantidad de compras, canje y ajustes",
      "Pasa a digital las tarjetas impresas que ya usas",
    ].join("\n"),
    usd: 1.5,
    funciones: ["cliente_frecuente"],
  },
  /* El agente en dos piezas. La de botones va primero: es la entrada barata y
     la que nombra el candado de `telegram_menu` (moduloDe elige la más barata). */
  telegram_botones: {
    nombre: "Agente de Telegram",
    lema: "Tu menú desde el móvil, con botones.",
    texto: [
      "Consulta y edita tu menú de forma instantánea",
      "Actualiza el estado de tu negocio",
      "Todo con una interfaz de botones dentro del agente, sin escribir",
    ].join("\n"),
    usd: 1,
    funciones: ["telegram_menu"],
  },
  /* La clave se queda como `asistente_telegram` y no se renombra: las
     suscripciones guardan la clave en `suscripciones.modulos`, y cambiarla
     dejaría sin el módulo a quien ya lo pagó. */
  asistente_telegram: {
    nombre: "Agente de Telegram (IA)",
    lema: "Escríbele como a una persona.",
    texto: [
      "Todo lo del agente con botones",
      "Lee tus mensajes en lenguaje natural: «se acabó el pan», «sube el café a 150»",
      "IA para realizar consultas sobre tu negocio",
      /* El bot aún entiende cada mensaje por separado (ver «Sin historial» en
         `asistente-server.ts`). Se anuncia, pero sin prometer lo que no hace. */
      "Memoria de la conversación (próximamente)",
    ].join("\n"),
    usd: 2.5,
    funciones: ["telegram_menu", "asistente_ia"],
  },
} as const satisfies Record<
  string,
  { nombre: string; lema: string; texto: string; usd: number; funciones: readonly Funcion[] }
>;

export type ClaveModulo = keyof typeof MODULOS;

/* ── Los módulos en la propuesta ────────────────────────────────────────────
   Cómo se cuenta cada módulo en la propuesta del pack a medida: una promesa en
   una línea, en lenguaje de resultado, y debajo los detalles. Solo entra lo que
   está en producción; lo que aún no existe sale de `funciones` con
   `disponible: false` (o de `proximamente`) y va a un bloque aparte que no
   forma parte del precio.

   `requiere` no es una ventaja: es una condición. La propuesta no se emite si
   el módulo requerido no va en el pack, y cuando va se enseña como nota
   pequeña, nunca como línea de la lista. */

export interface ModuloPropuesta {
  beneficio: string;
  detalles: readonly string[];
  /** Aclaración pequeña bajo los detalles. */
  nota?: string;
  /** Módulo sin el que este no funciona. */
  requiere?: ClaveModulo;
  /** Lo que se anuncia pero no es una función del catálogo. */
  proximamente?: readonly string[];
}

export const PROPUESTA_MODULOS: Record<ClaveModulo, ModuloPropuesta> = {
  menu_pro: {
    beneficio: "Tu carta online con QR y todos los productos que quieras.",
    detalles: [
      "QR listo para imprimir como sticker",
      "Productos ilimitados",
      "Sección de ofertas y novedades en tu carta",
    ],
  },
  pedidos_reservas: {
    beneficio:
      "Te llegan los pedidos ordenados por WhatsApp y controlas las reservas.",
    detalles: [
      "Pedidos por WhatsApp desde tu carta",
      "Reservas según la capacidad de tu local",
      "Horario de cocina y pausa cuando lo necesites",
    ],
    nota: "Incluye todo lo de Menú Pro.",
  },
  facebook: {
    beneficio:
      "Una publicación lista cada semana, escrita con IA a partir de tus productos.",
    detalles: [
      "Texto del post generado con IA",
      "Usa los productos de tu carta como referencia",
      "1 publicación por semana",
    ],
    /* Los flyers ya no son una función del módulo (no se cobra lo que no
       existe), pero la propuesta los sigue anunciando aparte. */
    proximamente: [FUNCIONES.flyers.texto],
  },
  facebook_3: {
    beneficio:
      "Tres publicaciones listas cada semana, escritas con IA a partir de tus productos.",
    detalles: [
      "Texto del post generado con IA",
      "Usa los productos de tu carta como referencia",
      "3 publicaciones por semana",
    ],
    proximamente: [FUNCIONES.flyers.texto],
  },
  eventos: {
    beneficio: "Avisa de tus novedades a quien sigue tu negocio.",
    detalles: [
      "Avisos a los usuarios conectados con tu negocio sobre tus novedades",
    ],
  },
  pedidos_programados: {
    beneficio: "Tus clientes piden para la hora que quieran, hoy o mañana.",
    detalles: [
      "Pedidos por franja horaria, hoy y días siguientes",
      "Un código corto en cada pedido para encontrarlo en WhatsApp",
      "Aviso por Telegram antes de cada pedido",
    ],
    requiere: "pedidos_reservas",
  },
  cliente_frecuente: {
    beneficio: "Premia a los que repiten con una tarjeta de sellos en el móvil.",
    detalles: [
      "Sellos desde el panel para quien compra en tu local",
      "Premios por número de compras, con canje y ajustes",
      "Pasa a digital las tarjetas de papel que ya usas",
    ],
    /* No depende de Reservas y pedidos: en el local se sella a mano. Con
       pedidos, el sello se suma solo al entregar. */
    nota: "Con Reservas y pedidos, el sello se suma solo al entregar el pedido.",
  },
  telegram_botones: {
    beneficio:
      "Cambia tu menú y el estado de tu negocio con botones, sin escribir.",
    detalles: [
      "Consulta y edita tu menú al instante",
      /* El bot abre y cierra el negocio (`/abrir`, `/cerrar`) y pausa la
         cocina (`/cocina`); no hay una «pausa» del negocio entero. */
      "Abre o cierra tu negocio y pausa la cocina",
      "Todo con botones dentro del chat",
    ],
  },
  asistente_telegram: {
    beneficio:
      "Escríbele a tu negocio como a una persona: «se acabó el pan» y listo.",
    detalles: [
      "Todo lo del agente con botones",
      "Entiende mensajes en lenguaje natural",
      "Responde con IA tus consultas sobre el negocio",
    ],
    /* El bot entiende cada mensaje por separado (ver «Sin historial» en
       `asistente-server.ts`). */
    proximamente: ["Memoria de la conversación"],
  },
};

/* ── Los packs ──────────────────────────────────────────────────────────────
   Cada pack es una **lista de funciones**, no una composición de módulos. Los
   módulos sueltos se siguen vendiendo por su cuenta, pero un pack nombra lo que
   trae sin pasar por ellos: así la tarjeta dice exactamente lo que abre, y tocar
   un módulo no cambia —sin querer— lo que anuncia un pack.

   `funciones` son los **extras sobre Gratis**. Lo de Gratis lo tiene cualquiera,
   así que la tarjeta no lo repite. */

/** Los extras de Esencial sobre Gratis. */
const ESENCIAL: readonly Funcion[] = [
  "qr_sin_marca",
  "ofertas_flash",
  "fotos_ilimitadas",
  /* Actualizar la carta desde el móvil, sin esperar al panel. El bot entiende
     comandos y botones; la IA para frases libres sigue siendo de Pro. */
  "telegram_menu",
  /* El pack nombra sus funciones en vez de componerse de módulos, así que lo
     que trae el Menú Pro hay que repetirlo aquí: sin esto, contratar el módulo
     suelto daría más que el pack que lo incluye. */
  "hoy_hay",
  "tasa_del_dia",
  "whatsapp_pedido",
  "reservas_whatsapp",
  "zonas_domicilio",
  "horario_cocina",
  "publicaciones_fb",
  "seguidores",
  /* El sello y las estadísticas básicas no las abría ninguna pieza: la
     administración verificaba el negocio y el sello no aparecía nunca, y el
     panel no enseñaba visitas a nadie. */
  "verificado",
  "stats_basicas",
];

/**
 * Los extras de Publicidad Max sobre Gratis: Facebook ×3, la carta de Menú Pro
 * (sin pedidos ni reservas), el agente de Telegram con botones y los avisos a
 * seguidores. Por separado serían 5 USD (Facebook ×3 + Menú Pro + agente).
 *
 * `eventos` sigue en «Próximamente» y no entra: un pack no cobra lo que no da.
 */
const PUBLICIDAD_MAX: readonly Funcion[] = [
  "publicaciones_fb",
  "publicaciones_fb_3",
  "seguidores",
  "qr_sin_marca",
  "fotos_ilimitadas",
  "ofertas_flash",
  "hoy_hay",
  "tasa_del_dia",
  "telegram_menu",
];

/** Pro es la unión de los otros dos más el asistente y pedidos programados. */
const PRO: readonly Funcion[] = [
  ...new Set<Funcion>([
    ...ESENCIAL,
    ...PUBLICIDAD_MAX,
    "asistente_ia",
    "pedidos_programados",
    "cliente_frecuente",
    /* Visibilidad pagada: sale antes en las recomendaciones con IA
       (`ai/embedding.ts` lo mira). */
    "prioridad_ia",
    /* Se da a mano, por WhatsApp. `ranking` y `stats_completas` vuelven aquí
       cuando tengan código detrás. */
    "soporte_prioritario",
  ]),
];

export const PACKS = {
  esencial: {
    nombre: "Esencial",
    lema: "Para vender sin perder clientes.",
    /* Lo que lee el dueño en la tarjeta, una línea por punto. `funciones` es lo
       que de verdad abre el pack; esto es lo que se cuenta. */
    texto: [
      "Todo el plan Gratis",
      "Menú Pro(QR + Ofertas + Productos ilimitados)",
      "Actualización del menú en tiempo real por Telegram",
      "Flujo de pedidos conectados catálogo + agendar reservas",
      "Horario de cocina y pausa manual para pedidos",
      "1 Publicación en grupos de facebook a la semana",
      "Avisos a usuarios conectados con tu negocio sobre tus novedades",
      "Sello de negocio verificado",
      "Estadísticas de visitas y llamadas",
    ].join("\n"),
    usd: 3.5,
    funciones: ESENCIAL,
  },
  publicidad_max: {
    nombre: "Publicidad Max",
    lema: "Para que te vean.",
    texto: [
      "Todo el plan Gratis",
      "Menú Pro (QR + Ofertas + Productos ilimitados), sin pedidos",
      "3 Publicaciones en grupos de facebook a la semana",
      "Avisos a los usuarios conectados con tu negocio sobre tus novedades",
      "Agente de Telegram con botones para editar tu menú",
    ].join("\n"),
    usd: 4,
    funciones: PUBLICIDAD_MAX,
  },
  pro: {
    nombre: "Pro",
    lema: "Todo, sin depender de nadie.",
    texto: [
      "Todo el plan Gratis",
      "Todo el plan Esencial",
      "Todo el plan Publicidad Max",
      "Asistente de IA por Telegram conectado a tu negocio",
    ].join("\n"),
    usd: 10,
    funciones: PRO,
  },
} as const satisfies Record<
  string,
  {
    nombre: string;
    lema: string;
    texto: string;
    usd: number;
    funciones: readonly Funcion[];
  }
>;

export type Pack = keyof typeof PACKS;

/** `gratis` no es un pack contratado: es la ausencia de pack. */
export type Plan = "gratis" | Pack;

/** Los cuatro estados posibles, de menor a mayor. El orden se usa para comparar. */
export const PLAN_ORDER: readonly Plan[] = [
  "gratis",
  "esencial",
  "publicidad_max",
  "pro",
];

/** Los tres packs, en orden, para las tarjetas. */
export const PACKS_ORDER: readonly Pack[] = ["esencial", "publicidad_max", "pro"];

/* ── La tasa del CUP ────────────────────────────────────────────────────────
   Los precios están acordados en dólares y el CUP se calcula, nunca se escribe
   a mano en cada tarjeta. Una sola constante; cambiarla cambia las tres
   tarjetas a la vez. */

/** Pesos cubanos por dólar, por defecto. El valor vivo sale del catálogo. */
export const TASA_CUP = 780;

/**
 * De dónde salió la tasa con la que se pintan los precios.
 *
 * `cambiocup` es la tasa de mercado de QvaPay —la viva—; `manual` es la que
 * quedó guardada en `/admin/planes` y solo manda cuando la fuente no responde
 * o `TASA_CAMBIO_FUENTE=manual`.
 */
export type TasaCupFuente = "cambiocup" | "manual";

/* ── El catálogo ────────────────────────────────────────────────────────────
   Todo lo anterior como un objeto plano, que es lo que se puede pisar desde
   `/admin/planes`. Cada campo es un `Record` de claves fijas: el admin cambia
   valores, nunca añade claves. */

export interface FuncionCatalogo {
  texto: string;
  disponible: boolean;
  /** Una línea de resultado para el dueño. Sin ella, la fila va sin línea. */
  beneficio?: string;
}

export interface ModuloCatalogo {
  nombre: string;
  lema: string;
  texto: string;
  usd: number;
  funciones: readonly Funcion[];
}

export interface PackCatalogo {
  nombre: string;
  lema: string;
  texto: string;
  usd: number;
  /** Los extras sobre Gratis. */
  funciones: readonly Funcion[];
}

export interface Catalogo {
  /** Pesos cubanos por dólar. Viva si la fuente responde; si no, la manual. */
  tasaCup: number;
  /** De dónde salió `tasaCup`. */
  tasaCupFuente: TasaCupFuente;
  /** Cuándo la publicó la fuente, en ISO. `null` con la tasa manual. */
  tasaCupActualizadaEn: string | null;
  /** El nombre y el lema de la pieza Gratis, que no es un pack. */
  gratisNombre: string;
  gratisLema: string;
  gratis: readonly Funcion[];
  funciones: Record<Funcion, FuncionCatalogo>;
  modulos: Record<ClaveModulo, ModuloCatalogo>;
  packs: Record<Pack, PackCatalogo>;
  /**
   * Si los negocios nuevos reciben el trial de 30 días de Pro.
   * `true` por defecto (comportamiento de siempre).
   * Se apaga desde `/admin/planes` sin tocar código.
   */
  trialNegociosNuevos: boolean;
}

/** El catálogo de fábrica. Es el que se lee cuando no hay nada guardado. */
export const CATALOGO: Catalogo = {
  tasaCup: TASA_CUP,
  tasaCupFuente: "manual",
  tasaCupActualizadaEn: null,
  gratisNombre: "Gratis",
  gratisLema: "Para que te encuentren.",
  gratis: GRATIS,
  funciones: FUNCIONES,
  modulos: MODULOS,
  packs: PACKS,
  trialNegociosNuevos: true,
};

/* ── Lectura del catálogo ─────────────────────────────────────────────────── */

/** ¿Se puede usar ya, o es un cartel de «Próximamente»? */
export function esDisponible(funcion: Funcion, cat: Catalogo = CATALOGO): boolean {
  return cat.funciones[funcion].disponible;
}

/** El nombre de un plan de cara al dueño. `gratis` no es un pack. */
export function nombreDe(plan: Plan, cat: Catalogo = CATALOGO): string {
  return plan === "gratis" ? cat.gratisNombre : cat.packs[plan].nombre;
}

/** El titular de la tarjeta de un plan. */
export function lemaDe(plan: Plan, cat: Catalogo = CATALOGO): string {
  return plan === "gratis" ? cat.gratisLema : cat.packs[plan].lema;
}

/** El precio mensual en USD. `0` es gratis. */
export function usdDe(plan: Plan, cat: Catalogo = CATALOGO): number {
  return plan === "gratis" ? 0 : cat.packs[plan].usd;
}

/** El precio en CUP, redondeado a la decena. Con 780 cae exacto en todos. */
export function cupDe(usd: number, cat: Catalogo = CATALOGO): number {
  return Math.round((usd * cat.tasaCup) / 10) * 10;
}

/** «1.560 CUP», con el separador de miles cubano. */
export function textoCup(usd: number, cat: Catalogo = CATALOGO): string {
  return `${cupDe(usd, cat).toLocaleString("es-CU")} CUP`;
}

/* ── Quién abre cada función ────────────────────────────────────────────────
   Para el candado. Una función puede estar en varios sitios —`whatsapp_pedido`
   está en el módulo Pedidos y en los packs—, así que se nombra **la vía más
   barata** de conseguirla: primero los módulos sueltos, por precio, y si no,
   el pack más barato que la traiga. */

/** El módulo más barato que trae esta función, o `null` si solo la trae un pack. */
export function moduloDe(funcion: Funcion, cat: Catalogo = CATALOGO): ClaveModulo | null {
  const porPrecio = (Object.keys(cat.modulos) as ClaveModulo[]).sort(
    (a, b) => cat.modulos[a].usd - cat.modulos[b].usd,
  );
  return porPrecio.find((c) => cat.modulos[c].funciones.includes(funcion)) ?? null;
}

/** El pack más barato que trae esta función, o `null` si ya es de Gratis. */
export function packDe(funcion: Funcion, cat: Catalogo = CATALOGO): Pack | null {
  if (cat.gratis.includes(funcion)) return null;
  return (
    PACKS_ORDER.find((p) => cat.packs[p].funciones.includes(funcion)) ?? null
  );
}

/**
 * Lo que se le dice al dueño sobre una función que no tiene.
 *
 * Nombra **una** vía, la más barata: el módulo suelto si existe, y si no el
 * pack. Enseñar las dos —«o el módulo, o el pack»— convierte el candado en un
 * párrafo; quien quiera comparar tiene la sección de planes al lado.
 */
export function textoBloqueo(funcion: Funcion, cat: Catalogo = CATALOGO): string {
  if (!esDisponible(funcion, cat)) return "Próximamente";
  const modulo = moduloDe(funcion, cat);
  if (modulo) return `Está en ${cat.modulos[modulo].nombre}`;
  const pack = packDe(funcion, cat);
  return pack ? `Entra con ${cat.packs[pack].nombre}` : "No disponible";
}

/**
 * El candado de una función para quien **ya tiene** sus funciones resueltas.
 *
 * `null` si la tiene —no hay nada que pintar—, y si no, el texto que dice con
 * qué se abre. Es el envoltorio de `textoBloqueo` para los componentes, que
 * reciben la lista de funciones del servidor y no un plan: con módulos sueltos
 * un negocio en Gratis puede tener funciones que ningún plan nombra, así que
 * preguntar por el nombre del plan dejaría candados falsos por todas partes.
 */
export function bloqueoDe(
  funciones: readonly Funcion[],
  funcion: Funcion,
  cat: Catalogo = CATALOGO,
): string | null {
  return funciones.includes(funcion) ? null : textoBloqueo(funcion, cat);
}

/* ── Límites ────────────────────────────────────────────────────────────────
   Constantes configurables y en un solo sitio. `null` = sin tope. Un `0` no es
   «sin tope»: es «no puedes», que es distinto y hay que poder distinguirlo.

   Ya no cuelgan del plan —de una escalera— sino de lo que el negocio tiene de
   verdad: cada tope dice qué función lo levanta. */

export type ClaveLimite =
  | "productos_max"
  | "fotos_productos_max"
  | "publicaciones_semana"
  | "flyers_mes"
  | "ofertas_vigentes_max";

/** El tope del catálogo, para el plan Gratis sin módulos. Antiabuso, no una
    frontera comercial: no se enseña como límite al dueño. */
const PRODUCTOS_GRATIS = 15;
const FOTOS_GRATIS = 10;

/** El tope de una clave. `null` = sin tope. */
export function limiteDe(
  funciones: ReadonlySet<Funcion>,
  clave: ClaveLimite,
  cat: Catalogo = CATALOGO,
): number | null {
  switch (clave) {
    case "productos_max":
      /* El tope del catálogo solo muerde en Gratis puro —sin ningún módulo ni
         pack—: en cuanto el negocio contrata algo, deja de aplicar. */
      return funciones.size > cat.gratis.length ? null : PRODUCTOS_GRATIS;
    case "fotos_productos_max":
      return funciones.has("fotos_ilimitadas") ? null : FOTOS_GRATIS;
    case "publicaciones_semana":
      /* Tres las trae Facebook ×3 —y con él Publicidad Max y Pro—; una, el
         módulo suelto. Y las dos funciones vienen juntas, así que se pregunta
         por la de tres primero. */
      if (funciones.has("publicaciones_fb_3")) return 3;
      return funciones.has("publicaciones_fb") ? 1 : 0;
    case "flyers_mes":
      return funciones.has("flyers") ? 10 : 0;
    case "ofertas_vigentes_max":
      return funciones.has("ofertas_flash") ? 3 : 0;
  }
}

/* ── La suscripción ───────────────────────────────────────────────────────── */

/** Cuántos días dura la prueba de Pro que recibe un negocio nuevo. */
export const TRIAL_DIAS = 30;

/** Días que cubre cada renovación de un pack o de un módulo. */
export const DIAS_RENOVACION = 30;

/**
 * El 2×1 del primer pago: pagas un mes y usas dos. Es la **única** fuente: de
 * aquí salen lo que se anuncia (tarjetas, `/servicios`) y lo que se cobra
 * (`DIAS_PRIMER_PAGO`). Antes el anuncio tenía su bandera y el cobro daba 60
 * días siempre: retirar la oferta solo habría quitado el texto.
 */
export const OFERTA_2X1_VIGENTE = true;

/**
 * Días que cubre el primer pago de un servicio: dos meses con el 2×1, uno sin
 * él. Las renovaciones vuelven a `DIAS_RENOVACION`.
 */
export const DIAS_PRIMER_PAGO = OFERTA_2X1_VIGENTE ? 60 : DIAS_RENOVACION;

export function trialHastaDesde(ahora: Date): Date {
  return new Date(ahora.getTime() + TRIAL_DIAS * 86_400_000);
}

/**
 * Días que los servicios **siguen funcionando** después de vencer, sin pagar.
 *
 * Vale para todo lo que vence: la prueba de Pro, el pack contratado, cada
 * módulo suelto y el pack a medida. Durante esos días el negocio no nota nada
 * —sus funciones siguen igual— y se le avisa por todas las vías (bandeja,
 * correo, push y una ventana al abrir la app). Pasados, baja a Gratis.
 *
 * Solo lo usan las funciones que deciden **permisos** (`funcionesDe`,
 * `packEfectivo`, `planEfectivo`). `enTrial` sigue diciendo si la prueba está
 * viva de verdad: es lo que nombra el plan como «en prueba» y lo que programa
 * el aviso de «tu prueba termina pronto».
 */
export const DIAS_GRACIA = 7;
const GRACIA_MS = DIAS_GRACIA * 86_400_000;

/** Hasta cuándo funcionan los servicios de algo que vence en `fecha`. */
export function finDeGracia(fecha: Date): Date {
  return new Date(fecha.getTime() + GRACIA_MS);
}

/** Si algo que vence en `fecha` sigue funcionando: `null` = no vence nunca. */
export function vigenteConGracia(fecha: Date | null, ahora: Date = new Date()): boolean {
  return !fecha || finDeGracia(fecha).getTime() > ahora.getTime();
}

/** Un módulo suelto contratado, con su propia vigencia. */
export interface ModuloContratado {
  clave: ClaveModulo;
  desde: Date;
  /** `null` = sin vencimiento (se renueva solo hasta que se cancele). */
  hasta: Date | null;
}

/**
 * Lo que hace falta para resolver los permisos. Es la fila de `suscripciones`.
 *
 * `plan` es el **pack** contratado, no lo que manda: con prueba viva manda la
 * prueba, y con el pack vencido manda gratis. `modulos` son los sueltos, y cada
 * uno trae su propia fecha, así que un módulo puede seguir vivo aunque el pack
 * haya vencido.
 */
export interface Suscripcion {
  plan: Plan;
  estado: "activa" | "cancelada";
  trialHasta: Date | null;
  venceEn: Date | null;
  modulos: readonly ModuloContratado[];
}

/**
 * El pack que manda de verdad, sin contar módulos sueltos ni prueba.
 *
 * Tres reglas, en este orden:
 *
 * 1. Sin fila = gratis. Es el caso de las fichas que creó administración antes
 *    de que esto existiera, y el defecto tiene que ser el seguro.
 * 2. Cancelada = gratis, aunque queden días de trial o de mes pagado. Cancelar
 *    tiene que cortar en el acto; si no, no sirve para nada.
 * 3. Pack vencido **y pasada la gracia** = gratis (`DIAS_GRACIA`). `vence_en`
 *    nulo significa «sin vencimiento».
 */
export function packEfectivo(
  suscripcion: Suscripcion | null,
  ahora: Date = new Date(),
  cat: Catalogo = CATALOGO,
): Plan {
  if (!suscripcion) return "gratis";
  if (suscripcion.estado === "cancelada") return "gratis";
  if (suscripcion.plan === "gratis") return "gratis";
  /* Una clave que ya no está en el catálogo —una fila con «basico» de antes de
     los packs, si la migración no ha corrido— cae a gratis en vez de reventar
     al pedir `cat.packs[plan]`. El defecto seguro, como el de la ficha sin fila. */
  if (!(suscripcion.plan in cat.packs)) return "gratis";
  if (!vigenteConGracia(suscripcion.venceEn, ahora)) return "gratis";
  return suscripcion.plan;
}

/**
 * El plan que manda. Es el pack efectivo, salvo durante la prueba: **prueba
 * viva = Pro**, sea cual sea el pack contratado. Sirve para nombrar el plan en
 * la interfaz; para decidir permisos está `funcionesDe`, que además mira los
 * módulos sueltos.
 */
export function planEfectivo(
  suscripcion: Suscripcion | null,
  ahora: Date = new Date(),
  cat: Catalogo = CATALOGO,
): Plan {
  if (pruebaFunciona(suscripcion, ahora)) return "pro";
  return packEfectivo(suscripcion, ahora, cat);
}

/**
 * Si la prueba de Pro sigue dando funciones: viva, o vencida hace menos de
 * `DIAS_GRACIA` días. Para nombrar el plan «en prueba» está `enTrial`.
 */
export function pruebaFunciona(
  suscripcion: Suscripcion | null,
  ahora: Date = new Date(),
): boolean {
  return Boolean(
    suscripcion &&
      suscripcion.estado === "activa" &&
      suscripcion.trialHasta &&
      vigenteConGracia(suscripcion.trialHasta, ahora),
  );
}

/** Algo vencido que todavía funciona por la gracia. */
export interface EnGracia {
  concepto: "prueba" | "plan" | "modulo";
  /** Nombre que se le enseña al dueño: «Pro», «Esencial», «Menú Pro»… */
  nombre: string;
  vencio: Date;
  /** Hasta cuándo sigue funcionando. */
  hasta: Date;
}

/**
 * Todo lo que ya venció pero sigue funcionando por la gracia, de lo que antes
 * se apaga a lo que después. Es lo que cuentan la ventana del panel y los
 * avisos: nada de esto ha dejado de funcionar todavía.
 */
export function enGracia(
  suscripcion: Suscripcion | null,
  ahora: Date = new Date(),
  cat: Catalogo = CATALOGO,
): EnGracia[] {
  if (!suscripcion || suscripcion.estado !== "activa") return [];
  const t = ahora.getTime();
  const vencidoYFuncionando = (fecha: Date | null): fecha is Date =>
    Boolean(fecha && fecha.getTime() <= t && finDeGracia(fecha).getTime() > t);

  const lista: EnGracia[] = [];
  if (vencidoYFuncionando(suscripcion.trialHasta)) {
    lista.push({
      concepto: "prueba",
      nombre: "Pro (prueba)",
      vencio: suscripcion.trialHasta,
      hasta: finDeGracia(suscripcion.trialHasta),
    });
  }
  if (
    suscripcion.plan !== "gratis" &&
    suscripcion.plan in cat.packs &&
    vencidoYFuncionando(suscripcion.venceEn)
  ) {
    lista.push({
      concepto: "plan",
      nombre: cat.packs[suscripcion.plan].nombre,
      vencio: suscripcion.venceEn,
      hasta: finDeGracia(suscripcion.venceEn),
    });
  }
  for (const m of suscripcion.modulos) {
    if (!vencidoYFuncionando(m.hasta)) continue;
    lista.push({
      concepto: "modulo",
      nombre: cat.modulos[m.clave].nombre,
      vencio: m.hasta,
      hasta: finDeGracia(m.hasta),
    });
  }
  return lista.sort((a, b) => a.hasta.getTime() - b.hasta.getTime());
}

/** Si ahora mismo está dentro de la prueba de Pro. Sirve para explicarlo. */
export function enTrial(
  suscripcion: Suscripcion | null,
  ahora: Date = new Date(),
): boolean {
  return Boolean(
    suscripcion &&
      suscripcion.estado === "activa" &&
      suscripcion.trialHasta &&
      suscripcion.trialHasta.getTime() > ahora.getTime(),
  );
}

/** Si un módulo suelto sigue vigente. */
function moduloVigente(m: ModuloContratado, ahora: Date): boolean {
  return vigenteConGracia(m.hasta, ahora);
}

/**
 * La fila de `suscripciones` —o de `place_overrides`— convertida en lo que
 * espera `funcionesDe`.
 *
 * Las fechas de los módulos llegan del `jsonb` como cadenas ISO, no como
 * `Date`; aquí se normalizan una sola vez, para los dos sitios que leen una
 * fila: el catálogo (`queries.ts`) y el servidor de permisos.
 *
 * Y se descartan las claves **que ya no existen en el catálogo**: si un módulo
 * se retira, las filas que lo contrataron se quedan con su clave en el `jsonb`
 * y `MODULOS[clave]` sería `undefined`. Descartarlas aquí es lo que evita que
 * un negocio con un módulo viejo se caiga al leer sus permisos.
 */
export function aSuscripcion(
  row: {
    plan: Plan;
    estado: "activa" | "cancelada";
    trialHasta: Date | null;
    venceEn: Date | null;
    modulos: readonly { clave: string; desde: string; hasta: string | null }[];
  } | null,
): Suscripcion | null {
  if (!row) return null;
  const claves = new Set<string>(Object.keys(MODULOS));
  return {
    plan: row.plan,
    estado: row.estado,
    trialHasta: row.trialHasta,
    venceEn: row.venceEn,
    modulos: row.modulos
      .filter((m) => claves.has(m.clave))
      .map((m) => ({
        clave: m.clave as ClaveModulo,
        desde: new Date(m.desde),
        hasta: m.hasta ? new Date(m.hasta) : null,
      })),
  };
}

/**
 * **El resolutor.** Todas las funciones que el negocio tiene ahora mismo.
 *
 * Gratis siempre está. Encima: los módulos sueltos vigentes, las funciones del
 * pack efectivo, y —si hay prueba viva— el catálogo entero de Pro. Es la única
 * función que decide; `tiene` es un envoltorio de esta.
 */
export function funcionesDe(
  suscripcion: Suscripcion | null,
  ahora: Date = new Date(),
  cat: Catalogo = CATALOGO,
): Set<Funcion> {
  const set = new Set<Funcion>(cat.gratis);
  if (!suscripcion || suscripcion.estado === "cancelada") return set;

  /* La prueba vale Pro entero, con todo, también en sus días de gracia. */
  if (pruebaFunciona(suscripcion, ahora)) {
    for (const f of cat.packs.pro.funciones) set.add(f);
    return set;
  }

  /* Cualquier servicio activo —pack de pago o un solo módulo— abre los avisos a
     seguidores, no solo Marketing: la campana sale a todo negocio que contrata
     algo. */
  let conServicio = false;

  const pack = packEfectivo(suscripcion, ahora, cat);
  if (pack !== "gratis") {
    conServicio = true;
    for (const f of cat.packs[pack].funciones) set.add(f);
  }

  /* Los módulos sueltos se suman al pack: no se excluyen. */
  for (const m of suscripcion.modulos) {
    if (!moduloVigente(m, ahora)) continue;
    conServicio = true;
    for (const f of cat.modulos[m.clave].funciones) set.add(f);
  }

  if (conServicio) set.add("seguidores");

  return set;
}

/** ¿Tiene esta función? Es el envoltorio de `funcionesDe` para una sola. */
export function tiene(
  suscripcion: Suscripcion | null,
  funcion: Funcion,
  ahora: Date = new Date(),
  cat: Catalogo = CATALOGO,
): boolean {
  return funcionesDe(suscripcion, ahora, cat).has(funcion);
}

/**
 * ¿Se pinta el sello de negocio verificado?
 *
 * Son **dos cosas a la vez**: que la administración haya verificado el negocio
 * —la columna `places.verificado`— y que sus funciones incluyan la del sello.
 * Se escriben juntas aquí y no repartidas porque las usan dos sitios que no se
 * hablan: el mapeo del catálogo y el negocio de prueba, que no pasa por él.
 */
export function muestraSelloVerificado(
  verificado: boolean,
  tieneVerificado: boolean,
): boolean {
  return verificado && tieneVerificado;
}

/**
 * El precio de cada plan, según el catálogo **de fábrica**.
 *
 * Es solo el de por defecto: para el precio vivo hay `usdDe(plan, cat)`. Existe
 * porque la prueba de `plans.test.ts` comprueba con él que los precios suben
 * con el plan, y esa comprobación es del catálogo que se escribe aquí.
 */
export const PRECIO_MENSUAL: Record<Plan, number> = {
  gratis: 0,
  esencial: PACKS.esencial.usd,
  publicidad_max: PACKS.publicidad_max.usd,
  pro: PACKS.pro.usd,
};

/**
 * Aplica el descuento manual de administración sobre un precio en USD.
 *
 * `null`, `0` o fuera del rango 0–100 = precio completo sin tocar.
 * Redondea a centavos hacia el entero más cercano.
 * Los packs a medida nunca pasan por aquí: su precio ya es el final.
 */
export function precioConDescuento(
  usd: number,
  descuentoPct: number | null | undefined,
): { original: number; final: number; descuentoPct: number } {
  const pct =
    typeof descuentoPct === "number" &&
    Number.isFinite(descuentoPct) &&
    descuentoPct > 0 &&
    descuentoPct <= 100
      ? descuentoPct
      : 0;
  const final =
    pct === 0 ? usd : Math.round(usd * (1 - pct / 100) * 100) / 100;
  return { original: usd, final, descuentoPct: pct };
}
