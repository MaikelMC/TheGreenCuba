/**
 * El catálogo de servicios por categoría de negocio.
 *
 * Una categoría **no lista servicios propios**: referencia claves de
 * `FUNCIONES` (`src/lib/plans.ts`), que es el único catálogo de funciones. Lo
 * que sí aporta es el nombre con el que ese rubro reconoce la función —la misma
 * `reservas_whatsapp` es «Reservas de mesa» en un restaurante, «Citas» en una
 * barbería y «Apartados» en una tienda— y, si hace falta, una línea propia.
 *
 * Precio, módulo, disponibilidad y ficha «Cómo funciona» **no se escriben
 * aquí**: salen del catálogo (`moduloDe`, `disponible`) y de las fichas
 * (`content/servicios`, por su `funcion`). Ver `src/lib/servicios-catalogo.ts`.
 *
 * Cada categoría suma lo suyo a lo de «Cualquier negocio», que es lo que sirve
 * a todos. Lo que todavía no existe va en `proximos`, que **no se publica**:
 * se lista solo en `/admin/servicios`, para no enseñar el plan de producto a la
 * competencia.
 *
 * El pack de cada categoría son módulos sueltos con un descuento
 * (`DESCUENTO_PACK_CATEGORIA`); ningún pack lleva dos módulos que se incluyan
 * entre sí, y si un módulo depende de otro (`PROPUESTA_MODULOS[].requiere`), el
 * pack lleva los dos. `completa` cuenta solo lo que traen esos módulos.
 */

import type { ClaveModulo, Funcion } from "@/lib/plans";

/** Una función del catálogo, tal como la llama un rubro. */
export interface FuncionEnCategoria {
  id: Funcion;
  /** Nombre adaptado. Sin él, el `texto` del catálogo. */
  nombre?: string;
  /** Línea propia del rubro. Sin ella, el `beneficio` del catálogo. */
  detalle?: string;
}

export interface PackSugerido {
  nombre: string;
  lema: string;
  modulos: readonly ClaveModulo[];
  /** Lo que el pack completa del negocio, en una línea por punto. */
  completa: readonly string[];
}

export interface CategoriaServicios {
  slug: string;
  nombre: string;
  /** Etiqueta corta del botón de categoría. */
  corto: string;
  descripcion: string;
  pack: PackSugerido;
  /** Lo que le sirve, además de lo de «Cualquier negocio». */
  funciones: readonly FuncionEnCategoria[];
  /** Lo que todavía no existe. Solo administración. */
  proximos: readonly string[];
  /** Por dónde suele empezar este rubro, con la ficha que lo explica. */
  consejo?: { texto: string; ficha: string };
}

export const SLUG_GENERAL = "cualquier-negocio";

/* Nombres que se repiten entre rubros. */
const CITAS: FuncionEnCategoria = { id: "reservas_whatsapp", nombre: "Citas por WhatsApp" };
const APARTADOS: FuncionEnCategoria = {
  id: "reservas_whatsapp",
  nombre: "Apartados",
  detalle: "El cliente te aparta lo que quiere y pasa a buscarlo.",
};
const PEDIDOS_DIRECCION: FuncionEnCategoria = {
  id: "whatsapp_pedido",
  nombre: "Pedidos por WhatsApp con dirección",
};
const CATALOGO_SIN_TOPE: FuncionEnCategoria = {
  id: "fotos_ilimitadas",
  nombre: "Catálogo con fotos, sin tope de productos",
};

export const CATEGORIAS: readonly CategoriaServicios[] = [
  {
    slug: SLUG_GENERAL,
    nombre: "Cualquier negocio",
    corto: "Cualquier negocio",
    descripcion:
      "Lo que lleva todo negocio que aparece en La Verde, sin importar a qué se dedica.",
    pack: {
      nombre: "Base + asistente",
      lema: "Tu carta sin nuestra marca, pedidos ordenados y tu menú desde Telegram.",
      /* `pedidos_reservas` y no `menu_pro`: ya trae todo Menú Pro, y con él
         la tarjeta de sellos suma sola al entregar cada pedido. */
      modulos: ["pedidos_reservas", "asistente_telegram", "cliente_frecuente"],
      completa: [
        "Carta ilimitada, sin la marca de La Verde y con «Hoy hay»",
        "Precios con la tasa del día en CUP",
        "Pedidos y reservas por WhatsApp",
        "Edita tu menú desde Telegram, también escribiéndole",
        "Tarjeta de sellos digital para los clientes que repiten",
      ],
    },
    funciones: [
      { id: "pin" },
      { id: "busqueda_ia" },
      {
        id: "perfil",
        nombre: "Ficha completa: horario, contacto, monedas y reseñas",
      },
      { id: "energia_respaldo" },
      { id: "menu_qr" },
      { id: "fotos_productos" },
      { id: "stats_resumen" },
      { id: "tasa_del_dia" },
      { id: "seguidores" },
      { id: "publicaciones_fb" },
      { id: "publicaciones_fb_3" },
      { id: "telegram_menu", nombre: "Agente de Telegram con botones" },
      { id: "asistente_ia", nombre: "Agente de Telegram con IA" },
      { id: "cliente_frecuente" },
      { id: "verificado" },
      { id: "stats_basicas" },
      { id: "prioridad_ia" },
      { id: "soporte_prioritario" },
      /* Sin código detrás todavía (`disponible: false`): no se publican. */
      { id: "ranking" },
      { id: "stats_completas" },
    ],
    proximos: ["Flyers automáticos", "Reporte mensual", "Kit para estados de WhatsApp"],
  },

  {
    slug: "alimentos",
    nombre: "Mipyme de alimentos y productos varios",
    corto: "Alimentos",
    descripcion:
      "Vendes comida, bebida o productos de despensa y quieres que te pidan sin llamarte.",
    pack: {
      nombre: "Mipyme que vende",
      lema: "Catálogo, pedidos con domicilio y presencia en Facebook.",
      modulos: ["pedidos_reservas", "facebook"],
      completa: [
        "Catálogo con fotos, «Hoy hay» y productos ilimitados",
        "Pedidos por WhatsApp con dirección y costo de domicilio",
        "Apartados y una publicación semanal en grupos de Facebook",
      ],
    },
    funciones: [
      CATALOGO_SIN_TOPE,
      { id: "hoy_hay" },
      { id: "qr_sin_marca" },
      { id: "ofertas_flash" },
      PEDIDOS_DIRECCION,
      APARTADOS,
      { id: "zonas_domicilio" },
    ],
    proximos: [
      "«Avísame cuando haya»",
      "Lista de precios por mayor",
      "Cupones por WhatsApp",
      "Sistema de gestión: inventario, caja y reportes",
      "Sincronización de existencias con el catálogo",
    ],
  },

  {
    slug: "cafeteria",
    nombre: "Cafetería",
    corto: "Cafetería",
    descripcion:
      "Atiendes en mesa y para llevar, con clientes que vuelven todas las mañanas.",
    pack: {
      nombre: "Cafetería con clientes de siempre",
      lema: "Menú QR, pedidos y una tarjeta de sellos que los hace volver.",
      modulos: ["pedidos_reservas", "cliente_frecuente"],
      completa: [
        "Menú QR con fotos y «Hoy hay»",
        "Pedidos y reservas de mesa por WhatsApp",
        "Tarjeta de sellos digital: el décimo café, gratis",
      ],
    },
    funciones: [
      { id: "qr_sin_marca", nombre: "Menú QR con tu nombre" },
      { id: "fotos_ilimitadas" },
      { id: "hoy_hay" },
      { id: "ofertas_flash" },
      PEDIDOS_DIRECCION,
      { id: "reservas_whatsapp", nombre: "Reservas de mesa" },
      { id: "zonas_domicilio" },
      {
        id: "cliente_frecuente",
        detalle: "El décimo café, gratis: los de cada mañana tienen premio.",
      },
    ],
    proximos: [
      "Pedido para recoger con hora",
      "Cupones por WhatsApp",
      "Sistema de gestión: caja, insumos y cuadre",
    ],
  },

  {
    slug: "restaurante",
    nombre: "Restaurante o paladar",
    corto: "Restaurante",
    descripcion:
      "Mesa, menú del día y celebraciones. Lo importante es que la reserva no se pierda.",
    pack: {
      nombre: "Restaurante sin llamadas",
      lema: "Reservas con aforo, pedidos a domicilio y visibilidad en Facebook.",
      modulos: ["pedidos_reservas", "facebook"],
      completa: [
        "Menú QR con fotos, «Hoy hay» y menú del día",
        "Reservas con aforo y pedidos con costo de domicilio",
        "Una publicación semanal en grupos de Facebook",
      ],
    },
    funciones: [
      { id: "qr_sin_marca", nombre: "Menú QR con tu nombre" },
      { id: "fotos_ilimitadas" },
      { id: "hoy_hay", nombre: "«Hoy hay» y menú del día" },
      { id: "ofertas_flash" },
      { id: "reservas_whatsapp", nombre: "Reservas de mesa con aforo" },
      PEDIDOS_DIRECCION,
      { id: "zonas_domicilio" },
      { id: "horario_cocina" },
    ],
    proximos: [
      "Reservas para grupos y celebraciones, con anticipo",
      "Eventos y pin destacado",
      "Comandas por mesa para meseros y cocina",
      "Sistema de gestión: caja, insumos y cuadre",
    ],
  },

  {
    slug: "comida-a-domicilio",
    nombre: "Comida a domicilio",
    corto: "Domicilio",
    descripcion:
      "Cocinas en casa y vendes por WhatsApp. Aquí está lo que ya tienes explicado con detalle.",
    pack: {
      nombre: "Cocina completa",
      lema: "Pedidos, horario de cocina, encargos por hora y sellos.",
      modulos: ["pedidos_reservas", "pedidos_programados", "cliente_frecuente"],
      completa: [
        "Catálogo con «Hoy hay» y pedidos con domicilio",
        "Horario de cocina: los pedidos entran solo cuando puedes",
        "Pedidos programados y tarjeta de sellos para los de siempre",
      ],
    },
    funciones: [
      CATALOGO_SIN_TOPE,
      { id: "hoy_hay" },
      { id: "qr_sin_marca" },
      { id: "ofertas_flash" },
      PEDIDOS_DIRECCION,
      { id: "zonas_domicilio" },
      { id: "horario_cocina" },
      { id: "pedidos_programados" },
      { id: "cliente_frecuente" },
    ],
    proximos: ["Sistema de gestión ligero: pedidos del día y caja"],
    consejo: {
      texto:
        "La mayoría empieza por la carta en línea con QR: con ella ya tienes los productos con foto y el QR para imprimir. Los pedidos y la fidelización se añaden después, cuando los necesites.",
      ficha: "carta-y-qr",
    },
  },

  {
    slug: "dulceria",
    nombre: "Dulcería, panadería o repostería",
    corto: "Dulcería",
    descripcion:
      "Trabajas por encargo y necesitas fecha, detalles y anticipo en el mismo sitio.",
    pack: {
      nombre: "Encargos sin perder ninguno",
      lema: "Catálogo, apartados y pedidos programados por fecha.",
      modulos: ["pedidos_reservas", "pedidos_programados"],
      completa: [
        "Catálogo con fotos y «Hoy hay»",
        "Pedidos por WhatsApp, apartados y costo de domicilio",
        "Pedidos programados para el día que toca entregar",
      ],
    },
    funciones: [
      CATALOGO_SIN_TOPE,
      { id: "hoy_hay" },
      PEDIDOS_DIRECCION,
      APARTADOS,
      { id: "zonas_domicilio" },
      {
        id: "pedidos_programados",
        nombre: "Encargos para el día de entrega",
      },
    ],
    proximos: [
      "Pedidos por encargo con detalles y anticipo",
      "Calendario de encargos",
      "Sistema de gestión: insumos, caja y encargos",
    ],
  },

  {
    slug: "bar",
    nombre: "Bar o club",
    corto: "Bar",
    descripcion:
      "La noche se llena por lo que anuncias. Carta, reservas y eventos en un solo lugar.",
    pack: {
      nombre: "Bar con mesa reservada",
      lema: "Carta QR, reservas con aforo y una publicación semanal.",
      modulos: ["pedidos_reservas", "facebook"],
      completa: [
        "Carta QR con fotos y «Hoy hay»",
        "Reservas de mesa con aforo",
        "Una publicación semanal en grupos de Facebook",
      ],
    },
    funciones: [
      { id: "qr_sin_marca", nombre: "Carta QR con tu nombre" },
      { id: "fotos_ilimitadas" },
      { id: "hoy_hay" },
      { id: "ofertas_flash" },
      { id: "reservas_whatsapp", nombre: "Reservas de mesa con aforo" },
    ],
    proximos: [
      "Eventos y pin destacado",
      "Cartelera semanal: música, DJ, karaoke",
      "Lista de invitados o entrada reservada",
      "Sistema de gestión: caja e inventario de bebidas",
    ],
  },

  {
    slug: "barberia",
    nombre: "Barbería, peluquería o salón de belleza",
    corto: "Barbería",
    descripcion:
      "Tu agenda es el negocio. Citas, servicios con precio y clientes que vuelven.",
    pack: {
      nombre: "Sillón lleno",
      lema: "Citas, carta de servicios y tarjeta de sellos para el que repite.",
      modulos: ["pedidos_reservas", "cliente_frecuente"],
      completa: [
        "Citas y catálogo de servicios con precio y fotos",
        "Tarjeta de sellos digital para clientes de siempre",
        "Carta y QR configurados, sin la marca de La Verde",
      ],
    },
    funciones: [
      CITAS,
      { id: "fotos_ilimitadas", nombre: "Servicios con precio y fotos, sin tope" },
      { id: "qr_sin_marca" },
      { id: "ofertas_flash" },
    ],
    proximos: [
      "Servicios con duración para calcular huecos",
      "Agenda por profesional",
      "Recordatorio de cita el día antes",
      "Galería de trabajos por estilo",
      "Cupones por WhatsApp",
    ],
  },

  {
    slug: "hostal",
    nombre: "Renta de habitaciones u hostal",
    corto: "Hostal",
    descripcion:
      "Las noches libres y las ocupadas tienen que estar claras antes de responder.",
    pack: {
      nombre: "Hostal que se llena",
      lema: "Reservas por WhatsApp y presencia en los grupos de tu zona.",
      modulos: ["pedidos_reservas", "facebook"],
      completa: [
        "Habitaciones con fotos, sin tope, y un QR con tu nombre",
        "Reservas por WhatsApp, ya conectadas a tu ficha",
        "Una publicación semanal en grupos de Facebook",
      ],
    },
    funciones: [
      { id: "reservas_whatsapp", nombre: "Reservas por WhatsApp" },
      { id: "fotos_ilimitadas", nombre: "Habitaciones con fotos, sin tope" },
      { id: "qr_sin_marca" },
    ],
    proximos: [
      "Calendario de disponibilidad",
      "Tarifas por temporada y por cantidad de noches",
      "Servicios extra: desayuno, traslado, lavandería",
      "Gestión de huéspedes: registro, estancias y cobros",
    ],
  },

  {
    slug: "servicios-tecnicos",
    nombre: "Servicios técnicos",
    corto: "Técnicos",
    descripcion:
      "Móviles, electrodomésticos y computadoras: el cliente quiere saber cuánto y cuándo.",
    pack: {
      nombre: "Taller de servicios",
      lema: "Catálogo de servicios, citas y visibilidad en Facebook.",
      modulos: ["pedidos_reservas", "facebook"],
      completa: [
        "Catálogo de servicios con precios, sin tope",
        "Citas por WhatsApp conectadas a tu catálogo",
        "Una publicación semanal en grupos de Facebook",
      ],
    },
    funciones: [
      CITAS,
      { id: "fotos_ilimitadas", nombre: "Catálogo de servicios con precios, sin tope" },
    ],
    proximos: [
      "Presupuesto rápido por WhatsApp",
      "Estado de reparación consultable con un código",
      "Garantía registrada con fecha",
      "Sistema de gestión: órdenes, piezas y caja",
    ],
  },

  {
    slug: "taller",
    nombre: "Taller mecánico o ponchera",
    corto: "Taller",
    descripcion:
      "El carro entra, se repara y se entrega. Que el dueño pueda seguir el estado sin llamar.",
    pack: {
      nombre: "Taller organizado",
      lema: "Servicios con precio, citas y presencia en Facebook.",
      modulos: ["pedidos_reservas", "facebook"],
      completa: [
        "Servicios con precio, sin tope",
        "Citas conectadas a tu catálogo, sin llamadas",
        "Una publicación semanal en grupos de Facebook",
      ],
    },
    funciones: [
      CITAS,
      { id: "fotos_ilimitadas", nombre: "Servicios con precio, sin tope" },
    ],
    proximos: [
      "Presupuesto rápido por WhatsApp",
      "Estado de reparación consultable con un código",
      "Recordatorio de mantenimiento",
      "Sistema de gestión: órdenes, piezas y caja",
    ],
  },

  {
    slug: "ropa",
    nombre: "Tienda de ropa, calzado o accesorios",
    corto: "Ropa",
    descripcion:
      "Mucho producto con talla y color. Lo que se agota hoy vuelve la semana que viene.",
    pack: {
      nombre: "Tienda que vende sola",
      lema: "Catálogo con «Hoy hay», pedidos, apartados y Facebook.",
      modulos: ["pedidos_reservas", "facebook"],
      completa: [
        "Catálogo con fotos y «Hoy hay», productos ilimitados",
        "Pedidos por WhatsApp, apartados y costo de domicilio",
        "Una publicación semanal en grupos de Facebook",
      ],
    },
    funciones: [
      CATALOGO_SIN_TOPE,
      { id: "hoy_hay" },
      { id: "ofertas_flash" },
      PEDIDOS_DIRECCION,
      APARTADOS,
      { id: "zonas_domicilio" },
    ],
    proximos: [
      "Tallas, colores y variantes por producto",
      "Apartado con plazo para pagar",
      "«Avísame cuando haya» por talla",
      "Sistema de gestión: inventario por talla y color",
    ],
  },

  {
    slug: "ferreteria",
    nombre: "Ferretería o materiales de construcción",
    corto: "Ferretería",
    descripcion:
      "El cliente llega con una lista. Que pueda mandarla y recibir el presupuesto.",
    pack: {
      nombre: "Ferretería con pedidos",
      lema: "Catálogo, pedidos con transporte y Facebook.",
      modulos: ["pedidos_reservas", "facebook"],
      completa: [
        "Catálogo con fotos y «Hoy hay»",
        "Pedidos por WhatsApp y costo de transporte por zona",
        "Una publicación semanal en grupos de Facebook",
      ],
    },
    funciones: [
      CATALOGO_SIN_TOPE,
      { id: "hoy_hay" },
      { id: "whatsapp_pedido", nombre: "Pedidos por WhatsApp" },
      { id: "zonas_domicilio", nombre: "Zonas y costo de transporte" },
    ],
    proximos: [
      "Presupuesto por lista de materiales",
      "Lista de precios por mayor",
      "«Avísame cuando haya»",
      "Sistema de gestión: inventario, caja y crédito",
    ],
  },

  {
    slug: "gimnasio",
    nombre: "Gimnasio, academia o clases",
    corto: "Academia",
    descripcion:
      "Baile, idiomas o deportes: horarios con cupo y alumnos que renuevan el mes.",
    pack: {
      nombre: "Alumnos que vuelven",
      lema: "Citas, carta de clases y tarjeta de sellos.",
      modulos: ["pedidos_reservas", "cliente_frecuente"],
      completa: [
        "Citas y clases reservadas por WhatsApp",
        "Tarjeta de sellos digital para alumnos constantes",
        "Tus clases y servicios en la carta, sin tope",
      ],
    },
    funciones: [
      CITAS,
      { id: "fotos_ilimitadas", nombre: "Clases y servicios en tu carta, sin tope" },
      {
        id: "cliente_frecuente",
        nombre: "Tarjeta de sellos para alumnos constantes",
      },
    ],
    proximos: [
      "Horario de clases con cupos",
      "Inscripción a clases por WhatsApp",
      "Clase de prueba",
      "Membresías: pagos mensuales y asistencia",
    ],
  },

  {
    slug: "transporte",
    nombre: "Transporte, mensajería o taxis",
    corto: "Transporte",
    descripcion:
      "Viajes y envíos que se piden por WhatsApp, con origen y destino ya escritos.",
    pack: {
      nombre: "Transporte que se encuentra",
      lema: "Publicaciones en Facebook y tu negocio desde Telegram.",
      modulos: ["facebook", "asistente_telegram"],
      completa: [
        "Una publicación semanal en grupos de Facebook",
        "Tus servicios y tu estado editables desde Telegram, también escribiéndole",
      ],
    },
    /* Lo que le sirve hoy es lo de «Cualquier negocio»; lo propio del rubro
       está todo por hacer. */
    funciones: [],
    proximos: [
      "Tarifas por zona o recorrido",
      "Solicitud de viaje o envío por WhatsApp",
      "Viajes programados",
      "Gestión de viajes: choferes, viajes y cobros",
    ],
  },

  {
    slug: "fotografia",
    nombre: "Fotografía, eventos y decoración",
    corto: "Eventos",
    descripcion:
      "Fechas que se reservan con anticipo y trabajos que hablan solos en un portafolio.",
    pack: {
      nombre: "Agenda de fechas",
      lema: "Reservas, portafolio y una publicación semanal.",
      modulos: ["pedidos_reservas", "facebook"],
      completa: [
        "Portafolio con fotos, sin tope",
        "Reservas de fecha por WhatsApp",
        "Una publicación semanal en grupos de Facebook",
      ],
    },
    funciones: [
      { id: "reservas_whatsapp", nombre: "Reservas de fecha por WhatsApp" },
      { id: "fotos_ilimitadas", nombre: "Portafolio con fotos, sin tope" },
    ],
    proximos: [
      "Eventos y pin destacado",
      "Paquetes con precio según el evento",
      "Portafolio por tipo de evento",
      "Calendario de fechas ocupadas",
      "Reserva de fecha con anticipo",
    ],
  },
];
