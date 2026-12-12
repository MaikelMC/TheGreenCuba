import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  aplicarDiseno,
  limpiarDiseno,
  limpiarTitular,
  variacionLocal,
} from "./diseno";
import { MARCA_POR_DEFECTO, contraste } from "./marca";

const permitidos = {
  productoIds: new Set(["p1"]),
  stickerIds: new Set(["s1"]),
};

describe("limpiarTitular", () => {
  it("quita cifras y monedas", () => {
    assert.equal(limpiarTitular("Solo 2400 CUP hoy $5"), "Solo hoy");
    assert.equal(limpiarTitular("50% de descuento"), "de descuento");
    assert.equal(limpiarTitular("123"), null);
    assert.equal(limpiarTitular(42), null);
  });
  it("recorta a 40", () => {
    assert.ok((limpiarTitular("a".repeat(90)) ?? "").length <= 40);
  });
});

describe("limpiarDiseno", () => {
  it("acepta lo permitido", () => {
    const d = limpiarDiseno(
      { franja: "ondas", variantePaleta: "invertida", titular: "Sabor de casa", lineaSuperior: "HOY", productoDestacadoId: "p1", stickerId: "s1" },
      permitidos,
    );
    assert.deepEqual(d, { franja: "ondas", variantePaleta: "invertida", titular: "Sabor de casa", lineaSuperior: "HOY", productoDestacadoId: "p1", stickerId: "s1" });
  });
  it("descarta ids ajenos o inactivos y listas no cerradas", () => {
    const d = limpiarDiseno(
      { franja: "fuego", variantePaleta: "neon", productoDestacadoId: "otro-negocio", stickerId: "s99" },
      permitidos,
    );
    assert.equal(d.franja, null);
    assert.equal(d.variantePaleta, null);
    assert.equal(d.productoDestacadoId, null);
    assert.equal(d.stickerId, null);
  });
  it("tolera basura", () => {
    assert.doesNotThrow(() => limpiarDiseno(null, permitidos));
    assert.doesNotThrow(() => limpiarDiseno("x", permitidos));
  });
});

describe("variacionLocal y aplicarDiseno", () => {
  it("recorre 15 combinaciones distintas y vuelve", () => {
    const claves = new Set(
      Array.from({ length: 15 }, (_, n) => JSON.stringify(variacionLocal(n))),
    );
    assert.equal(claves.size, 15);
    assert.deepEqual(variacionLocal(15), variacionLocal(0));
  });
  it("ninguna combinación deja ilegible el texto sobre el fondo", () => {
    for (let n = 0; n < 15; n += 1) {
      const m = aplicarDiseno(MARCA_POR_DEFECTO, variacionLocal(n));
      assert.ok(contraste(m.superficie, m.fondo) >= 4.5, String(n));
    }
  });
  it("no toca superficie, acento ni texto", () => {
    const m = aplicarDiseno(MARCA_POR_DEFECTO, { variantePaleta: "acento_fuerte", franja: "puntos" });
    assert.equal(m.superficie, MARCA_POR_DEFECTO.superficie);
    assert.equal(m.acento, MARCA_POR_DEFECTO.acento);
    assert.equal(m.texto, MARCA_POR_DEFECTO.texto);
    assert.equal(m.franja, "puntos");
  });
});
