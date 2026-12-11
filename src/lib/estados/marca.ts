/**
 * El kit de marca de los estados de la fase 2: la paleta, la franja y la
 * tipografía de títulos.
 *
 * Módulo **puro**: lo leen el servidor (para validar y guardar) y el navegador
 * (para la vista previa y el contraste), así que aquí no hay base, red ni
 * React. La regla que importa es el contraste: un color bonito que deja el
 * precio ilegible no sirve, y por eso el texto se corrige antes de guardarlo.
 */

/** Las franjas decorativas que puede elegir el negocio. */
export const FRANJAS_ESTADO = [
  "geometrico",
  "puntos",
  "ondas",
  "hojas",
  "ninguna",
] as const;
export type FranjaEstado = (typeof FRANJAS_ESTADO)[number];

/** Las tipografías disponibles para los títulos; el cuerpo siempre es Inter. */
export const TIPOGRAFIAS_ESTADO = ["fraunces", "inter", "serif"] as const;
export type TipografiaEstado = (typeof TIPOGRAFIAS_ESTADO)[number];

/** Los seis colores de la paleta, en el orden del prompt. */
export const CAMPOS_PALETA = [
  "fondo",
  "superficie",
  "acento",
  "precio",
  "secundario",
  "texto",
] as const;
export type CampoPaleta = (typeof CAMPOS_PALETA)[number];
export type PaletaEstado = Record<CampoPaleta, string>;

/** La marca completa de un negocio. */
export interface MarcaEstado extends PaletaEstado {
  franja: FranjaEstado;
  tipografia: TipografiaEstado;
  /** Teléfono de WhatsApp; vacío = el de la ficha. */
  whatsapp: string;
  /** Horario tal como se escribe en el pie («4 pm a 10 pm»). */
  horario: string;
  /**
   * Descripción corta de cada categoría de la carta, por nombre exacto:
   * `{ "TACOS": "RACIÓN DE 3" }`. Las categorías son texto libre en el
   * catálogo, así que esto es el único sitio donde cabe su descripción.
   */
  categorias: Record<string, string>;
}

/** La paleta de la referencia: Yoyi'Sabor, 360 × 640 y ×3 para el PNG. */
export const PALETA_POR_DEFECTO: PaletaEstado = {
  fondo: "#13262F",
  superficie: "#F4E6C8",
  acento: "#F2B01E",
  precio: "#B23A22",
  secundario: "#2A9D8F",
  texto: "#13262F",
};

export const MARCA_POR_DEFECTO: MarcaEstado = {
  ...PALETA_POR_DEFECTO,
  franja: "geometrico",
  tipografia: "fraunces",
  whatsapp: "",
  horario: "",
  categorias: {},
};

/** Contrastes mínimos: 4,5:1 para texto normal y 3:1 para 24 px o más. */
export const CONTRASTE_TEXTO = 4.5;
export const CONTRASTE_GRANDE = 3;

/** Topes de los textos editables, alineados con lo que cabe en el póster. */
export const LARGO_MAX_WHATSAPP = 40;
export const LARGO_MAX_HORARIO = 80;
export const LARGO_MAX_CATEGORIA = 60;
export const MAX_CATEGORIAS = 60;

const HEX = /^#[0-9a-f]{6}$/i;

/** ¿Es un color hex de seis cifras? */
export function esHex(valor: unknown): valor is string {
  return typeof valor === "string" && HEX.test(valor);
}

/** `#RRGGBB` → `[r, g, b]`. Lanza si el hex no es válido. */
export function hexRgb(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

/** `[r, g, b]` → `#RRGGBB`, con cada canal redondeado y acotado. */
export function rgbHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[r, g, b].map((n) => c(n).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** Luminancia relativa WCAG 2.1. */
export function luminancia(hex: string): number {
  const canal = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hexRgb(hex);
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

/** Relación de contraste entre dos colores, de 1 a 21. */
export function contraste(a: string, b: string): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Lleva `color` hacia `destino` un porcentaje de 0 a 1. */
export function mezclar(color: string, destino: string, pct: number): string {
  const [r1, g1, b1] = hexRgb(color);
  const [r2, g2, b2] = hexRgb(destino);
  const t = Math.max(0, Math.min(1, pct));
  return rgbHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/**
 * Un color de texto legible sobre **varios** fondos a la vez.
 *
 * La paleta tiene un solo `texto` y se usa sobre el fondo, la tarjeta y la
 * pastilla de acento, así que no vale ajustarlo para uno y romper los otros.
 * Se prueban el color original, el negro y el blanco —y sus pasos intermedios—
 * y se queda el primero que cumple en todos. `ajustado` dice si hubo que
 * moverse del color que pidió el dueño.
 */
export function textoLegibleSobre(
  fondos: readonly string[],
  texto: string,
  minimo: number = CONTRASTE_TEXTO,
): { color: string; ajustado: boolean; ratio: number } {
  const cumple = (c: string) =>
    fondos.every((fondo) => contraste(fondo, c) >= minimo);
  const ratioMinimo = (c: string) =>
    Math.min(...fondos.map((fondo) => contraste(fondo, c)));

  if (cumple(texto)) return { color: texto, ajustado: false, ratio: ratioMinimo(texto) };

  /* Del color pedido hacia cada extremo, en pasos del 5 %. El primero que
     cumpla gana; si ninguno llega (dos fondos opuestos), se queda el extremo
     con mejor mínimo, que es lo más legible posible. */
  for (const extremo of ["#000000", "#FFFFFF"]) {
    for (let paso = 1; paso <= 20; paso += 1) {
      const candidato = mezclar(texto, extremo, paso / 20);
      if (cumple(candidato)) {
        return { color: candidato, ajustado: true, ratio: ratioMinimo(candidato) };
      }
    }
  }

  const negro = ratioMinimo("#000000");
  const blanco = ratioMinimo("#FFFFFF");
  return negro >= blanco
    ? { color: "#000000", ajustado: true, ratio: negro }
    : { color: "#FFFFFF", ajustado: true, ratio: blanco };
}

/** Oscurece un fondo hasta que el texto blanco cumpla el contraste. */
export function fondoParaTextoBlanco(
  fondo: string,
  minimo: number = CONTRASTE_TEXTO,
): { color: string; ajustado: boolean; ratio: number } {
  if (contraste(fondo, "#FFFFFF") >= minimo) {
    return { color: fondo, ajustado: false, ratio: contraste(fondo, "#FFFFFF") };
  }
  for (let paso = 1; paso <= 20; paso += 1) {
    const candidato = mezclar(fondo, "#000000", paso / 20);
    if (contraste(candidato, "#FFFFFF") >= minimo) {
      return { color: candidato, ajustado: true, ratio: contraste(candidato, "#FFFFFF") };
    }
  }
  return { color: "#000000", ajustado: true, ratio: 21 };
}

/** Los pares que se comprueban y el nombre que se le da al aviso. */
export const PARES_CONTRASTE: readonly {
  nombre: string;
  fondo: CampoPaleta;
  texto: string;
  minimo: number;
}[] = [
  { nombre: "el texto sobre la tarjeta", fondo: "superficie", texto: "texto", minimo: CONTRASTE_TEXTO },
  { nombre: "el texto sobre la pastilla", fondo: "acento", texto: "texto", minimo: CONTRASTE_TEXTO },
  { nombre: "el texto sobre el fondo", fondo: "fondo", texto: "superficie", minimo: CONTRASTE_TEXTO },
  { nombre: "la etiqueta sobre el rojo", fondo: "precio", texto: "#FFFFFF", minimo: CONTRASTE_TEXTO },
  { nombre: "la etiqueta sobre el secundario", fondo: "secundario", texto: "#FFFFFF", minimo: CONTRASTE_TEXTO },
];

export interface ResultadoMarca {
  marca: MarcaEstado;
  /** Una línea por color que hubo que corregir para que se lea. */
  avisos: string[];
}

/**
 * Normaliza lo que llegue del navegador o de la base.
 *
 * Cada campo inválido cae al valor de `base`; no se rechaza la marca entera
 * por un color mal escrito. Después se corrige el texto que no se lea y se
 * avisa. Las categorías se recortan por número y longitud para que un cuerpo
 * manipulado no llene la tabla.
 */
export function normalizarMarca(
  entrada: Partial<MarcaEstado> | null | undefined,
  base: MarcaEstado = MARCA_POR_DEFECTO,
): ResultadoMarca {
  const marca: MarcaEstado = {
    ...base,
    ...Object.fromEntries(
      CAMPOS_PALETA.filter((campo) => esHex(entrada?.[campo])).map((campo) => [
        campo,
        (entrada?.[campo] as string).toUpperCase(),
      ]),
    ),
    franja:
      entrada?.franja && FRANJAS_ESTADO.includes(entrada.franja)
        ? entrada.franja
        : base.franja,
    tipografia:
      entrada?.tipografia && TIPOGRAFIAS_ESTADO.includes(entrada.tipografia)
        ? entrada.tipografia
        : base.tipografia,
    whatsapp: limpiar(entrada?.whatsapp, base.whatsapp, LARGO_MAX_WHATSAPP),
    horario: limpiar(entrada?.horario, base.horario, LARGO_MAX_HORARIO),
    categorias: normalizarCategorias(entrada?.categorias, base.categorias),
  };

  const avisos: string[] = [];

  /* `texto` se usa sobre la tarjeta y la pastilla. Sobre el fondo oscuro se
     pinta `superficie`, así que no entra en esta corrección. */
  const texto = textoLegibleSobre([marca.superficie, marca.acento], marca.texto);
  if (texto.ajustado) {
    avisos.push(
      `Ajustamos el color del texto a ${texto.color} para que se lea sobre la tarjeta y la pastilla.`,
    );
    marca.texto = texto.color;
  }

  return { marca, avisos };
}

function limpiar(valor: unknown, respaldo: string, max: number): string {
  if (typeof valor !== "string") return respaldo;
  return valor.trim().replace(/\s+/g, " ").slice(0, max);
}

function normalizarCategorias(
  entrada: unknown,
  base: Record<string, string>,
): Record<string, string> {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) return base;
  const salida: Record<string, string> = {};
  let total = 0;
  for (const [nombre, descripcion] of Object.entries(entrada)) {
    if (total >= MAX_CATEGORIAS) break;
    const clave = limpiar(nombre, "", LARGO_MAX_CATEGORIA);
    const valor = limpiar(descripcion, "", LARGO_MAX_CATEGORIA);
    if (!clave || !valor) continue;
    salida[clave] = valor;
    total += 1;
  }
  return salida;
}

/**
 * La marca inicial de un negocio que todavía no la ha montado.
 *
 * Parte de la paleta de la referencia y toma de la ficha lo que ya existe: el
 * color de marca (si lo tiene) como acento, el WhatsApp y el horario. No
 * inventa colores nuevos: lo que no hay se queda en el valor por defecto.
 */
export function marcaInicial(datos: {
  colorMarca?: string | null;
  whatsapp?: string | null;
  horario?: string | null;
}): MarcaEstado {
  const marca: MarcaEstado = { ...MARCA_POR_DEFECTO, categorias: {} };
  if (esHex(datos.colorMarca)) marca.acento = datos.colorMarca.toUpperCase();
  marca.whatsapp = limpiar(datos.whatsapp ?? "", "", LARGO_MAX_WHATSAPP);
  marca.horario = limpiar(datos.horario ?? "", "", LARGO_MAX_HORARIO);
  return marca;
}
