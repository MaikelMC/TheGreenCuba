import assert from "node:assert/strict";
import { test } from "node:test";
import {
  productosDisponibles,
  proximoDiaConCupo,
  quedanEnDia,
} from "./datos-negocio";

test("las plazas libres de un día nunca bajan de cero", () => {
  const cupo = { capacidad: 10, ocupacion: { "2026-10-10": 7, "2026-10-11": 12 } };
  assert.equal(quedanEnDia(cupo, "2026-10-10"), 3);
  assert.equal(quedanEnDia(cupo, "2026-10-11"), 0);
  assert.equal(quedanEnDia(cupo, "2026-10-12"), 10);
});

test("se propone el primer día con cupo, cruzando el fin de mes", () => {
  const cupo = { capacidad: 4, ocupacion: { "2026-10-30": 4, "2026-10-31": 4 } };
  assert.equal(proximoDiaConCupo(cupo, "2026-10-30"), "2026-11-01");
  assert.equal(proximoDiaConCupo(cupo, "2026-10-29"), "2026-10-29");
});

test("sin cupo en los 30 días no se propone nada", () => {
  const ocupacion: Record<string, number> = {};
  for (let d = 1; d <= 30; d++) ocupacion[`2026-11-${String(d).padStart(2, "0")}`] = 2;
  assert.equal(proximoDiaConCupo({ capacidad: 2, ocupacion }, "2026-11-01"), null);
});

test("«Hoy hay» toma visibles no agotados, destacados primero, máximo 4", () => {
  const ahora = Date.UTC(2026, 9, 10);
  const menu = [
    { name: "Pan" },
    { name: "Oculto", oculto: true },
    { name: "Agotado", disponibilidad: "agotado" as const },
    { name: "Vuelve", disponibilidad: "agotado" as const, agotadoHasta: ahora - 1 },
    { name: "Café", destacado: true },
    { name: "Dulce" },
    { name: "Jugo" },
  ];
  assert.deepEqual(productosDisponibles(menu, ahora), ["Café", "Pan", "Vuelve", "Dulce"]);
});
