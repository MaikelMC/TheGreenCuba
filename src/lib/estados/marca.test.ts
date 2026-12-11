import assert from "node:assert/strict";
import test from "node:test";

import {
  CONTRASTE_TEXTO,
  MARCA_POR_DEFECTO,
  contraste,
  fondoParaTextoBlanco,
  marcaInicial,
  normalizarMarca,
  textoLegibleSobre,
} from "./marca";

test("el contraste de blanco y negro es el máximo", () => {
  assert.equal(Math.round(contraste("#000000", "#FFFFFF")), 21);
  assert.equal(contraste("#13262F", "#13262F"), 1);
});

test("un texto que ya se lee no se toca", () => {
  const r = textoLegibleSobre(["#13262F"], "#F4E6C8");
  assert.equal(r.ajustado, false);
  assert.equal(r.color, "#F4E6C8");
});

test("un texto ilegible se corrige y lo dice", () => {
  const r = textoLegibleSobre(["#F2B01E"], "#F4E6C8");
  assert.equal(r.ajustado, true);
  assert.ok(contraste(r.color, "#F2B01E") >= CONTRASTE_TEXTO);
});

test("el mismo texto vale para la tarjeta y la pastilla a la vez", () => {
  const r = textoLegibleSobre(
    ["#F4E6C8", "#F2B01E"],
    MARCA_POR_DEFECTO.texto,
  );
  for (const fondo of ["#F4E6C8", "#F2B01E"]) {
    assert.ok(
      contraste(fondo, r.color) >= CONTRASTE_TEXTO,
      `no se lee sobre ${fondo}`,
    );
  }
});

test("el fondo blanco se oscurece hasta que la etiqueta blanca se lee", () => {
  const r = fondoParaTextoBlanco("#F2B01E");
  assert.equal(r.ajustado, true);
  assert.ok(contraste(r.color, "#FFFFFF") >= CONTRASTE_TEXTO);
});

test("la marca inicial toma el color y el contacto de la ficha", () => {
  const marca = marcaInicial({
    colorMarca: "#2a9d8f",
    whatsapp: "5900 4318",
    horario: "4 pm a 10 pm",
  });
  assert.equal(marca.acento, "#2A9D8F");
  assert.equal(marca.whatsapp, "5900 4318");
  assert.equal(marca.horario, "4 pm a 10 pm");
});

test("un color inválido no tumba la marca: cae al valor de base", () => {
  const { marca, avisos } = normalizarMarca({
    fondo: "azul",
    superficie: "#F4E6C8",
    acento: "#F2B01E",
    precio: "#B23A22",
    secundario: "#2A9D8F",
    texto: "#13262F",
  });
  assert.equal(marca.fondo, MARCA_POR_DEFECTO.fondo);
  assert.deepEqual(avisos, []);
});

test("una franja y una tipografía inventadas caen a las de base", () => {
  const { marca } = normalizarMarca({
    ...MARCA_POR_DEFECTO,
    franja: "confeti" as never,
    tipografia: "comic" as never,
  });
  assert.equal(marca.franja, "geometrico");
  assert.equal(marca.tipografia, "fraunces");
});

test("las categorías se recortan y no admiten valores que no sean texto", () => {
  const { marca } = normalizarMarca({
    ...MARCA_POR_DEFECTO,
    categorias: { TACOS: "RACIÓN DE 3", vacia: "", rara: 42 } as unknown as Record<
      string,
      string
    >,
  });
  assert.deepEqual(marca.categorias, { TACOS: "RACIÓN DE 3" });
});

test("un texto naranja ilegible se ajusta y se avisa", () => {
  const { marca, avisos } = normalizarMarca({
    ...MARCA_POR_DEFECTO,
    acento: "#F2B01E",
    texto: "#F4E6C8",
  });
  assert.ok(avisos.length > 0);
  assert.ok(contraste(marca.acento, marca.texto) >= CONTRASTE_TEXTO);
});
