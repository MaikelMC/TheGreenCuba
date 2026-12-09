import assert from "node:assert/strict";
import { test } from "node:test";
import { plazaLibre } from "./plaza";

const plazas = (...valores: number[]) => new Set(valores);

test("la primera plaza libre es la que se ocupa", () => {
  assert.equal(plazaLibre(plazas(), 3), 0);
  assert.equal(plazaLibre(plazas(0), 3), 1);
  assert.equal(plazaLibre(plazas(0, 1), 3), 2);
});

test("un hueco de en medio se reutiliza", () => {
  assert.equal(plazaLibre(plazas(0, 2), 3), 1);
  assert.equal(plazaLibre(plazas(1, 2), 3), 0);
});

test("con el tope lleno no cabe", () => {
  assert.equal(plazaLibre(plazas(0, 1, 2), 3), -1);
  assert.equal(plazaLibre(plazas(), 0), -1);
});

test("sin tope se busca el primer número libre, no el recuento", () => {
  assert.equal(plazaLibre(plazas(), null), 0);
  assert.equal(plazaLibre(plazas(0, 1, 2), null), 3);
  /* Con 0 y 2 ocupadas «hay 2 filas», pero la 2 ya está usada: toca la 1. */
  assert.equal(plazaLibre(plazas(0, 2), null), 1);
});
