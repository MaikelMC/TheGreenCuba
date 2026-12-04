import assert from "node:assert/strict";
import { test } from "node:test";
import { GUIAS, GUIAS_PUBLICADAS, guiaPath, guiasDeCiudad } from "@/content/guias";
import { devPlace } from "@/lib/dev-place";
import { describirFicha } from "@/lib/ficha-meta";
import { PROVINCIAS, provinciaDeSlog } from "@/lib/map/provincias";
import {
  OG_IMAGEN,
  absoluteUrl,
  breadcrumbJsonLd,
  fichaPath,
  idDeFichaAntigua,
  itemListJsonLd,
  menuJsonLd,
  menuUrl,
  monedasAceptadas,
  placeJsonLd,
  provinceCategoryPath,
  provincePath,
} from "@/lib/structured-data";

const yoyi = { id: "abc123", slug: "yoyi-sabor", province: "Santiago de Cuba" };

/* ── URLs legibles ─────────────────────────────────────────────────────── */

test("la ficha vive en /<provincia>/<slug>", () => {
  assert.equal(fichaPath(yoyi), "/santiago-de-cuba/yoyi-sabor");
});

test("las tildes de la provincia no llegan a la URL", () => {
  assert.equal(
    fichaPath({ id: "x", slug: "la-esquina", province: "Camagüey" }),
    "/camaguey/la-esquina",
  );
});

test("sin provincia (o con una que no existe) la ficha se queda en /place/<id>", () => {
  assert.equal(fichaPath({ ...yoyi, province: "" }), "/place/abc123");
  assert.equal(fichaPath({ ...yoyi, province: null }), "/place/abc123");
  assert.equal(fichaPath({ ...yoyi, province: "Santiago" }), "/place/abc123");
});

test("un slug que choca con una categoría deja paso al listado", () => {
  const choca = { id: "r1", slug: "restaurante", province: "Santiago de Cuba" };
  assert.equal(fichaPath(choca, new Set(["restaurante"])), "/place/r1");
  assert.equal(fichaPath(choca, new Set(["cafeteria"])), "/santiago-de-cuba/restaurante");
});

test("provincia y provincia+categoría cuelgan de la raíz", () => {
  assert.equal(provincePath("santiago-de-cuba"), "/santiago-de-cuba");
  assert.equal(
    provinceCategoryPath("cafeteria", "santiago-de-cuba"),
    "/santiago-de-cuba/cafeteria",
  );
});

test("ninguna provincia choca con una ruta fija de la raíz", () => {
  /* Las rutas fijas ganan al segmento dinámico: si una provincia se llamara
     igual que una de ellas, su página no se vería nunca. */
  const fijas = new Set([
    "negocios", "lugares", "guias", "mapa", "home", "m", "place", "api",
    "admin", "business", "profile", "login", "register", "servicios",
    "ranking", "terminos", "factura", "tarjetas", "demo", "entrar",
  ]);
  for (const provincia of PROVINCIAS) assert.ok(!fijas.has(provincia.slug), provincia.slug);
});

test("lo que no es una provincia de Cuba no tiene página (404)", () => {
  assert.equal(provinciaDeSlog("cualquier-cosa"), null);
  assert.equal(provinciaDeSlog("negocios"), null);
  assert.ok(provinciaDeSlog("santiago-de-cuba"));
});

/* ── Redirección de la URL antigua ─────────────────────────────────────── */

test("/place/<id> se reconoce para redirigir; /place/<id>/carta no", () => {
  assert.equal(idDeFichaAntigua("/place/abc123"), "abc123");
  assert.equal(idDeFichaAntigua("/place/abc123/"), "abc123");
  assert.equal(idDeFichaAntigua("/place/abc%20123"), "abc 123");
  assert.equal(idDeFichaAntigua("/place/abc123/carta"), null);
  assert.equal(idDeFichaAntigua("/place"), null);
  assert.equal(idDeFichaAntigua("/santiago-de-cuba/yoyi-sabor"), null);
  assert.equal(idDeFichaAntigua("/place/%E0%A4%A"), null);
});

/* ── Metadatos ─────────────────────────────────────────────────────────── */

test("el título de la ficha sigue el formato «Negocio · Tipo en Ciudad»", () => {
  const { title, description } = describirFicha({
    name: "Yoyi Sabor",
    category: "Restaurante",
    city: "Santiago de Cuba",
    province: "Santiago de Cuba",
    barrio: "Vista Alegre",
    description: "",
    shortDescription: "Comida criolla y pizzas a domicilio.",
  });
  assert.equal(title, "Yoyi Sabor · Restaurante en Santiago de Cuba");
  assert.equal(description, "Comida criolla y pizzas a domicilio.");
});

test("sin resumen, la descripción se compone con los datos que hay", () => {
  const { description } = describirFicha({
    name: "La Esquina",
    category: "Cafetería",
    barrio: "",
    description: "",
  });
  assert.match(description, /^La Esquina, Cafetería en Cuba\./);
});

test("la descripción no pasa de 160 caracteres", () => {
  const { description } = describirFicha({
    name: "X",
    category: "Tienda",
    barrio: "",
    description: "a".repeat(400),
  });
  assert.equal(description.length, 160);
});

test("la imagen para compartir es de 1200×630", () => {
  assert.equal(OG_IMAGEN.width, 1200);
  assert.equal(OG_IMAGEN.height, 630);
});

/* ── JSON-LD ───────────────────────────────────────────────────────────── */

test("las monedas salen en ISO y sin repetir", () => {
  assert.equal(monedasAceptadas(["CUP", "MLC", "USD", "zelle"]), "CUP, USD");
  assert.equal(monedasAceptadas(["EUR", "card"]), "EUR");
  assert.equal(monedasAceptadas(["card", "transfer"]), undefined);
});

test("LocalBusiness de una ficha: URL legible, dirección, geo y monedas", () => {
  const place = { ...devPlace(), payments: ["CUP", "USD"], reviewsStats: undefined };
  const ld = placeJsonLd(place);
  assert.equal(ld["@context"], "https://schema.org");
  assert.equal(typeof ld["@type"], "string");
  assert.equal(ld.url, absoluteUrl(fichaPath(place)));
  assert.equal(ld["@id"], ld.url);
  assert.equal(ld.name, place.name);
  assert.equal((ld.address as Record<string, unknown>)["@type"], "PostalAddress");
  assert.equal((ld.address as Record<string, unknown>).addressCountry, "CU");
  assert.equal((ld.geo as Record<string, unknown>)["@type"], "GeoCoordinates");
  assert.equal(ld.currenciesAccepted, "CUP, USD");
  /* Sin reseñas reales no hay nota. */
  assert.equal(ld.aggregateRating, undefined);
});

test("el menú emite Menu, secciones y MenuItem con Offer", () => {
  const base = devPlace();
  const place = {
    ...base,
    menu: [
      {
        name: "Café de la casa",
        description: "Tostado aquí.",
        price: "150",
        currency: "CUP",
        category: "Cafés",
        image: "/menu/cafe.jpg",
      },
      {
        name: "Sándwich",
        description: "Pan fresco.",
        price: "2.50",
        currency: "MLC",
        category: "Para picar",
        disponibilidad: "agotado" as const,
        agotadoHasta: null,
      },
      {
        name: "Combo",
        description: "",
        price: "3–5 USD",
        currency: "USD",
        category: "Para picar",
      },
      {
        name: "A consultar",
        description: "",
        price: "",
        currency: "CUP",
        tipoPrecio: "consultar" as const,
      },
      {
        name: "Secreto",
        description: "",
        price: "999",
        currency: "CUP",
        oculto: true,
      },
      {
        name: "Agua",
        description: "",
        price: "1",
        currency: "USD",
      },
    ],
  };

  const ld = menuJsonLd(place, place.menu);
  assert.equal(ld["@type"], "Menu");
  assert.equal(ld.url, menuUrl(place.slug));
  assert.equal(ld.name, `Menú de ${place.name}`);

  const secciones = ld.hasMenuSection as {
    name: string;
    hasMenuItem: Record<string, unknown>[];
  }[];
  const cafes = secciones.find((seccion) => seccion.name === "Cafés");
  assert.ok(cafes);
  assert.equal(cafes.hasMenuItem.length, 1);

  const cafe = cafes.hasMenuItem[0] as Record<string, unknown>;
  assert.equal(cafe["@type"], "MenuItem");
  assert.equal(cafe.name, "Café de la casa");
  assert.equal(cafe.image, absoluteUrl("/menu/cafe.jpg"));
  const ofertaCafe = cafe.offers as Record<string, unknown>;
  assert.equal(ofertaCafe.price, 150);
  assert.equal(ofertaCafe.priceCurrency, "CUP");
  assert.equal(ofertaCafe.availability, "https://schema.org/InStock");

  const paraPicar = secciones.find((seccion) => seccion.name === "Para picar");
  assert.ok(paraPicar);
  const sandwich = paraPicar.hasMenuItem.find((item) => item.name === "Sándwich") as Record<
    string,
    unknown
  >;
  const ofertaSandwich = sandwich.offers as Record<string, unknown>;
  assert.equal(ofertaSandwich.priceCurrency, "USD");
  assert.equal(ofertaSandwich.availability, "https://schema.org/SoldOut");

  const combo = paraPicar.hasMenuItem.find((item) => item.name === "Combo") as Record<
    string,
    unknown
  >;
  const ofertaCombo = combo.offers as Record<string, unknown>;
  const especificacion = ofertaCombo.priceSpecification as Record<string, unknown>;
  assert.equal(especificacion.minPrice, 3);
  assert.equal(especificacion.maxPrice, 5);

  assert.ok(!JSON.stringify(ld).includes("Secreto"));
  const sueltos = ld.hasMenuItem as Record<string, unknown>[];
  assert.deepEqual(
    sueltos.map((item) => item.name),
    ["A consultar", "Agua"],
  );
  const consultar = sueltos.find((item) => item.name === "A consultar");
  assert.equal(consultar?.offers, undefined);
});

test("aggregateRating solo con reseñas reales suficientes", () => {
  const base = devPlace();
  const sin = placeJsonLd({ ...base, reviewsStats: { total: 1, promedio: 5 } } as typeof base);
  assert.equal(sin.aggregateRating, undefined);
  const con = placeJsonLd({ ...base, reviewsStats: { total: 12, promedio: 4.6 } } as typeof base);
  const rating = con.aggregateRating as Record<string, unknown>;
  assert.equal(rating["@type"], "AggregateRating");
  assert.equal(rating.reviewCount, 12);
});

test("ItemList numera desde 1 y no pasa de 100", () => {
  const items = Array.from({ length: 130 }, (_, i) => ({
    name: `N${i}`,
    url: absoluteUrl(`/santiago-de-cuba/n${i}`),
  }));
  const ld = itemListJsonLd("Cafeterías en Santiago de Cuba", items);
  const lista = ld.itemListElement as Record<string, unknown>[];
  assert.equal(ld["@type"], "ItemList");
  assert.equal(ld.numberOfItems, 130);
  assert.equal(lista.length, 100);
  assert.equal(lista[0]!.position, 1);
  assert.equal(lista[0]!["@type"], "ListItem");
  assert.equal(lista[0]!.url, items[0]!.url);
});

test("BreadcrumbList con posiciones y URLs absolutas", () => {
  const ld = breadcrumbJsonLd([
    { name: "Inicio", url: absoluteUrl("/") },
    { name: "Santiago de Cuba", url: absoluteUrl(provincePath("santiago-de-cuba")) },
  ]);
  const lista = ld.itemListElement as Record<string, unknown>[];
  assert.equal(ld["@type"], "BreadcrumbList");
  assert.deepEqual(lista.map((item) => item.position), [1, 2]);
  assert.ok(String(lista[1]!.item).endsWith("/santiago-de-cuba"));
});

/* ── Guías ─────────────────────────────────────────────────────────────── */

test("las guías tienen slug único y fecha válida", () => {
  const slugs = new Set<string>();
  for (const guia of GUIAS) {
    assert.match(guia.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, guia.slug);
    assert.ok(!slugs.has(guia.slug), `slug repetido: ${guia.slug}`);
    slugs.add(guia.slug);
    assert.match(guia.fecha, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(guia.titulo.trim() && guia.resumen.trim() && guia.cuerpo.length > 0);
  }
});

test("solo cuentan las guías publicadas y su ruta es /guias/<slug>", () => {
  assert.ok(GUIAS_PUBLICADAS.every((guia) => guia.publicada));
  assert.equal(guiaPath("desayunar-en-cup"), "/guias/desayunar-en-cup");
  assert.ok(guiasDeCiudad("una ciudad que no existe").length === 0);
});
