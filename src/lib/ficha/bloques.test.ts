import assert from "node:assert/strict";
import { test } from "node:test";
import {
  antesDeIr,
  antesDespuesDe,
  atributosDe,
  cartaPorCategorias,
  comoComprarDe,
  cuandoCita,
  destacadosDe,
  especialDeHoy,
  etiquetaExistencias,
  mosaicoDe,
  novedadesDe,
  precioOrientativo,
  queReparamos,
  tiraClave,
} from "@/lib/ficha/bloques";
import type { Capacidades } from "@/lib/ficha/clasificacion";
import type { EntregaConfig } from "@/lib/ficha/entrega";
import type { PlaceMenu } from "@/lib/ficha/place-data";
import { ARQUETIPOS } from "@/lib/ficha/tipos";

const SIN: Capacidades = {
  aDomicilio: false,
  aceptaCup: false,
  aceptaUsd: false,
  aceptaTransferencia: false,
  tienePlanta: false,
  haceReservas: false,
  conCita: false,
  sinCita: false,
  vaADomicilio: false,
  recogerEnTienda: false,
};

const ENTREGA: EntregaConfig = {
  costo: { modo: "consultar" },
  tiempo: { min: 20, max: 45 },
  domicilio: true,
};

const item = (p: Partial<PlaceMenu>): PlaceMenu => ({
  name: "Taco",
  description: "",
  price: "2100",
  currency: "CUP",
  ...p,
});

test("sin datos, ningún bloque se pinta", () => {
  for (const a of ARQUETIPOS) {
    assert.equal(tiraClave(a, { entrega: null, capacidades: null, datosTipo: null }), null, a);
  }
  assert.equal(mosaicoDe([]), null);
  assert.equal(destacadosDe([], 0), null);
  assert.equal(cartaPorCategorias([]), null);
  assert.equal(queReparamos(null), null);
  assert.equal(antesDespuesDe({ antesDespues: [{ antes: "", despues: "x", texto: "" }] }), null);
  assert.equal(antesDeIr({}, ["CUP"]), null);
  assert.equal(atributosDe(["clave-inventada"], false), null);
  assert.equal(comoComprarDe({ capacidades: SIN, entrega: null, apartar: true }), null);
  assert.equal(especialDeHoy(null, "2026-12-11"), null);
});

test("tira de pedir comida: llega en, envío y mínimo solo si existe", () => {
  const cap = { ...SIN, aDomicilio: true };
  assert.deepEqual(
    tiraClave("pedir_comida", { entrega: ENTREGA, capacidades: cap, datosTipo: null })!.map((d) => `${d.etiqueta}: ${d.valor}`),
    ["Llega en: 20–45 min", "Envío: A consultar"],
  );
  const conMinimo = { ...ENTREGA, pedidoMinimo: { monto: 1000, moneda: "CUP" } };
  assert.equal(tiraClave("pedir_comida", { entrega: conMinimo, capacidades: cap, datosTipo: null })!.length, 3);
});

test("tira de cita y de presupuesto: con un solo dato no sale", () => {
  assert.equal(tiraClave("cita", { entrega: null, capacidades: { ...SIN, conCita: true }, datosTipo: null }), null);
  assert.equal(tiraClave("cita", { entrega: null, capacidades: { ...SIN, conCita: true, sinCita: true }, datosTipo: null })!.length, 2);
  assert.deepEqual(
    tiraClave("presupuesto", { entrega: null, capacidades: SIN, datosTipo: { revision: "Gratis", garantiaDias: 90 } })!.map((d) => d.valor),
    ["Gratis", "90 días"],
  );
});

test("el especial caduca", () => {
  const e = { titulo: "Ropa vieja", precio: "900", moneda: "CUP", hasta: "2026-12-11" };
  assert.equal(especialDeHoy(e, "2026-12-11"), e);
  assert.equal(especialDeHoy(e, "2026-12-12"), null);
});

test("carta y precios orientativos", () => {
  const carta = cartaPorCategorias([item({ category: "Tacos" }), item({ category: "Bebidas" }), item({ category: "Tacos", name: "Otro" })])!;
  assert.deepEqual(carta.map((g) => [g.categoria, g.items.length]), [["Tacos", 2], ["Bebidas", 1]]);
  assert.equal(cartaPorCategorias([item({}), item({}), item({})], 2)!.flatMap((g) => g.items).length, 2);
  assert.equal(precioOrientativo(item({ tipoPrecio: "desde", price: "1500" })), "desde 1,500.00 CUP");
  assert.equal(precioOrientativo(item({ tipoPrecio: "consultar" })), "a consultar");
});

test("destacados: los marcados primero y nunca los agotados", () => {
  const lista = destacadosDe(
    [item({ name: "A" }), item({ name: "B", destacado: true }), item({ name: "C", disponibilidad: "agotado" })],
    Date.now(),
  )!;
  assert.deepEqual(lista.map((i) => i.name), ["B", "A"]);
});

test("existencias: sin dato no hay etiqueta; por debajo del umbral, aviso", () => {
  assert.equal(etiquetaExistencias(item({})), null);
  assert.deepEqual(etiquetaExistencias(item({ stock: 10 })), { texto: "Disponible", aviso: false });
  assert.deepEqual(etiquetaExistencias(item({ stock: 3 })), { texto: "Quedan 3", aviso: true });
  assert.deepEqual(etiquetaExistencias(item({ stock: 4 }), 5), { texto: "Quedan 4", aviso: true });
});

test("antes de ir y atributos: lo que hay y la planta derivada", () => {
  assert.deepEqual(antesDeIr({ entrada: "500 CUP", edadMinima: 18 }, ["CUP"])!.map((d) => d.valor), ["500 CUP", "18+", "CUP"]);
  assert.deepEqual(atributosDe(["terraza"], true)!.map((a) => a.label), ["Terraza", "Tiene planta"]);
});

test("novedades: 4, 2 o ninguna; primero lo marcado «Nuevo»", () => {
  const p = (name: string, tag?: string) => ({ name, tag });
  assert.deepEqual(novedadesDe([p("a")]), []);
  assert.deepEqual(novedadesDe([p("a"), p("b"), p("c")]).map((x) => x.name), ["c", "b"]);
  assert.deepEqual(
    novedadesDe([p("a", "Nuevo"), p("b"), p("c"), p("d"), p("e")]).map((x) => x.name),
    ["a", "e", "d", "c"],
  );
});

test("cuándo se pide la cita", () => {
  assert.equal(cuandoCita("Hoy", "Tarde"), "Hoy por la tarde");
  assert.equal(cuandoCita("Mañana", null), undefined);
  assert.equal(cuandoCita(null, "Noche"), undefined);
});
