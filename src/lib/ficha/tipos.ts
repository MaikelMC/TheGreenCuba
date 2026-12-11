/**
 * La clasificación de un negocio y el vocabulario de su ficha.
 *
 * **Única fuente de tipos y de claves de categoría.** Nadie más define tipos:
 * el alta, el panel, el admin, la ficha, /servicios y el buscador importan de
 * aquí. Módulo puro a propósito —lo leen el schema, el servidor, el navegador
 * y las pruebas— y sin dependencias.
 *
 * **Tipo y categoría son cosas distintas.**
 * - El **tipo** dice cómo vende el negocio: decide la plantilla de la ficha
 *   (su arquetipo), los módulos del panel, el pack de servicios y el `@type`
 *   de schema.org.
 * - La **categoría** dice dónde lo encuentra la gente: chips del mapa,
 *   filtros, búsqueda y páginas por categoría. Cada negocio tiene una
 *   principal —la de su tipo, salvo en «otro»— y, si quiere, una secundaria
 *   para una segunda línea de negocio real.
 *
 * Validación y capacidades derivadas viven en `./clasificacion.ts`.
 */

/* ── Categorías ─────────────────────────────────────────────────────────────
   Las claves son los `slug` de la tabla `categories`, con guion, porque son
   las que ya salen en las URLs (`/lugares/comida-a-domicilio`). No cambian
   nunca una vez creadas: nombre, icono, orden y visibilidad se editan en el
   admin; la clave no. El orden de esta lista es el orden inicial del admin:
   el de los tipos, y al final las que hoy no tienen negocios y «otro». */

export const CATEGORIAS = [
  "comida-a-domicilio",
  "cafeteria",
  "restaurante",
  "bar",
  "vida-nocturna",
  "belleza",
  "tienda",
  "servicio",
  "hospedaje",
  "cultura",
  "naturaleza",
  "playa",
  "otro",
] as const;

export type Categoria = (typeof CATEGORIAS)[number];

/** Cómo se nombra la categoría en un título de listado («Cafeterías en …»). */
export const CATEGORIA_PLURAL: Readonly<Record<Categoria, string>> = {
  "comida-a-domicilio": "Comida a domicilio",
  cafeteria: "Cafeterías",
  restaurante: "Restaurantes",
  bar: "Bares",
  "vida-nocturna": "Vida nocturna",
  belleza: "Belleza y barberías",
  tienda: "Tiendas",
  servicio: "Servicios",
  hospedaje: "Hospedajes",
  cultura: "Cultura",
  naturaleza: "Naturaleza",
  playa: "Playas",
  otro: "Otros negocios",
};

/** El título de un listado: el plural de la clave, o el nombre del admin. */
export function tituloCategoria(clave: string, nombre: string): string {
  return esCategoria(clave) ? CATEGORIA_PLURAL[clave] : nombre;
}

export function esCategoria(value: unknown): value is Categoria {
  return (
    typeof value === "string" &&
    (CATEGORIAS as readonly string[]).includes(value)
  );
}

/**
 * Claves que dejaron de existir y a cuál se fueron. Las leen la migración, las
 * redirecciones 301 y quien reciba un enlace guardado con la clave vieja.
 */
export const CATEGORIAS_FUSIONADAS: Readonly<Record<string, Categoria>> = {
  mercado: "tienda",
  discoteca: "vida-nocturna",
};

/** La clave vigente para una clave cualquiera, vieja o nueva. `null` si no existe. */
export function categoriaVigente(clave: string | null | undefined): Categoria | null {
  if (!clave) return null;
  const actual = CATEGORIAS_FUSIONADAS[clave] ?? clave;
  return esCategoria(actual) ? actual : null;
}

/* ── Arquetipos: las 7 plantillas de ficha ─────────────────────────────── */

export const ARQUETIPOS = [
  "pedir_comida",
  "comer_local",
  "comprar",
  "cita",
  "presupuesto",
  "plan",
  "basica",
] as const;

export type Arquetipo = (typeof ARQUETIPOS)[number];

/** Las pestañas que puede tener una ficha. La clave es la que va en `?pestana=`. */
export type Pestana =
  | "todo"
  | "menu"
  | "carta"
  | "productos"
  | "servicios"
  | "precios"
  | "trabajos"
  | "ambiente"
  | "fotos"
  | "resenas"
  | "info";

/** Los bloques de la pestaña «Todo». Ver la biblioteca de la fase 3. */
export type Bloque =
  | "TiraClave"
  | "Destacados"
  | "EspecialDeHoy"
  | "EstaNoche"
  | "Atributos"
  | "AntesDeIr"
  | "ComoComprar"
  | "Novedades"
  | "QueReparamos"
  | "PreciosOrientativos"
  | "AntesDespues"
  | "ServiciosDestacados"
  | "TrabajosRealizados"
  | "CartaTexto"
  | "LoQueOfrecemos"
  | "TarjetaSellos"
  | "Resumen"
  | "MosaicoFotos"
  | "Resenas";

export type Accion =
  | "pedir"
  | "reservar"
  | "productos"
  | "pedir_cita"
  | "presupuesto"
  | "whatsapp"
  | "llamar"
  | "como_llegar";

export interface RecetaArquetipo {
  /** Pestañas en orden. */
  pestanas: readonly Pestana[];
  /** Bloques de «Todo», en orden. Un bloque sin datos no se pinta. */
  bloques: readonly Bloque[];
  /** Los dos botones de la cabecera; el tercero siempre es «⋯». */
  accionPrincipal: Accion;
  accionSecundaria: Accion;
  /** Nombre del catálogo en la pestaña y en los encabezados. `null` = sin catálogo. */
  catalogo: string | null;
}

export const RECETAS: Readonly<Record<Arquetipo, RecetaArquetipo>> = {
  pedir_comida: {
    pestanas: ["todo", "menu", "fotos", "resenas", "info"],
    bloques: ["TiraClave", "Destacados", "TarjetaSellos", "Resumen", "MosaicoFotos", "Resenas"],
    accionPrincipal: "pedir",
    accionSecundaria: "whatsapp",
    catalogo: "Menú",
  },
  comer_local: {
    pestanas: ["todo", "carta", "fotos", "resenas", "info"],
    bloques: ["EspecialDeHoy", "Atributos", "MosaicoFotos", "CartaTexto", "Resumen", "Resenas"],
    accionPrincipal: "reservar",
    accionSecundaria: "como_llegar",
    catalogo: "Carta",
  },
  comprar: {
    pestanas: ["todo", "productos", "fotos", "resenas", "info"],
    bloques: ["ComoComprar", "Novedades", "Resumen", "MosaicoFotos", "Resenas"],
    accionPrincipal: "productos",
    accionSecundaria: "whatsapp",
    catalogo: "Productos",
  },
  cita: {
    pestanas: ["todo", "servicios", "trabajos", "resenas", "info"],
    bloques: ["TiraClave", "ServiciosDestacados", "TrabajosRealizados", "TarjetaSellos", "Resumen", "Resenas"],
    accionPrincipal: "pedir_cita",
    accionSecundaria: "whatsapp",
    catalogo: "Servicios",
  },
  presupuesto: {
    pestanas: ["todo", "precios", "trabajos", "resenas", "info"],
    bloques: ["QueReparamos", "TiraClave", "PreciosOrientativos", "AntesDespues", "Resumen", "Resenas"],
    accionPrincipal: "presupuesto",
    accionSecundaria: "llamar",
    catalogo: "Precios",
  },
  plan: {
    pestanas: ["todo", "carta", "ambiente", "resenas", "info"],
    bloques: ["EstaNoche", "AntesDeIr", "MosaicoFotos", "CartaTexto", "Resumen", "Resenas"],
    accionPrincipal: "reservar",
    accionSecundaria: "como_llegar",
    catalogo: "Carta",
  },
  basica: {
    pestanas: ["todo", "fotos", "resenas", "info"],
    bloques: ["LoQueOfrecemos", "Resumen", "MosaicoFotos", "Resenas"],
    accionPrincipal: "whatsapp",
    accionSecundaria: "llamar",
    catalogo: null,
  },
};

/* ── Tipos ──────────────────────────────────────────────────────────────── */

export const TIPOS_NEGOCIO = [
  "comida_domicilio",
  "cafeteria",
  "restaurante",
  "bar",
  "vida_nocturna",
  "belleza",
  "mipyme",
  "ropa",
  "servicio_tecnico",
  "otro",
] as const;

export type TipoNegocio = (typeof TIPOS_NEGOCIO)[number];

export interface ConfigTipo {
  /** Nombre para el dueño. */
  label: string;
  /** Una línea de ejemplo para «¿Cómo vendes?» en el alta. */
  ejemplo: string;
  /** Icono de Lucide. */
  icono: string;
  arquetipo: Arquetipo;
  /** La principal del tipo. `null` = la elige el negocio («otro»). */
  categoria: Categoria | null;
  /** Secundarias permitidas. `"todas"` = cualquiera distinta de la principal. */
  secundarias: readonly Categoria[] | "todas";
  /** `@type` de schema.org. */
  schema: string;
}

export const TIPOS: Readonly<Record<TipoNegocio, ConfigTipo>> = {
  comida_domicilio: {
    label: "Comida a domicilio",
    ejemplo: "Cocinas y llevas los pedidos a casa.",
    icono: "Bike",
    arquetipo: "pedir_comida",
    categoria: "comida-a-domicilio",
    secundarias: ["restaurante", "cafeteria"],
    schema: "Restaurant",
  },
  cafeteria: {
    label: "Cafetería",
    ejemplo: "Café, jugos y algo de picar en el local.",
    icono: "Coffee",
    arquetipo: "comer_local",
    categoria: "cafeteria",
    secundarias: ["comida-a-domicilio", "bar"],
    schema: "CafeOrCoffeeShop",
  },
  restaurante: {
    label: "Restaurante o paladar",
    ejemplo: "La gente se sienta a comer y pide de la carta.",
    icono: "UtensilsCrossed",
    arquetipo: "comer_local",
    categoria: "restaurante",
    secundarias: ["comida-a-domicilio", "bar"],
    schema: "Restaurant",
  },
  bar: {
    label: "Bar",
    ejemplo: "Tragos, cerveza y música para quedarse.",
    icono: "Wine",
    arquetipo: "comer_local",
    categoria: "bar",
    secundarias: ["vida-nocturna", "restaurante"],
    schema: "BarOrPub",
  },
  vida_nocturna: {
    label: "Discoteca o vida nocturna",
    ejemplo: "Abres de noche, con entrada, música y reservas de mesa.",
    icono: "Music",
    arquetipo: "plan",
    categoria: "vida-nocturna",
    secundarias: ["bar"],
    schema: "NightClub",
  },
  belleza: {
    label: "Belleza y cuidado personal",
    ejemplo: "Barbería, peluquería, uñas o pestañas, con o sin cita.",
    icono: "Scissors",
    arquetipo: "cita",
    categoria: "belleza",
    secundarias: [],
    schema: "BeautySalon",
  },
  mipyme: {
    label: "Tienda o mipyme",
    ejemplo: "Vendes productos: alimentos, aseo, lo que tengas en estante.",
    icono: "Store",
    arquetipo: "comprar",
    categoria: "tienda",
    secundarias: [],
    schema: "Store",
  },
  ropa: {
    label: "Tienda de ropa",
    ejemplo: "Ropa, zapatos o accesorios, con tallas y colores.",
    icono: "Shirt",
    arquetipo: "comprar",
    categoria: "tienda",
    secundarias: [],
    schema: "ClothingStore",
  },
  servicio_tecnico: {
    label: "Reparaciones y servicio técnico",
    ejemplo: "Arreglas móviles, equipos o electrodomésticos.",
    icono: "Wrench",
    arquetipo: "presupuesto",
    categoria: "servicio",
    secundarias: [],
    schema: "LocalBusiness",
  },
  otro: {
    label: "Otro",
    ejemplo: "Lo tuyo no encaja en ninguno de los anteriores.",
    icono: "Briefcase",
    arquetipo: "basica",
    categoria: null,
    secundarias: "todas",
    schema: "LocalBusiness",
  },
};

/** Nombre del tipo para el dueño, el panel y la administración. */
export const TIPO_NEGOCIO_LABEL: Readonly<Record<TipoNegocio, string>> =
  Object.fromEntries(
    TIPOS_NEGOCIO.map((tipo) => [tipo, TIPOS[tipo].label]),
  ) as Record<TipoNegocio, string>;

/** Valida en la frontera lo que llega por HTTP. */
export function esTipoNegocio(value: unknown): value is TipoNegocio {
  return (
    typeof value === "string" &&
    (TIPOS_NEGOCIO as readonly string[]).includes(value)
  );
}

/** La plantilla de ficha del tipo. Sin tipo, la básica. */
export function arquetipoDe(tipo: TipoNegocio | null | undefined): Arquetipo {
  return tipo ? TIPOS[tipo].arquetipo : "basica";
}

/* ── Familias (comportamiento heredado) ────────────────────────────────────
   ponytail: puente mientras la ficha, el catálogo y los atributos sigan
   preguntando por familia. Se borra en la fase 3, cuando lean `arquetipoDe`. */

export const FAMILIAS_NEGOCIO = [
  "comida_domicilio",
  "cafeteria_restaurante",
  "tienda_mipyme",
  "servicios",
] as const;

export type FamiliaNegocio = (typeof FAMILIAS_NEGOCIO)[number];

const FAMILIA_DE_ARQUETIPO: Record<Arquetipo, FamiliaNegocio> = {
  pedir_comida: "comida_domicilio",
  comer_local: "cafeteria_restaurante",
  plan: "cafeteria_restaurante",
  comprar: "tienda_mipyme",
  cita: "servicios",
  presupuesto: "servicios",
  basica: "servicios",
};

export function familiaDe(tipo: TipoNegocio): FamiliaNegocio {
  return FAMILIA_DE_ARQUETIPO[arquetipoDe(tipo)];
}

/* ── Módulos de la ficha ─────────────────────────────────────────────────── */

/** Los bloques que puede encender una ficha. */
export const MODULOS_FICHA = ["domicilio", "local", "tienda", "servicios"] as const;

export type ModuloFicha = (typeof MODULOS_FICHA)[number];

export const MODULO_FICHA_LABEL: Record<ModuloFicha, string> = {
  domicilio: "Pedidos a domicilio",
  local: "En el local",
  tienda: "Tienda",
  servicios: "Servicios",
};

export function esModuloFicha(value: unknown): value is ModuloFicha {
  return (
    typeof value === "string" &&
    (MODULOS_FICHA as readonly string[]).includes(value)
  );
}

/** Quita repetidos y claves desconocidas, conservando el orden elegido. */
export function normalizarModulos(value: unknown): ModuloFicha[] {
  if (!Array.isArray(value)) return [];
  const vistos = new Set<ModuloFicha>();
  for (const item of value) {
    if (esModuloFicha(item)) vistos.add(item);
  }
  return [...vistos];
}

/** Encuadre de la portada: qué parte de la foto se ve al recortarla. */
export const PORTADA_ENCUADRES = ["centro", "arriba", "abajo"] as const;
export type PortadaEncuadre = (typeof PORTADA_ENCUADRES)[number];

export function esPortadaEncuadre(value: unknown): value is PortadaEncuadre {
  return (
    typeof value === "string" &&
    (PORTADA_ENCUADRES as readonly string[]).includes(value)
  );
}

/** `object-position` de CSS para el encuadre elegido. */
export function posicionPortada(encuadre: PortadaEncuadre | null | undefined): string {
  if (encuadre === "arriba") return "center top";
  if (encuadre === "abajo") return "center bottom";
  return "center center";
}

/**
 * Cuánto detalle enseña la tienda de sus existencias.
 *
 * `ninguna` no muestra nada; `disponible` solo disponible/agotado; `pocas`
 * añade «quedan pocas»; `exacta` usa el `stock` del producto.
 */
export const EXISTENCIAS_MODOS = ["ninguna", "disponible", "pocas", "exacta"] as const;
export type ExistenciasModo = (typeof EXISTENCIAS_MODOS)[number];

export function esExistenciasModo(value: unknown): value is ExistenciasModo {
  return (
    typeof value === "string" &&
    (EXISTENCIAS_MODOS as readonly string[]).includes(value)
  );
}

/** De dónde salió el catálogo. `erp` queda reservado para el sincronizador. */
export const CATALOGO_FUENTES = ["manual", "erp"] as const;
export type CatalogoFuente = (typeof CATALOGO_FUENTES)[number];

export function esCatalogoFuente(value: unknown): value is CatalogoFuente {
  return (
    typeof value === "string" &&
    (CATALOGO_FUENTES as readonly string[]).includes(value)
  );
}

/** Una categoría de la carta, con su orden de aparición. */
export interface MenuCategoria {
  nombre: string;
  orden: number;
}

/**
 * El «especial del día».
 *
 * `hasta` es una fecha `YYYY-MM-DD`: el día en que deja de valer. Se oculta
 * cuando ya pasó, sin cron ni borrado —la vigencia se decide al pintar—.
 */
export interface EspecialDelDia {
  titulo: string;
  descripcion?: string;
  /** Texto libre, como el precio de la carta: «12 USD», «Desde 5». */
  precio: string;
  moneda: string;
  hasta: string;
}

/** Cómo se compra en una tienda. */
export interface ComoComprar {
  recoger: boolean;
  apartar: boolean;
}

/**
 * Datos propios de un arquetipo que no tienen columna (`places.datos_tipo`).
 * Todo opcional: lo que falte no se pinta y el panel lo pide en «Te falta».
 * Lo que ya tiene columna (entrega, cómo atiende, especial del día…) no se
 * repite aquí.
 */
export interface DatosTipo {
  /** Comprar: «Quedan N» por debajo de este número. Sin él, 3. */
  umbralPocas?: number;
  /** Presupuesto: claves de la lista cerrada de equipos. */
  equipos?: string[];
  /** Presupuesto: «Gratis» o un precio, tal como lo escribe el dueño. */
  revision?: string;
  /** Presupuesto: días de garantía. */
  garantiaDias?: number;
  /** Presupuesto: zonas donde va a domicilio. */
  zona?: string;
  /** Presupuesto: cuánto tarda en responder («1 hora»); la ficha antepone «Responde en». */
  respondeEn?: string;
  /** Presupuesto: pares de fotos del bucket. */
  antesDespues?: { antes: string; despues: string; texto: string }[];
  /** Plan: entrada («500 CUP», «Gratis»). */
  entrada?: string;
  /** Plan: vestimenta («Casual»). */
  vestimenta?: string;
  /** Plan: edad mínima. */
  edadMinima?: number;
}

/** Cómo atiende un servicio. */
export interface ComoAtiende {
  conCita: boolean;
  sinCita: boolean;
  aDomicilio: boolean;
}
