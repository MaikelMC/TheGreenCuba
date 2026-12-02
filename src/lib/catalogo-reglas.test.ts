import assert from "node:assert/strict";
import { test } from "node:test";
import { cambiosDeCatalogo, impactoDeCambio, ingresoPorPieza, type UsoNegocio } from "./catalogo-cambios";
import {
  ahorroDe,
  alertasCatalogo,
  piezasDeFuncion,
  precioPackPorSeparado,
  precioPorSeparado,
} from "./catalogo-reglas";
import { validarCatalogo } from "./catalogo-validar";
import { CATALOGO, type Catalogo, type ClaveModulo, type Funcion } from "./plans";

/** Un catálogo de fábrica con retoques. */
function con(c: (cat: Catalogo) => Partial<Catalogo>): Catalogo {
  return { ...CATALOGO, ...c(CATALOGO) };
}

/* ── Precio por separado ──────────────────────────────────────────────────── */

test("lo de fábrica por separado: Esencial 3,5, Publicidad Max 5, Pro 9,5", () => {
  assert.equal(precioPackPorSeparado("esencial").usd, 3.5);
  assert.equal(precioPackPorSeparado("publicidad_max").usd, 5);
  assert.equal(precioPackPorSeparado("pro").usd, 9.5);
  assert.deepEqual(precioPackPorSeparado("publicidad_max").modulos.sort(), ["facebook_3", "menu_pro", "telegram_botones"]);
});

test("lo que ningún módulo vende se dice aparte", () => {
  const pro = precioPackPorSeparado("pro");
  assert.ok(pro.sinModulo.includes("prioridad_ia"));
  assert.ok(pro.sinModulo.includes("soporte_prioritario"));
  assert.ok(!pro.sinModulo.includes("seguidores"));
});

test("respeta `requiere`: pedidos programados arrastra a Reservas y pedidos", () => {
  const r = precioPorSeparado(["pedidos_programados"]);
  assert.deepEqual(r.modulos.sort(), ["pedidos_programados", "pedidos_reservas"]);
  assert.equal(r.usd, 2.5);
});

test("respeta `alternativaA`: no junta dos que son uno u otro", () => {
  /* Las dos funciones de Facebook las trae facebook_3 solo; nunca los dos. */
  const r = precioPorSeparado(["publicaciones_fb", "publicaciones_fb_3"]);
  assert.deepEqual(r.modulos, ["facebook_3"]);
  /* Con Facebook y Facebook ×3 declarados no alternativos, saldría más barato juntarlos. */
  const sinAlt = con((c) => ({
    modulos: { ...c.modulos, facebook: { ...c.modulos.facebook, alternativaA: [] }, facebook_3: { ...c.modulos.facebook_3, alternativaA: [] } },
  }));
  assert.deepEqual(precioPorSeparado(["publicaciones_fb_3"], sinAlt).modulos, ["facebook_3"]);
});

test("elige la más barata aunque haya dos vías", () => {
  /* telegram_menu lo traen el módulo de botones (1) y el de IA (2,5). */
  assert.deepEqual(precioPorSeparado(["telegram_menu"]).modulos, ["telegram_botones"]);
  assert.deepEqual(precioPorSeparado(["asistente_ia"]).modulos, ["asistente_telegram"]);
});

test("no cuenta lo de Gratis ni lo que aún no existe", () => {
  assert.deepEqual(precioPorSeparado(["pin", "eventos", "flyers"]), { modulos: [], usd: 0, sinModulo: [] });
});

/* ── Ahorro ───────────────────────────────────────────────────────────────── */

test("ahorro en USD y en %, y si es igual o más caro", () => {
  assert.deepEqual(ahorroDe(4, 5), { usd: 1, pct: 20, estado: "ahorra" });
  assert.deepEqual(ahorroDe(3.5, 3.5), { usd: 0, pct: 0, estado: "igual" });
  const mas = ahorroDe(10, 9.5);
  assert.equal(mas.estado, "mas_caro");
  assert.equal(mas.usd, -0.5);
  assert.equal(mas.pct, -5);
});

/* ── Alertas ──────────────────────────────────────────────────────────────── */

const tipos = (cat: Catalogo, tasaViva?: number | null) =>
  alertasCatalogo(cat, { tasaViva }).map((a) => a.tipo);

test("lo de fábrica avisa de Esencial igual y Pro más caro, y de Eventos en próximamente", () => {
  const alertas = alertasCatalogo(CATALOGO);
  const ids = alertas.map((a) => a.id);
  assert.ok(ids.includes("no_ahorra:plan:esencial"));
  assert.ok(ids.includes("no_ahorra:plan:pro"));
  assert.ok(!ids.includes("no_ahorra:plan:publicidad_max"));
  /* Solo Eventos, que sigue sin existir: ningún plan ni pack lleva lo que no hay. */
  assert.deepEqual(
    alertas.filter((a) => a.tipo === "proximamente_de_pago").map((a) => a.id),
    ["proximamente:modulo:eventos"],
  );
  assert.equal(alertas.find((a) => a.id === "no_ahorra:plan:esencial")!.gravedad, "aviso");
  assert.equal(alertas.find((a) => a.id === "no_ahorra:plan:pro")!.gravedad, "error");
});

test("alerta: una pieza de pago con una función en próximamente", () => {
  const cat = con((c) => ({
    packs: { ...c.packs, publicidad_max: { ...c.packs.publicidad_max, funciones: [...c.packs.publicidad_max.funciones, "eventos"] } },
  }));
  const a = alertasCatalogo(cat).find((x) => x.id === "proximamente:plan:publicidad_max");
  assert.ok(a);
  assert.equal(a!.gravedad, "error");
  /* Eventos, el módulo, también la lleva: avisa. */
  assert.ok(alertasCatalogo(CATALOGO).some((x) => x.id === "proximamente:modulo:eventos"));
});

test("alerta: un pack por categoría que no ahorra", () => {
  const cat = con((c) => ({
    packsCategoria: { ...c.packsCategoria, alimentos: { ...c.packsCategoria.alimentos!, usd: 2.5 } },
  }));
  assert.ok(tipos(cat).includes("no_ahorra"));
  assert.ok(alertasCatalogo(cat).some((a) => a.id === "no_ahorra:pack_categoria:alimentos" && a.gravedad === "aviso"));
  const masCaro = con((c) => ({
    packsCategoria: { ...c.packsCategoria, alimentos: { ...c.packsCategoria.alimentos!, usd: 9 } },
  }));
  assert.equal(alertasCatalogo(masCaro).find((a) => a.id === "no_ahorra:pack_categoria:alimentos")!.gravedad, "error");
});

test("alerta: un módulo del pack que requiere otro que no está", () => {
  const cat = con((c) => ({
    packsCategoria: { ...c.packsCategoria, dulceria: { ...c.packsCategoria.dulceria!, modulos: ["pedidos_programados"] as ClaveModulo[] } },
  }));
  const a = alertasCatalogo(cat).find((x) => x.tipo === "requiere_ausente");
  assert.ok(a);
  assert.equal(a!.pieza.clave, "dulceria");
  /* Lo de fábrica no tiene ninguna. */
  assert.ok(!tipos(CATALOGO).includes("requiere_ausente"));
});

test("alerta: un plan que trae un módulo sin lo que ese módulo requiere", () => {
  const cat = con((c) => ({
    packs: {
      ...c.packs,
      publicidad_max: { ...c.packs.publicidad_max, funciones: [...c.packs.publicidad_max.funciones, "pedidos_programados"] },
    },
  }));
  assert.ok(alertasCatalogo(cat).some((a) => a.id === "requiere_ausente:plan:publicidad_max:pedidos_programados"));
});

test("alerta: dos alternativas en el mismo pack por categoría", () => {
  const cat = con((c) => ({
    packsCategoria: { ...c.packsCategoria, bar: { ...c.packsCategoria.bar!, modulos: ["facebook", "facebook_3", "pedidos_reservas"] as ClaveModulo[] } },
  }));
  assert.equal(alertasCatalogo(cat).filter((a) => a.tipo === "alternativas_juntas").length, 1);
  assert.ok(!tipos(CATALOGO).includes("alternativas_juntas"));
});

test("alerta: la tasa de respaldo a más de un 10 % de la viva", () => {
  assert.ok(tipos(CATALOGO, 1165).includes("tasa_desviada"));
  const m = alertasCatalogo(CATALOGO, { tasaViva: 1165 }).find((a) => a.tipo === "tasa_desviada")!;
  assert.match(m.mensaje, /33 % por debajo/);
  assert.ok(!tipos(CATALOGO, 840).includes("tasa_desviada"), "780 frente a 840 es un 7 %");
  assert.ok(!tipos(CATALOGO, null).includes("tasa_desviada"), "sin tasa viva no se compara");
});

test("alerta: el 2×1 y la prueba gratuita a la vez", () => {
  assert.ok(tipos(CATALOGO).includes("ofertas_juntas"));
  const sinPrueba = con((c) => ({
    ofertas: { ...c.ofertas, pruebaGratis: { ...c.ofertas.pruebaGratis, activa: false } },
  }));
  assert.ok(!tipos(sinPrueba).includes("ofertas_juntas"));
  const fueraDeFecha = con((c) => ({
    ofertas: { ...c.ofertas, dosPorUno: { ...c.ofertas.dosPorUno, hasta: "2020-01-01" } },
  }));
  assert.ok(!tipos(fueraDeFecha).includes("ofertas_juntas"));
});

test("alerta: una función disponible sin beneficio", () => {
  const cat = con((c) => ({
    funciones: { ...c.funciones, pin: { ...c.funciones.pin, beneficio: "" } },
  }));
  assert.ok(alertasCatalogo(cat).some((a) => a.id === "sin_beneficio:pin"));
  /* Las que aún no existen no necesitan beneficio. */
  assert.ok(!alertasCatalogo(CATALOGO).some((a) => a.id === "sin_beneficio:eventos"));
});

test("en qué piezas está una función", () => {
  const piezas = piezasDeFuncion("telegram_menu").map((p) => `${p.tipo}:${p.clave}`);
  assert.ok(piezas.includes("plan:esencial"));
  assert.ok(piezas.includes("modulo:telegram_botones"));
  assert.ok(piezas.includes("modulo:asistente_telegram"));
  assert.ok(piezas.includes("pack_categoria:cualquier-negocio"));
  assert.equal(piezasDeFuncion("pin")[0]!.dePago, false);
});

/* ── Impacto ──────────────────────────────────────────────────────────────── */

const USO: UsoNegocio[] = [
  { plan: "esencial", modulos: [], descuentoPct: null },
  { plan: "esencial", modulos: ["facebook"], descuentoPct: null },
  { plan: "esencial", modulos: [], descuentoPct: 50 },
  { plan: "pro", modulos: [], descuentoPct: null },
  { plan: "gratis", modulos: ["facebook"], descuentoPct: null },
];

test("impacto: Esencial de 3,5 a 4 con tres negocios, uno con la mitad", () => {
  const despues = con((c) => ({ packs: { ...c.packs, esencial: { ...c.packs.esencial, usd: 4 } } }));
  const r = impactoDeCambio(CATALOGO, despues, USO);
  assert.equal(r.length, 1);
  assert.deepEqual(
    { clave: r[0]!.clave, negocios: r[0]!.negocios, delta: r[0]!.deltaMesUsd },
    { clave: "esencial", negocios: 3, delta: 1.25 }, // 0,5 + 0,5 + 0,25
  );
});

test("impacto: un módulo cuenta a los que lo tienen con o sin pack", () => {
  const despues = con((c) => ({ modulos: { ...c.modulos, facebook: { ...c.modulos.facebook, usd: 2 } } }));
  const r = impactoDeCambio(CATALOGO, despues, USO);
  assert.equal(r[0]!.negocios, 2);
  assert.equal(r[0]!.deltaMesUsd, 2);
  assert.deepEqual(impactoDeCambio(CATALOGO, CATALOGO, USO), []);
});

test("ingreso mensual por pieza", () => {
  const r = ingresoPorPieza(CATALOGO, USO);
  assert.deepEqual(r.plan.esencial, { negocios: 3, usdMes: 8.75 }); // 3,5 + 3,5 + 1,75
  assert.deepEqual(r.plan.pro, { negocios: 1, usdMes: 10 });
  assert.deepEqual(r.modulo.facebook, { negocios: 2, usdMes: 2 });
});

/* ── Lista de cambios ─────────────────────────────────────────────────────── */

test("la lista de cambios dice precio, funciones, estado y oferta", () => {
  const despues = con((c) => ({
    packs: {
      ...c.packs,
      esencial: {
        ...c.packs.esencial,
        usd: 4,
        funciones: c.packs.esencial.funciones.filter((f) => f !== "stats_basicas"),
      },
    },
    funciones: { ...c.funciones, pin: { ...c.funciones.pin, disponible: false } },
    ofertas: { ...c.ofertas, dosPorUno: { ...c.ofertas.dosPorUno, activa: false } },
    tasaRespaldo: 1165,
  }));
  const r = cambiosDeCatalogo(CATALOGO, despues);
  assert.ok(r.includes("Esencial: precio 3,5 → 4 USD"));
  assert.ok(r.some((l) => l.startsWith("Esencial: quita Estadísticas de visitas y llamadas")));
  assert.ok(r.includes("Función «Pin en el mapa de La Verde»: pasa a Próximamente"));
  assert.ok(r.includes("2×1 en el primer pago: se desactiva"));
  assert.ok(r.includes("Tasa de respaldo: 780 → 1165 CUP/USD"));
  assert.deepEqual(cambiosDeCatalogo(CATALOGO, CATALOGO), []);
});

/* ── Validación del servidor ──────────────────────────────────────────────── */

test("un catálogo bueno pasa y sale con el esquema nuevo (quitar una función se respeta)", () => {
  const body = { packs: { publicidad_max: { funciones: ["publicaciones_fb"] } } };
  const r = validarCatalogo(body);
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual([...r.catalogo.packs.publicidad_max.funciones], ["publicaciones_fb"]);
});

test("se rechaza lo roto, con el motivo", () => {
  const malos: [unknown, RegExp][] = [
    [{ modulos: { facebook: { usd: 0 } } }, /precio debe ser positivo/],
    [{ modulos: { facebook: { usd: -1 } } }, /precio debe ser positivo/],
    [{ modulos: { facebook: { usd: 1.234 } } }, /dos decimales/],
    [{ modulos: { facebook: { usd: "gratis" } } }, /precio/],
    [{ packs: { pro: { nombre: "  " } } }, /nombre no puede estar vacío/],
    [{ packs: { pro: { funciones: ["inventada"] } } }, /no existe/],
    [{ modulos: { inventado: {} } }, /módulo «inventado» no existe/],
    [{ packsCategoria: { bar: { modulos: [] } } }, /al menos un módulo/],
    [{ packsCategoria: { bar: { usd: 0 } } }, /precio/],
    [{ modulos: { eventos: { requiere: ["eventos"] } } }, /a sí mismo/],
    [{ modulos: { eventos: { requiere: ["facebook"] }, facebook: { requiere: ["eventos"] } } }, /vuelta/],
    [{ modulos: { eventos: { requiere: ["facebook"], alternativaA: ["facebook"] } } }, /requisito y alternativa/],
    [{ tasaRespaldo: 0 }, /tasa/],
    [{ limiteProductos: 0 }, /límite de productos/],
    [{ ofertas: { pruebaGratis: { dias: 0 } } }, /días/],
    [{ ofertas: { dosPorUno: { desde: "2026-12-31", hasta: "2026-12-01" } } }, /anterior/],
    [{ ofertas: { dosPorUno: { desde: "mañana" } } }, /AAAA-MM-DD/],
    [{ funciones: { pin: { texto: "" } } }, /nombre no puede estar vacío/],
  ];
  for (const [body, motivo] of malos) {
    const r = validarCatalogo(body);
    assert.ok(!r.ok, JSON.stringify(body));
    if (!r.ok) assert.match(r.errores.join(" | "), motivo, JSON.stringify(body));
  }
});

test("el catálogo de fábrica entero es válido", () => {
  assert.ok(validarCatalogo(CATALOGO).ok);
  const f = "pin" satisfies Funcion;
  assert.ok(f);
});
