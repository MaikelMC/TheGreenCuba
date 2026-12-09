import assert from "node:assert/strict";
import { test } from "node:test";
import { semanaCubaDe, textoLimite } from "./semana";

/* 8 de octubre de 2026 es jueves y cae en la semana 41. */
test("la semana ISO se calcula sobre el calendario de Cuba", () => {
  assert.equal(semanaCubaDe(new Date("2026-10-08T12:00:00Z")), "2026-W41");
  assert.equal(semanaCubaDe(new Date("2026-10-05T12:00:00Z")), "2026-W41");
  assert.equal(semanaCubaDe(new Date("2026-10-12T12:00:00Z")), "2026-W42");
});

test("el lunes a medianoche de Cuba abre semana, no el domingo por la noche", () => {
  /* Lunes 5 de enero, 02:00 UTC = domingo 4, 21:00 en La Habana: sigue la
     semana anterior. Si se calculara en UTC saldría W02. */
  assert.equal(semanaCubaDe(new Date("2026-01-05T02:00:00Z")), "2026-W01");
  /* Domingo 11 de octubre, 23:30 en Cuba (03:30 UTC del lunes 12). */
  assert.equal(semanaCubaDe(new Date("2026-10-12T03:30:00Z")), "2026-W41");
});

test("la semana 1 es la que contiene el primer jueves", () => {
  assert.equal(semanaCubaDe(new Date("2026-01-01T12:00:00Z")), "2026-W01");
  assert.equal(semanaCubaDe(new Date("2025-12-29T12:00:00Z")), "2026-W01");
  assert.equal(semanaCubaDe(new Date("2025-12-28T12:00:00Z")), "2025-W52");
  assert.equal(semanaCubaDe(new Date("2027-01-01T12:00:00Z")), "2026-W53");
});

test("la etiqueta del límite dice lo que queda", () => {
  assert.equal(textoLimite(1, 3), "2 de 3 libres");
  assert.equal(textoLimite(0, 3), "3 de 3 libres");
  assert.equal(textoLimite(3, 3), "0 de 3 libres");
  /* Bajar de plan con estados ya usados no puede decir «-1 de 3». */
  assert.equal(textoLimite(5, 3), "0 de 3 libres");
  /* Ilimitado: no hay etiqueta. */
  assert.equal(textoLimite(2, null), "");
  /* `0` no es «sin tope». */
  assert.equal(textoLimite(0, 0), "0 de 0 libres");
});
