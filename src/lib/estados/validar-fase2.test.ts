import assert from "node:assert/strict";
import { test } from "node:test";
import { validarFase2 } from "./validar-fase2";

test("destacado con sticker válido", () => {
  const r = validarFase2({ kind: "destacado", imageSource: "sticker", stickerId: "abc123", payload: { productoId: "p1" } });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.pages, 1);
    assert.equal(r.stickerId, "abc123");
    assert.equal(r.frase, "Producto destacado");
  }
});

test("rechaza tipo inventado y frase como tipo", () => {
  assert.equal(validarFase2({ kind: "otro" }).ok, false);
  assert.equal(validarFase2({ kind: "frase" }).ok, false);
});

test("menú admite páginas; el resto no", () => {
  assert.ok(validarFase2({ kind: "menu", pages: 3 }).ok);
  assert.equal(validarFase2({ kind: "menu", pages: 13 }).ok, false);
  assert.equal(validarFase2({ kind: "menu", pages: 0 }).ok, false);
  assert.equal(validarFase2({ kind: "oferta", pages: 2 }).ok, false);
});

test("sticker exige id y foto/ninguno lo descartan", () => {
  assert.equal(validarFase2({ kind: "oferta", imageSource: "sticker" }).ok, false);
  const r = validarFase2({ kind: "oferta", imageSource: "foto", stickerId: "x" });
  assert.ok(r.ok && r.stickerId === null);
  assert.equal(validarFase2({ kind: "menu", imageSource: "foto" }).ok, false);
});

test("el payload nunca lleva una foto", () => {
  assert.equal(validarFase2({ kind: "oferta", payload: { f: "data:image/png;base64,AAA" } }).ok, false);
  assert.equal(validarFase2({ kind: "oferta", payload: { f: "blob:https://x/1" } }).ok, false);
  assert.equal(validarFase2({ kind: "oferta", payload: { t: "x".repeat(4001) } }).ok, false);
  assert.equal(validarFase2({ kind: "oferta", payload: [1] }).ok, false);
});
