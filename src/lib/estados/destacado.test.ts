import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  construirDestacado,
  partirTitulo,
  partesPrecio,
  recortarTexto,
} from "./destacado";
import { ESPACIO_FINO, type ProductoMenu } from "./menu";

const producto = (cambios: Partial<ProductoMenu> = {}): ProductoMenu => ({
  id: "p1",
  nombre: "Burrito Yoyi'Sabor",
  categoria: "BURRITOS",
  variante: "Q. BLANCO",
  precio: "3800",
  moneda: "CUP",
  disponible: true,
  ...cambios,
});

describe("partirTitulo", () => {
  it("deja en una línea los nombres cortos", () => {
    assert.deepEqual(partirTitulo("Tacos"), ["Tacos"]);
  });

  it("reparte las palabras de un nombre largo", () => {
    assert.deepEqual(partirTitulo("Burrito Yoyi'Sabor"), [
      "Burrito",
      "Yoyi'Sabor",
    ]);
  });

  it("no parte una palabra sola aunque sea larga", () => {
    assert.deepEqual(partirTitulo("Supercalifragilistico"), [
      "Supercalifragilistico",
    ]);
  });
});

describe("recortarTexto", () => {
  it("no toca lo que cabe", () => {
    assert.equal(recortarTexto("Ración de 2", 40), "Ración de 2");
  });

  it("corta por palabra y añade puntos suspensivos", () => {
    assert.equal(
      recortarTexto("Ración de dos con queso blanco y verduras", 20),
      "Ración de dos con…",
    );
  });
});

describe("partesPrecio", () => {
  it("separa la moneda cuando el principal ya la trae", () => {
    assert.deepEqual(
      partesPrecio({
        principal: "4.00 USD",
        secundario: "3 800 CUP",
        moneda: "USD",
      }),
      { cifra: "4.00", unidad: "USD" },
    );
  });

  it("añade la unidad cuando el principal no la trae", () => {
    assert.deepEqual(
      partesPrecio({ principal: "3 800", secundario: "4.00 USD", moneda: "CUP" }),
      { cifra: "3 800", unidad: "CUP" },
    );
  });
});

describe("construirDestacado", () => {
  it("pide un producto", () => {
    const resultado = construirDestacado(null);
    assert.equal(resultado.ok, false);
  });

  it("rechaza un producto agotado", () => {
    const resultado = construirDestacado(producto({ disponible: false }));
    assert.equal(resultado.ok, false);
    if (!resultado.ok) assert.match(resultado.error, /agotado/);
  });

  it("compone el título, la línea y el precio del catálogo", () => {
    const resultado = construirDestacado(producto(), { tasa: 950 });
    assert.equal(resultado.ok, true);
    if (!resultado.ok) return;
    assert.deepEqual(resultado.destacado.lineas, ["Burrito", "Yoyi'Sabor"]);
    assert.equal(resultado.destacado.lineaSuperior, "EL FAVORITO DE LA CASA");
    assert.equal(resultado.destacado.descripcion, "Q. BLANCO");
    assert.equal(
      resultado.destacado.precio.principal,
      `3${ESPACIO_FINO}800`,
    );
    assert.equal(resultado.destacado.precio.secundario, "4.00 USD");
  });

  it("usa la descripción de la carta antes que la variante", () => {
    const resultado = construirDestacado(
      producto({ descripcion: "Ración de 2 · queso blanco" }),
    );
    assert.equal(resultado.ok, true);
    if (!resultado.ok) return;
    assert.equal(resultado.destacado.descripcion, "Ración de 2 · queso blanco");
  });

  it("sin tasa no inventa el equivalente en USD", () => {
    const resultado = construirDestacado(producto(), { tasa: null });
    assert.equal(resultado.ok, true);
    if (!resultado.ok) return;
    assert.equal(resultado.destacado.precio.secundario, null);
  });

  it("respeta la línea superior del dueño y la recorta", () => {
    const resultado = construirDestacado(producto(), {
      lineaSuperior: "recién hecho en casa cada mañana",
    });
    assert.equal(resultado.ok, true);
    if (!resultado.ok) return;
    assert.equal(resultado.destacado.lineaSuperior.length <= 28, true);
    assert.match(resultado.destacado.lineaSuperior, /^RECIÉN HECHO/);
  });

  it("sin descripción ni variante no deja hueco", () => {
    const resultado = construirDestacado(
      producto({ descripcion: null, variante: null }),
    );
    assert.equal(resultado.ok, true);
    if (!resultado.ok) return;
    assert.equal(resultado.destacado.descripcion, null);
  });
});
