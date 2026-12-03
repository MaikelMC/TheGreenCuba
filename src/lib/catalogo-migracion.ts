import {
  ESQUEMA_CATALOGO,
  normalizarCatalogo,
} from "@/lib/catalogo-normalizar";
import { CATALOGO, type Catalogo } from "@/lib/plans";

/**
 * La migración del catálogo guardado al esquema de ahora.
 *
 * Puro y sin base de datos: lo usan el script de la fase 3 y las pruebas. El
 * trabajo de transformar es de `normalizarCatalogo` —que ya lee el guardado
 * viejo y el nuevo—; lo que hay aquí es lo que la migración necesita además:
 * saber si toca migrar, **qué textos libres se retiran** y qué cambia de precio,
 * para poder enseñarlo antes de escribir y guardarlo en el historial.
 *
 * Los textos no se tiran: el script los deja en la versión inicial, que es la
 * vuelta atrás. En el catálogo nuevo no queda ninguno porque la lista de lo que
 * incluye cada pieza se genera de sus funciones.
 */

/** Un texto libre que el esquema nuevo ya no tiene, con la pieza a la que era. */
export interface TextoRetirado {
  pieza: string;
  texto: string;
}

export interface MigracionCatalogo {
  /** El catálogo tal como estaba guardado, sin tocar: lo que va al historial. */
  anterior: unknown;
  /** El catálogo en el esquema de ahora. */
  catalogo: Catalogo;
  /** Lo que se escribe en `catalogo_planes.datos`: el catálogo con su marca. */
  datos: Record<string, unknown>;
  /** Si el guardado ya estaba en el esquema nuevo y no hay nada que hacer. */
  yaMigrado: boolean;
  /** Los textos libres que se retiran del catálogo. */
  textosRetirados: TextoRetirado[];
  /** Rótulos «antes → ahora» de lo que cambia, para el informe. */
  cambios: string[];
}

interface PiezaCruda {
  nombre?: unknown;
  texto?: unknown;
  usd?: unknown;
}

/**
 * Lo que hay guardado en `catalogo_planes.datos`, sin suponer la forma.
 *
 * Es un jsonb escrito por versiones distintas del panel: aquí se lee como lo
 * que es —un objeto con listas y textos— y se compara contra `CATALOGO` pieza a
 * pieza para el informe. El catálogo que se guarda sale de `normalizarCatalogo`,
 * no de esto.
 */
function listaDe(
  fuente: Record<string, unknown>,
  campo: string,
): Array<[string, PiezaCruda]> {
  const valor = fuente[campo];
  if (!valor || typeof valor !== "object") return [];
  return Object.entries(valor as Record<string, unknown>)
    .filter(([, pieza]) => pieza && typeof pieza === "object")
    .map(([clave, pieza]) => [clave, pieza as PiezaCruda]);
}

function textoDe(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function precioDe(valor: unknown): number | null {
  const n = typeof valor === "number" ? valor : Number(valor);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Los textos libres de módulos, packs y planes, que el esquema nuevo no tiene. */
function textosDe(fuente: Record<string, unknown>): TextoRetirado[] {
  const salida: TextoRetirado[] = [];

  for (const [clave, pieza] of listaDe(fuente, "modulos")) {
    const texto = textoDe(pieza.texto);
    if (texto) salida.push({ pieza: `Módulo ${clave}`, texto });
  }
  for (const [clave, pieza] of listaDe(fuente, "packs")) {
    const texto = textoDe(pieza.texto);
    if (texto) salida.push({ pieza: `Pack ${clave}`, texto });
  }

  return salida;
}

/** «Módulo menu_pro: 5 USD → 6 USD» cuando el precio cambia al migrar. */
function cambiosDePrecio(
  fuente: Record<string, unknown>,
  catalogo: Catalogo,
): string[] {
  const cambios: string[] = [];

  for (const [clave, pieza] of listaDe(fuente, "modulos")) {
    const antes = precioDe(pieza.usd);
    const ahora = catalogo.modulos[clave as keyof Catalogo["modulos"]]?.usd;
    if (antes !== null && ahora !== undefined && antes !== ahora) {
      cambios.push(`Módulo ${clave}: ${antes} USD → ${ahora} USD`);
    }
  }
  for (const [clave, pieza] of listaDe(fuente, "packs")) {
    const antes = precioDe(pieza.usd);
    const ahora = catalogo.packs[clave as keyof Catalogo["packs"]]?.usd;
    if (antes !== null && ahora !== undefined && antes !== ahora) {
      cambios.push(`Pack ${clave}: ${antes} USD → ${ahora} USD`);
    }
  }
  return cambios;
}

/**
 * El límite de productos de Gratis, que antes era una frase.
 *
 * El catálogo viejo no tenía el número: lo decía su nombre («Gratis · hasta 15
 * productos»). Si la frase traía una cifra distinta del valor por defecto, la
 * migración la conserva, porque es una decisión que el catálogo ya tomó aunque
 * estuviera escrita; lo que se deja de hacer es leerla del texto.
 */
function limiteDeGratis(fuente: Record<string, unknown>): {
  limite: number;
  desdeTexto: number | null;
} {
  const numeros = textoDe(fuente.gratisNombre)
    .match(/\d+/g)
    ?.map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);

  return { limite: CATALOGO.limiteProductos, desdeTexto: numeros?.[0] ?? null };
}

/**
 * Migra lo guardado al esquema de ahora y cuenta lo que cambió.
 *
 * Es idempotente: con `esquema: 2` devuelve el catálogo normalizado y
 * `yaMigrado: true`, sin textos retirados ni cambios. El script se apoya en eso
 * para no escribir dos veces la versión inicial.
 */
export function migrarCatalogo(datos: unknown): MigracionCatalogo {
  if (!datos || typeof datos !== "object") {
    return {
      anterior: datos ?? null,
      catalogo: CATALOGO,
      datos: { esquema: ESQUEMA_CATALOGO, ...CATALOGO },
      yaMigrado: false,
      textosRetirados: [],
      cambios: ["No había catálogo guardado: se parte del de fábrica."],
    };
  }

  const fuente = datos as Record<string, unknown>;
  const catalogo = normalizarCatalogo(datos);
  const yaMigrado = fuente.esquema === ESQUEMA_CATALOGO;
  const cambios = yaMigrado ? [] : cambiosDePrecio(fuente, catalogo);

  if (!yaMigrado) {
    const { limite, desdeTexto } = limiteDeGratis(fuente);
    if (desdeTexto !== null && desdeTexto !== limite) {
      cambios.push(
        `Gratis: el texto decía ${desdeTexto} productos y el límite queda en ${limite}.`,
      );
    }
  }

  return {
    anterior: datos,
    catalogo,
    /* La marca del esquema se guarda con el catálogo: sin ella, la próxima
       lectura lo tomaría por viejo y volvería a meterle las funciones de
       fábrica que la administración quitó. */
    datos: { esquema: ESQUEMA_CATALOGO, ...catalogo },
    yaMigrado,
    textosRetirados: yaMigrado ? [] : textosDe(fuente),
    cambios,
  };
}
