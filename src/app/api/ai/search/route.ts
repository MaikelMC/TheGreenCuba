import { NextRequest, NextResponse } from "next/server";
import { recommendPlaces, type CatalogPlace } from "@/lib/ai";
import { getAppUser } from "@/lib/auth/user";
import { trackEvent } from "@/lib/analytics/events";
import { cookies } from "next/headers";
import {
  COOKIE_INVITADO,
  consumirBusquedaInvitado,
  idInvitadoValido,
} from "@/lib/ia-invitado";
import { randomUUID } from "node:crypto";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { buscarProductos, lineasIAPorNegocio } from "@/lib/productos-server";
import type { UserPlaceMenuItem } from "@/lib/places-store";
import { listPlaces } from "@/lib/db/queries";
import { textoDeClasificacion } from "@/lib/ficha/clasificacion";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_PLACES = 80;
const MAX_TEXT = 500;
const MAX_FIELD = 2000;
/* Tope de la carta que se le pasa al modelo. Las líneas las arma el servidor
   desde la tabla de productos, y aun así se acotan: cada entrada es una línea
   que se le paga al modelo. */
const MAX_MENU_ITEMS = 12;
const MAX_MENU_LINE = 60;

// Límite de peticiones de IA por IP: protege el costo del LLM frente a abuso.
const RATE_LIMIT = 15;
const RATE_WINDOW_MS = 60 * 1000;

function tooMany(retryAfterSeconds?: number): NextResponse {
  return NextResponse.json(
    { ok: false, error: "Demasiadas búsquedas. Intenta en un momento." },
    {
      status: 429,
      headers: { "Retry-After": String(retryAfterSeconds ?? 60) },
    },
  );
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.slice(0, MAX_FIELD) : "";
}

/**
 * Lista de cadenas, acotada por número de entradas y por largo de cada una.
 *
 * Un array vacío se devuelve como `undefined` y no como `[]`: las dos cosas se
 * serializan distinto y el modelo recibía un `"menu": []` que le dice «este
 * lugar tiene una carta» cuando lo que hay es un lugar sin carta publicada.
 */
function cleanList(value: unknown, max: number, maxLength: number): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = value
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim().slice(0, maxLength))
    .filter(Boolean)
    .slice(0, max);
  return out.length > 0 ? out : undefined;
}

/* Sin acentos y en minúsculas: «Varadero» tiene que casar con «varadero». */
function normalize(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function sanitizePlaces(value: unknown): CatalogPlace[] {
  if (!Array.isArray(value)) return [];
  const out: CatalogPlace[] = [];
  for (const raw of value.slice(0, MAX_PLACES)) {
    if (!raw || typeof raw !== "object") continue;
    const p = raw as Record<string, unknown>;
    const id = cleanString(p.id);
    const name = cleanString(p.name);
    if (!id || !name) continue;
    const lat = Number(p.lat);
    const lng = Number(p.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const payments = Array.isArray(p.payments)
      ? p.payments
          .filter((x): x is string => typeof x === "string")
          .slice(0, 8)
      : undefined;
    /* La distancia la calcula el navegador, que es quien tiene la ubicación del
       usuario. Se acepta tal cual y se acota: es una pista de ordenación, no un
       dato que se enseñe, así que lo peor que puede hacer un valor inventado es
       desordenar la lista. */
    const distance = Number(p.distanceM);
    out.push({
      id,
      name,
      lat,
      lng,
      category: cleanString(p.category) || "Otro",
      barrio: cleanString(p.barrio) || undefined,
      city: cleanString(p.city) || undefined,
      province: cleanString(p.province) || undefined,
      payments,
      schedule: cleanString(p.schedule) || undefined,
      description: cleanString(p.description) || undefined,
      /* La carta no se copia del cliente: la añade el servidor (ver POST). */
      menu: undefined,
      /* La energía de respaldo en palabras. **Se colaba aquí y se perdía**: el
         navegador la mandaba y esta lista blanca no la copiaba, así que el
         modelo nunca veía el campo y toda la regla de «con planta», «que tenga
         corriente» del prompt era letra muerta. Va como texto libre y corto
         —«planta eléctrica»—, no como el código de la columna. */
      energia: cleanString(p.energia) || undefined,
      /* Solo `true` viaja: ausente significa «no se puede pedir» y el filtro
         duro de abajo lo lee así. */
      pedidos: p.pedidos === true ? true : undefined,
      distanceM:
        Number.isFinite(distance) && distance >= 0
          ? Math.min(Math.round(distance), 20_000_000)
          : undefined,
    });
  }
  return out;
}

const LOCATION_RULES = [
  { terms: ["varadero"], text: ["varadero", "matanzas"], bounds: { minLat: 23.02, maxLat: 23.25, minLng: -81.4, maxLng: -81.05 } },
  { terms: ["matanzas"], text: ["matanzas"], bounds: { minLat: 22.9, maxLat: 23.2, minLng: -81.8, maxLng: -81.0 } },
  { terms: ["la habana", "habana"], text: ["la habana", "habana"], bounds: { minLat: 22.9, maxLat: 23.2, minLng: -82.7, maxLng: -82.1 } },
  { terms: ["santiago", "santiago de cuba"], text: ["santiago", "santiago de cuba"], bounds: { minLat: 19.8, maxLat: 20.3, minLng: -76.2, maxLng: -75.5 } },
] as const;

/* Las formas en que se pide dormir en Cuba, no solo «hotel»: sin esta lista,
   «dónde quedarme» se leería como una consulta sin hospedaje. */
const LODGING_QUERY =
  /\bhotel(?:es)?\b|\bhosped\w*|\baloj\w*|\bhostal\w*|\bcasa particular\b|\bhabitaci[oó]n(?:es)?\b|\bdormir\b|\bpernoct\w*|\bpasar la noche\b|\bquedarse\b|\bquedarme\b|\bresort\w*/;

/* La categoría «Hospedaje» la comparten la semilla y el selector del panel. */
function isLodging(place: CatalogPlace): boolean {
  return /\bhosped|hotel/.test(normalize(place.category));
}

/* Las formas de pedir comida para que llegue, como se dice en Cuba. Sin esto,
   «tengo hambre, quiero pedir algo» devolvía cualquier negocio de comida,
   incluidos los que no tienen forma de recibir el pedido. */
const ORDER_QUERY =
  /\bdomicilio\b|\bdelivery\b|\bdeliver\b|\breparto\b|\bque me lo lleven\b|\bme lo lleven\b|\bme lo traigan\b|\ba mi casa\b|\bpedir (?:algo|comida|de comer|para comer)\b|\bencargar (?:algo|comida)\b|\bpara pedir\b/;

/* Que la consulta pide comida. Se usa para exigir que el lugar sirva comida,
   no solo que esté cerca. */
const FOOD_QUERY =
  /\bhambr\w*|\bcomer\b|\bcomida\b|\bcomidita\b|\balmuerz\w*|\bcen(?:a|ar|as|o)\b|\bdesayun\w*|\bmerienda\b|\bpicar\b|\bpicadera\b|\bantoj\w*|\brestaurant\w*|\bpaladar\w*|\bcafeter\w*|\bcafes?\b|\bpizz\w*|\bhamburgues\w*|\bdulcer\w*|\bdulces?\b|\bpostres?\b|\bpanader\w*|\bpasteler\w*|\bhelader\w*|\bmarisquer\w*|\bparrilla\b|\basado\b|\bsandwich\w*|\bsushi\b|\bbocadit\w*|\btapas?\b|\bsnack\w*/;

/* El vocabulario con el que un lugar se declara de comida, en su categoría,
   nombre, descripción o carta. */
const FOOD_PLACE =
  /\brestaurant\w*|\bpaladar\w*|\bcafeter\w*|\bcafes?\b|\bpizzer\w*|\bpizzas?\b|\bhamburgues\w*|\bcomida\b|\bcomidita\b|\bdulcer\w*|\bdulces?\b|\bpostres?\b|\bpanader\w*|\bpasteler\w*|\bhelader\w*|\bmarisquer\w*|\bparrilla\b|\basador\w*|\basado\w*|\bbar(?:es)?\b|\bcervez\w*|\btragos?\b|\bcoctel\w*|\bbebidas?\b|\bpara picar\b|\bpicar\b|\bantoj\w*|\bcocina\b|\balmuerz\w*|\bdesayun\w*|\bmerienda\b|\bsnack\w*|\bsandwich\w*|\bsushi\b|\btapas?\b|\bbocadit\w*|\bhorno\b/;

function isFood(place: CatalogPlace): boolean {
  const searchable = normalize(
    [place.name, place.category, place.ofrece, place.description, ...(place.menu ?? [])]
      .filter(Boolean)
      .join(" "),
  );
  return FOOD_PLACE.test(searchable);
}

function catalogForQuery(query: string, places: CatalogPlace[]): CatalogPlace[] {
  const normalizedQuery = normalize(query);
  const location = LOCATION_RULES.find((rule) => rule.terms.some((term) => normalizedQuery.includes(term)));
  const asksForLodging = LODGING_QUERY.test(normalizedQuery);
  /* Si pide hospedaje, la consulta es de dónde dormir: ni la comida ni el
     pedido recortan lo que pidió. */
  const asksForFood = !asksForLodging && FOOD_QUERY.test(normalizedQuery);
  const asksForOrder = !asksForLodging && ORDER_QUERY.test(normalizedQuery);

  return places.filter((place) => {
    if (location) {
      const searchable = normalize([place.name, place.category, place.barrio, place.city, place.province, place.description].filter(Boolean).join(" "));
      const textMatch = location.text.some((term) => searchable.includes(term));
      const coordinateMatch = place.lat >= location.bounds.minLat && place.lat <= location.bounds.maxLat && place.lng >= location.bounds.minLng && place.lng <= location.bounds.maxLng;
      if (!textMatch && !coordinateMatch) return false;
    }
    /* El hospedaje entra solo cuando la consulta lo pide. Antes el filtro era
       solo positivo y el modelo, con un catálogo donde la mitad son hoteles,
       los colaba en cualquier búsqueda; «cerca de mí» sin hablar de dormir
       devolvía hoteles. */
    if (asksForLodging) {
      const searchable = normalize([place.name, place.category, place.description].filter(Boolean).join(" "));
      if (!isLodging(place) && !/\bhotel(?:es)?\b|\bhosped\w*|\baloj\w*|\bhostal\w*/.test(searchable)) return false;
    } else if (isLodging(place)) {
      return false;
    }
    /* Sin este filtro el modelo colaba una palabra suelta de la descripción
       («tiene parrillada») o el simple parecido. Si pide comer, el lugar tiene
       que servir comida. */
    if (asksForFood && !isFood(place)) return false;
    /* Pedir algo exige una vía real de pedido. `pedidos` lo resuelve el
       servidor al mapear la ficha; ausente = no se puede pedir. */
    if (asksForOrder && place.pedidos !== true) return false;
    return true;
  });
}

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, RATE_LIMIT, RATE_WINDOW_MS);
  if (!limited.ok) return tooMany(limited.retryAfterSeconds);

  /* Sin cuenta se puede probar: dos búsquedas al día por dispositivo (ver
     `ia-invitado.ts`). Gastadas, 401 y el cliente enseña «crea tu cuenta». Se
     comprueba **en el servidor**: el cliente no tiene voz en la cuota. */
  const user = await getAppUser().catch(() => null);
  if (!user) {
    const jar = await cookies();
    const actual = jar.get(COOKIE_INVITADO)?.value;
    const dispositivo = idInvitadoValido(actual) ? actual : randomUUID();
    if (dispositivo !== actual) {
      jar.set(COOKIE_INVITADO, dispositivo, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/api/ai",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
    if (!consumirBusquedaInvitado(dispositivo, clientIp(req))) {
      return NextResponse.json(
        { ok: false, error: "guest_limit" },
        { status: 401 },
      );
    }
  }

  try {
    const body = (await req.json()) as { query?: unknown; places?: unknown; userProvince?: unknown };
    const query = cleanString(body.query).trim();
    if (!query) {
      return NextResponse.json(
        { ok: false, error: "query es obligatorio" },
        { status: 400 },
      );
    }
    if (query.length > MAX_TEXT) {
      return NextResponse.json(
        { ok: false, error: "query demasiado largo" },
        { status: 400 },
      );
    }
    /* La carta la pone el servidor, desde la tabla de productos: el catálogo
       público ya no la trae, y aunque el navegador mande líneas de carta se
       ignoran —no debe poder colar texto en el prompt—. Si la lectura falla,
       la búsqueda sigue sin cartas, que es como funcionaba antes de tenerlas. */
    const sinCarta = sanitizePlaces(body.places);
    const idsCatalogo = sinCarta.map((p) => p.id);
    /* Los productos que coinciden con la consulta, buscados en la tabla
       —todos los visibles, no el índice ligero—. Deciden qué negocios van
       delante y qué líneas de carta ve el modelo. */
    const coincidencias = await buscarProductos(query, idsCatalogo).catch(
      () => new Map<string, UserPlaceMenuItem[]>(),
    );
    const lineas = await lineasIAPorNegocio(idsCatalogo, coincidencias).catch(
      () => new Map<string, string[]>(),
    );
    /* La clasificación, del catálogo cacheado y no del cliente. Si falla, la
       búsqueda sigue sin ella. */
    const ofrecePorId = await listPlaces({ onlyActive: true, limit: 500 })
      .then(
        (lista) =>
          new Map(lista.map((p) => [p.id, textoDeClasificacion(p)])),
      )
      .catch(() => new Map<string, string>());
    const places = sinCarta.map((p) => ({
      ...p,
      menu: cleanList(lineas.get(p.id), MAX_MENU_ITEMS, MAX_MENU_LINE),
      ofrece: ofrecePorId.get(p.id) || undefined,
    }));
    if (places.length === 0) {
      return NextResponse.json(
        { ok: false, error: "places no contiene lugares válidos" },
        { status: 400 },
      );
    }

    /* La provincia del usuario viaja con la consulta: es la pieza que falta
       cuando no hay GPS —sin distancia ni provincia el modelo elegía por
       puro parecido semántico y recomendaba negocios de otra provincia a
       alguien que nunca podría ir hoy. Vacío o no string = no se conoce. */
    const userProvince =
      typeof body.userProvince === "string" && body.userProvince.trim()
        ? cleanString(body.userProvince).trim()
        : null;

    /* Los que tienen el producto pedido van primero: el modelo lee el
       catálogo en orden y así no se le pierde la pizzería entre ochenta. */
    const candidates = catalogForQuery(query, places).sort(
      (a, b) => Number(coincidencias.has(b.id)) - Number(coincidencias.has(a.id)),
    );
    if (candidates.length === 0) {
      trackEvent({
        type: "search_no_results",
        userId: user?.id ?? null,
        searchQuery: query,
        province: userProvince,
        resultCount: 0,
      });
      return NextResponse.json({
        ok: true,
        matches: [],
        summary: "No encontré lugares que cumplan lo que pides en el catálogo de La Verde.",
        provider: "catalog-filter",
      });
    }

    const recommendation = recommendPlaces(query, candidates, userProvince);
    /* Se marca el rechazo como atendido por si el modelo falla antes de que la
       promesa se recoja abajo. */
    recommendation.catch(() => {});
    const baseEvent = {
      userId: user?.id ?? null,
      searchQuery: query,
      province: userProvince,
    };

    /* El evento de intento se registra antes de esperar al modelo: una búsqueda
       que revienta después también ocurrió, y saber cuántas fallan es parte
       del dato. */
    trackEvent({ type: "search_performed", ...baseEvent });

    const { data, provider } = await recommendation;

    // Solo devolver ids de lugares que realmente existen en el catálogo enviado.
    const validIds = new Set(candidates.map((p) => p.id));
    const matches = (data.matches ?? []).filter((m) => validIds.has(m.id)).slice(0, 5);

    /* La categoría que más se repite entre los resultados, si la hay. Es la
       demanda por categoría sin tener que mandar la lista entera: una sola
       etiqueta por búsqueda, no un array. */
    const categoryById = new Map(candidates.map((p) => [p.id, p.category]));
    const categoryTally = new Map<string, number>();
    for (const match of matches) {
      const label = categoryById.get(match.id);
      if (label) categoryTally.set(label, (categoryTally.get(label) ?? 0) + 1);
    }
    const topCategory =
      [...categoryTally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    trackEvent({
      type: matches.length > 0 ? "search_results_shown" : "search_no_results",
      ...baseEvent,
      resultCount: matches.length,
      metadata: topCategory ? { category: topCategory } : null,
    });

    return NextResponse.json({
      ok: true,
      matches,
      summary: typeof data.summary === "string" ? data.summary.slice(0, 600) : "",
      provider,
    });
  } catch (error) {
    console.error("[api/ai/search]", error);
    const message = error instanceof Error ? error.message : "Error interno";
    return NextResponse.json(
      { ok: false, error: message.slice(0, 200) },
      { status: 503 },
    );
  }
}