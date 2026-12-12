import assert from "node:assert/strict";
import { test } from "node:test";
import {
  coloresDeMarca,
  coloresDominantes,
  contraste,
  normalizarHex,
  PAGINA_CLARA,
  PAGINA_OSCURA,
  PALETA_SUGERIDA,
} from "./color";

/** Una muestra amplia: grises, primarios, pasteles y oscuros. */
function muestra(): string[] {
  const niveles = [0, 51, 102, 153, 204, 255];
  const colores: string[] = [];
  for (const r of niveles) for (const g of niveles) for (const b of niveles) {
    colores.push(`#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`);
  }
  return colores;
}

test("cualquier color queda legible en claro y en oscuro", () => {
  for (const color of muestra()) {
    const c = coloresDeMarca(color)!;
    for (const [modo, pagina] of [["claro", PAGINA_CLARA], ["oscuro", PAGINA_OSCURA]] as const) {
      const v = c[modo];
      assert.ok(contraste(v.fondo, v.texto) >= 4.5, `${color} ${modo}: texto`);
      assert.ok(contraste(v.fondo, pagina) >= 3, `${color} ${modo}: contra la página`);
    }
  }
});

test("un amarillo muy claro se ajusta y se propone más oscuro", () => {
  const c = coloresDeMarca("#FDE047")!;
  assert.equal(c.ajustado, true);
  assert.notEqual(c.claro.fondo, c.base);
  assert.ok(contraste(c.claro.fondo, PAGINA_CLARA) >= 3);
});

test("un color que ya se lee bien no se toca en modo claro", () => {
  const c = coloresDeMarca("#B9431A")!;
  assert.equal(c.ajustado, false);
  assert.equal(c.claro.fondo, "#B9431A");
});

test("la paleta de sugerencias no necesita ajuste", () => {
  for (const color of PALETA_SUGERIDA) {
    assert.equal(coloresDeMarca(color)!.ajustado, false, color);
  }
});

test("solo se aceptan hex de seis dígitos", () => {
  assert.equal(normalizarHex("b9431a"), "#B9431A");
  assert.equal(normalizarHex("#abc"), null);
  assert.equal(normalizarHex("rojo"), null);
  assert.equal(coloresDeMarca("nada"), null);
});

/** Una imagen RGBA de `n` píxeles de cada color, con alfa opcional. */
function imagen(partes: [r: number, g: number, b: number, a: number, n: number][]): Uint8Array {
  const total = partes.reduce((s, p) => s + p[4], 0);
  const datos = new Uint8Array(total * 4);
  let i = 0;
  for (const [r, g, b, a, n] of partes) {
    for (let k = 0; k < n; k += 1) {
      datos.set([r, g, b, a], i);
      i += 4;
    }
  }
  return datos;
}

test("los colores del logo salen por presencia, sin blancos, negros ni grises", () => {
  const colores = coloresDominantes(
    imagen([
      [255, 255, 255, 255, 5000], // fondo blanco
      [10, 10, 10, 255, 3000], // texto negro
      [128, 128, 128, 255, 1000], // gris
      [185, 67, 26, 255, 2000], // naranja, el que más
      [29, 78, 216, 255, 500], // azul
    ]),
  );
  assert.equal(colores.length, 2);
  assert.equal(colores[0], "#B9431A");
  assert.equal(colores[1], "#1D4ED8");
});

test("un logo transparente ignora el fondo transparente", () => {
  const colores = coloresDominantes(
    imagen([
      [0, 0, 0, 0, 8000], // transparente
      [15, 122, 65, 255, 1000],
    ]),
  );
  assert.deepEqual(colores, ["#0F7A41"]);
});

test("un logo casi monocromo o vacío no da colores", () => {
  assert.deepEqual(coloresDominantes(imagen([[20, 20, 20, 255, 900], [240, 240, 240, 255, 900]])), []);
  assert.deepEqual(coloresDominantes(new Uint8Array(0)), []);
});

test("dos tonos casi iguales cuentan como uno y como mucho salen cinco", () => {
  const colores = coloresDominantes(
    imagen([
      [200, 60, 20, 255, 1000],
      [205, 64, 24, 255, 900], // casi el mismo naranja, otro cubo
      [20, 60, 200, 255, 800],
      [20, 160, 60, 255, 700],
      [160, 20, 160, 255, 600],
      [220, 200, 20, 255, 500],
      [20, 180, 180, 255, 400],
    ]),
  );
  assert.equal(colores.length, 5);
  assert.equal(colores[0], "#C83C14");
  assert.ok(!colores.includes("#CD4018"));
});
