import assert from "node:assert/strict";
import test from "node:test";
import { crearAvisoDiario, VENTANA_AVISO_MS } from "./aviso-diario";

const HORA = 60 * 60_000;
const T0 = Date.UTC(2026, 11, 1, 12, 0, 0);

test("el primer aviso sale y el segundo no", () => {
  const aviso = crearAvisoDiario();
  assert.equal(aviso.toca("chat", T0), true);
  assert.equal(aviso.toca("chat", T0 + 60_000), false);
});

test("al cumplirse el día vuelve a salir", () => {
  const aviso = crearAvisoDiario();
  assert.equal(aviso.toca("chat", T0), true);
  assert.equal(aviso.toca("chat", T0 + VENTANA_AVISO_MS - 1), false);
  assert.equal(aviso.toca("chat", T0 + VENTANA_AVISO_MS), true);
});

test("cada chat lleva su cuenta", () => {
  const aviso = crearAvisoDiario();
  assert.equal(aviso.toca("uno", T0), true);
  assert.equal(aviso.toca("dos", T0), true);
  assert.equal(aviso.toca("uno", T0 + HORA), false);
});

test("la ventana se puede acortar para probar", () => {
  const aviso = crearAvisoDiario({ ventanaMs: HORA });
  assert.equal(aviso.toca("chat", T0), true);
  assert.equal(aviso.toca("chat", T0 + HORA), true);
});
