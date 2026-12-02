/**
 * Las reglas del catálogo: lo que cuesta cada pieza por separado, cuánto ahorra
 * y qué está mal. Todo puro, sobre un `Catalogo`: lo leen el servidor (al
 * guardar), el Resumen de /admin/planes y las pruebas.
 */

import { precioSuelto, textoUsd } from "@/lib/constructor-modulos";
import {
  CATALOGO,
  PACKS_ORDER,
  incluyeDePack,
  ofertaVigente,
  type Catalogo,
  type ClaveModulo,
  type Funcion,
  type Pack,
} from "@/lib/plans";

/* ── Precio por separado ──────────────────────────────────────────────────── */

export interface PrecioSeparado {
  /** La combinación de módulos más barata que da las funciones de pago. */
  modulos: ClaveModulo[];
  usd: number;
  /** Funciones de pago que ningún módulo vende: «no se puede contratar suelta». */
  sinModulo: Funcion[];
}

function combinacionValida(set: readonly ClaveModulo[], cat: Catalogo): boolean {
  return set.every(
    (m) =>
      cat.modulos[m].requiere.every((r) => set.includes(r)) &&
      !cat.modulos[m].alternativaA.some((a) => set.includes(a)),
  );
}

/**
 * Lo que costarían unas funciones contratadas con módulos sueltos: la
 * combinación más barata que las cubre, con `requiere` cumplido y sin dos
 * alternativos juntos. Solo cuentan las funciones de pago y disponibles;
 * `seguidores` la abre cualquier servicio, así que no obliga a ningún módulo.
 * ponytail: se prueban todas las combinaciones (2^módulos); con más de ~15
 * módulos habría que pasar a otro método.
 */
export function precioPorSeparado(
  funciones: readonly Funcion[],
  cat: Catalogo = CATALOGO,
): PrecioSeparado {
  const claves = Object.keys(cat.modulos) as ClaveModulo[];
  const enModulo = new Set(claves.flatMap((c) => cat.modulos[c].funciones));
  const pedidas = funciones.filter(
    (f) => f !== "seguidores" && cat.funciones[f].disponible && !cat.gratis.includes(f),
  );
  const sinModulo = pedidas.filter((f) => !enModulo.has(f));
  const cubrir = pedidas.filter((f) => enModulo.has(f));
  const pideSeguidores = funciones.includes("seguidores") && !cat.gratis.includes("seguidores");

  let mejor: { modulos: ClaveModulo[]; usd: number } | null = null;
  for (let mascara = 0; mascara < 1 << claves.length; mascara++) {
    const elegidos = claves.filter((_, i) => mascara & (1 << i));
    if (elegidos.length === 0 && (cubrir.length > 0 || pideSeguidores)) continue;
    if (!combinacionValida(elegidos, cat)) continue;
    const da = new Set(elegidos.flatMap((c) => cat.modulos[c].funciones));
    if (!cubrir.every((f) => da.has(f))) continue;
    const usd = precioSuelto(elegidos, cat);
    if (!mejor || usd < mejor.usd || (usd === mejor.usd && elegidos.length < mejor.modulos.length)) {
      mejor = { modulos: elegidos, usd };
    }
  }
  return mejor
    ? { ...mejor, sinModulo }
    : { modulos: [], usd: 0, sinModulo: [...sinModulo, ...cubrir] };
}

/** Lo que cuestan los módulos de un pack estándar contratados por separado. */
export function precioPackPorSeparado(pack: Pack, cat: Catalogo = CATALOGO): PrecioSeparado {
  return precioPorSeparado(cat.packs[pack].funciones, cat);
}

export interface Ahorro {
  /** `separado - pieza`; negativo si la pieza es más cara. */
  usd: number;
  /** En % del precio por separado; negativo si es más cara. */
  pct: number;
  estado: "ahorra" | "igual" | "mas_caro";
}

const centavos = (usd: number) => Math.round(usd * 100);

export function ahorroDe(usdPieza: number, usdSeparado: number): Ahorro {
  const dif = centavos(usdSeparado) - centavos(usdPieza);
  return {
    usd: dif / 100,
    pct: usdSeparado > 0 ? Math.round((dif / centavos(usdSeparado)) * 100) : 0,
    estado: dif > 0 ? "ahorra" : dif === 0 ? "igual" : "mas_caro",
  };
}

/* ── En qué piezas está una función ───────────────────────────────────────── */

export interface PiezaRef {
  tipo: "plan" | "modulo" | "pack_categoria" | "funcion" | "tasa" | "oferta";
  clave: string;
}

export interface PiezaConFuncion extends PiezaRef {
  nombre: string;
  /** Tiene precio: Gratis no cuenta como pieza de pago. */
  dePago: boolean;
}

/** Las piezas que incluyen una función: Gratis, planes, módulos y packs por categoría. */
export function piezasDeFuncion(funcion: Funcion, cat: Catalogo = CATALOGO): PiezaConFuncion[] {
  const r: PiezaConFuncion[] = [];
  if (cat.gratis.includes(funcion)) {
    r.push({ tipo: "plan", clave: "gratis", nombre: cat.gratisNombre, dePago: false });
  }
  for (const p of PACKS_ORDER) {
    if (cat.packs[p].funciones.includes(funcion)) {
      r.push({ tipo: "plan", clave: p, nombre: cat.packs[p].nombre, dePago: true });
    }
  }
  for (const m of Object.keys(cat.modulos) as ClaveModulo[]) {
    if (cat.modulos[m].funciones.includes(funcion)) {
      r.push({ tipo: "modulo", clave: m, nombre: cat.modulos[m].nombre, dePago: true });
    }
  }
  for (const [slug, p] of Object.entries(cat.packsCategoria)) {
    if (p.modulos.some((m) => cat.modulos[m].funciones.includes(funcion))) {
      r.push({ tipo: "pack_categoria", clave: slug, nombre: p.nombre, dePago: true });
    }
  }
  return r;
}

/* ── Alertas ──────────────────────────────────────────────────────────────── */

export type TipoAlerta =
  | "proximamente_de_pago"
  | "no_ahorra"
  | "requiere_ausente"
  | "alternativas_juntas"
  | "tasa_desviada"
  | "ofertas_juntas"
  | "sin_beneficio";

export interface AlertaCatalogo {
  /** Estable: sirve de clave en la interfaz. */
  id: string;
  tipo: TipoAlerta;
  /** `error` = rojo, rompe una regla; `aviso` = ámbar, a revisar. */
  gravedad: "aviso" | "error";
  pieza: PiezaRef;
  mensaje: string;
  /** Qué hacer para corregirlo. */
  accion: string;
}

/** Más de esto de distancia entre el respaldo y la tasa viva y se avisa. */
export const DESVIACION_TASA_PCT = 10;

/**
 * Todo lo que está mal o dudoso en el catálogo. Se calcula siempre.
 * `tasaViva` es la de mercado, si se tiene; sin ella no se compara el respaldo.
 */
export function alertasCatalogo(
  cat: Catalogo = CATALOGO,
  opciones: { tasaViva?: number | null; ahora?: Date } = {},
): AlertaCatalogo[] {
  const alertas: AlertaCatalogo[] = [];
  const modulos = Object.keys(cat.modulos) as ClaveModulo[];
  const nombresProx = (fs: readonly Funcion[]) =>
    fs.filter((f) => !cat.funciones[f].disponible).map((f) => cat.funciones[f].texto);

  /* Próximamente en una pieza de pago. */
  for (const p of PACKS_ORDER) {
    const prox = nombresProx(cat.packs[p].funciones);
    if (prox.length === 0) continue;
    alertas.push({
      id: `proximamente:plan:${p}`,
      tipo: "proximamente_de_pago",
      gravedad: "error",
      pieza: { tipo: "plan", clave: p },
      mensaje: `${cat.packs[p].nombre} incluye lo que aún no existe: ${prox.join(", ")}.`,
      accion: "Quita esas funciones del plan; lo que no está en producción no se vende.",
    });
  }
  for (const m of modulos) {
    const prox = nombresProx(cat.modulos[m].funciones);
    if (prox.length === 0 || cat.modulos[m].usd <= 0) continue;
    alertas.push({
      id: `proximamente:modulo:${m}`,
      tipo: "proximamente_de_pago",
      gravedad: "error",
      pieza: { tipo: "modulo", clave: m },
      mensaje: `${cat.modulos[m].nombre} incluye lo que aún no existe: ${prox.join(", ")}.`,
      accion: "Quita esas funciones del módulo o no lo publiques hasta que existan.",
    });
  }
  for (const [slug, p] of Object.entries(cat.packsCategoria)) {
    const prox = nombresProx([...new Set(p.modulos.flatMap((m) => cat.modulos[m].funciones))]);
    if (prox.length === 0) continue;
    alertas.push({
      id: `proximamente:pack_categoria:${slug}`,
      tipo: "proximamente_de_pago",
      gravedad: "error",
      pieza: { tipo: "pack_categoria", clave: slug },
      mensaje: `El pack «${p.nombre}» lleva lo que aún no existe: ${prox.join(", ")}.`,
      accion: "Cambia los módulos del pack o quita esas funciones del módulo.",
    });
  }

  /* Un plan o pack que no ahorra frente a sus módulos sueltos. */
  for (const p of PACKS_ORDER) {
    const sep = precioPackPorSeparado(p, cat);
    if (sep.modulos.length === 0) continue;
    const a = ahorroDe(cat.packs[p].usd, sep.usd);
    if (a.estado === "ahorra") continue;
    const extra =
      sep.sinModulo.length > 0
        ? ` Trae además ${sep.sinModulo.map((f) => cat.funciones[f].texto).join(", ")}, que no se vende suelto.`
        : "";
    alertas.push({
      id: `no_ahorra:plan:${p}`,
      tipo: "no_ahorra",
      gravedad: a.estado === "mas_caro" ? "error" : "aviso",
      pieza: { tipo: "plan", clave: p },
      mensaje:
        a.estado === "igual"
          ? `${cat.packs[p].nombre} cuesta lo mismo que por separado (${textoUsd(sep.usd)} USD).${extra}`
          : `${cat.packs[p].nombre} cuesta más que por separado: ${textoUsd(cat.packs[p].usd)} frente a ${textoUsd(sep.usd)} USD.${extra}`,
      accion: "Baja el precio del plan o súbele valor con funciones que no se vendan sueltas.",
    });
  }
  for (const [slug, p] of Object.entries(cat.packsCategoria)) {
    const suelto = precioSuelto(p.modulos, cat);
    const a = ahorroDe(p.usd, suelto);
    if (a.estado === "ahorra") continue;
    alertas.push({
      id: `no_ahorra:pack_categoria:${slug}`,
      tipo: "no_ahorra",
      gravedad: a.estado === "mas_caro" ? "error" : "aviso",
      pieza: { tipo: "pack_categoria", clave: slug },
      mensaje:
        a.estado === "igual"
          ? `El pack «${p.nombre}» cuesta lo mismo que sus módulos por separado (${textoUsd(suelto)} USD).`
          : `El pack «${p.nombre}» cuesta más que sus módulos por separado: ${textoUsd(p.usd)} frente a ${textoUsd(suelto)} USD.`,
      accion: "Baja el precio del pack para que ahorrar sea real.",
    });
  }

  /* Un módulo incluido que requiere otro que no está. */
  for (const [slug, p] of Object.entries(cat.packsCategoria)) {
    for (const m of p.modulos) {
      for (const r of cat.modulos[m].requiere) {
        if (p.modulos.includes(r)) continue;
        alertas.push({
          id: `requiere_ausente:pack_categoria:${slug}:${m}`,
          tipo: "requiere_ausente",
          gravedad: "error",
          pieza: { tipo: "pack_categoria", clave: slug },
          mensaje: `El pack «${p.nombre}» lleva ${cat.modulos[m].nombre}, que necesita ${cat.modulos[r].nombre}, y no lo lleva.`,
          accion: `Añade ${cat.modulos[r].nombre} al pack o quita ${cat.modulos[m].nombre}.`,
        });
      }
    }
  }
  for (const pk of PACKS_ORDER) {
    const da = new Set([...cat.gratis, ...cat.packs[pk].funciones]);
    for (const m of modulos) {
      const mf = cat.modulos[m].funciones;
      if (mf.length === 0 || !mf.every((f) => da.has(f))) continue; // el módulo no está entero
      for (const r of cat.modulos[m].requiere) {
        if (cat.modulos[r].funciones.every((f) => da.has(f))) continue;
        alertas.push({
          id: `requiere_ausente:plan:${pk}:${m}`,
          tipo: "requiere_ausente",
          gravedad: "error",
          pieza: { tipo: "plan", clave: pk },
          mensaje: `${cat.packs[pk].nombre} trae lo de ${cat.modulos[m].nombre}, que necesita ${cat.modulos[r].nombre}, y no lo trae.`,
          accion: `Añade las funciones de ${cat.modulos[r].nombre} al plan.`,
        });
      }
    }
  }

  /* Dos alternativas en el mismo pack por categoría. (En un plan estándar un
     módulo grande contiene al pequeño —Facebook ×3 a Facebook—: es normal.) */
  for (const [slug, p] of Object.entries(cat.packsCategoria)) {
    for (const m of p.modulos) {
      for (const a of cat.modulos[m].alternativaA) {
        if (a <= m || !p.modulos.includes(a)) continue;
        alertas.push({
          id: `alternativas_juntas:pack_categoria:${slug}:${m}:${a}`,
          tipo: "alternativas_juntas",
          gravedad: "error",
          pieza: { tipo: "pack_categoria", clave: slug },
          mensaje: `El pack «${p.nombre}» lleva ${cat.modulos[m].nombre} y ${cat.modulos[a].nombre}, que son uno u otro.`,
          accion: "Deja solo uno de los dos.",
        });
      }
    }
  }

  /* La tasa de respaldo lejos de la viva. */
  const viva = opciones.tasaViva;
  if (viva && viva > 0) {
    const pct = Math.abs(cat.tasaRespaldo - viva) / viva * 100;
    if (pct > DESVIACION_TASA_PCT) {
      alertas.push({
        id: "tasa_desviada",
        tipo: "tasa_desviada",
        gravedad: "aviso",
        pieza: { tipo: "tasa", clave: "respaldo" },
        mensaje: `La tasa de respaldo (${Math.round(cat.tasaRespaldo)}) está un ${Math.round(pct)} % ${cat.tasaRespaldo < viva ? "por debajo" : "por encima"} de la viva (${Math.round(viva)}).`,
        accion: "Usa la tasa de hoy como respaldo.",
      });
    }
  }

  /* 2×1 y prueba gratuita a la vez. */
  const ahora = opciones.ahora ?? new Date();
  if (ofertaVigente(cat.ofertas.dosPorUno, ahora) && ofertaVigente(cat.ofertas.pruebaGratis, ahora)) {
    alertas.push({
      id: "ofertas_juntas",
      tipo: "ofertas_juntas",
      gravedad: "aviso",
      pieza: { tipo: "oferta", clave: "dosPorUno" },
      mensaje: "El 2×1 y la prueba gratuita están activos a la vez: un negocio nuevo recibe los dos.",
      accion: "Decide si pueden convivir; si no, desactiva una o fecha una de las dos.",
    });
  }

  /* Funciones disponibles sin beneficio escrito. */
  for (const [f, def] of Object.entries(cat.funciones) as [Funcion, Catalogo["funciones"][Funcion]][]) {
    if (!def.disponible || def.beneficio?.trim()) continue;
    alertas.push({
      id: `sin_beneficio:${f}`,
      tipo: "sin_beneficio",
      gravedad: "aviso",
      pieza: { tipo: "funcion", clave: f },
      mensaje: `«${def.texto}» no tiene beneficio escrito: sale sin su línea de resultado.`,
      accion: "Escribe el beneficio en una línea.",
    });
  }

  return alertas;
}
