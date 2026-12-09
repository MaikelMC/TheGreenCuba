import assert from "node:assert/strict";
import { test } from "node:test";
import { ESTILOS_POSTER, contraste, estiloPoster, textoLegible } from "./estilos";

test("los siete estilos leen a 4,5:1 o más", () => {
  for (const [clave, estilo] of Object.entries(ESTILOS_POSTER)) {
    assert.ok(
      contraste(estilo.fondo, estilo.texto) >= 4.5,
      `${clave}: texto sobre fondo`,
    );
    assert.ok(
      contraste(estilo.resalte, estilo.textoResalte) >= 4.5,
      `${clave}: texto sobre resalte`,
    );
  }
});

test("«Tu marca» corrige el color hasta que se lee", () => {
  /* Un amarillo pálido con blanco encima no llega ni de lejos. */
  for (const color of ["#FDE68A", "#FFFFFF", "#16A34A", "#0F172A", "#7C2D12"]) {
    const estilo = estiloPoster("marca", color);
    assert.ok(
      contraste(estilo.fondo, estilo.texto) >= 4.5,
      `${color}: texto sobre fondo`,
    );
    assert.ok(
      contraste(estilo.resalte, estilo.textoResalte) >= 4.5,
      `${color}: texto sobre resalte`,
    );
  }
});

test("sin color de marca válido cae al verde", () => {
  const sinColor = estiloPoster("marca", null);
  const verde = estiloPoster("verde");
  assert.equal(sinColor.fondo, verde.fondo);
  assert.equal(sinColor.texto, verde.texto);
});

test("el texto legible prefiere el que más contrasta", () => {
  assert.equal(textoLegible("#0F172A"), "#FFFFFF");
  assert.equal(textoLegible("#FFFFFF"), "#13201A");
});
