/**
 * La validación estricta de lo que llega a guardar el catálogo.
 *
 * `normalizarCatalogo` es indulgente a propósito —no puede tumbar la lectura—,
 * pero al **guardar** no se puede aceptar en silencio un precio roto y que
 * parezca que se guardó otra cosa: aquí se rechaza con el motivo. Si pasa, el
 * catálogo se normaliza con el esquema actual (las listas guardadas mandan).
 */

import { ESQUEMA_CATALOGO, normalizarCatalogo } from "@/lib/catalogo-normalizar";
import {
  CATALOGO,
  FUNCIONES,
  MODULOS,
  PACKS_CATEGORIA,
  PACKS_ORDER,
  type Catalogo,
  type ClaveModulo,
} from "@/lib/plans";

type Resultado = { ok: true; catalogo: Catalogo } | { ok: false; errores: string[] };

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Positivo y con a lo sumo dos decimales (centavos). */
function precioValido(v: unknown): boolean {
  return typeof v === "number" && Number.isFinite(v) && v > 0 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
}

const textoValido = (v: unknown) => typeof v === "string" && v.trim().length > 0;

export function validarCatalogo(body: unknown): Resultado {
  const errores: string[] = [];
  const src = obj(body);
  const claves = Object.keys(MODULOS) as ClaveModulo[];
  const funcionesValidas = new Set(Object.keys(FUNCIONES));

  /* Una lista de funciones solo con funciones que existen. */
  const funcionesDe = (donde: string, v: unknown) => {
    if (v === undefined) return;
    if (!Array.isArray(v)) return void errores.push(`${donde}: las funciones deben ser una lista.`);
    for (const f of v) {
      if (typeof f !== "string" || !funcionesValidas.has(f)) {
        errores.push(`${donde}: la función «${String(f)}» no existe.`);
      }
    }
  };
  const modulosDe = (donde: string, v: unknown, permitirVacia: boolean) => {
    if (v === undefined) return;
    if (!Array.isArray(v)) return void errores.push(`${donde}: debe ser una lista de módulos.`);
    if (!permitirVacia && v.length === 0) errores.push(`${donde}: debe llevar al menos un módulo.`);
    for (const m of v) {
      if (typeof m !== "string" || !claves.includes(m as ClaveModulo)) {
        errores.push(`${donde}: el módulo «${String(m)}» no existe.`);
      }
    }
  };

  if (!textoValido(src.gratisNombre ?? CATALOGO.gratisNombre)) errores.push("Gratis: el nombre no puede estar vacío.");
  funcionesDe("Gratis", src.gratis);
  if (src.limiteProductos !== undefined && !(Number.isInteger(src.limiteProductos) && (src.limiteProductos as number) > 0)) {
    errores.push("Gratis: el límite de productos debe ser un entero positivo.");
  }
  const respaldo = src.tasaRespaldo ?? src.tasaCup;
  if (respaldo !== undefined && !(typeof respaldo === "number" && Number.isFinite(respaldo) && respaldo > 0)) {
    errores.push("La tasa de respaldo debe ser un número positivo.");
  }

  const funciones = obj(src.funciones);
  for (const [f, v] of Object.entries(funciones)) {
    if (!funcionesValidas.has(f)) {
      errores.push(`La función «${f}» no existe.`);
      continue;
    }
    const d = obj(v);
    if (d.texto !== undefined && !textoValido(d.texto)) errores.push(`Función «${f}»: el nombre no puede estar vacío.`);
    if (d.limite !== undefined && d.limite !== null && !(Number.isInteger(d.limite) && (d.limite as number) > 0)) {
      errores.push(`Función «${f}»: el límite debe ser un entero positivo.`);
    }
  }

  const modulos = obj(src.modulos);
  for (const [m, v] of Object.entries(modulos)) {
    if (!claves.includes(m as ClaveModulo)) {
      errores.push(`El módulo «${m}» no existe.`);
      continue;
    }
    const d = obj(v);
    const donde = `Módulo «${String(d.nombre ?? MODULOS[m as ClaveModulo].nombre)}»`;
    if (d.nombre !== undefined && !textoValido(d.nombre)) errores.push(`Módulo ${m}: el nombre no puede estar vacío.`);
    if (d.usd !== undefined && !precioValido(d.usd)) errores.push(`${donde}: el precio debe ser positivo, con a lo sumo dos decimales.`);
    funcionesDe(donde, d.funciones);
    modulosDe(`${donde} (requiere)`, d.requiere, true);
    modulosDe(`${donde} (alternativa a)`, d.alternativaA, true);
    for (const r of Array.isArray(d.requiere) ? d.requiere : []) {
      if (r === m) errores.push(`${donde}: no puede requerirse a sí mismo.`);
      if (Array.isArray(d.alternativaA) && d.alternativaA.includes(r)) {
        errores.push(`${donde}: «${String(r)}» no puede ser a la vez requisito y alternativa.`);
      }
    }
    if (Array.isArray(d.alternativaA) && d.alternativaA.includes(m)) {
      errores.push(`${donde}: no puede ser alternativa de sí mismo.`);
    }
  }

  const packs = obj(src.packs);
  for (const [p, v] of Object.entries(packs)) {
    if (!(PACKS_ORDER as readonly string[]).includes(p)) {
      errores.push(`El plan «${p}» no existe.`);
      continue;
    }
    const d = obj(v);
    const donde = `Plan «${String(d.nombre ?? p)}»`;
    if (d.nombre !== undefined && !textoValido(d.nombre)) errores.push(`Plan ${p}: el nombre no puede estar vacío.`);
    if (d.usd !== undefined && !precioValido(d.usd)) errores.push(`${donde}: el precio debe ser positivo, con a lo sumo dos decimales.`);
    if (d.orden !== undefined && !(typeof d.orden === "number" && Number.isFinite(d.orden))) errores.push(`${donde}: el orden debe ser un número.`);
    funcionesDe(donde, d.funciones);
  }

  const packsCat = obj(src.packsCategoria);
  for (const [slug, v] of Object.entries(packsCat)) {
    if (!(slug in PACKS_CATEGORIA)) {
      errores.push(`La categoría «${slug}» no existe.`);
      continue;
    }
    const d = obj(v);
    const donde = `Pack «${String(d.nombre ?? PACKS_CATEGORIA[slug]!.nombre)}»`;
    if (d.nombre !== undefined && !textoValido(d.nombre)) errores.push(`Pack ${slug}: el nombre no puede estar vacío.`);
    if (d.usd !== undefined && !precioValido(d.usd)) errores.push(`${donde}: el precio debe ser positivo, con a lo sumo dos decimales.`);
    modulosDe(donde, d.modulos, false);
  }

  /* Las dependencias no pueden dar vueltas: A requiere B requiere A no se puede cumplir. */
  const requiere = (m: ClaveModulo): ClaveModulo[] => {
    const r = obj(modulos[m]).requiere;
    return Array.isArray(r) ? (r.filter((x) => claves.includes(x as ClaveModulo)) as ClaveModulo[]) : [...MODULOS[m].requiere];
  };
  for (const m of claves) {
    const visto = new Set<ClaveModulo>();
    const pila = [...requiere(m)];
    while (pila.length) {
      const x = pila.pop()!;
      if (x === m) {
        errores.push(`Las dependencias de «${m}» dan una vuelta: se requiere a sí mismo.`);
        break;
      }
      if (visto.has(x)) continue;
      visto.add(x);
      pila.push(...requiere(x));
    }
  }

  const ofertas = obj(src.ofertas);
  const fecha = (v: unknown) => v === null || v === undefined || (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)));
  for (const [clave, nombre] of [["dosPorUno", "2×1"], ["pruebaGratis", "Prueba gratuita"]] as const) {
    const o = obj(ofertas[clave]);
    if (!fecha(o.desde) || !fecha(o.hasta)) errores.push(`${nombre}: las fechas deben ser AAAA-MM-DD.`);
    else if (typeof o.desde === "string" && typeof o.hasta === "string" && o.desde > o.hasta) {
      errores.push(`${nombre}: la fecha de fin es anterior a la de inicio.`);
    }
  }
  const dias = obj(ofertas.pruebaGratis).dias;
  if (dias !== undefined && !(Number.isInteger(dias) && (dias as number) >= 1 && (dias as number) <= 365)) {
    errores.push("Prueba gratuita: los días deben ser un entero entre 1 y 365.");
  }

  if (errores.length > 0) return { ok: false, errores };
  return { ok: true, catalogo: normalizarCatalogo({ ...src, esquema: ESQUEMA_CATALOGO }) };
}
