/**
 * Lo que `/servicios` necesita calcular, sin tocar la base ni el navegador.
 *
 * Todo sale de dos fuentes: el catálogo de `plans.ts` (funciones, módulos,
 * precios, disponibilidad) y las categorías de `content/servicios-categorias`
 * (qué le sirve a cada rubro y con qué nombre). Aquí no se escribe ni un precio
 * ni un nombre: se cruzan.
 *
 * Es puro a propósito: lo usa la página en el servidor y lo usa el constructor
 * en el navegador, y los dos tienen que sumar lo mismo.
 */

import {
  CATEGORIAS,
  SLUG_ANTERIOR,
  SLUG_GENERAL,
  type CategoriaServicios,
} from "@/content/servicios-categorias";
import { SERVICIOS } from "@/content/servicios";
import {
  CATALOGO,
  moduloDe,
  PROPUESTA_MODULOS,
  type Catalogo,
  type PackCategoriaCatalogo,
  type ClaveModulo,
  type Funcion,
  type Pack,
} from "@/lib/plans";
import {
  precioPackCategoria,
  precioSuelto,
  textoUsd,
  type PackCategoriaElegido,
} from "@/lib/constructor-modulos";
import { serviciosEfectivos } from "@/lib/pack-medida";
import { absoluteUrl, breadcrumbJsonLd } from "@/lib/structured-data";
import { LA_VERDE_ID } from "@/lib/organizaciones-jsonld";

/* ── Categorías ───────────────────────────────────────────────────────────── */

export const CATEGORIA_GENERAL: CategoriaServicios = CATEGORIAS.find(
  (c) => c.slug === SLUG_GENERAL,
)!;

/** El grupo de un slug, también de los rubros de antes (`?tipo=barberia`). */
export function categoriaPorSlug(slug: string): CategoriaServicios | null {
  const actual = SLUG_ANTERIOR[slug] ?? slug;
  return CATEGORIAS.find((c) => c.slug === actual) ?? null;
}

/** Una función tal como la ve el dueño de una categoría. */
export interface FilaFuncion {
  id: Funcion;
  nombre: string;
  /** Línea de resultado. Sin ella, la fila va sin línea. */
  beneficio: string | null;
  /** El módulo más barato que la abre; `null` si es de Gratis o solo de un plan. */
  modulo: ClaveModulo | null;
  gratis: boolean;
  /** Slug de la ficha «Cómo funciona», si existe. */
  ficha: string | null;
}

/** La ficha «Cómo funciona» de una función, por su `funcion`. */
export function fichaDeFuncion(id: Funcion): string | null {
  return SERVICIOS.find((s) => s.funcion === id)?.slug ?? null;
}

/** La ficha cuyo precio es este módulo, para el «Cómo funciona» de su tarjeta. */
export function fichaDeModulo(clave: ClaveModulo): string | null {
  return (
    SERVICIOS.find((s) => s.precio.tipo === "modulo" && s.precio.clave === clave)
      ?.slug ?? null
  );
}

/**
 * Las funciones **disponibles** de una categoría, cada una una sola vez: las
 * suyas primero, con su nombre adaptado, y después las de «Cualquier negocio».
 * Lo que está en «Próximamente» no sale.
 */
export function funcionesDeCategoria(
  categoria: CategoriaServicios,
  cat: Catalogo = CATALOGO,
): FilaFuncion[] {
  const listas =
    categoria.slug === SLUG_GENERAL
      ? [categoria.funciones]
      : [categoria.funciones, CATEGORIA_GENERAL.funciones];
  const vistas = new Set<Funcion>();
  const filas: FilaFuncion[] = [];
  for (const lista of listas) {
    for (const f of lista) {
      if (vistas.has(f.id)) continue;
      vistas.add(f.id);
      const def = cat.funciones[f.id];
      if (!def.disponible) continue;
      const gratis = cat.gratis.includes(f.id);
      filas.push({
        id: f.id,
        nombre: f.nombre ?? def.texto,
        beneficio: f.detalle ?? (def.beneficio || null),
        modulo: gratis ? null : moduloDe(f.id, cat),
        gratis,
        ficha: fichaDeFuncion(f.id),
      });
    }
  }
  return filas;
}

/** Cuántas funciones reales —no filas— puede usar una categoría hoy. */
export function contarDisponibles(
  categoria: CategoriaServicios,
  cat: Catalogo = CATALOGO,
): number {
  return funcionesDeCategoria(categoria, cat).length;
}

/** Las funciones disponibles de todo el catálogo público, sin repetir. */
export function contarDisponiblesTotal(cat: Catalogo = CATALOGO): number {
  const ids = new Set<Funcion>();
  for (const c of CATEGORIAS) {
    for (const f of funcionesDeCategoria(c, cat)) ids.add(f.id);
  }
  return ids.size;
}

/* ── Precios ──────────────────────────────────────────────────────────────── */

export interface EquivalenteSuelto {
  /** La combinación de módulos más barata que da lo mismo que el plan. */
  modulos: ClaveModulo[];
  usd: number;
  /** Lo que el plan da y ningún módulo suelto vende. */
  soloEnPlan: Funcion[];
}

/**
 * Lo que costaría armar un plan estándar con módulos sueltos.
 *
 * Es la base del «Te conviene si…»: con números reales, no con «con
 * descuento». Se prueban todas las combinaciones de módulos —son nueve, 512
 * combinaciones— y se queda la más barata que cubre todo lo que un módulo
 * puede cubrir. Lo que solo trae el plan (el sello, la prioridad en la IA…)
 * se devuelve aparte. `seguidores` no cuenta: la abre cualquier servicio.
 */
export function equivalenteSuelto(
  pack: Pack,
  cat: Catalogo = CATALOGO,
): EquivalenteSuelto {
  const claves = Object.keys(cat.modulos) as ClaveModulo[];
  const enModulo = new Set(claves.flatMap((c) => cat.modulos[c].funciones));
  const pedidas = cat.packs[pack].funciones.filter(
    (f) =>
      f !== "seguidores" && cat.funciones[f].disponible && !cat.gratis.includes(f),
  );
  const cubrir = pedidas.filter((f) => enModulo.has(f));
  const soloEnPlan = pedidas.filter((f) => !enModulo.has(f));

  let mejor: { modulos: ClaveModulo[]; usd: number } | null = null;
  for (let mascara = 0; mascara < 1 << claves.length; mascara++) {
    const elegidos = claves.filter((_, i) => mascara & (1 << i));
    const da = new Set(elegidos.flatMap((c) => cat.modulos[c].funciones));
    if (!cubrir.every((f) => da.has(f))) continue;
    const usd = precioSuelto(elegidos, cat);
    if (
      !mejor ||
      usd < mejor.usd ||
      (usd === mejor.usd && elegidos.length < mejor.modulos.length)
    ) {
      mejor = { modulos: elegidos, usd };
    }
  }
  return { ...(mejor ?? { modulos: [], usd: 0 }), soloEnPlan };
}


/** «Sello de negocio verificado» → «sello de negocio verificado». */
function enFrase(texto: string): string {
  return texto.charAt(0).toLowerCase() + texto.slice(1);
}

function lista(partes: readonly string[]): string {
  return partes.length < 2
    ? (partes[0] ?? "")
    : `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}`;
}

/**
 * El «Te conviene si…» de un plan estándar, con la comparación real contra
 * los módulos sueltos. Empieza en minúscula: va detrás de «Te conviene si».
 */
export function teConvieneSi(pack: Pack, cat: Catalogo = CATALOGO): string {
  const eq = equivalenteSuelto(pack, cat);
  const usd = cat.packs[pack].usd;
  const modulos = lista(eq.modulos.map((m) => cat.modulos[m].nombre));
  const extra = lista(eq.soloEnPlan.map((f) => enFrase(cat.funciones[f].texto)));

  if (usd < eq.usd) {
    return `quieres ${modulos}: por separado serían ${textoUsd(eq.usd)} USD y aquí pagas ${textoUsd(usd)}.${extra ? ` Además trae ${extra}.` : ""}`;
  }
  if (usd === eq.usd) {
    return `quieres ${modulos}: cuesta lo mismo que por separado${extra ? `, y suma ${extra}` : ""}.`;
  }
  return `además de ${modulos} (${textoUsd(eq.usd)} USD por separado) quieres ${extra || "tenerlo todo junto"}.`;
}

/**
 * El «Incluye:» de cada módulo, con el nombre que usa la categoría.
 *
 * Si un módulo trae entero a otro (Reservas y pedidos trae Menú Pro), se dice
 * «Todo lo de Menú Pro» en vez de repetir sus funciones. Lo que está en
 * «Próximamente» no sale.
 */
export function incluyeDeModulos(
  modulos: readonly ClaveModulo[],
  filas: readonly FilaFuncion[],
  cat: Catalogo = CATALOGO,
): Record<ClaveModulo, string[]> {
  const nombre = new Map(filas.map((f) => [f.id, f.nombre]));
  const salida = {} as Record<ClaveModulo, string[]>;
  for (const clave of modulos) {
    const propias = new Set(cat.modulos[clave].funciones);
    const lineas: string[] = [];
    const cubiertas = new Set<Funcion>();
    for (const otro of modulos) {
      const suyas = cat.modulos[otro].funciones;
      if (otro === clave || suyas.length === 0) continue;
      if (!suyas.every((f) => propias.has(f))) continue;
      lineas.push(`Todo lo de ${cat.modulos[otro].nombre}`);
      for (const f of suyas) cubiertas.add(f);
    }
    for (const f of cat.modulos[clave].funciones) {
      if (cubiertas.has(f) || !cat.funciones[f].disponible) continue;
      lineas.push(nombre.get(f) ?? cat.funciones[f].texto);
    }
    salida[clave] = lineas;
  }
  return salida;
}

/* ── Pack de categoría como propuesta ─────────────────────────────────────── */

/**
 * El pack de una categoría: lo del catálogo (nombre, lema, módulos y precio,
 * que edita administración) y el «Completa» de su rubro.
 */
export function packDeCategoria(
  categoria: CategoriaServicios,
  cat: Catalogo = CATALOGO,
): PackCategoriaCatalogo & { completa: readonly string[] } {
  return { ...cat.packsCategoria[categoria.slug]!, completa: categoria.pack.completa };
}

/** El pack de una categoría, con su precio, o `null` si el slug no existe. */
export function packCategoriaElegido(
  slug: string | null | undefined,
  cat: Catalogo = CATALOGO,
): PackCategoriaElegido | null {
  const categoria = slug ? categoriaPorSlug(slug) : null;
  if (!categoria) return null;
  const { suelto, pack } = precioPackCategoria(categoria.slug, cat);
  const datos = cat.packsCategoria[categoria.slug]!;
  return {
    slug: categoria.slug,
    nombre: datos.nombre,
    modulos: [...datos.modulos],
    suelto,
    pack,
  };
}

/**
 * Si lo que pide el dueño es exactamente el pack de esa categoría. Solo
 * entonces vale su descuento: si quitó o añadió algo, es otra petición y el
 * equipo pone el precio.
 */
export function esPackDeCategoria(
  elegido: PackCategoriaElegido,
  servicios: readonly string[],
): boolean {
  const a = new Set(serviciosEfectivos(servicios));
  const b = new Set(serviciosEfectivos(elegido.modulos));
  return a.size === b.size && [...a].every((x) => b.has(x));
}

/* ── Datos estructurados ──────────────────────────────────────────────────── */

/** Una oferta mensual en USD, dicha para schema.org. */
function ofertaMensual(usd: number, url: string): Record<string, unknown> {
  return {
    "@type": "Offer",
    url,
    price: usd,
    priceCurrency: "USD",
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      price: usd,
      priceCurrency: "USD",
      unitText: "mes",
    },
  };
}

/**
 * La página de una categoría para los buscadores: la miga de pan y cada
 * servicio que se vende ahí —el pack con su descuento y los módulos del
 * constructor— con su precio al mes. Solo lo que está a la venta.
 */
export function serviciosJsonLd(
  categoria: CategoriaServicios,
  modulos: readonly ClaveModulo[],
  cat: Catalogo = CATALOGO,
): Record<string, unknown>[] {
  const esGeneral = categoria.slug === SLUG_GENERAL;
  const ruta = esGeneral ? "/servicios" : `/servicios/${categoria.slug}`;
  const url = absoluteUrl(ruta);
  const proveedor = { "@id": LA_VERDE_ID };
  const pack = precioPackCategoria(categoria.slug, cat);
  const datosPack = cat.packsCategoria[categoria.slug]!;

  return [
    breadcrumbJsonLd([
      { name: "Inicio", url: absoluteUrl("/") },
      { name: "Servicios", url: absoluteUrl("/servicios") },
      ...(esGeneral ? [] : [{ name: categoria.nombre, url }]),
    ]),
    {
      "@context": "https://schema.org",
      "@type": "Service",
      name: datosPack.nombre,
      description: datosPack.lema,
      serviceType: `Pack para ${categoria.nombre.toLowerCase()}`,
      provider: proveedor,
      areaServed: { "@type": "Country", name: "Cuba" },
      offers: ofertaMensual(pack.pack, url),
    },
    ...modulos.map((clave) => ({
      "@context": "https://schema.org",
      "@type": "Service",
      name: cat.modulos[clave].nombre,
      description: PROPUESTA_MODULOS[clave].beneficio,
      provider: proveedor,
      areaServed: { "@type": "Country", name: "Cuba" },
      offers: ofertaMensual(cat.modulos[clave].usd, url),
    })),
  ];
}
