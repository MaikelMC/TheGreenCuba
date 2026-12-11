/**
 * El catálogo de servicios por tipo de negocio.
 *
 * Un grupo por tipo (`src/lib/ficha/tipos.ts`), con su nombre para el dueño y
 * en su orden, más «Cualquier negocio». Hasta la clasificación única había 16
 * rubros propios; los que se fundieron en un tipo redirigen con
 * `SLUG_ANTERIOR`, y hospedaje, transporte, clases o eventos van a la general
 * hasta que tengan tipo propio.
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
 * El pack de cada categoría vive en el catálogo (`packsCategoria`): módulos
 * sueltos con un precio propio. Ningún pack lleva dos módulos que se incluyan
 * entre sí, y si un módulo requiere otro, el pack lleva los dos. `completa`
 * cuenta solo lo que traen esos módulos.
 */

import type { Funcion } from "@/lib/plans";
import { TIPOS, TIPOS_NEGOCIO, type TipoNegocio } from "@/lib/ficha/tipos";

/** Una función del catálogo, tal como la llama un rubro. */
export interface FuncionEnCategoria {
  id: Funcion;
  /** Nombre adaptado. Sin él, el `texto` del catálogo. */
  nombre?: string;
  /** Línea propia del rubro. Sin ella, el `beneficio` del catálogo. */
  detalle?: string;
}

/**
 * Lo que el pack de la categoría completa del negocio, en una línea por punto.
 * El pack mismo —nombre, lema, módulos y precio— es del catálogo
 * (`Catalogo.packsCategoria`, editable en /admin/planes).
 */
export interface PackSugerido {
  completa: readonly string[];
}

export interface CategoriaServicios {
  slug: string;
  /** El tipo de negocio del grupo. `null` = «Cualquier negocio». */
  tipo: TipoNegocio | null;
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

/** Los rubros de antes de la clasificación única → el grupo que los recoge. */
export const SLUG_ANTERIOR: Readonly<Record<string, string>> = {
  alimentos: "tienda",
  ferreteria: "tienda",
  barberia: "belleza",
  "servicios-tecnicos": "reparaciones",
  taller: "reparaciones",
  dulceria: "comida-a-domicilio",
  hostal: SLUG_GENERAL,
  gimnasio: SLUG_GENERAL,
  transporte: SLUG_GENERAL,
  fotografia: SLUG_GENERAL,
};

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

const LISTA: readonly CategoriaServicios[] = [
  {
    slug: SLUG_GENERAL,
    tipo: null,
    nombre: "Cualquier negocio",
    corto: "Cualquier negocio",
    descripcion:
      "Lo que lleva todo negocio que aparece en La Verde, sin importar a qué se dedica.",
    pack: {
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
    proximos: [
      "Flyers automáticos",
      "Reporte mensual",
      "Kit para estados de WhatsApp",
      /* Sin tipo propio todavía: eran rubros antes de la clasificación única. */
      "Hospedaje: calendario de disponibilidad y tarifas por temporada",
      "Transporte: tarifas por zona y viajes programados",
      "Clases y academias: horario con cupos y membresías",
      "Eventos y fotografía: reserva de fecha con anticipo",
    ],
  },

  {
    slug: "tienda",
    tipo: "mipyme",
    nombre: TIPOS.mipyme.label,
    corto: "Tienda",
    descripcion:
      "Vendes alimentos, aseo o lo que tengas en estante y quieres que te pidan sin llamarte.",
    pack: {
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
    tipo: "cafeteria",
    nombre: TIPOS.cafeteria.label,
    corto: "Cafetería",
    descripcion:
      "Atiendes en mesa y para llevar, con clientes que vuelven todas las mañanas.",
    pack: {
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
    tipo: "restaurante",
    nombre: TIPOS.restaurante.label,
    corto: "Restaurante",
    descripcion:
      "Mesa, menú del día y celebraciones. Lo importante es que la reserva no se pierda.",
    pack: {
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
    tipo: "comida_domicilio",
    nombre: TIPOS.comida_domicilio.label,
    corto: "Domicilio",
    descripcion:
      "Cocinas en casa y vendes por WhatsApp. Aquí está lo que ya tienes explicado con detalle.",
    pack: {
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
    slug: "bar",
    tipo: "bar",
    nombre: TIPOS.bar.label,
    corto: "Bar",
    descripcion:
      "La gente viene a quedarse. Carta, mesas reservadas y lo que hay hoy en un solo lugar.",
    pack: {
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
    slug: "vida-nocturna",
    tipo: "vida_nocturna",
    nombre: TIPOS.vida_nocturna.label,
    corto: "Vida nocturna",
    descripcion:
      "La noche se llena por lo que anuncias. Carta, reservas de mesa y eventos en un solo lugar.",
    pack: {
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
    ],
  },

  {
    slug: "belleza",
    tipo: "belleza",
    nombre: TIPOS.belleza.label,
    corto: "Belleza",
    descripcion:
      "Tu agenda es el negocio. Citas, servicios con precio y clientes que vuelven.",
    pack: {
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
    slug: "reparaciones",
    tipo: "servicio_tecnico",
    nombre: TIPOS.servicio_tecnico.label,
    corto: "Reparaciones",
    descripcion:
      "Móviles, electrodomésticos, computadoras o carros: el cliente quiere saber cuánto y cuándo.",
    pack: {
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
      "Recordatorio de mantenimiento",
      "Sistema de gestión: órdenes, piezas y caja",
    ],
  },

  {
    slug: "ropa",
    tipo: "ropa",
    nombre: TIPOS.ropa.label,
    corto: "Ropa",
    descripcion:
      "Mucho producto con talla y color. Lo que se agota hoy vuelve la semana que viene.",
    pack: {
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
];

/** «Cualquier negocio» primero y luego los tipos, en el orden de `TIPOS_NEGOCIO`. */
const orden = (c: CategoriaServicios) => (c.tipo ? TIPOS_NEGOCIO.indexOf(c.tipo) : -1);
export const CATEGORIAS: readonly CategoriaServicios[] = [...LISTA].sort(
  (a, b) => orden(a) - orden(b),
);
