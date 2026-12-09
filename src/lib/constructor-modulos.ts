/**
 * El constructor de `/servicios`: precios de módulos y packs, y qué pasa al
 * añadir o quitar un módulo.
 *
 * Vive aparte de `servicios-catalogo.ts` porque lo importa el navegador: solo
 * depende de `plans.ts`, así que el bundle no arrastra las categorías (ni sus
 * `proximos`, que no se publican) ni las fichas.
 */

import {
  CATALOGO,
  PACKS_ORDER,
  alternativosDe,
  dependientesDe,
  type Catalogo,
  type ClaveModulo,
  type Pack,
} from "@/lib/plans";

/**
 * El pack de una categoría que el dueño eligió en `/servicios`, ya resuelto en
 * el servidor. Viaja al panel para abrir la solicitud de propuesta con sus
 * módulos marcados y el precio con descuento a la vista.
 */
export interface PackCategoriaElegido {
  slug: string;
  nombre: string;
  modulos: ClaveModulo[];
  suelto: number;
  pack: number;
}

/** Un slug con forma de categoría. La validez de verdad la decide el servidor. */
export function pareceSlugCategoria(valor: string | null | undefined): valor is string {
  return Boolean(valor && /^[a-z0-9-]{1,48}$/.test(valor));
}

/* ── Precios ──────────────────────────────────────────────────────────────── */

/** Lo que cuestan unos módulos contratados uno a uno. */
export function precioSuelto(
  modulos: readonly ClaveModulo[],
  cat: Catalogo = CATALOGO,
): number {
  const total = [...new Set(modulos)].reduce((s, m) => s + cat.modulos[m].usd, 0);
  return Math.round(total * 100) / 100;
}

export interface PrecioPack {
  /** Los módulos uno a uno. */
  suelto: number;
  /** El precio del pack, el que fija el catálogo. */
  pack: number;
  /** `suelto - pack`; `0` = no hay ahorro y no se dice «descuento». */
  ahorro: number;
}

/** El precio del pack de una categoría: el del catálogo, frente a sus módulos sueltos. */
export function precioPackCategoria(
  slug: string,
  cat: Catalogo = CATALOGO,
): PrecioPack {
  const p = cat.packsCategoria[slug];
  if (!p) return { suelto: 0, pack: 0, ahorro: 0 };
  const suelto = precioSuelto(p.modulos, cat);
  return {
    suelto,
    pack: p.usd,
    ahorro: Math.max(0, Math.round((suelto - p.usd) * 100) / 100),
  };
}

/** Lo que ahorra un pack frente a sus módulos sueltos, en %. Nunca negativo. */
export function pctAhorro(suelto: number, pack: number): number {
  return suelto > 0 ? Math.max(0, Math.round((1 - pack / suelto) * 100)) : 0;
}

/* ── Constructor ──────────────────────────────────────────────────────────── */

/** Los módulos que se arman a mano, por objetivo. Eventos no entra: no existe. */
export const GRUPOS_CONSTRUCTOR: readonly {
  titulo: string;
  modulos: readonly ClaveModulo[];
}[] = [
  { titulo: "Tu carta", modulos: ["menu_pro"] },
  { titulo: "Pedidos y reservas", modulos: ["pedidos_reservas", "pedidos_programados"] },
  { titulo: "Clientes que vuelven", modulos: ["cliente_frecuente"] },
  { titulo: "Que te vean", modulos: ["facebook", "facebook_3", "estados"] },
  { titulo: "Desde el móvil", modulos: ["telegram_botones", "asistente_telegram"] },
];

/* Qué módulos no se llevan juntos (`alternativaA`) y cuáles necesitan a otro
   (`requiere`) lo dice el catálogo: `alternativosDe` y `dependientesDe`. */

export interface CambioSeleccion {
  seleccion: ClaveModulo[];
  /** Lo que cambió además de lo pedido, para decirlo en voz alta. */
  avisos: string[];
}

/** Quita un módulo y, con él, los que dejan de funcionar sin él. */
export function quitarModulo(
  seleccion: readonly ClaveModulo[],
  clave: ClaveModulo,
  cat: Catalogo = CATALOGO,
): CambioSeleccion {
  const fuera = new Set<ClaveModulo>([clave]);
  const avisos: string[] = [];
  for (const dep of dependientesDe(clave, cat)) {
    if (!seleccion.includes(dep)) continue;
    fuera.add(dep);
    avisos.push(
      `También se quitó ${cat.modulos[dep].nombre}: no funciona sin ${cat.modulos[clave].nombre}.`,
    );
  }
  return { seleccion: seleccion.filter((m) => !fuera.has(m)), avisos };
}

/** Añade un módulo, el que necesita, y quita el que ya no hace falta. */
export function anadirModulo(
  seleccion: readonly ClaveModulo[],
  clave: ClaveModulo,
  cat: Catalogo = CATALOGO,
): CambioSeleccion {
  if (seleccion.includes(clave)) return { seleccion: [...seleccion], avisos: [] };
  let actual = [...seleccion];
  const avisos: string[] = [];

  for (const otro of alternativosDe(clave, cat)) {
    if (!actual.includes(otro)) continue;
    const r = quitarModulo(actual, otro, cat);
    actual = r.seleccion;
    avisos.push(
      `Se cambió ${cat.modulos[otro].nombre} por ${cat.modulos[clave].nombre}.`,
      ...r.avisos,
    );
  }
  actual.push(clave);

  for (const requiere of cat.modulos[clave].requiere) {
    if (actual.includes(requiere)) continue;
    /* Si estaba su alternativo (Menú Pro frente a Reservas y pedidos), sale. */
    actual = actual.filter((m) => !alternativosDe(requiere, cat).includes(m));
    actual.push(requiere);
    avisos.push(
      `Se añadió ${cat.modulos[requiere].nombre}: ${cat.modulos[clave].nombre} lo necesita.`,
    );
  }
  return { seleccion: actual, avisos };
}

/** Lee `?modulos=a,b` sin fiarse: solo claves conocidas, sin repetir. */
export function leerModulos(
  valor: string | null | undefined,
  cat: Catalogo = CATALOGO,
): ClaveModulo[] {
  if (!valor) return [];
  const validas = new Set(Object.keys(cat.modulos));
  return [
    ...new Set(
      valor
        .split(",")
        .map((s) => s.trim())
        .filter((s): s is ClaveModulo => validas.has(s)),
    ),
  ];
}

/* ── Textos y enlaces ─────────────────────────────────────────────────────── */

/** «4,4» o «10»: el USD con coma y sin ceros de relleno. */
export function textoUsd(usd: number): string {
  /* A mano y no con `toLocaleString("es-CU")`: Node y algunos navegadores no
     traen esa región y devolvían «9.5». */
  return String(Math.round(usd * 100) / 100).replace(".", ",");
}

/** Quién mira la página, para saber adónde lleva «Contratar». */
export interface Sesion {
  autenticado: boolean;
  /** Tiene algún negocio dado de alta: puede ir directo al pago. */
  tieneNegocio: boolean;
}

/**
 * El destino de contratar, con la elección en la URL.
 *
 * Con negocio, a la sección de planes del panel; con sesión y sin negocio, al
 * alta del negocio; sin sesión, al registro con el alta como `next`. El
 * onboarding y el panel leen `plan` y `modulos` y los validan otra vez.
 */
export function hrefContratar(
  sesion: Sesion,
  eleccion: { plan?: string; modulos?: readonly ClaveModulo[]; pack?: string } = {},
): string {
  /* `pack` es el de una categoría: no se paga directo, se pide como propuesta
     con su descuento (`DESCUENTO_PACK_CATEGORIA`). */
  const qs = eleccion.pack
    ? `pack=${eleccion.pack}`
    : eleccion.plan
      ? `plan=${eleccion.plan}`
      : eleccion.modulos && eleccion.modulos.length > 0
        ? `modulos=${eleccion.modulos.join(",")}`
        : "";
  if (sesion.autenticado && sesion.tieneNegocio) {
    return `/business?seccion=planes${qs ? `&${qs}` : ""}`;
  }
  const onboarding = `/onboarding${qs ? `?${qs}` : ""}`;
  return sesion.autenticado
    ? onboarding
    : `/register?next=${encodeURIComponent(onboarding)}`;
}

/** El slug de «Cualquier negocio»: su página es `/servicios`, sin ruta propia. */
const SLUG_GENERAL = "cualquier-negocio";

/**
 * La URL de una categoría con la selección: `/servicios/cafeteria?modulos=…`.
 * La general es `/servicios`. Es el único sitio que arma esta URL.
 */
export function hrefServicios(
  tipo: string | null,
  modulos: readonly ClaveModulo[] = [],
): string {
  const ruta = tipo && tipo !== SLUG_GENERAL ? `/servicios/${tipo}` : "/servicios";
  return modulos.length > 0 ? `${ruta}?modulos=${modulos.join(",")}` : ruta;
}

/**
 * El plan estándar que da todo lo elegido por lo mismo o menos, si lo hay.
 * El más barato de los que cumplen.
 */
export function planQueConviene(
  seleccion: readonly ClaveModulo[],
  cat: Catalogo = CATALOGO,
): { pack: Pack; usd: number } | null {
  if (seleccion.length === 0) return null;
  const total = precioSuelto(seleccion, cat);
  const pide = seleccion
    .flatMap((m) => cat.modulos[m].funciones)
    .filter((f) => cat.funciones[f].disponible);
  const candidatos = PACKS_ORDER.filter((p) => {
    const da = new Set([...cat.gratis, ...cat.packs[p].funciones]);
    return cat.packs[p].usd <= total && pide.every((f) => da.has(f));
  }).sort((a, b) => cat.packs[a].usd - cat.packs[b].usd);
  const pack = candidatos[0];
  return pack ? { pack, usd: cat.packs[pack].usd } : null;
}

/**
 * Una selección que llega de la URL, con sus dependencias y sin alternativos
 * juntos: la misma regla que el botón «Añadir», aplicada una a una.
 */
export function normalizarSeleccion(
  modulos: readonly ClaveModulo[],
  cat: Catalogo = CATALOGO,
): ClaveModulo[] {
  return modulos.reduce<ClaveModulo[]>(
    (sel, m) => anadirModulo(sel, m, cat).seleccion,
    [],
  );
}
