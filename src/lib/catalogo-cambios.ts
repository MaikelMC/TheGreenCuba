/**
 * Qué cambia entre dos catálogos y a quién afecta. Puro: lo usa el servidor para
 * el registro y la versión, y el diálogo «Revisar y guardar».
 */

import { textoUsd } from "@/lib/constructor-modulos";
import {
  PACKS_ORDER,
  precioConDescuento,
  type Catalogo,
  type ClaveModulo,
  type Funcion,
  type Pack,
} from "@/lib/plans";

/* ── Lista de cambios ─────────────────────────────────────────────────────── */

function nombresFunciones(fs: readonly Funcion[], cat: Catalogo): string {
  return fs.map((f) => cat.funciones[f].texto).join(", ");
}

function difLista<T extends string>(antes: readonly T[], despues: readonly T[]) {
  return {
    anade: despues.filter((x) => !antes.includes(x)),
    quita: antes.filter((x) => !despues.includes(x)),
  };
}

/** `1.5 → 2` dicho como «1,5 → 2 USD». */
const usd = (a: number, b: number) => `${textoUsd(a)} → ${textoUsd(b)} USD`;

/**
 * Los cambios de `despues` respecto a `antes`, una frase por cambio y con la
 * pieza por delante («Esencial: precio 3,5 → 4 USD»). Vacía si son iguales.
 */
export function cambiosDeCatalogo(antes: Catalogo, despues: Catalogo): string[] {
  const c: string[] = [];

  /* Funciones lleva nombres de las dos versiones para que un cambio de nombre se lea. */
  const piezaFunciones = (
    pieza: string,
    a: readonly Funcion[],
    d: readonly Funcion[],
  ) => {
    const { anade, quita } = difLista(a, d);
    if (anade.length) c.push(`${pieza}: añade ${nombresFunciones(anade, despues)}`);
    if (quita.length) c.push(`${pieza}: quita ${nombresFunciones(quita, antes)}`);
  };
  const texto = (pieza: string, campo: string, a: string, d: string) => {
    if (a !== d) c.push(`${pieza}: ${campo} «${a}» → «${d}»`);
  };

  /* Gratis. */
  texto(despues.gratisNombre, "nombre", antes.gratisNombre, despues.gratisNombre);
  texto(despues.gratisNombre, "lema", antes.gratisLema, despues.gratisLema);
  piezaFunciones(despues.gratisNombre, antes.gratis, despues.gratis);
  if (antes.limiteProductos !== despues.limiteProductos) {
    c.push(
      `${despues.gratisNombre}: límite de productos ${antes.limiteProductos} → ${despues.limiteProductos}`,
    );
  }

  /* Planes. */
  for (const p of PACKS_ORDER) {
    const a = antes.packs[p];
    const d = despues.packs[p];
    texto(d.nombre, "nombre", a.nombre, d.nombre);
    texto(d.nombre, "lema", a.lema, d.lema);
    if (a.usd !== d.usd) c.push(`${d.nombre}: precio ${usd(a.usd, d.usd)}`);
    if (a.orden !== d.orden) c.push(`${d.nombre}: orden ${a.orden} → ${d.orden}`);
    piezaFunciones(d.nombre, a.funciones, d.funciones);
  }

  /* Módulos. */
  for (const m of Object.keys(despues.modulos) as ClaveModulo[]) {
    const a = antes.modulos[m];
    const d = despues.modulos[m];
    texto(d.nombre, "nombre", a.nombre, d.nombre);
    texto(d.nombre, "lema", a.lema, d.lema);
    if (a.usd !== d.usd) c.push(`${d.nombre}: precio ${usd(a.usd, d.usd)}`);
    piezaFunciones(d.nombre, a.funciones, d.funciones);
    const nom = (cs: readonly ClaveModulo[]) => cs.map((x) => despues.modulos[x].nombre).join(", ");
    const req = difLista(a.requiere, d.requiere);
    if (req.anade.length) c.push(`${d.nombre}: ahora requiere ${nom(req.anade)}`);
    if (req.quita.length) c.push(`${d.nombre}: ya no requiere ${nom(req.quita)}`);
    const alt = difLista(a.alternativaA, d.alternativaA);
    if (alt.anade.length) c.push(`${d.nombre}: ahora es alternativa a ${nom(alt.anade)}`);
    if (alt.quita.length) c.push(`${d.nombre}: ya no es alternativa a ${nom(alt.quita)}`);
  }

  /* Packs por categoría. */
  for (const [slug, d] of Object.entries(despues.packsCategoria)) {
    const a = antes.packsCategoria[slug];
    if (!a) continue;
    texto(d.nombre, "nombre", a.nombre, d.nombre);
    texto(d.nombre, "lema", a.lema, d.lema);
    if (a.usd !== d.usd) c.push(`Pack «${d.nombre}»: precio ${usd(a.usd, d.usd)}`);
    const m = difLista(a.modulos, d.modulos);
    const nom = (cs: readonly ClaveModulo[]) => cs.map((x) => despues.modulos[x].nombre).join(", ");
    if (m.anade.length) c.push(`Pack «${d.nombre}»: añade ${nom(m.anade)}`);
    if (m.quita.length) c.push(`Pack «${d.nombre}»: quita ${nom(m.quita)}`);
  }

  /* Funciones: nombre, beneficio, estado y límite. */
  for (const f of Object.keys(despues.funciones) as Funcion[]) {
    const a = antes.funciones[f];
    const d = despues.funciones[f];
    texto(`Función «${d.texto}»`, "nombre", a.texto, d.texto);
    if ((a.beneficio ?? "") !== (d.beneficio ?? "")) {
      c.push(`Función «${d.texto}»: beneficio «${a.beneficio ?? ""}» → «${d.beneficio ?? ""}»`);
    }
    if (a.disponible !== d.disponible) {
      c.push(`Función «${d.texto}»: ${d.disponible ? "pasa a Disponible" : "pasa a Próximamente"}`);
    }
    if ((a.limite ?? null) !== (d.limite ?? null)) {
      c.push(`Función «${d.texto}»: límite ${a.limite ?? "sin límite"} → ${d.limite ?? "sin límite"}`);
    }
  }

  /* Tasa y ofertas. */
  if (antes.tasaRespaldo !== despues.tasaRespaldo) {
    c.push(`Tasa de respaldo: ${antes.tasaRespaldo} → ${despues.tasaRespaldo} CUP/USD`);
  }
  const oferta = (
    nombre: string,
    a: { activa: boolean; desde: string | null; hasta: string | null },
    d: { activa: boolean; desde: string | null; hasta: string | null },
  ) => {
    if (a.activa !== d.activa) c.push(`${nombre}: ${d.activa ? "se activa" : "se desactiva"}`);
    if (a.desde !== d.desde) c.push(`${nombre}: desde ${a.desde ?? "siempre"} → ${d.desde ?? "siempre"}`);
    if (a.hasta !== d.hasta) c.push(`${nombre}: hasta ${a.hasta ?? "sin fin"} → ${d.hasta ?? "sin fin"}`);
  };
  oferta("2×1 en el primer pago", antes.ofertas.dosPorUno, despues.ofertas.dosPorUno);
  const aa = antes.ofertas.dosPorUno.aplicaA;
  const da = despues.ofertas.dosPorUno.aplicaA;
  const aplica = (campo: string, x: readonly string[], y: readonly string[]) => {
    if (x.length !== y.length || x.some((v) => !y.includes(v))) {
      c.push(`2×1 en el primer pago: ${campo} ${x.length} → ${y.length} piezas`);
    }
  };
  aplica("planes", aa.planes, da.planes);
  aplica("módulos", aa.modulos, da.modulos);
  aplica("packs por categoría", aa.packsCategoria, da.packsCategoria);
  oferta("Prueba gratuita de Pro", antes.ofertas.pruebaGratis, despues.ofertas.pruebaGratis);
  if (antes.ofertas.pruebaGratis.dias !== despues.ofertas.pruebaGratis.dias) {
    c.push(
      `Prueba gratuita de Pro: ${antes.ofertas.pruebaGratis.dias} → ${despues.ofertas.pruebaGratis.dias} días`,
    );
  }
  return c;
}

/* ── Impacto de un cambio de precio ───────────────────────────────────────── */

/** Lo que tiene contratado un negocio, ya resuelto: una fila por suscripción. */
export interface UsoNegocio {
  /** El pack contratado y vigente (`gratis` si no hay). La prueba no cuenta. */
  plan: "gratis" | Pack;
  /** Los módulos sueltos vigentes. */
  modulos: readonly ClaveModulo[];
  /** Descuento acordado con ese negocio, en %. */
  descuentoPct: number | null;
}

export interface ImpactoPieza {
  tipo: "plan" | "modulo";
  clave: string;
  nombre: string;
  antesUsd: number;
  despuesUsd: number;
  /** Negocios que la tienen contratada hoy. */
  negocios: number;
  /** Lo que cambia al mes cuando renueven, con sus descuentos. */
  deltaMesUsd: number;
}

const cent = (n: number) => Math.round(n * 100) / 100;

/**
 * Por cada plan o módulo con el precio cambiado: cuántos negocios lo tienen y
 * cuánto cambia el ingreso mensual al renovar. Los cobros ya registrados no
 * cambian: esto es lo que pasará desde la próxima renovación. Los packs por
 * categoría no entran: no se contratan, se piden como propuesta con su precio.
 */
export function impactoDeCambio(
  antes: Catalogo,
  despues: Catalogo,
  uso: readonly UsoNegocio[],
): ImpactoPieza[] {
  const r: ImpactoPieza[] = [];
  const delta = (a: number, d: number, negocios: readonly UsoNegocio[]) =>
    cent(
      negocios.reduce(
        (t, n) =>
          t +
          precioConDescuento(d, n.descuentoPct).final -
          precioConDescuento(a, n.descuentoPct).final,
        0,
      ),
    );

  for (const p of PACKS_ORDER) {
    const a = antes.packs[p].usd;
    const d = despues.packs[p].usd;
    if (a === d) continue;
    const tienen = uso.filter((n) => n.plan === p);
    r.push({
      tipo: "plan",
      clave: p,
      nombre: despues.packs[p].nombre,
      antesUsd: a,
      despuesUsd: d,
      negocios: tienen.length,
      deltaMesUsd: delta(a, d, tienen),
    });
  }
  for (const m of Object.keys(despues.modulos) as ClaveModulo[]) {
    const a = antes.modulos[m].usd;
    const d = despues.modulos[m].usd;
    if (a === d) continue;
    const tienen = uso.filter((n) => n.modulos.includes(m));
    r.push({
      tipo: "modulo",
      clave: m,
      nombre: despues.modulos[m].nombre,
      antesUsd: a,
      despuesUsd: d,
      negocios: tienen.length,
      deltaMesUsd: delta(a, d, tienen),
    });
  }
  return r;
}

/** Negocios e ingreso mensual de cada plan y módulo con el catálogo dado. */
export function ingresoPorPieza(
  cat: Catalogo,
  uso: readonly UsoNegocio[],
): { plan: Record<Pack, { negocios: number; usdMes: number }>; modulo: Record<ClaveModulo, { negocios: number; usdMes: number }> } {
  const plan = Object.fromEntries(
    PACKS_ORDER.map((p) => [p, { negocios: 0, usdMes: 0 }]),
  ) as Record<Pack, { negocios: number; usdMes: number }>;
  const modulo = Object.fromEntries(
    (Object.keys(cat.modulos) as ClaveModulo[]).map((m) => [m, { negocios: 0, usdMes: 0 }]),
  ) as Record<ClaveModulo, { negocios: number; usdMes: number }>;
  for (const n of uso) {
    if (n.plan !== "gratis") {
      plan[n.plan].negocios += 1;
      plan[n.plan].usdMes = cent(plan[n.plan].usdMes + precioConDescuento(cat.packs[n.plan].usd, n.descuentoPct).final);
    }
    for (const m of n.modulos) {
      modulo[m].negocios += 1;
      modulo[m].usdMes = cent(modulo[m].usdMes + precioConDescuento(cat.modulos[m].usd, n.descuentoPct).final);
    }
  }
  return { plan, modulo };
}
