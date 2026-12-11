import assert from "node:assert/strict";
import { test } from "node:test";
import { VERDE_LA_VERDE } from "./marca/color";
import {
  APARIENCIA_VACIA,
  aparienciaEfectiva,
  cambiarColor,
  deshacerColor,
  leerApariencia,
  puedeDeshacerColor,
} from "./tarjeta-apariencia";

const HOY = new Date("2026-12-11T12:00:00Z");
const DIA = 86_400_000;

test("sin color elegido se usa el del logo y, sin logo, el verde", () => {
  assert.equal(aparienciaEfectiva(APARIENCIA_VACIA, "comida_domicilio").base, VERDE_LA_VERDE);
  assert.equal(aparienciaEfectiva(APARIENCIA_VACIA, "comida_domicilio").origen, "la_verde");
  const conLogo = { ...APARIENCIA_VACIA, logo: { url: "x", colores: ["#B9431A", "#1D4ED8"] } };
  const efectiva = aparienciaEfectiva(conLogo, "comida_domicilio");
  assert.equal(efectiva.base, "#B9431A");
  assert.equal(efectiva.origen, "logo");
  assert.equal(efectiva.sello, "pizza");
});

test("guardar un color calcula sus variantes y recuerda el anterior", () => {
  const primero = cambiarColor(APARIENCIA_VACIA, "#b9431a", HOY);
  assert.ok(primero.ok);
  if (!primero.ok) return;
  assert.equal(primero.apariencia.color, "#B9431A");
  assert.equal(primero.apariencia.anterior, null);
  assert.ok(primero.apariencia.claro && primero.apariencia.oscuro);

  const segundo = cambiarColor(primero.apariencia, "#1D4ED8", HOY);
  assert.ok(segundo.ok);
  if (!segundo.ok) return;
  assert.equal(segundo.apariencia.anterior, "#B9431A");
  assert.equal(aparienciaEfectiva(segundo.apariencia, null).origen, "elegido");
});

test("nunca se guarda un color que deje el texto ilegible", () => {
  const amarillo = cambiarColor(APARIENCIA_VACIA, "#FDE047", HOY);
  assert.equal(amarillo.ok, false);
  assert.equal(cambiarColor(APARIENCIA_VACIA, "rojo", HOY).ok, false);
});

test("se puede volver al color anterior durante 7 días", () => {
  const r1 = cambiarColor(APARIENCIA_VACIA, "#B9431A", HOY);
  const r2 = r1.ok ? cambiarColor(r1.apariencia, "#1D4ED8", HOY) : r1;
  assert.ok(r2.ok);
  if (!r2.ok) return;

  const a6 = new Date(HOY.getTime() + 6 * DIA);
  const a8 = new Date(HOY.getTime() + 8 * DIA);
  assert.equal(puedeDeshacerColor(r2.apariencia, a6), true);
  assert.equal(puedeDeshacerColor(r2.apariencia, a8), false);
  assert.equal(deshacerColor(r2.apariencia, a8), null);

  const deshecha = deshacerColor(r2.apariencia, a6)!;
  assert.equal(deshecha.color, "#B9431A");
  assert.equal(puedeDeshacerColor(deshecha, a6), false);

  /* Deshacer el primer color vuelve a «sin elegir». */
  assert.equal(r1.ok && deshacerColor(r1.apariencia, a6)?.color, null);
});

test("un jsonb raro cuenta como sin elegir", () => {
  assert.deepEqual(leerApariencia(null), APARIENCIA_VACIA);
  assert.deepEqual(leerApariencia("x"), APARIENCIA_VACIA);
  const leida = leerApariencia({ color: "#b9431a", sello: "inventado" });
  assert.equal(leida.color, "#B9431A");
  assert.ok(leida.claro && leida.oscuro);
  assert.equal(leida.sello, null);
});
