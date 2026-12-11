import {
  CATALOGO,
  FUNCIONES,
  MODULOS,
  PACKS,
  PACKS_CATEGORIA,
  PACKS_ORDER,
  type AplicaOferta,
  type Catalogo,
  type ClaveModulo,
  type Funcion,
  type FuncionCatalogo,
  type ModuloCatalogo,
  type OfertasCatalogo,
  type Pack,
  type PackCatalogo,
  type PackCategoriaCatalogo,
  type VigenciaOferta,
} from "@/lib/plans";
import { SLUG_ANTERIOR, SLUG_GENERAL } from "@/content/servicios-categorias";

/**
 * La frontera de confianza del catálogo: convierte lo que haya en la columna
 * —o lo que llegue por la API— en un `Catalogo` que cumple el tipo, campo a
 * campo, cayendo al valor de fábrica en todo lo que no valide.
 *
 * Puro y sin base de datos a propósito: lo leen `catalogo-server` (la lectura
 * con caché), la migración y las pruebas.
 */

/** Tope de cualquier texto editable. Une nombre, lema y descripción. */
const MAX_TEXTO = 800;

const CLAVES_FUNCION = Object.keys(FUNCIONES) as Funcion[];
const CLAVES_MODULO = Object.keys(MODULOS) as ClaveModulo[];

/**
 * La forma del catálogo guardado. Con `esquema: 2` las listas de funciones
 * guardadas **mandan** —quitar una función de un pack es una decisión—; sin él
 * (un catálogo de antes del rediseño) se les suman las funciones nuevas de
 * fábrica, como se hacía siempre. El guardado lo escribe la API de planes.
 */
export const ESQUEMA_CATALOGO = 2;

/** Un texto recortado y no vacío, o el de fábrica. */
function texto(valor: unknown, porDefecto: string): string {
  if (typeof valor !== "string") return porDefecto;
  const limpio = valor.trim().slice(0, MAX_TEXTO);
  return limpio || porDefecto;
}

/**
 * El beneficio de una función: el guardado si es texto (vacío = quitarlo), y
 * si no hay nada guardado, el de fábrica.
 */
function beneficioDe(
  valor: unknown,
  porDefecto: string | undefined,
): { beneficio?: string } {
  const elegido =
    typeof valor === "string" ? valor.trim().slice(0, MAX_TEXTO) : porDefecto;
  return elegido ? { beneficio: elegido } : { beneficio: "" };
}

/** Un entero positivo, o el de fábrica (que puede no existir). */
function entero(valor: unknown, porDefecto: number | undefined): number | undefined {
  const n = typeof valor === "number" ? valor : Number(valor);
  return Number.isInteger(n) && n > 0 && n <= 100_000 ? n : porDefecto;
}

/** Un precio finito y no negativo, o el de fábrica. */
function precio(valor: unknown, porDefecto: number): number {
  const n = typeof valor === "number" ? valor : Number(valor);
  if (!Number.isFinite(n) || n < 0) return porDefecto;
  return Math.round(n * 100) / 100;
}

/**
 * Una lista de claves conocidas, sin repetir.
 *
 * `null` cuando lo que llegó no es una lista —y entonces quien llama usa el
 * valor de fábrica—, pero `[]` cuando sí lo es y está vacía: **«sin funciones»
 * es una decisión válida del administrador**, no un dato que falte.
 */
function claves<T extends string>(valor: unknown, validas: readonly T[]): T[] | null {
  if (!Array.isArray(valor)) return null;
  const permitidas = new Set<string>(validas);
  return [
    ...new Set(valor.filter((x): x is T => typeof x === "string" && permitidas.has(x))),
  ];
}

/**
 * La lista de funciones guardada. En el esquema nuevo manda tal cual; en el
 * viejo se le suman las funciones de fábrica que falten, para que una función
 * nueva del código aparezca sin que nadie re-guarde.
 */
function funcionesGuardadas<T extends string>(
  valor: unknown,
  validas: readonly T[],
  factory: readonly T[],
  actual: boolean,
): T[] {
  const stored = claves(valor, validas);
  if (stored === null) return [...factory];
  if (actual) return stored;
  const storedSet = new Set(stored);
  return [...stored, ...factory.filter((f) => !storedSet.has(f))];
}

/** Un objeto de la columna, o uno vacío. Nunca `null`. */
function objeto(valor: unknown): Record<string, unknown> {
  return valor && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : {};
}

/** `AAAA-MM-DD` real, o `null`. */
function fechaDia(valor: unknown): string | null {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  return Number.isNaN(Date.parse(`${valor}T00:00:00Z`)) ? null : valor;
}

/** Un instante ISO real, o `null`. */
function instanteIso(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const t = Date.parse(valor);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

/** Activa, desde y hasta de una oferta; lo que falte, de fábrica. */
function vigencia(o: Record<string, unknown>, def: VigenciaOferta): VigenciaOferta {
  return {
    activa: typeof o.activa === "boolean" ? o.activa : def.activa,
    desde: "desde" in o ? fechaDia(o.desde) : def.desde,
    hasta: "hasta" in o ? fechaDia(o.hasta) : def.hasta,
  };
}

function aplicaA(valor: unknown, def: AplicaOferta): AplicaOferta {
  const o = objeto(valor);
  return {
    planes: claves(o.planes, PACKS_ORDER) ?? def.planes,
    modulos: claves(o.modulos, CLAVES_MODULO) ?? def.modulos,
    packsCategoria:
      claves(
        /* Los rubros fundidos en un tipo heredan la oferta; los que cayeron a la
           general, no: la general es otro pack. */
        Array.isArray(o.packsCategoria)
          ? o.packsCategoria.map((s) => {
              const nuevo = SLUG_ANTERIOR[String(s)];
              return nuevo && nuevo !== SLUG_GENERAL ? nuevo : s;
            })
          : o.packsCategoria,
        Object.keys(PACKS_CATEGORIA),
      ) ?? def.packsCategoria,
  };
}

/** Las ofertas. `legado` es la casilla de antes del rediseño, `trialNegociosNuevos`. */
function ofertas(valor: unknown, legado: unknown): OfertasCatalogo {
  const src = objeto(valor);
  const def = CATALOGO.ofertas;
  const dos = objeto(src.dosPorUno);
  const prueba = objeto(src.pruebaGratis);
  return {
    dosPorUno: {
      ...vigencia(dos, def.dosPorUno),
      aplicaA: aplicaA(dos.aplicaA, def.dosPorUno.aplicaA),
    },
    pruebaGratis: {
      ...vigencia(prueba, def.pruebaGratis),
      activa:
        typeof prueba.activa === "boolean"
          ? prueba.activa
          : typeof legado === "boolean"
            ? legado
            : def.pruebaGratis.activa,
      dias: entero(prueba.dias, def.pruebaGratis.dias) ?? def.pruebaGratis.dias,
    },
  };
}

/**
 * Lo guardado, convertido en un catálogo que cumple el tipo.
 *
 * Nunca lanza: todo lo que no valide cae al valor de fábrica de **ese campo**,
 * no al catálogo entero. Así un `usd` roto no borra también los nombres, y
 * arreglar un campo no obliga a rehacer los demás. Lee las dos formas del
 * guardado: la de antes del rediseño (con `texto` por módulo, `tasaCup`,
 * `trialNegociosNuevos`) y la actual; el `texto` libre ya no existe y se ignora.
 */
export function normalizarCatalogo(datos: unknown): Catalogo {
  const src = objeto(datos);
  const actual = src.esquema === ESQUEMA_CATALOGO;

  const respaldo = Number(src.tasaRespaldo ?? src.tasaCup);
  const tasaRespaldo =
    Number.isFinite(respaldo) && respaldo > 0 ? respaldo : CATALOGO.tasaRespaldo;

  const funciones = {} as Record<Funcion, FuncionCatalogo>;
  const fSrc = objeto(src.funciones);
  for (const clave of CLAVES_FUNCION) {
    const def: FuncionCatalogo = FUNCIONES[clave];
    const dado = objeto(fSrc[clave]);
    const limite = entero(dado.limite, def.limite);
    funciones[clave] = {
      texto: texto(dado.texto, def.texto),
      disponible:
        typeof dado.disponible === "boolean" ? dado.disponible : def.disponible,
      /* Se edita en /admin/planes. Un texto vacío es «sin línea», a propósito;
         si no hay nada guardado, el de fábrica. */
      ...beneficioDe(dado.beneficio, def.beneficio),
      ...(limite !== undefined ? { limite } : {}),
    };
  }

  const modulos = {} as Record<ClaveModulo, ModuloCatalogo>;
  const mSrc = objeto(src.modulos);
  for (const clave of CLAVES_MODULO) {
    const def: ModuloCatalogo = MODULOS[clave];
    const dado = objeto(mSrc[clave]);
    /* Un módulo no se requiere ni se excluye a sí mismo. */
    const otros = CLAVES_MODULO.filter((c) => c !== clave);
    modulos[clave] = {
      nombre: texto(dado.nombre, def.nombre),
      lema: texto(dado.lema, def.lema),
      usd: precio(dado.usd, def.usd),
      funciones: funcionesGuardadas(dado.funciones, CLAVES_FUNCION, def.funciones, actual),
      requiere: claves(dado.requiere, otros) ?? def.requiere,
      alternativaA: claves(dado.alternativaA, otros) ?? def.alternativaA,
    };
  }
  /* Las alternativas van en las dos direcciones: si A excluye a B, B excluye a A. */
  for (const a of CLAVES_MODULO) {
    for (const b of modulos[a].alternativaA) {
      if (!modulos[b].alternativaA.includes(a)) {
        modulos[b] = { ...modulos[b], alternativaA: [...modulos[b].alternativaA, a] };
      }
    }
  }

  const packs = {} as Record<Pack, PackCatalogo>;
  const pSrc = objeto(src.packs);
  for (const clave of PACKS_ORDER) {
    const def: PackCatalogo = PACKS[clave];
    const dado = objeto(pSrc[clave]);
    const orden = Number(dado.orden);
    packs[clave] = {
      nombre: texto(dado.nombre, def.nombre),
      lema: texto(dado.lema, def.lema),
      usd: precio(dado.usd, def.usd),
      orden: Number.isFinite(orden) ? orden : def.orden,
      funciones: funcionesGuardadas(dado.funciones, CLAVES_FUNCION, def.funciones, actual),
    };
  }

  const packsCategoria: Record<string, PackCategoriaCatalogo> = {};
  const cSrc = objeto(src.packsCategoria);
  for (const [slug, def] of Object.entries(PACKS_CATEGORIA)) {
    /* Un pack guardado con el slug del rubro de antes (`alimentos`, `barberia`…)
       sigue valiendo para el grupo que lo recogió. */
    const anterior = Object.keys(SLUG_ANTERIOR).find(
      (viejo) => SLUG_ANTERIOR[viejo] === slug && slug !== SLUG_GENERAL && viejo in cSrc,
    );
    const dado = objeto(cSrc[slug] ?? (anterior ? cSrc[anterior] : undefined));
    const modulosPack = claves(dado.modulos, CLAVES_MODULO);
    packsCategoria[slug] = {
      nombre: texto(dado.nombre, def.nombre),
      lema: texto(dado.lema, def.lema),
      modulos: modulosPack && modulosPack.length > 0 ? modulosPack : def.modulos,
      usd: precio(dado.usd, def.usd),
    };
  }

  return {
    tasaCup: tasaRespaldo,
    /* Lo guardado es siempre la tasa manual: la viva la pone `cargarCatalogo`
       en el momento de leer, no se persiste. Así el respaldo no se pisa con
       una cotización que caduca. */
    tasaCupFuente: "manual",
    tasaCupActualizadaEn: null,
    tasaRespaldo,
    tasaRespaldoActualizadaEn: instanteIso(src.tasaRespaldoActualizadaEn),
    gratisNombre: texto(src.gratisNombre, CATALOGO.gratisNombre),
    gratisLema: texto(src.gratisLema, CATALOGO.gratisLema),
    gratis: funcionesGuardadas(src.gratis, CLAVES_FUNCION, CATALOGO.gratis, actual),
    limiteProductos:
      entero(src.limiteProductos, CATALOGO.limiteProductos) ?? CATALOGO.limiteProductos,
    funciones,
    modulos,
    packs,
    packsCategoria,
    ofertas: ofertas(src.ofertas, src.trialNegociosNuevos),
  };
}

