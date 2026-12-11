import { haversineM } from "@/lib/map/routing";
import { tieneRespaldo } from "@/lib/energia";
import { hayOferta } from "@/lib/ofertas";
import { estadoAhora, estadoDesdeTexto } from "@/lib/ficha/horario";
import { enCategoria } from "@/lib/ficha/clasificacion";
import type { UserPlace } from "@/lib/places-store";

/**
 * Los filtros del mapa del home.
 *
 * Viven aquí —y no dentro de la pantalla— porque los comparten tres sitios: los
 * chips que los encienden, la lista del panel inferior y los pines del mapa. Si
 * cada uno tuviera su copia, el pin y la tarjeta del mismo negocio podrían
 * discrepar.
 *
 * El filtro de categoría va aparte, por parámetro y no dentro del conjunto:
 * las categorías son excluyentes entre sí (una sola activa) y el resto de
 * filtros son acumulables. Mezclarlos en el mismo `Set` haría que «Cafeterías»
 * y «Restaurantes» a la vez no devolviera nada.
 */

/**
 * Si el negocio reparte a domicilio.
 *
 * Hay dos maneras de decirlo y las dos valen: el módulo `domicilio` de la
 * ficha —el que enseña la tarjeta de entrega con tiempo y costo, y el que
 * activan los negocios de comida a domicilio— y la marca `entrega.domicilio`,
 * con la que un local que se visita dice que además lleva pedidos. Antes el
 * filtro solo miraba la marca y dejaba fuera a quien tenía el módulo, que era
 * justo quien más reparte.
 */
export function reparteADomicilio(
  place: Pick<UserPlace, "entrega" | "modulosActivos">,
): boolean {
  return (
    place.entrega?.domicilio === true ||
    (place.modulosActivos ?? []).includes("domicilio")
  );
}

export const PLACE_FILTERS = [
  "distancia",
  "abierto",
  "energia",
  "tranquilo",
  "musica",
  "domicilio",
  "cup",
  "planta",
  "oferta",
] as const;

export type PlaceFilter = (typeof PLACE_FILTERS)[number];

/**
 * Enciende un filtro si estaba apagado y lo apaga si ya estaba encendido.
 *
 * Es la regla que el usuario ve en los chips de «Cerca de ti»: un toque
 * enciende, el segundo apaga. Vive aquí y no dentro de la pantalla porque es
 * lógica pura —y se puede probar sin montar React— y porque devuelve un `Set`
 * nuevo: mutar el que ya está pintado dejaría la hoja y el mapa sin re-render.
 */
export function alternarFiltro(
  filtros: ReadonlySet<string>,
  filtro: string,
): Set<string> {
  const siguientes = new Set(filtros);
  if (siguientes.has(filtro)) siguientes.delete(filtro);
  else siguientes.add(filtro);
  return siguientes;
}

/**
 * Radio de «Cercanos». La app es de barrio: en Santiago casi todo lo que busca
 * un usuario se resuelve dentro de este radio, y 3 km deja fuera las playas y
 * el Gran Piedra, que es justo lo que se espera al pedir «cercanos».
 */
export const NEARBY_RADIUS_M = 3000;

/**
 * «Abiertos ahora» a partir del horario en texto libre.
 *
 * Lo que no se puede leer cuenta como abierto: el filtro sirve para **quitar**
 * negocios del mapa y no se quita uno por no saber interpretar su horario. La
 * ficha es la que no afirma nada cuando el texto no da una hora comprobable.
 */
export function isOpenNow(schedule: string, now: Date): boolean {
  return estadoDesdeTexto(schedule, now).estado !== "cerrado";
}

/**
 * El estado real del negocio para los filtros: manda el horario estructurado y,
 * solo cuando no lo hay, el texto libre. Antes se miraba únicamente `schedule`,
 * así que un negocio con horario por día se colaba en «Abiertos ahora» a las
 * tres de la mañana.
 */
function estaAbiertoAhora(place: UserPlace, now: Date): boolean {
  if (place.horario) {
    return (
      estadoAhora({
        horario: place.horario,
        schedule: place.schedule,
        status: place.status,
        now,
      }) === "abierto"
    );
  }
  return isOpenNow(place.schedule, now);
}

export interface FilterContext {
  /** Clave de la categoría activa («restaurante»), o `null` para «Todo». */
  categoria: string | null;
  /**
   * El chip «Populares»: destacados del mes u ofertas vivas. Es un filtro y
   * no un panel de novedades; el fuego de antes hacía otra cosa.
   */
  populares?: boolean;
  filters: ReadonlySet<string>;
  origin: { lat: number; lng: number } | null;
  now: Date;
}

export function matchesPlaceFilters(place: UserPlace, ctx: FilterContext): boolean {
  /* Principal, secundaria y la regla de «Comida a domicilio»: la misma que
     cuenta los chips, para que un chip no prometa lo que el filtro no da. */
  if (ctx.categoria && !enCategoria(place, ctx.categoria)) return false;
  if (
    ctx.populares &&
    !(place.topDelMes || hayOferta(place.ofertas, ctx.now.getTime()))
  ) {
    return false;
  }

  /* Un solo chip para las tres formas de respaldo —planta, inversor y ambas—:
     quien pregunta por «corriente» quiere cualquiera de las tres, y separarlas
     obligaría a marcar dos casillas para ver el mapa entero. Un negocio que
     dijo «ninguna» y uno que no lo dijo se filtran igual: fuera. */
  if (ctx.filters.has("energia") && !tieneRespaldo(place.energiaRespaldo)) {
    return false;
  }

  const vibe = place.vibe ?? [];
  if (ctx.filters.has("tranquilo") && !vibe.includes("Tranquilo")) return false;
  if (ctx.filters.has("musica") && !vibe.includes("Musical")) return false;
  if (ctx.filters.has("abierto") && !estaAbiertoAhora(place, ctx.now)) {
    return false;
  }

  /* Filtros de «Cerca de ti». Cada uno se apoya en un dato que la ficha ya
     tiene; si el negocio no lo declaró, no entra, que es lo honesto. */
  if (ctx.filters.has("domicilio") && !reparteADomicilio(place)) {
    return false;
  }
  if (ctx.filters.has("cup") && !place.payments.includes("CUP")) return false;
  if (ctx.filters.has("planta") && !tieneRespaldo(place.energiaRespaldo)) {
    return false;
  }
  if (
    ctx.filters.has("oferta") &&
    !hayOferta(place.ofertas, ctx.now.getTime())
  ) {
    return false;
  }

  if (ctx.filters.has("distancia")) {
    /* Sin ubicación del usuario no hay desde dónde medir. Devolver `false` aquí
       vaciaría el mapa entero y el usuario no sabría por qué; el chip se pinta
       deshabilitado mientras no haya ubicación. */
    if (!ctx.origin) return true;
    if (haversineM(ctx.origin, place) > NEARBY_RADIUS_M) return false;
  }

  return true;
}
