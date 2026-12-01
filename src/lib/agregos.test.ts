import { test } from "node:test";
import assert from "node:assert/strict";
import { agregosDe, agregosDisponibles, cartaConAgregos, esAgrego } from "./agregos";

const taco = { id: "t", name: "Taco de queso", price: "2000", currency: "CUP", category: "Tacos", admiteAgregos: true };
const jamon = { id: "j", name: "Jamón", price: "500", currency: "CUP", category: "Agregos" };
const refresco = { id: "r", name: "Refresco", price: "300", currency: "CUP", category: "Bebidas" };

test("un agrego es un producto de la categoría Agrego o Agregos, sin mirar acentos ni mayúsculas", () => {
  assert.equal(esAgrego({ category: "Agregos" }), true);
  assert.equal(esAgrego({ category: " agrego " }), true);
  assert.equal(esAgrego({ category: "AGREGOS" }), true);
  assert.equal(esAgrego({ category: "Tacos" }), false);
  assert.equal(esAgrego({}), false);
});

test("solo se ofrecen agregos disponibles, visibles y con precio en cifra", () => {
  const ahora = Date.now();
  const lista = [
    jamon,
    { ...jamon, id: "o", oculto: true },
    { ...jamon, id: "a", disponibilidad: "agotado" as const },
    { ...jamon, id: "c", price: "A convenir" },
    { ...jamon, id: "d", price: "Desde 5" , tipoPrecio: "desde" as const },
    taco,
  ];
  assert.deepEqual(agregosDisponibles(lista, ahora).map((p) => p.id), ["j"]);
});

test("un producto sin la casilla, o un agrego, no lleva agregos", () => {
  const carta = [taco, jamon, refresco];
  assert.deepEqual(agregosDe(taco, carta).map((p) => p.id), ["j"]);
  assert.deepEqual(agregosDe(refresco, carta), []);
  assert.deepEqual(agregosDe({ ...jamon, admiteAgregos: true }, carta), []);
});

test("no se mezclan monedas en una línea", () => {
  const enUsd = { ...jamon, id: "u", currency: "USD", price: "1" };
  assert.deepEqual(agregosDe(taco, [taco, enUsd]), []);
});

test("la carta ofrece agregos solo si hay un principal marcado y agregos que ofrecer", () => {
  assert.equal(cartaConAgregos([taco, jamon]), true);
  assert.equal(cartaConAgregos([{ ...taco, admiteAgregos: false }, jamon]), false);
  assert.equal(cartaConAgregos([taco]), false);
});
