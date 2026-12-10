/**
 * Las frases que el dueño puede elegir para su estado, y la plantilla de
 * composición que lleva cada una.
 *
 * Es un catálogo puro —sin React ni canvas— porque lo leen los dos lados: el
 * servidor para validar qué plantilla se guardó y el navegador para pintar los
 * chips. La composición (tamaños, adornos, dónde va cada texto) vive en el
 * motor del póster (`src/lib/poster-engine/`); aquí solo se nombra.
 *
 * Los `id` son los que viajan en `?frase=` desde los atajos del manifiesto y
 * desde el panel, así que **no se renombran**: cambiarlos rompería un icono ya
 * instalado. El texto que se enseña sí se puede cambiar.
 */

/** Cómo se compone el estado. `libre` es la frase escrita a mano. */
export const PLANTILLAS_ESTADO = [
  "remesas",
  "turnos",
  "hoy_hay",
  "mercancia",
  "domicilio",
  "cerrado",
  "libre",
] as const;

export type PlantillaEstado = (typeof PLANTILLAS_ESTADO)[number];

/**
 * Los estilos de color. Las claves son las mismas que usarán el motor y la
 * tabla; los colores concretos viven en `poster-engine/estilos.ts`. `marca` se
 * genera desde `places.color_marca` y por eso no tiene valores fijos.
 */
export const ESTILOS_ESTADO = [
  "verde",
  /* Solo con las plantillas v2 (`places.estados_plantillas_v2`). */
  "bosque",
  "papel",
  "noche",
  "rosa",
  "limon",
  "cielo",
  "aviso",
  "marca",
] as const;

export type EstiloEstado = (typeof ESTILOS_ESTADO)[number];

export interface FraseEstado {
  /** Clave estable: viaja en la URL y en la columna `plantilla` de la BD. */
  id: string;
  /** Lo que se lee en el chip de la pantalla 1. */
  texto: string;
  /** Composición del póster. */
  plantilla: PlantillaEstado;
  /** Estilo con el que se pinta si el dueño no elige otro. */
  estilo: EstiloEstado;
  /** Palabra que se resalta en la etiqueta, ya en mayúsculas. */
  palabraClave: string;
}

/**
 * Las líneas de apoyo que cada plantilla pinta debajo de la frase principal.
 *
 * Son el texto por defecto: el dueño las puede reescribir o dejar vacías en la
 * pantalla 1, porque no siempre quiere decir lo mismo («Volvemos el lunes» en
 * vez de «Volvemos mañana»). `cerrado` lleva dos líneas; `libre`, ninguna.
 */
export const APOYO_POR_PLANTILLA: Record<PlantillaEstado, readonly string[]> = {
  remesas: ["Recíbelas hoy mismo"],
  turnos: ["Reserva el tuyo por WhatsApp"],
  hoy_hay: ["Hasta que se acabe"],
  mercancia: ["Ven antes de que se acabe"],
  domicilio: ["Pide por WhatsApp y te lo llevamos"],
  cerrado: ["Volvemos mañana", "Gracias por entender"],
  libre: [],
};

/** Cuántas etiquetas (chips) puede llevar un póster como mucho. */
export const MAX_CHIPS = 3;

/**
 * Las etiquetas por defecto de las plantillas que pintan chips. Solo están
 * las que los tienen: `remesas` trae dos, `mercancia` ninguna pero admite
 * hasta `MAX_CHIPS`. Son editables porque no todos los negocios ofrecen lo
 * mismo: «Entrega a domicilio» no puede salir en el estado de quien no lleva.
 */
export const CHIPS_POR_PLANTILLA: Partial<
  Record<PlantillaEstado, readonly string[]>
> = {
  remesas: ["Entrega a domicilio", "Pago rápido"],
  mercancia: [],
};

/**
 * Las seis frases de la pantalla 1, en el orden en que se enseñan. La frase
 * libre no está aquí: es lo que queda cuando ninguna de estas encaja.
 */
/** La frase con la que abre el flujo si no llega un `?frase=` válido. */
export const FRASE_POR_DEFECTO: FraseEstado = {
  id: "remesas",
  texto: "Remesas activas",
  plantilla: "remesas",
  estilo: "verde",
  palabraClave: "REMESAS",
};

export const FRASES_ESTADO: readonly FraseEstado[] = [
  FRASE_POR_DEFECTO,
  {
    id: "turnos",
    texto: "Turnos disponibles",
    plantilla: "turnos",
    estilo: "rosa",
    palabraClave: "TURNOS",
  },
  {
    id: "hoy-hay",
    texto: "Hoy hay",
    plantilla: "hoy_hay",
    estilo: "papel",
    palabraClave: "HOY",
  },
  {
    id: "llego-mercancia",
    texto: "Llegó mercancía",
    plantilla: "mercancia",
    estilo: "noche",
    palabraClave: "LLEGÓ",
  },
  {
    id: "domicilio-gratis",
    texto: "Domicilio gratis hoy",
    plantilla: "domicilio",
    estilo: "cielo",
    palabraClave: "GRATIS",
  },
  {
    id: "cerrado",
    texto: "Cerrado hoy",
    plantilla: "cerrado",
    estilo: "aviso",
    palabraClave: "CERRADO",
  },
];

/** La frase por su id, o `null` si el valor no es una clave conocida. */
export function frasePorId(valor: unknown): FraseEstado | null {
  if (typeof valor !== "string") return null;
  return FRASES_ESTADO.find((f) => f.id === valor) ?? null;
}

/** ¿Es una clave de plantilla válida? Sirve para validar el cuerpo del alta. */
export function esPlantillaEstado(valor: unknown): valor is PlantillaEstado {
  return (
    typeof valor === "string" &&
    (PLANTILLAS_ESTADO as readonly string[]).includes(valor)
  );
}

/** ¿Es una clave de estilo válida? */
export function esEstiloEstado(valor: unknown): valor is EstiloEstado {
  return (
    typeof valor === "string" &&
    (ESTILOS_ESTADO as readonly string[]).includes(valor)
  );
}
