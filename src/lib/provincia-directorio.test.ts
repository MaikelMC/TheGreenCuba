import assert from "node:assert/strict";
import { test } from "node:test";
import {
  resumenProvincia,
  textoResumenProvincia,
  type LugarResumen,
} from "@/lib/provincia-directorio";

/** Un jueves a media mañana. */
const DIA = new Date("2026-11-26T15:00:00Z");

function lugar(extra: Partial<LugarResumen> = {}): LugarResumen {
  return {
    schedule: "09:00-18:00",
    payments: ["CUP"],
    ...extra,
  };
}

test("cuenta abiertos, CUP y planta sin inventar", () => {
  const resumen = resumenProvincia(
    [
      lugar({ payments: ["CUP", "USD"], energiaRespaldo: "planta" }),
      lugar({ schedule: "20:00-23:00", payments: ["USD"] }),
    ],
    DIA,
  );
  assert.deepEqual(resumen, { total: 2, abiertos: 1, aceptanCup: 1, conPlanta: 1 });
});

test("un horario que no se puede leer no suma como abierto", () => {
  const resumen = resumenProvincia([lugar({ schedule: "Preguntar al dueño" })], DIA);
  assert.equal(resumen.abiertos, 0);
});

test("sin horario ni estado no se afirma que esté abierto", () => {
  const resumen = resumenProvincia(
    [lugar({ schedule: undefined, horario: undefined, status: "closed" })],
    DIA,
  );
  assert.equal(resumen.abiertos, 0);
});

test("el texto cae a lo que tiene cifra", () => {
  assert.equal(
    textoResumenProvincia("Santiago de Cuba", {
      total: 1,
      abiertos: 1,
      aceptanCup: 0,
      conPlanta: 0,
    }),
    "1 negocio publicado en la provincia de Santiago de Cuba. 1 está abierto ahora.",
  );
});

test("el texto concuerda en plural", () => {
  const texto = textoResumenProvincia("Granma", {
    total: 3,
    abiertos: 2,
    aceptanCup: 3,
    conPlanta: 1,
  });
  assert.match(texto, /^3 negocios publicados/);
  assert.match(texto, /2 están abiertos ahora/);
  assert.match(texto, /3 aceptan CUP/);
  assert.match(texto, /1 tiene planta eléctrica/);
});
