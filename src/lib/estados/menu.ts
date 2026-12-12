/**
 * El menú de hoy: datos del catálogo, precios y paginación.
 *
 * Módulo **puro** para que la página, el endpoint y las pruebas usen las mismas
 * cuentas. No consulta la base ni dibuja: recibe los productos ya resueltos y
 * devuelve las páginas con sus filas. El canvas solo pinta lo que sale de aquí.
 *
 * La regla que manda es no inventar nada: un precio sin cifra clara se enseña
 * tal como lo escribió el dueño, y una moneda sin tasa no se convierte.
 */

import { parsePrecio } from "@/lib/ofertas";

export const ESPACIO_FINO = "\u202F";

/** Un producto tal como lo entrega el endpoint de catálogo. */
export interface ProductoMenu {
  id: string;
  nombre: string;
  categoria: string | null;
  /** «Q. BLANCO», «Q. GOUDA»… */
  variante?: string | null;
  /** La descripción de la carta («Ración de 2 · queso blanco»). */
  descripcion?: string | null;
  /** Texto libre del catálogo («2 100», «3–5 USD», «A convenir»). */
  precio: string;
  moneda: string;
  /** «DE LA CASA». */
  especialidad?: boolean;
  /** La etiqueta de variante va en el color de acento en vez de en blanco. */
  varianteAcento?: boolean;
  /** Si se puede pedir hoy. Los agotados no entran en las filas. */
  disponible: boolean;
}

export interface CategoriaMenu {
  nombre: string;
  /** Descripción corta del kit de marca («RACIÓN DE 3»). */
  descripcion?: string;
  productos: readonly ProductoMenu[];
}

export interface PrecioMenu {
  /** Lo que va grande: en CUP si el precio es en CUP. */
  principal: string;
  /** Lo pequeño a la derecha: el equivalente, o `null` si no hay tasa. */
  secundario: string | null;
  /** Moneda del precio principal, para que el diseño decida el ancho. */
  moneda: string;
}

export type FilaMenu =
  | {
      tipo: "categoria";
      nombre: string;
      descripcion?: string;
      /** Esta cabecera es la continuación de la página anterior. */
      continua: boolean;
    }
  | { tipo: "producto"; producto: ProductoMenu; precio: PrecioMenu };

export interface PaginaMenu {
  /** 1-based. */
  numero: number;
  filas: readonly FilaMenu[];
  /** Aviso de agotados de las categorías de esta página; `null` si no hay. */
  agotados: string | null;
}

export interface ResultadoMenu {
  paginas: readonly PaginaMenu[];
  /** Productos disponibles que entraron. */
  total: number;
  /** Categorías con al menos un producto disponible, en orden de catálogo. */
  categorias: readonly string[];
  /** `true` cuando hay más de `maxPaginasSinAviso`. */
  demasiadoLargo: boolean;
}

export interface OpcionesMenu {
  /** Filas por página. Por defecto, `ESTADOS_FASE2.filasPorPagina`. */
  filasPorPagina?: number;
  /** Lo que ocupa una cabecera. Por defecto, 1,5. */
  cabeceraEquivale?: number;
  /** Categorías elegidas por el dueño. Sin lista = todas las que tengan algo. */
  categorias?: readonly string[];
  /** El dueño puede apagar el aviso de agotados. */
  mostrarAgotados?: boolean;
  /** A partir de cuántas páginas se avisa. Por defecto, 4. */
  maxPaginasSinAviso?: number;
  /** CUP por USD. Sin tasa, no se calcula el precio secundario. */
  tasa?: number | null;
  /** Descripción corta de cada categoría, del kit de marca. */
  descripciones?: Record<string, string>;
}

/** Agrupa por categoría respetando el orden del catálogo. */
export function agruparCategorias(
  productos: readonly ProductoMenu[],
): CategoriaMenu[] {
  const orden: string[] = [];
  const grupos = new Map<string, ProductoMenu[]>();
  for (const producto of productos) {
    const nombre = producto.categoria?.trim() || "Otros";
    if (!grupos.has(nombre)) {
      grupos.set(nombre, []);
      orden.push(nombre);
    }
    grupos.get(nombre)!.push(producto);
  }
  return orden.map((nombre) => ({ nombre, productos: grupos.get(nombre)! }));
}

/* Palabras que no identifican el relleno de un producto: si se quitan, queda
   «camarón», «res», «atún»…, que es lo que el aviso agrupa. */
const RELLENO = new Set([
  "taco",
  "tacos",
  "burrito",
  "burritos",
  "quesadilla",
  "quesadillas",
  "empanada",
  "empanadas",
  "tequeño",
  "tequeños",
  "tequeno",
  "tequenos",
  "porcion",
  "porción",
  "racion",
  "ración",
  "unidad",
  "unidades",
  "de",
  "del",
  "con",
  "y",
  "el",
  "la",
  "los",
  "las",
  "al",
  "a",
]);

function normalizarPalabra(palabra: string): string {
  return palabra
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** Las palabras del nombre que identifican el producto, en su forma original. */
function palabrasClave(nombre: string): string[] {
  return nombre
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((p) => p && !RELLENO.has(normalizarPalabra(p)));
}

/**
 * «Hoy no hay camarón, ahumado, res, atún ni pollo.»
 *
 * Toma de cada nombre la última palabra significativa (el relleno) y quita
 * repetidos. Si no hay palabras útiles, usa el nombre entero. Hasta cinco; el
 * resto se resume con «y X más».
 */
export function resumenAgotados(
  nombres: readonly string[],
  max = 5,
): string | null {
  if (nombres.length === 0) return null;
  const vistos: string[] = [];
  for (const nombre of nombres) {
    const palabras = palabrasClave(nombre);
    const clave = palabras[palabras.length - 1] || nombre.trim();
    if (!clave) continue;
    const normal = normalizarPalabra(clave);
    if (!vistos.some((v) => normalizarPalabra(v) === normal)) {
      vistos.push(clave.charAt(0).toLowerCase() + clave.slice(1));
    }
  }
  if (vistos.length === 0) return null;
  const lista = vistos.slice(0, max);
  const resto = vistos.length - lista.length;
  const union =
    lista.length === 1
      ? lista[0]!
      : `${lista.slice(0, -1).join(", ")} ni ${lista[lista.length - 1]}`;
  return `Hoy no hay ${union}${resto > 0 ? ` y ${resto} más` : ""}.`;
}

function miles(entero: number): string {
  return String(Math.abs(Math.round(entero))).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ESPACIO_FINO,
  );
}

/** CUP sin decimales y con espacio fino: «2 100». */
export function formatoCupMenu(valor: number): string {
  return miles(valor);
}

/** USD con dos decimales y punto: «2.21». */
export function formatoUsdMenu(valor: number): string {
  return valor.toFixed(2);
}

/**
 * El precio de una fila. Si el catálogo está en CUP y hay tasa, el pequeño es
 * USD; si está en USD, el principal es USD y el pequeño CUP. Sin tasa no se
 * convierte: el secundario queda `null` y el diseño no deja hueco.
 */
export function precioDeFila(
  producto: Pick<ProductoMenu, "precio" | "moneda">,
  tasa: number | null,
): PrecioMenu {
  const moneda = producto.moneda.trim().toUpperCase() || "CUP";
  const valor = parsePrecio(producto.precio);
  const texto = producto.precio.trim();

  if (valor === null) {
    return {
      principal: texto ? `${texto}${moneda === "CUP" ? "" : ` ${moneda}`}` : "—",
      secundario: null,
      moneda,
    };
  }

  if (moneda === "CUP") {
    return {
      principal: formatoCupMenu(valor),
      secundario:
        tasa && tasa > 0 ? `${formatoUsdMenu(valor / tasa)} USD` : null,
      moneda,
    };
  }

  if (moneda === "USD") {
    return {
      principal: `${formatoUsdMenu(valor)} USD`,
      secundario:
        tasa && tasa > 0 ? `${formatoCupMenu(valor * tasa)} CUP` : null,
      moneda,
    };
  }

  return { principal: `${texto} ${moneda}`.trim(), secundario: null, moneda };
}

/**
 * Reparte las categorías en páginas sin partir una categoría salvo que no quepa
 * sola. La cabecera cuenta `cabeceraEquivale`; si una categoría se parte, la
 * siguiente página repite la cabecera con «(sigue)».
 */
export function paginarCategorias(
  categorias: readonly CategoriaMenu[],
  filasPorPagina: number,
  cabeceraEquivale: number,
): {
  categoria: string;
  productos: ProductoMenu[];
  continua: boolean;
}[][] {
  const capacidad = Math.max(1, Math.floor(filasPorPagina));
  const cabecera = Math.max(0, cabeceraEquivale);
  const paginas: {
    categoria: string;
    productos: ProductoMenu[];
    continua: boolean;
  }[][] = [];
  let actual: {
    categoria: string;
    productos: ProductoMenu[];
    continua: boolean;
  }[] = [];
  let usadas = 0;

  const nuevaPagina = () => {
    if (actual.length > 0) paginas.push(actual);
    actual = [];
    usadas = 0;
  };

  for (const categoria of categorias) {
    let resto = [...categoria.productos];
    let continua = false;
    while (resto.length > 0) {
      /* La cabecera vale 1,5: el total se redondea hacia abajo al comprobar,
         para que la referencia de 10 filas y 3 cabeceras (14,5) quepa en 14. */
      const cabeEntera =
        Math.floor(usadas + cabecera + resto.length) <= capacidad;
      if (cabeEntera) {
        actual.push({ categoria: categoria.nombre, productos: resto, continua });
        usadas += cabecera + resto.length;
        resto = [];
        break;
      }

      if (usadas > 0) {
        nuevaPagina();
        continue;
      }

      /* La categoría no cabe ni en una página vacía: se parte. La cabecera
         ocupa su parte y el resto se llena con productos. */
      const hueco = Math.max(1, Math.ceil(capacidad - cabecera));
      actual.push({
        categoria: categoria.nombre,
        productos: resto.slice(0, hueco),
        continua,
      });
      usadas = cabecera + Math.min(hueco, resto.length);
      resto = resto.slice(hueco);
      continua = true;
    }
  }

  if (actual.length > 0) paginas.push(actual);
  return paginas;
}

/**
 * El menú completo: filtra los disponibles, agrupa y pagina. Los agotados se
 * usan solo para el aviso; nunca se convierten en filas.
 */
export function construirMenu(
  productos: readonly ProductoMenu[],
  opciones: OpcionesMenu = {},
): ResultadoMenu {
  const filasPorPagina =
    opciones.filasPorPagina ?? 14;
  const cabeceraEquivale = opciones.cabeceraEquivale ?? 1.5;
  const mostrarAgotados = opciones.mostrarAgotados ?? true;
  const maxPaginas = opciones.maxPaginasSinAviso ?? 4;
  const tasa = opciones.tasa ?? null;

  const elegidas = opciones.categorias
    ? new Set(opciones.categorias.map((c) => c.trim()).filter(Boolean))
    : null;

  const disponibles = productos.filter(
    (p) => p.disponible && (!elegidas || elegidas.has(p.categoria?.trim() || "Otros")),
  );
  const agotados = productos.filter(
    (p) => !p.disponible && (!elegidas || elegidas.has(p.categoria?.trim() || "Otros")),
  );

  const grupos = agruparCategorias(disponibles).map((g) => ({
    ...g,
    descripcion: opciones.descripciones?.[g.nombre]?.trim() || undefined,
  }));
  const paginasBase = paginarCategorias(
    grupos,
    filasPorPagina,
    cabeceraEquivale,
  );

  const paginas: PaginaMenu[] = paginasBase.map((bloques, indice) => {
    const filas: FilaMenu[] = [];
    const categoriasDePagina = new Set<string>();
    for (const bloque of bloques) {
      categoriasDePagina.add(bloque.categoria);
      filas.push({
        tipo: "categoria",
        nombre: bloque.categoria,
        descripcion: grupoDescripcion(grupos, bloque.categoria),
        continua: bloque.continua,
      });
      for (const producto of bloque.productos) {
        filas.push({
          tipo: "producto",
          producto,
          precio: precioDeFila(producto, tasa),
        });
      }
    }
    return {
      numero: indice + 1,
      filas,
      agotados: mostrarAgotados
        ? resumenAgotados(
            agotados
              .filter((p) => categoriasDePagina.has(p.categoria?.trim() || "Otros"))
              .map((p) => p.nombre),
          )
        : null,
    };
  });

  return {
    paginas,
    total: disponibles.length,
    categorias: grupos.map((g) => g.nombre),
    demasiadoLargo: paginas.length > maxPaginas,
  };
}

function grupoDescripcion(
  grupos: readonly CategoriaMenu[],
  nombre: string,
): string | undefined {
  return grupos.find((g) => g.nombre === nombre)?.descripcion;
}

/**
 * Aplica la tasa a un resultado ya paginado. Se hace aparte para que el cliente
 * pueda cambiar de moneda sin volver a paginar.
 */
export function conTasa(
  resultado: ResultadoMenu,
  tasa: number | null,
): ResultadoMenu {
  return {
    ...resultado,
    paginas: resultado.paginas.map((pagina) => ({
      ...pagina,
      filas: pagina.filas.map((fila) =>
        fila.tipo === "producto"
          ? { ...fila, precio: precioDeFila(fila.producto, tasa) }
          : fila,
      ),
    })),
  };
}
