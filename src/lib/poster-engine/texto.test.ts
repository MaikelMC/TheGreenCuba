import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ajustarTamano,
  limitarLineas,
  partirEnLineas,
  partirFrase,
  quitarPalabra,
} from "./texto";

/** Cada carácter mide 10 px, como una fuente de paso fijo. */
const medidor = { measureText: (texto: string) => ({ width: texto.length * 10 }) };

test("ajusta el tamaño hasta que la frase cabe", () => {
  assert.equal(
    ajustarTamano("ABCD", {
      medir: (texto, tam) => texto.length * tam * 0.6,
      maxAncho: 240,
      tamMax: 120,
      tamMin: 20,
    }),
    100,
  );
});

test("si ni al mínimo cabe, devuelve el mínimo y no lanza", () => {
  assert.equal(
    ajustarTamano("ABCDEFGHIJ", {
      medir: (texto, tam) => texto.length * tam,
      maxAncho: 100,
      tamMax: 120,
      tamMin: 20,
    }),
    20,
  );
});

test("parte por palabras sin pasar del ancho", () => {
  assert.deepEqual(partirEnLineas(medidor, "uno dos tres", 40), [
    "uno",
    "dos",
    "tres",
  ]);
  assert.deepEqual(partirEnLineas(medidor, "uno dos tres", 70), [
    "uno dos",
    "tres",
  ]);
  /* Una palabra más ancha que la caja se deja entera: la encoge el tamaño. */
  assert.deepEqual(partirEnLineas(medidor, "supercalifragilistico", 40), [
    "supercalifragilistico",
  ]);
});

test("limita a dos líneas y avisa con puntos suspensivos", () => {
  const lineas = limitarLineas(medidor, "uno dos tres cuatro", 40, 2);
  assert.equal(lineas.length, 2);
  assert.equal(lineas[0], "uno");
  assert.equal(lineas[1], "dos…");
  assert.ok(medidor.measureText(lineas[1]!).width <= 40);
});

test("la frase se parte en primera palabra y resto", () => {
  assert.deepEqual(partirFrase("Remesas activas"), {
    principal: "Remesas",
    secundaria: "activas",
  });
  assert.deepEqual(partirFrase("  Hoy   hay  "), {
    principal: "Hoy",
    secundaria: "hay",
  });
  assert.deepEqual(partirFrase("Cerrado"), {
    principal: "Cerrado",
    secundaria: "",
  });
});

test("quita la palabra resaltada del texto", () => {
  assert.equal(quitarPalabra("Remesas activas hoy", "ACTIVAS"), "Remesas hoy");
  assert.equal(quitarPalabra("Solo hoy", "mañana"), "Solo hoy");
  assert.equal(quitarPalabra("hoy", "HOY"), "");
});
