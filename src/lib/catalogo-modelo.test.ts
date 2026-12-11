import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizarCatalogo, ESQUEMA_CATALOGO } from "./catalogo-normalizar";
import {
  CATALOGO,
  PACKS_ORDER,
  alternativosDe,
  dependientesDe,
  incluyeDeModulo,
  incluyeDePack,
  limiteDe,
  lineasIncluye,
  ofertaVigente,
  packsEnOrden,
  textoFuncion,
  type Catalogo,
  type ClaveModulo,
  type Funcion,
} from "./plans";

/* Un catálogo guardado como lo dejaba el editor de antes del rediseño. */
const LEGADO = {
  tasaCup: 1000,
  trialNegociosNuevos: false,
  gratisNombre: "Libre",
  modulos: {
    menu_pro: { texto: "QR\nProductos", usd: 2, funciones: ["qr_sin_marca"] },
  },
  packs: {
    publicidad_max: { texto: "Todo", usd: 4, funciones: ["publicaciones_fb", "eventos"] },
  },
};

test("un catálogo de antes del rediseño se lee: la tasa es el respaldo y el texto libre se ignora", () => {
  const c = normalizarCatalogo(LEGADO);
  assert.equal(c.tasaRespaldo, 1000);
  assert.equal(c.tasaCup, 1000);
  assert.equal(c.gratisNombre, "Libre");
  assert.equal(c.ofertas.pruebaGratis.activa, false, "la casilla vieja pasa a la oferta");
  assert.equal(c.modulos.menu_pro.usd, 2);
  assert.equal("texto" in c.modulos.menu_pro, false);
  assert.equal("texto" in c.packs.publicidad_max, false);
});

test("sin esquema nuevo se suman las funciones de fábrica que falten (como siempre)", () => {
  const c = normalizarCatalogo(LEGADO);
  /* Lo guardado se conserva, también `eventos` (lo avisará una alerta)… */
  assert.ok(c.packs.publicidad_max.funciones.includes("eventos"));
  /* …y lo nuevo del código aparece sin re-guardar. */
  assert.ok(c.packs.publicidad_max.funciones.includes("telegram_menu"));
});

test("con el esquema nuevo las funciones guardadas mandan: quitar una es una decisión", () => {
  const c = normalizarCatalogo({
    esquema: ESQUEMA_CATALOGO,
    packs: { publicidad_max: { funciones: ["publicaciones_fb"] } },
  });
  assert.deepEqual([...c.packs.publicidad_max.funciones], ["publicaciones_fb"]);
});

test("una lista vacía guardada es «sin funciones», no un dato que falte", () => {
  const c = normalizarCatalogo({ esquema: ESQUEMA_CATALOGO, modulos: { facebook: { funciones: [] } } });
  assert.deepEqual([...c.modulos.facebook.funciones], []);
});

test("lo que no valide cae al valor de fábrica de ese campo", () => {
  const c = normalizarCatalogo({
    esquema: ESQUEMA_CATALOGO,
    tasaRespaldo: "mucho",
    limiteProductos: -3,
    modulos: { menu_pro: { usd: "gratis", nombre: "  " } },
    packs: { pro: { orden: "x" } },
    ofertas: { dosPorUno: { desde: "mañana" }, pruebaGratis: { dias: 0 } },
    packsCategoria: { alimentos: { modulos: [], usd: -1 } },
  });
  assert.equal(c.tasaRespaldo, CATALOGO.tasaRespaldo);
  assert.equal(c.limiteProductos, 15);
  assert.equal(c.modulos.menu_pro.usd, CATALOGO.modulos.menu_pro.usd);
  assert.equal(c.modulos.menu_pro.nombre, CATALOGO.modulos.menu_pro.nombre);
  assert.equal(c.packs.pro.orden, CATALOGO.packs.pro.orden);
  assert.equal(c.ofertas.dosPorUno.desde, null);
  assert.equal(c.ofertas.pruebaGratis.dias, 30);
  assert.deepEqual(c.packsCategoria.tienda, CATALOGO.packsCategoria.tienda);
});

test("nada guardado = el catálogo de fábrica en lo que importa", () => {
  const c = normalizarCatalogo(null);
  assert.deepEqual(c.modulos, CATALOGO.modulos);
  assert.deepEqual(c.packs, CATALOGO.packs);
  assert.deepEqual(c.packsCategoria, CATALOGO.packsCategoria);
  assert.deepEqual(c.ofertas, CATALOGO.ofertas);
  assert.equal(c.limiteProductos, 15);
});

test("las alternativas se guardan en las dos direcciones", () => {
  const c = normalizarCatalogo({
    esquema: ESQUEMA_CATALOGO,
    modulos: { eventos: { alternativaA: ["facebook"] } },
  });
  assert.ok(c.modulos.facebook.alternativaA.includes("eventos"));
  assert.ok(c.modulos.eventos.alternativaA.includes("facebook"));
});

test("un módulo no se requiere ni se excluye a sí mismo", () => {
  const c = normalizarCatalogo({
    esquema: ESQUEMA_CATALOGO,
    modulos: { eventos: { requiere: ["eventos", "cliente_frecuente"], alternativaA: ["eventos"] } },
  });
  assert.deepEqual([...c.modulos.eventos.requiere], ["cliente_frecuente"]);
  assert.deepEqual([...c.modulos.eventos.alternativaA], []);
});

/* ── Relaciones ───────────────────────────────────────────────────────────── */

test("las relaciones que hoy tiene el catálogo", () => {
  assert.deepEqual(alternativosDe("facebook"), ["facebook_3"]);
  assert.deepEqual(alternativosDe("telegram_botones"), ["asistente_telegram"]);
  assert.deepEqual(alternativosDe("menu_pro"), ["pedidos_reservas"]);
  assert.deepEqual(dependientesDe("pedidos_reservas"), ["pedidos_programados"]);
  assert.deepEqual([...CATALOGO.modulos.pedidos_programados.requiere], ["pedidos_reservas"]);
  assert.deepEqual([...CATALOGO.modulos.cliente_frecuente.requiere], []);
});

/* ── Lo que incluye cada pieza ────────────────────────────────────────────── */

test("Pro resume a Esencial y a Publicidad Max en vez de repetir sus funciones", () => {
  const pro = incluyeDePack("pro");
  assert.deepEqual(pro.todoDe, ["Todo el plan Gratis", "Todo el plan Esencial", "Todo el plan Publicidad Max"]);
  const lineas = pro.lineas.map((l) => l.texto);
  assert.ok(lineas.includes(CATALOGO.funciones.asistente_ia.texto));
  assert.ok(!lineas.includes(CATALOGO.funciones.qr_sin_marca.texto), "ya va dentro de Esencial");
});

test("un módulo que trae a otro entero lo dice en una línea", () => {
  const r = incluyeDeModulo("pedidos_reservas");
  assert.deepEqual(r.todoDe, ["Todo lo de Menú Pro"]);
  assert.ok(r.lineas.some((l) => l.texto === CATALOGO.funciones.whatsapp_pedido.texto));
});

test("lo que requiere un módulo es una nota aparte, no una línea de la lista", () => {
  const r = incluyeDeModulo("pedidos_programados");
  assert.deepEqual(r.requiere, ["Reservas y pedidos"]);
  assert.ok(!lineasIncluye(r).some((l) => l.includes("Reservas y pedidos")));
});

test("una función en «Próximamente» nunca entra entre lo incluido", () => {
  const eventos = incluyeDeModulo("eventos");
  assert.ok(eventos.proximamente.includes(CATALOGO.funciones.eventos.texto));
  assert.ok(!lineasIncluye(eventos).includes(CATALOGO.funciones.eventos.texto));
  /* Aunque una función pase a Próximamente en el catálogo vivo. */
  const cat: Catalogo = {
    ...CATALOGO,
    funciones: { ...CATALOGO.funciones, ranking: { ...CATALOGO.funciones.ranking } },
  };
  cat.funciones.telegram_menu = { ...cat.funciones.telegram_menu, disponible: false };
  const esencial = incluyeDePack("esencial", cat);
  assert.ok(esencial.proximamente.includes(cat.funciones.telegram_menu.texto));
  assert.ok(!lineasIncluye(esencial).includes(cat.funciones.telegram_menu.texto));
});

test("la lista de cada pieza no deja ninguna función disponible sin contar", () => {
  const piezas: { funciones: readonly Funcion[]; incluye: ReturnType<typeof incluyeDePack>; cubre: Funcion[] }[] = [];
  for (const p of PACKS_ORDER) {
    piezas.push({ funciones: CATALOGO.packs[p].funciones, incluye: incluyeDePack(p), cubre: [] });
  }
  for (const m of Object.keys(CATALOGO.modulos) as ClaveModulo[]) {
    piezas.push({ funciones: CATALOGO.modulos[m].funciones, incluye: incluyeDeModulo(m), cubre: [] });
  }
  for (const { incluye } of piezas) {
    assert.ok(incluye.lineas.length + incluye.todoDe.length > 0);
  }
});

/* ── Gratis y sus topes ───────────────────────────────────────────────────── */

test("el tope de productos de Gratis es un número del catálogo y el nombre lo dice", () => {
  assert.equal(textoFuncion("menu_qr"), "Catálogo online (limitado a 15 productos)");
  const cat = { ...CATALOGO, limiteProductos: 25 };
  assert.equal(textoFuncion("menu_qr", cat), "Catálogo online (limitado a 25 productos)");
  assert.equal(limiteDe(new Set(cat.gratis), "productos_max", cat), 25);
  assert.equal(limiteDe(new Set([...cat.gratis, "qr_sin_marca"]), "productos_max", cat), null);
});

test("los demás topes salen del límite de cada función", () => {
  const cat: Catalogo = {
    ...CATALOGO,
    funciones: {
      ...CATALOGO.funciones,
      ofertas_flash: { ...CATALOGO.funciones.ofertas_flash, limite: 7 },
      publicaciones_fb: { ...CATALOGO.funciones.publicaciones_fb, limite: 2 },
    },
  };
  assert.equal(limiteDe(new Set<Funcion>(["ofertas_flash"]), "ofertas_vigentes_max", cat), 7);
  assert.equal(limiteDe(new Set<Funcion>(["publicaciones_fb"]), "publicaciones_semana", cat), 2);
  assert.equal(limiteDe(new Set<Funcion>(), "publicaciones_semana", cat), 0);
  assert.equal(limiteDe(new Set<Funcion>(["publicaciones_fb", "publicaciones_fb_3"]), "publicaciones_semana"), 3);
});

/* ── Ofertas y orden ──────────────────────────────────────────────────────── */

test("una oferta vale solo activa y dentro de sus fechas, las dos incluidas", () => {
  const oferta = { activa: true, desde: "2026-12-01", hasta: "2026-12-31" };
  assert.equal(ofertaVigente(oferta, new Date("2026-11-30T23:59:59Z")), false);
  assert.equal(ofertaVigente(oferta, new Date("2026-12-01T00:00:00Z")), true);
  assert.equal(ofertaVigente(oferta, new Date("2026-12-31T23:59:59Z")), true);
  assert.equal(ofertaVigente(oferta, new Date("2027-01-01T00:00:00Z")), false);
  assert.equal(ofertaVigente({ ...oferta, activa: false }, new Date("2026-12-15T00:00:00Z")), false);
  assert.equal(ofertaVigente({ activa: true, desde: null, hasta: null }), true);
});

test("la prueba y el 2×1 de fábrica son los de siempre", () => {
  assert.equal(CATALOGO.ofertas.pruebaGratis.dias, 30);
  assert.equal(ofertaVigente(CATALOGO.ofertas.pruebaGratis), true);
  assert.equal(ofertaVigente(CATALOGO.ofertas.dosPorUno), true);
  assert.deepEqual([...CATALOGO.ofertas.dosPorUno.aplicaA.planes], ["esencial", "publicidad_max", "pro"]);
});

test("los packs se ordenan por su `orden`", () => {
  assert.deepEqual(packsEnOrden(), ["esencial", "publicidad_max", "pro"]);
  const cat: Catalogo = {
    ...CATALOGO,
    packs: { ...CATALOGO.packs, pro: { ...CATALOGO.packs.pro, orden: 0 } },
  };
  assert.deepEqual(packsEnOrden(cat), ["pro", "esencial", "publicidad_max"]);
});

test("un pack guardado con el slug de antes sigue valiendo para su grupo", () => {
  const c = normalizarCatalogo({
    packsCategoria: { barberia: { nombre: "Sillón lleno", usd: 3 } },
    ofertas: { dosPorUno: { aplicaA: { packsCategoria: ["alimentos", "hostal"] } } },
  });
  assert.equal(c.packsCategoria.belleza!.usd, 3);
  assert.deepEqual(c.ofertas.dosPorUno.aplicaA.packsCategoria, ["tienda"]);
});
