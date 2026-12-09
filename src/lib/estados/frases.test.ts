import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ESTILOS_ESTADO,
  FRASES_ESTADO,
  PLANTILLAS_ESTADO,
  esEstiloEstado,
  esPlantillaEstado,
  frasePorId,
} from "./frases";

test("los ids de las frases son únicos y estables", () => {
  const ids = FRASES_ESTADO.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids, [
    "remesas",
    "turnos",
    "hoy-hay",
    "llego-mercancia",
    "domicilio-gratis",
    "cerrado",
  ]);
});

test("cada frase apunta a una plantilla y un estilo que existen", () => {
  for (const frase of FRASES_ESTADO) {
    assert.ok(
      (PLANTILLAS_ESTADO as readonly string[]).includes(frase.plantilla),
      `${frase.id} usa una plantilla desconocida`,
    );
    assert.ok(
      (ESTILOS_ESTADO as readonly string[]).includes(frase.estilo),
      `${frase.id} usa un estilo desconocido`,
    );
    assert.ok(frase.palabraClave.length > 0, `${frase.id} sin palabra clave`);
    assert.ok(frase.texto.length <= 40, `${frase.id} se pasa de la frase corta`);
  }
});

test("las claves desconocidas no pasan", () => {
  assert.equal(frasePorId("remesas")?.texto, "Remesas activas");
  assert.equal(frasePorId("inventada"), null);
  assert.equal(frasePorId(null), null);
  assert.equal(esPlantillaEstado("turnos"), true);
  assert.equal(esPlantillaEstado("menu"), false);
  assert.equal(esEstiloEstado("marca"), true);
  assert.equal(esEstiloEstado("neon"), false);
});
