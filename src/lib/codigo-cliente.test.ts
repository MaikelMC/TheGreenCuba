import assert from "node:assert/strict";
import { test } from "node:test";
import {
  contenidoQr,
  formatearCodigo,
  generarCodigo,
  leerCodigo,
  prefijoNegocio,
} from "./codigo-cliente";

test("el código son cuatro cifras al azar", () => {
  for (let i = 0; i < 200; i += 1) assert.match(generarCodigo(), /^\d{4}$/);
  assert.equal(generarCodigo((d) => d.fill(4838)), "4838");
  assert.equal(generarCodigo((d) => d.fill(7)), "0007");
});

test("no es adivinable: no sigue un orden y se reparte", () => {
  const vistos = new Set(Array.from({ length: 500 }, () => generarCodigo()));
  /* Con 10 000 posibles, 500 al azar casi no repiten. */
  assert.ok(vistos.size > 480, `solo ${vistos.size} distintos`);
});

test("el prefijo sale del nombre, sin tildes ni signos", () => {
  assert.equal(prefijoNegocio("PQTT? Pizzería"), "PQ");
  assert.equal(prefijoNegocio("¡Él café!"), "EL");
  assert.equal(prefijoNegocio("7 Mares"), "7M");
  assert.equal(prefijoNegocio("?"), "LV");
  assert.equal(prefijoNegocio("A"), "AX");
});

test("el código se enseña y se lee igual, y el QR no lleva datos personales", () => {
  assert.equal(formatearCodigo("PQTT? Pizzería", "4838"), "PQ · 4838");
  const qr = contenidoQr("PQTT? Pizzería", "4838");
  assert.equal(qr, "PQ4838");
  assert.ok(!/\+?53\d{8}/.test(qr));
  for (const entrada of ["PQ · 4838", "pq4838", "4838", " PQ-4838 ", qr]) {
    assert.equal(leerCodigo(entrada), "4838", entrada);
  }
  for (const entrada of ["", "48", "+5351234567", "PQ · 48381"]) {
    assert.equal(leerCodigo(entrada), null, entrada);
  }
});
