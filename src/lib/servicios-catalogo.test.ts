import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIAS, SLUG_GENERAL } from "../content/servicios-categorias";
import { SERVICIOS } from "../content/servicios";
import { TIPOS, TIPOS_NEGOCIO } from "./ficha/tipos";
import {
  CATALOGO,
  DIAS_PRIMER_PAGO,
  DIAS_RENOVACION,
  FUNCIONES,
  GRATIS,
  MODULOS,
  OFERTA_2X1_VIGENTE,
  PACKS,
  type Funcion,
} from "./plans";
import {
  CATEGORIA_GENERAL,
  categoriaPorSlug,
  contarDisponibles,
  contarDisponiblesTotal,
  equivalenteSuelto,
  funcionesDeCategoria,
  esPackDeCategoria,
  incluyeDeModulos,
  packCategoriaElegido,
  serviciosJsonLd,
  teConvieneSi,
} from "./servicios-catalogo";
import {
  anadirModulo,
  hrefContratar,
  hrefServicios,
  pareceSlugCategoria,
  leerModulos,
  precioPackCategoria,
  quitarModulo,
} from "./constructor-modulos";

/* ── Reconciliación ───────────────────────────────────────────────────────── */

test("las categorías solo referencian funciones del catálogo, una vez cada una", () => {
  for (const c of CATEGORIAS) {
    const ids = c.funciones.map((f) => f.id);
    for (const id of ids) assert.ok(FUNCIONES[id], `${c.slug}: ${id} no existe`);
    assert.equal(new Set(ids).size, ids.length, `${c.slug} repite una función`);
  }
});

test("ninguna función vendible se pierde: todas están en alguna categoría", () => {
  const usadas = new Set<Funcion>(CATEGORIAS.flatMap((c) => c.funciones.map((f) => f.id)));
  const vendibles = new Set<Funcion>([
    ...GRATIS,
    ...Object.values(MODULOS).flatMap((m) => m.funciones),
    ...Object.values(PACKS).flatMap((p) => p.funciones),
  ]);
  for (const f of vendibles) {
    if (!FUNCIONES[f].disponible) continue;
    assert.ok(usadas.has(f), `${f} se vende y no sale en ninguna categoría`);
  }
});

test("lo próximo no se publica: ni filas ni contadores", () => {
  for (const c of CATEGORIAS) {
    for (const fila of funcionesDeCategoria(c)) {
      assert.ok(FUNCIONES[fila.id].disponible, `${c.slug} publica ${fila.id}`);
    }
  }
  const general = funcionesDeCategoria(CATEGORIA_GENERAL).map((f) => f.id);
  assert.ok(!general.includes("ranking"));
  assert.ok(!general.includes("stats_completas"));
});

test("el nombre adaptado gana al del catálogo, y la general no se repite", () => {
  const barberia = funcionesDeCategoria(categoriaPorSlug("belleza")!);
  const citas = barberia.filter((f) => f.id === "reservas_whatsapp");
  assert.equal(citas.length, 1);
  assert.equal(citas[0]!.nombre, "Citas por WhatsApp");
  /* Gratis: sin módulo; de pago: el módulo más barato. */
  assert.equal(barberia.find((f) => f.id === "pin")!.gratis, true);
  assert.equal(citas[0]!.modulo, "pedidos_reservas");
});

test("cada ficha «Cómo funciona» sale en alguna categoría", () => {
  const fichas = new Set(
    CATEGORIAS.flatMap((c) => funcionesDeCategoria(c).map((f) => f.ficha)),
  );
  for (const s of SERVICIOS) assert.ok(fichas.has(s.slug), `${s.slug} sin categoría`);
});

/* ── Contadores ───────────────────────────────────────────────────────────── */

test("los contadores cuentan funciones, no filas", () => {
  const disponibles = (Object.keys(FUNCIONES) as Funcion[]).filter(
    (f) => FUNCIONES[f].disponible,
  ).length;
  assert.equal(contarDisponiblesTotal(), disponibles);
  for (const c of CATEGORIAS) {
    assert.ok(contarDisponibles(c) >= contarDisponibles(CATEGORIA_GENERAL));
    assert.ok(contarDisponibles(c) <= disponibles);
  }
});

/* ── Packs por categoría ──────────────────────────────────────────────────── */

test("el pack de una categoría de fábrica lleva el 20 % sobre sus módulos", () => {
  const p = precioPackCategoria(SLUG_GENERAL);
  assert.deepEqual(p, { suelto: 5.5, pack: 4.4, ahorro: 1.1 });
  for (const c of CATEGORIAS) {
    const { suelto, pack, ahorro } = precioPackCategoria(c.slug);
    assert.ok(pack < suelto && ahorro > 0, `${c.slug} sin ahorro`);
  }
});

test("las categorías y los packs del catálogo son los mismos", () => {
  assert.deepEqual(
    CATEGORIAS.map((c) => c.slug).sort(),
    Object.keys(CATALOGO.packsCategoria).sort(),
  );
});

test("ningún pack por categoría lleva módulos que se incluyan entre sí", () => {
  for (const c of CATEGORIAS) {
    const m = CATALOGO.packsCategoria[c.slug]!.modulos;
    assert.ok(!(m.includes("menu_pro") && m.includes("pedidos_reservas")), c.slug);
    assert.ok(!(m.includes("facebook") && m.includes("facebook_3")), c.slug);
    assert.ok(
      !(m.includes("telegram_botones") && m.includes("asistente_telegram")),
      c.slug,
    );
  }
});

/* ── Planes estándar frente a módulos sueltos ────────────────────────────── */

test("equivalente suelto de cada plan, con números reales", () => {
  const esencial = equivalenteSuelto("esencial");
  assert.equal(esencial.usd, 3.5);
  assert.deepEqual(esencial.soloEnPlan.sort(), ["stats_basicas", "verificado"]);

  const max = equivalenteSuelto("publicidad_max");
  assert.equal(max.usd, 5);
  assert.deepEqual(max.modulos.sort(), ["facebook_3", "menu_pro", "telegram_botones"]);
  assert.ok(PACKS.publicidad_max.usd < max.usd, "Publicidad Max no ahorra");

  const pro = equivalenteSuelto("pro");
  assert.equal(pro.usd, 9.5);
  assert.ok(pro.soloEnPlan.includes("prioridad_ia"));
});

/* ── Constructor ──────────────────────────────────────────────────────────── */

test("añadir un módulo que depende de otro añade también el otro", () => {
  const r = anadirModulo([], "pedidos_programados");
  assert.deepEqual(r.seleccion.sort(), ["pedidos_programados", "pedidos_reservas"]);
  assert.equal(r.avisos.length, 1);
});

test("añadir la dependencia quita Menú Pro, que ya va dentro", () => {
  const r = anadirModulo(["menu_pro"], "pedidos_programados");
  assert.deepEqual(r.seleccion.sort(), ["pedidos_programados", "pedidos_reservas"]);
});

test("la tarjeta de sellos se contrata sola, sin Reservas y pedidos", () => {
  assert.deepEqual(anadirModulo([], "cliente_frecuente"), {
    seleccion: ["cliente_frecuente"],
    avisos: [],
  });
  assert.deepEqual(
    quitarModulo(["pedidos_reservas", "cliente_frecuente"], "pedidos_reservas").seleccion,
    ["cliente_frecuente"],
  );
});

test("los alternativos se excluyen", () => {
  assert.deepEqual(anadirModulo(["facebook"], "facebook_3").seleccion, ["facebook_3"]);
  assert.deepEqual(
    anadirModulo(["asistente_telegram"], "telegram_botones").seleccion,
    ["telegram_botones"],
  );
});

test("quitar la base quita lo que no funciona sin ella, y lo dice", () => {
  const r = quitarModulo(
    ["pedidos_reservas", "pedidos_programados", "cliente_frecuente", "facebook"],
    "pedidos_reservas",
  );
  assert.deepEqual(r.seleccion, ["cliente_frecuente", "facebook"]);
  assert.equal(r.avisos.length, 1);
  /* Cambiar a Menú Pro también se lleva lo que dependía de Reservas. */
  const c = anadirModulo(["pedidos_reservas", "pedidos_programados"], "menu_pro");
  assert.deepEqual(c.seleccion, ["menu_pro"]);
});

test("?modulos= solo admite claves conocidas, sin repetir", () => {
  assert.deepEqual(leerModulos("menu_pro,nada,menu_pro, facebook"), ["menu_pro", "facebook"]);
  assert.deepEqual(leerModulos(null), []);
});

test("«Te conviene si…» compara con números reales", () => {
  assert.match(teConvieneSi("publicidad_max"), /por separado serían 5 USD y aquí pagas 4/);
  assert.match(teConvieneSi("esencial"), /cuesta lo mismo que por separado, y suma/);
  assert.match(teConvieneSi("pro"), /por separado serían 9,5 USD y aquí pagas 9/);
});

test("«Incluye:» no repite lo de un módulo que ya va dentro", () => {
  const filas = funcionesDeCategoria(categoriaPorSlug("cafeteria")!);
  const inc = incluyeDeModulos(["menu_pro", "pedidos_reservas", "facebook", "facebook_3"], filas);
  assert.ok(inc.pedidos_reservas.includes("Todo lo de Menú Pro"));
  assert.ok(inc.pedidos_reservas.includes("Reservas de mesa"));
  assert.ok(!inc.pedidos_reservas.includes("Menú QR con tu nombre"));
  assert.deepEqual(inc.facebook_3.slice(0, 1), ["Todo lo de Facebook"]);
});

/* ── URL ──────────────────────────────────────────────────────────────────── */

test("las categorías y las fichas no se pisan en /servicios/<slug>", () => {
  const fichas = new Set(SERVICIOS.map((s) => s.slug));
  for (const c of CATEGORIAS) assert.ok(!fichas.has(c.slug), `${c.slug} choca con una ficha`);
});

test("cada categoría tiene su ruta limpia; la general es /servicios", () => {
  assert.equal(hrefServicios(null), "/servicios");
  assert.equal(hrefServicios(SLUG_GENERAL), "/servicios");
  assert.equal(hrefServicios("cafeteria"), "/servicios/cafeteria");
  assert.equal(
    hrefServicios("comida-a-domicilio", ["pedidos_reservas", "facebook"]),
    "/servicios/comida-a-domicilio?modulos=pedidos_reservas,facebook",
  );
  assert.equal(hrefServicios(null, ["menu_pro"]), "/servicios?modulos=menu_pro");
});

/* ── Contratar (fase 4) ───────────────────────────────────────────────────── */

test("«Lo quiero» pide el pack de la categoría, con y sin sesión", () => {
  const visitante = { autenticado: false, tieneNegocio: false };
  const dueno = { autenticado: true, tieneNegocio: true };
  assert.equal(
    hrefContratar(visitante, { pack: "cafeteria" }),
    `/register?next=${encodeURIComponent("/onboarding?pack=cafeteria")}`,
  );
  assert.equal(
    hrefContratar({ autenticado: true, tieneNegocio: false }, { pack: "cafeteria" }),
    "/onboarding?pack=cafeteria",
  );
  assert.equal(
    hrefContratar(dueno, { pack: "cafeteria" }),
    "/business?seccion=planes&pack=cafeteria",
  );
});

test("el pack elegido se resuelve en el servidor, con su precio", () => {
  assert.equal(packCategoriaElegido("no-existe"), null);
  assert.equal(packCategoriaElegido(null), null);
  const p = packCategoriaElegido("cafeteria")!;
  assert.deepEqual(p.modulos, ["pedidos_reservas", "cliente_frecuente"]);
  assert.deepEqual([p.suelto, p.pack], [3, 2.4]);
});

test("el descuento solo vale para el pack tal cual", () => {
  const p = packCategoriaElegido("cafeteria")!;
  assert.ok(esPackDeCategoria(p, ["cliente_frecuente", "pedidos_reservas"]));
  /* Menú Pro va dentro de Reservas y pedidos: pedirlo no cambia el pack. */
  assert.ok(esPackDeCategoria(p, ["pedidos_reservas", "menu_pro", "cliente_frecuente"]));
  assert.ok(!esPackDeCategoria(p, ["pedidos_reservas"]));
  assert.ok(!esPackDeCategoria(p, ["pedidos_reservas", "cliente_frecuente", "facebook"]));
});

test("el slug del onboarding solo se acepta con forma de categoría", () => {
  assert.ok(pareceSlugCategoria("comida-a-domicilio"));
  assert.ok(!pareceSlugCategoria("../admin"));
  assert.ok(!pareceSlugCategoria(""));
  assert.ok(!pareceSlugCategoria(null));
});

test("lo que se anuncia del 2×1 es lo que se cobra", () => {
  assert.equal(DIAS_PRIMER_PAGO, OFERTA_2X1_VIGENTE ? 2 * DIAS_RENOVACION : DIAS_RENOVACION);
});

test("datos estructurados: miga de pan y un Service con precio por pieza", () => {
  const datos = serviciosJsonLd(categoriaPorSlug("cafeteria")!, ["menu_pro", "facebook"]);
  assert.equal(datos[0]!["@type"], "BreadcrumbList");
  assert.equal((datos[0]!.itemListElement as unknown[]).length, 3);
  const pack = datos[1]! as { name: string; offers: { price: number; priceCurrency: string } };
  assert.equal(pack.name, "Cafetería con clientes de siempre");
  assert.deepEqual([pack.offers.price, pack.offers.priceCurrency], [2.4, "USD"]);
  assert.equal(datos.length, 4);
  /* La general no repite «Servicios» en la miga. */
  const general = serviciosJsonLd(CATEGORIA_GENERAL, []);
  assert.equal((general[0]!.itemListElement as unknown[]).length, 2);
});

test("servicios agrupa por tipo: los 9 tipos en su orden y la general", () => {
  const tipos = CATEGORIAS.filter((c) => c.slug !== SLUG_GENERAL).map((c) => c.tipo);
  assert.deepEqual(tipos, TIPOS_NEGOCIO.filter((t) => t !== "otro"));
  for (const c of CATEGORIAS) {
    if (c.tipo) assert.equal(c.nombre, TIPOS[c.tipo].label);
  }
  /* Los rubros de antes caen en su grupo; los sin tipo, en la general. */
  assert.equal(categoriaPorSlug("barberia")!.slug, "belleza");
  assert.equal(categoriaPorSlug("alimentos")!.slug, "tienda");
  assert.equal(categoriaPorSlug("hostal")!.slug, SLUG_GENERAL);
});
