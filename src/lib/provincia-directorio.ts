import { tieneRespaldo } from "@/lib/energia";
import { estadoAhora } from "@/lib/ficha/horario";
import { listPlaces } from "@/lib/db/queries";
import { FILLER_PLACE_IDS } from "@/lib/places";
import type { UserPlace } from "@/lib/places-store";
import { slugify } from "@/lib/utils";

/**
 * Las páginas de provincia del directorio.
 *
 * Una provincia no es una ciudad: en Cuba agrupa varios municipios, y por eso
 * estas páginas existen aparte de los hubs de ciudad. Lo que aportan es lo que
 * ninguna otra página puede decir: cuántos negocios hay publicados en toda la
 * provincia, **cuántos están abiertos ahora**, cuántos aceptan CUP y cuántos
 * tienen planta. Ese texto se calcula de los datos, no se escribe a mano.
 *
 * Los conteos van en una función aparte y con la forma mínima del negocio, para
 * poder probarlos sin construir una ficha entera.
 */

export interface LugarResumen {
  horario?: UserPlace["horario"];
  schedule?: UserPlace["schedule"];
  status?: UserPlace["status"];
  payments: readonly string[];
  energiaRespaldo?: UserPlace["energiaRespaldo"];
}

export interface ResumenProvincia {
  total: number;
  abiertos: number;
  aceptanCup: number;
  conPlanta: number;
}

/** «1 negocio» / «12 negocios». */
function n(total: number, singular: string, plural: string): string {
  return `${total} ${total === 1 ? singular : plural}`;
}

/*
 * Aquí solo cuenta «abierto» de verdad, no «no se sabe». El filtro del mapa
 * deja pasar lo desconocido porque su trabajo es quitar negocios, pero esta
 * página **afirma** un número al público: un horario que no se puede leer no
 * puede sumar como si estuviera abierto.
 */
function estaAbierto(place: LugarResumen, now: Date): boolean {
  return (
    estadoAhora({
      horario: place.horario ?? null,
      schedule: place.schedule ?? "",
      status: place.status,
      now,
    }) === "abierto"
  );
}

export function resumenProvincia(
  places: readonly LugarResumen[],
  now: Date,
): ResumenProvincia {
  let abiertos = 0;
  let aceptanCup = 0;
  let conPlanta = 0;
  for (const place of places) {
    if (estaAbierto(place, now)) abiertos += 1;
    if (place.payments.includes("CUP")) aceptanCup += 1;
    if (tieneRespaldo(place.energiaRespaldo)) conPlanta += 1;
  }
  return { total: places.length, abiertos, aceptanCup, conPlanta };
}

/**
 * La introducción de la página, armada con los números reales.
 *
 * Cada frase se cae si su cifra es cero: «0 tienen planta» no informa, y una
 * página que empieza contando vacíos parece un catálogo roto.
 */
export function textoResumenProvincia(
  provincia: string,
  resumen: ResumenProvincia,
): string {
  const partes: string[] = [];
  if (resumen.total > 0) {
    partes.push(
      `${n(resumen.total, "negocio publicado", "negocios publicados")} en la provincia de ${provincia}.`,
    );
  }
  if (resumen.abiertos > 0) {
    partes.push(
      `${resumen.abiertos} ${resumen.abiertos === 1 ? "está abierto" : "están abiertos"} ahora.`,
    );
  }
  if (resumen.aceptanCup > 0) {
    partes.push(
      `${resumen.aceptanCup} ${resumen.aceptanCup === 1 ? "acepta" : "aceptan"} CUP.`,
    );
  }
  if (resumen.conPlanta > 0) {
    partes.push(
      `${resumen.conPlanta} ${resumen.conPlanta === 1 ? "tiene" : "tienen"} planta eléctrica.`,
    );
  }
  return partes.join(" ");
}

/** Los negocios publicados de una provincia, o `null` si no hay ninguno. */
export async function cargarProvincia(
  provinciaSlug: string,
): Promise<{ provincia: string; places: UserPlace[] } | null> {
  const places = (await listPlaces({ onlyActive: true, limit: 500 })).filter(
    (place) =>
      place.reviewStatus === "approved" &&
      !FILLER_PLACE_IDS.has(place.id) &&
      slugify(place.province ?? "") === provinciaSlug,
  );
  if (places.length === 0) return null;

  /* El nombre con tildes sale de la fila, no del slug. */
  const provincia = places[0]!.province ?? provinciaSlug;
  return { provincia, places };
}
