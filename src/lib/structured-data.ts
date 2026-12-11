import { siteConfig } from "@/config/site";
import { MIN_RESENAS_PARA_NOTA } from "@/config/ficha";
import { contactLinks } from "@/lib/contact-links";
import { estaAgotado } from "@/lib/disponibilidad";
import { DIAS_SEMANA, type DiaSemana, type Horario } from "@/lib/ficha/horario";
import { etiquetaPago } from "@/lib/ficha/pagos";
import { schemaDe } from "@/lib/ficha/clasificacion";
import { arquetipoDe } from "@/lib/ficha/tipos";
import { parsePrecio, parseRango } from "@/lib/ofertas";
import type { UserPlace, UserPlaceMenuItem } from "@/lib/places-store";
import { provinciaDeSlog } from "@/lib/map/provincias";
import { slugify } from "@/lib/utils";

/**
 * El marcado estructurado de una ficha de lugar.
 *
 * Regla que gobierna todo lo de aquí: **solo sale lo que está en la base**. El
 * marcado estructurado que no coincide con lo que se ve en la página no da
 * resultados enriquecidos, da una penalización. Por eso no se emite
 * `aggregateRating` —`rating` existe, pero sin el número de reseñas que lo
 * forman un `aggregateRating` es una nota sin respaldo—, ni `openingHours`,
 * porque `schedule` es texto libre («De noche», «Todo el día») y el campo de
 * schema.org espera una hora.
 *
 * La URL se construye desde `siteConfig.url` y no desde la petición: unos datos
 * estructurados que cambian según cómo se llegue a la página apuntan a varias
 * identidades del mismo negocio.
 */

/** Tipo de schema.org: lo decide el tipo de negocio (`schemaDe`). Los de tipo
    «otro» caen a su categoría, y `LocalBusiness` es el respaldo: marcar todo
    como `Restaurant` es el error clásico. */
const SCHEMA_POR_CATEGORIA: Record<string, string> = {
  hospedaje: "LodgingBusiness",
  cultura: "TouristAttraction",
  naturaleza: "TouristAttraction",
  playa: "TouristAttraction",
};

function schemaType(place: UserPlace): string {
  if (place.tipoNegocio && place.tipoNegocio !== "otro") {
    return schemaDe(place.tipoNegocio, place.etiquetas);
  }
  return SCHEMA_POR_CATEGORIA[place.categoria ?? ""] ?? "LocalBusiness";
}

/** Arquetipos que venden comida: sus especialidades son `servesCuisine`. */
const VENDE_COMIDA = new Set(["pedir_comida", "comer_local"]);

type FichaRef = { id: string; slug: string; province?: string | null };

/**
 * La URL legible de una ficha: `/santiago-de-cuba/yoyi-sabor`.
 *
 * Sale de dos datos de la base que no cambian solos: el `slug` del negocio —se
 * calcula una vez, al crearlo, y no se reescribe— y su provincia. `/place/<id>`
 * sigue funcionando para siempre: redirige aquí con un 301 (`src/proxy.ts`).
 *
 * Cae a `/place/<id>` en dos casos, para no romper nada:
 * - sin provincia no hay primer tramo que poner;
 * - si el slug coincide con el de una categoría, `/<provincia>/<slug>` ya es el
 *   listado de esa categoría, que gana. `categorias` son esos slugs; quien no
 *   los tenga a mano los omite y asume que no chocan.
 */
export function fichaPath(
  place: FichaRef,
  categorias: ReadonlySet<string> = new Set(),
): string {
  /* Solo provincias de verdad: la ruta de raíz da 404 a cualquier otro primer
     tramo, así que una provincia mal escrita en la ficha no puede ser URL. */
  const provincia = slugify(place.province ?? "");
  if (!provinciaDeSlog(provincia) || !place.slug || categorias.has(place.slug)) {
    return `/place/${place.id}`;
  }
  return `/${provincia}/${place.slug}`;
}

/**
 * El id de una URL antigua de ficha (`/place/<id>`), o `null`. Solo la ficha en
 * sí: `/place/<id>/carta` no es una ficha y se queda donde está.
 */
export function idDeFichaAntigua(pathname: string): string | null {
  const match = /^\/place\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]!);
  } catch {
    return null;
  }
}

export function fichaUrl(
  place: FichaRef,
  categorias?: ReadonlySet<string>,
): string {
  return absoluteUrl(fichaPath(place, categorias));
}

/** Las monedas que acepta, en ISO 4217. La USD Clásica (MLC) y Zelle cobran en dólares. */
export function monedasAceptadas(payments: readonly string[]): string | undefined {
  const monedas = new Set<string>();
  for (const pago of payments) {
    if (pago === "CUP") monedas.add("CUP");
    if (pago === "USD" || pago === "MLC" || pago === "zelle") monedas.add("USD");
    if (pago === "EUR") monedas.add("EUR");
  }
  return monedas.size > 0 ? [...monedas].join(", ") : undefined;
}

/** Las rutas de los hubs de categoría y ciudad. Una sola definición para que el
    sitemap, las páginas y los enlaces internos no se desvíen entre sí. */
export function categoryPath(slug: string): string {
  return `/lugares/${slug}`;
}

export function cityPath(citySlug: string): string {
  return `/lugares/ciudad/${citySlug}`;
}

export function categoryCityPath(
  categorySlug: string,
  citySlug: string,
): string {
  return `/lugares/${categorySlug}/${citySlug}`;
}

/** La página de toda una provincia: agrupa sus municipios, no solo una ciudad.
    Vive en la raíz (`/santiago-de-cuba`); la ruta antigua
    `/lugares/provincia/...` redirige con 301 (`next.config.ts`). */
export function provincePath(provinceSlug: string): string {
  return `/${provinceSlug}`;
}

export function provinceCategoryPath(
  categorySlug: string,
  provinceSlug: string,
): string {
  return `/${provinceSlug}/${categorySlug}`;
}

/** `ItemList` de un listado. Google no lee más de 100, así que se corta ahí. */
export function itemListJsonLd(
  name: string,
  items: readonly { name: string; url: string }[],
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.slice(0, 100).map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: item.url,
      name: item.name,
    })),
  };
}

/**
 * La tarjeta de 1200×630 de La Verde para compartir.
 *
 * Hace falta repetirla en cada página que declara su propio `openGraph`: Next
 * fusiona la metadata por claves de primer nivel, así que un `openGraph` sin
 * `images` borra la imagen del layout y WhatsApp enseña el enlace sin foto.
 */
export const OG_IMAGEN = {
  url: "/api/og",
  width: 1200,
  height: 630,
  alt: "La Verde · Encuentra tu lugar en Cuba",
} as const;

/** URL absoluta de una ruta interna, para JSON-LD y `sameAs`. */
export function absoluteUrl(path: string): string {
  return `${siteConfig.url.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * `BreadcrumbList` a partir de migas ya resueltas.
 *
 * `item` va absoluto porque schema.org lo espera así; el `name` tiene que ser el
 * mismo que se ve en la página para que el resultado enriquecido no discrepe.
 */
export function breadcrumbJsonLd(
  items: { name: string; url: string }[],
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/**
 * El horario del dueño, convertido a `openingHours` cuando es una hora de
 * verdad.
 *
 * `schedule` es texto libre («De noche», «Todo el día», «8:00 – 16:00»). Solo se
 * emite lo que se puede leer sin inventar: una franja con hora de apertura y
 * cierre, o un «todo el día». «De noche» se queda fuera a propósito —schema.org
 * espera horas, no una palabra— y el marcado que no coincide con la página da
 * penalización, no resultado enriquecido.
 */
function openingHours(schedule?: string | null): string[] | undefined {
  const value = schedule?.trim();
  if (!value) return undefined;

  if (/^(24\s*h(oras)?|todo\s+el\s+d[ií]a)$/i.test(value)) {
    return ["Mo-Su 00:00-23:59"];
  }

  const match = value.match(
    /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[-–—]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i,
  );
  if (!match) return undefined;

  const [, openH, openM, openSuffix, closeH, closeM, closeSuffix] = match;
  const toMinutes = (
    hour: string,
    minute: string | undefined,
    suffix: string | undefined,
  ): number => {
    let h = Number(hour);
    const m = Number(minute ?? "0");
    if (suffix?.toLowerCase() === "pm" && h < 12) h += 12;
    if (suffix?.toLowerCase() === "am" && h === 12) h = 0;
    return h * 60 + m;
  };

  const open = toMinutes(openH!, openM, openSuffix);
  let close = toMinutes(closeH!, closeM, closeSuffix);
  /* Un cierre a las 00:00 es «hasta medianoche»: se expresa como 23:59 porque
     `openingHours` espera una hora del mismo día. */
  if (close === 0) close = 23 * 60 + 59;
  if (open >= close) return undefined;

  const clock = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(
      minutes % 60,
    ).padStart(2, "0")}`;

  return [`Mo-Su ${clock(open)}-${clock(close)}`];
}

/** El nombre del día que espera schema.org. */
const SCHEMA_DAY: Record<DiaSemana, string> = {
  dom: "Sunday",
  lun: "Monday",
  mar: "Tuesday",
  mie: "Wednesday",
  jue: "Thursday",
  vie: "Friday",
  sab: "Saturday",
};

/**
 * El horario estructurado, convertido a `openingHoursSpecification`.
 *
 * Las excepciones se quedan fuera a propósito: son fechas concretas, no la
 * semana habitual, y el campo de schema.org describe el horario recurrente. Una
 * franja que cruza medianoche se parte en dos, porque un `closes` menor que
 * `opens` no es una hora válida para un mismo día: se declara hasta las 23:59 y
 * la madrugada siguiente desde las 00:00.
 */
function openingHoursSpecification(
  horario: Horario | null | undefined,
): Record<string, unknown>[] | undefined {
  if (!horario) return undefined;

  const specs: Record<string, unknown>[] = [];
  DIAS_SEMANA.forEach((dia, index) => {
    const franjas = horario.semana[dia] ?? [];
    const siguiente = DIAS_SEMANA[(index + 1) % DIAS_SEMANA.length];
    if (!siguiente) return;

    for (const franja of franjas) {
      if (franja.cierra > franja.abre) {
        specs.push({
          "@type": "OpeningHoursSpecification",
          dayOfWeek: SCHEMA_DAY[dia],
          opens: franja.abre,
          closes: franja.cierra,
        });
      } else {
        specs.push({
          "@type": "OpeningHoursSpecification",
          dayOfWeek: SCHEMA_DAY[dia],
          opens: franja.abre,
          closes: "23:59",
        });
        specs.push({
          "@type": "OpeningHoursSpecification",
          dayOfWeek: SCHEMA_DAY[siguiente],
          opens: "00:00",
          closes: franja.cierra,
        });
      }
    }
  });

  return specs.length > 0 ? specs : undefined;
}

/**
 * La carta pública del negocio: la ruta que se comparte y la que va dentro del
 * QR de la mesa.
 *
 * Es la URL corta `/m/{slug}`. Se apoya en el `slug` y no en el id a propósito:
 * es único, se calcula una sola vez y no se recalcula al renombrar, así que un
 * QR impreso y pegado en una mesa no se rompe aunque el negocio cambie de
 * nombre. La ruta `/place/{id}/carta` de antes redirige aquí con un 301.
 */
export function menuUrl(slug: string): string {
  return `${siteConfig.url.replace(/\/$/, "")}/m/${slug}`;
}

/** Una moneda ISO 4217 para `Offer`. La MLC se cobra en dólares y no es un
    código ISO; el resto solo se emite si tiene forma de código de tres letras. */
function monedaIso(currency: string | undefined): string | undefined {
  const value = currency?.trim().toUpperCase();
  if (!value) return undefined;
  if (value === "MLC") return "USD";
  return /^[A-Z]{3}$/.test(value) ? value : undefined;
}

/** URL absoluta para las imágenes que ya vienen del bucket o de una ruta local. */
function imagenAbsoluta(url: string | undefined): string | undefined {
  if (!url) return undefined;
  return /^https?:\/\//i.test(url) ? url : absoluteUrl(url);
}

/**
 * El `Menu` de una carta pública.
 *
 * El `placeJsonLd` ya declara `hasMenu` con la URL; esto añade lo que hay dentro
 * de esa URL: secciones por categoría y `MenuItem` con su `Offer`. Solo sale lo
 * que la carta enseña —los ocultos se filtran— y el precio se emite únicamente
 * cuando el texto libre se puede leer sin inventar una cifra.
 *
 * Se usa `MenuItem` y no `Product` a propósito: es el tipo que schema.org define
 * para una entrada de menú, y su `Offer` sigue siendo el mismo objeto de precio.
 */
export function menuJsonLd(
  place: UserPlace,
  items: readonly UserPlaceMenuItem[] = place.menu,
): Record<string, unknown> {
  const sections = new Map<string, Record<string, unknown>[]>();
  const sueltos: Record<string, unknown>[] = [];

  for (const item of items) {
    if (item.oculto || !item.name?.trim()) continue;

    const currency = monedaIso(item.currency);
    const precio = item.tipoPrecio === "consultar" ? null : parsePrecio(item.price);
    const rango = item.tipoPrecio === "consultar" ? null : parseRango(item.price);
    const desde =
      item.tipoPrecio === "desde" && precio !== null
        ? {
            "@type": "PriceSpecification",
            minPrice: precio,
            priceCurrency: currency,
          }
        : undefined;
    const priceSpecification = rango
      ? {
          "@type": "PriceSpecification",
          minPrice: rango[0],
          maxPrice: rango[1],
          priceCurrency: currency,
        }
      : desde;
    const offers =
      currency && (precio !== null || priceSpecification)
        ? {
            "@type": "Offer",
            priceCurrency: currency,
            ...(precio !== null && !priceSpecification ? { price: precio } : {}),
            ...(priceSpecification ? { priceSpecification } : {}),
            availability: estaAgotado(item)
              ? "https://schema.org/SoldOut"
              : "https://schema.org/InStock",
          }
        : undefined;

    const node: Record<string, unknown> = {
      "@type": "MenuItem",
      name: item.name.trim(),
      description: item.description?.trim() || undefined,
      image: imagenAbsoluta(item.image),
      offers,
    };

    const category = item.category?.trim();
    if (category) {
      const section = sections.get(category);
      if (section) section.push(node);
      else sections.set(category, [node]);
    } else {
      sueltos.push(node);
    }
  }

  return {
    "@context": "https://schema.org",
    "@type": "Menu",
    "@id": `${menuUrl(place.slug)}#menu`,
    url: menuUrl(place.slug),
    name: `Menú de ${place.name}`,
    inLanguage: "es",
    hasMenuSection: [...sections].map(([name, hasMenuItem]) => ({
      "@type": "MenuSection",
      name,
      hasMenuItem,
    })),
    hasMenuItem: sueltos.length > 0 ? sueltos : undefined,
  };
}

export function placeJsonLd(
  place: UserPlace,
  categorias?: ReadonlySet<string>,
): Record<string, unknown> {
  const url = fichaUrl(place, categorias);

  return {
    "@context": "https://schema.org",
    "@type": schemaType(place),
    "@id": url,
    url,
    name: place.name,
    description: place.description || undefined,
    /* La dirección se arma con lo que hay: una calle sin ciudad sigue siendo
       útil, y Cuba es el único país donde opera el catálogo. */
    address: {
      "@type": "PostalAddress",
      streetAddress: place.address || undefined,
      addressLocality: place.city || undefined,
      addressRegion: place.province || undefined,
      addressCountry: "CU",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: place.lat,
      longitude: place.lng,
    },
    image: place.photos?.length
      ? place.photos.map((photo) => photo.url)
      : undefined,
    telephone: place.phone || undefined,
    priceRange: place.priceLabel || undefined,
    servesCuisine:
      VENDE_COMIDA.has(arquetipoDe(place.tipoNegocio)) &&
      place.etiquetas?.length
        ? place.etiquetas
        : undefined,
    /* La media solo se emite cuando hay suficientes reseñas que la sostengan.
       Un `aggregateRating` de una sola opinión es una nota sin respaldo, y el
       marcado que no coincide con la página se penaliza. */
    aggregateRating:
      place.reviewsStats &&
      place.reviewsStats.total >= MIN_RESENAS_PARA_NOTA &&
      place.reviewsStats.promedio > 0
        ? {
            "@type": "AggregateRating",
            ratingValue: place.reviewsStats.promedio,
            reviewCount: place.reviewsStats.total,
          }
        : undefined,
    /* El horario estructurado manda cuando existe. Si no, se intenta leer el
       texto libre de `schedule`; «De noche» se queda fuera, no se convierte en
       una hora inventada. */
    openingHoursSpecification: openingHoursSpecification(place.horario),
    openingHours: place.horario ? undefined : openingHours(place.schedule),
    /* La carta pública, si el negocio publicó alguna. Es la misma URL que abre
       el QR y la que se indexa aparte. */
    hasMenu: place.menu.length > 0 ? menuUrl(place.slug) : undefined,
    /* Los métodos de pago son el diferencial del producto en Cuba, así que van
       con su nombre largo. `etiquetaPago` conoce el catálogo nuevo (Zelle, otro)
       y deja pasar tal cual las claves antiguas que ya eran legibles. */
    currenciesAccepted: monedasAceptadas(place.payments),
    paymentAccepted: place.payments.length
      ? place.payments.map(etiquetaPago).join(", ")
      : undefined,
    /* La web y las redes que el dueño dio en la sección «Contacto». `sameAs`
       espera una lista y aquí iba la web sola: son las URLs que Google asocia
       con la entidad, así que cuanto más haya, mejor. Sale de
       `contactLinks`, con lo que ya se ha normalizado para la ficha. */
    sameAs: (() => {
      const links = contactLinks({
        website: place.website,
        instagram: place.instagram,
        facebook: place.facebook,
      });
      const list = [links.website, links.instagram, links.facebook].filter(
        (value): value is string => Boolean(value),
      );
      return list.length > 0 ? list : undefined;
    })(),
  };
}
