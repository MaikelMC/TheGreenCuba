import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { estadosBrand, places, type EstadoBrandRow } from "@/lib/db/schema";
import {
  MARCA_POR_DEFECTO,
  marcaInicial,
  normalizarMarca,
  type MarcaEstado,
  type ResultadoMarca,
} from "@/lib/estados/marca";

/**
 * La marca de un negocio, del lado del servidor.
 *
 * Si el negocio todavía no guardó su kit, se devuelve uno sembrado con lo que
 * ya tiene la ficha (color de marca, WhatsApp y horario) y `guardada: false`.
 * Así la pantalla de «Tu marca» abre con algo que enseñar y el dueño solo
 * confirma, en vez de empezar de cero.
 */

export interface MarcaGuardada {
  marca: MarcaEstado;
  /** `false` = todavía no hay fila en `estados_brand`. */
  guardada: boolean;
  /** Datos de la ficha que la pantalla no edita aquí. */
  ficha: {
    nombre: string;
    logoUrl: string | null;
  };
  fase2: boolean;
}

type FilaNegocio = {
  id: string;
  name: string;
  slug: string;
  province: string | null;
  logoUrl: string | null;
  colorMarca: string | null;
  whatsapp: string | null;
  phone: string | null;
  schedule: string | null;
  estadosFase2: boolean;
};

async function leerFicha(placeId: string): Promise<FilaNegocio | null> {
  const [fila] = await db
    .select({
      id: places.id,
      name: places.name,
      slug: places.slug,
      province: places.province,
      logoUrl: places.logoUrl,
      colorMarca: places.colorMarca,
      whatsapp: places.whatsapp,
      phone: places.phone,
      schedule: places.schedule,
      estadosFase2: places.estadosFase2,
    })
    .from(places)
    .where(eq(places.id, placeId))
    .limit(1);
  return fila ?? null;
}

function marcaDeFila(fila: EstadoBrandRow, base: MarcaEstado): MarcaEstado {
  return {
    fondo: fila.fondo,
    superficie: fila.superficie,
    acento: fila.acento,
    precio: fila.precio,
    secundario: fila.secundario,
    texto: fila.texto,
    franja: fila.franja,
    tipografia: fila.tipografia,
    whatsapp: fila.whatsapp ?? base.whatsapp,
    horario: fila.horario ?? base.horario,
    categorias: fila.categoriasDescripcion ?? {},
  };
}

/** La marca del negocio y lo mínimo de su ficha para pintarla. */
export async function leerMarca(placeId: string): Promise<MarcaGuardada | null> {
  const ficha = await leerFicha(placeId);
  if (!ficha) return null;

  const inicial = marcaInicial({
    colorMarca: ficha.colorMarca,
    whatsapp: ficha.whatsapp ?? ficha.phone,
    horario: ficha.schedule,
  });

  const [fila] = await db
    .select()
    .from(estadosBrand)
    .where(eq(estadosBrand.placeId, placeId))
    .limit(1);

  return {
    marca: fila ? normalizarMarca(marcaDeFila(fila, inicial)).marca : inicial,
    guardada: Boolean(fila),
    ficha: {
      nombre: ficha.name,
      logoUrl: ficha.logoUrl,
    },
    fase2: ficha.estadosFase2,
  };
}

/**
 * Guarda la marca ya normalizada. Nunca rechaza la marca entera por un color:
 * lo inválido cae al valor que ya había y el texto que no se lea se corrige.
 */
export async function guardarMarca(
  placeId: string,
  entrada: unknown,
): Promise<ResultadoMarca | null> {
  const ficha = await leerFicha(placeId);
  if (!ficha) return null;

  const [fila] = await db
    .select()
    .from(estadosBrand)
    .where(eq(estadosBrand.placeId, placeId))
    .limit(1);

  const inicial = marcaInicial({
    colorMarca: ficha.colorMarca,
    whatsapp: ficha.whatsapp ?? ficha.phone,
    horario: ficha.schedule,
  });
  const base = fila ? marcaDeFila(fila, inicial) : inicial;

  const resultado = normalizarMarca(
    (entrada ?? null) as Partial<MarcaEstado> | null,
    base,
  );
  const { marca } = resultado;

  await db
    .insert(estadosBrand)
    .values({
      placeId,
      fondo: marca.fondo,
      superficie: marca.superficie,
      acento: marca.acento,
      precio: marca.precio,
      secundario: marca.secundario,
      texto: marca.texto,
      franja: marca.franja,
      tipografia: marca.tipografia,
      whatsapp: marca.whatsapp || null,
      horario: marca.horario || null,
      categoriasDescripcion: marca.categorias,
    })
    .onConflictDoUpdate({
      target: estadosBrand.placeId,
      set: {
        fondo: marca.fondo,
        superficie: marca.superficie,
        acento: marca.acento,
        precio: marca.precio,
        secundario: marca.secundario,
        texto: marca.texto,
        franja: marca.franja,
        tipografia: marca.tipografia,
        whatsapp: marca.whatsapp || null,
        horario: marca.horario || null,
        categoriasDescripcion: marca.categorias,
        actualizadoEn: new Date(),
      },
    });

  return resultado;
}

/** ¿Tiene este negocio la fase 2 encendida? */
export async function fase2Activa(placeId: string): Promise<boolean> {
  const [fila] = await db
    .select({ fase2: places.estadosFase2 })
    .from(places)
    .where(eq(places.id, placeId))
    .limit(1);
  return fila?.fase2 ?? false;
}

/** La marca por defecto, para vistas previas sin negocio. */
export { MARCA_POR_DEFECTO };
