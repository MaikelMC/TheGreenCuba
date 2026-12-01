import assert from "node:assert/strict";
import test from "node:test";
import { crearContadorIntentos } from "./vinculacion-limite";

const MINUTO = 60_000;
const T0 = Date.UTC(2026, 11, 1, 12, 0, 0);

test("con menos del máximo de fallos no se bloquea", () => {
  const contador = crearContadorIntentos();
  for (let i = 0; i < 4; i++) contador.anotar("chat", T0 + i * MINUTO);
  assert.equal(contador.bloqueado("chat", T0 + 4 * MINUTO), false);
});

test("el quinto fallo bloquea y el sexto no llega a intentarse", () => {
  const contador = crearContadorIntentos();
  for (let i = 0; i < 5; i++) contador.anotar("chat", T0 + i * MINUTO);
  assert.equal(contador.bloqueado("chat", T0 + 5 * MINUTO), true);
  assert.equal(contador.restantes("chat", T0 + 5 * MINUTO), 0);
});

test("el bloqueo se cae solo al pasar la ventana", () => {
  const contador = crearContadorIntentos();
  for (let i = 0; i < 5; i++) contador.anotar("chat", T0);
  assert.equal(contador.bloqueado("chat", T0 + 15 * MINUTO - 1), true);
  assert.equal(contador.bloqueado("chat", T0 + 15 * MINUTO), false);
});

test("un código bueno limpia la cuenta", () => {
  const contador = crearContadorIntentos();
  for (let i = 0; i < 5; i++) contador.anotar("chat", T0);
  contador.limpiar("chat");
  assert.equal(contador.bloqueado("chat", T0 + MINUTO), false);
  assert.equal(contador.restantes("chat", T0 + MINUTO), 5);
});

test("cada chat lleva su cuenta", () => {
  const contador = crearContadorIntentos();
  for (let i = 0; i < 5; i++) contador.anotar("uno", T0);
  assert.equal(contador.bloqueado("uno", T0), true);
  assert.equal(contador.bloqueado("dos", T0), false);
});

test("los fallos viejos no cuentan para el bloqueo", () => {
  const contador = crearContadorIntentos();
  for (let i = 0; i < 5; i++) contador.anotar("chat", T0 - 20 * MINUTO);
  assert.equal(contador.bloqueado("chat", T0), false);
  assert.equal(contador.restantes("chat", T0), 5);
});
