import assert from "node:assert/strict";
import { test } from "node:test";
import { diaChipCuba, diaLargoCuba, esHoraPasadaHoy, hoyCuba } from "./dia";

test("el día de hoy se lee en el calendario de Cuba", () => {
  /* 5 de enero, 02:00 UTC = 4 de enero, 21:00 en La Habana. */
  assert.equal(hoyCuba(new Date("2026-01-05T02:00:00Z")), "2026-01-04");
  /* 5 de enero, 05:30 UTC = 5 de enero, 00:30 en La Habana. */
  assert.equal(hoyCuba(new Date("2026-01-05T05:30:00Z")), "2026-01-05");
});

test("la cabecera del día se escribe en mayúsculas y en español", () => {
  /* 10 de octubre de 2026 es sábado. */
  assert.equal(diaLargoCuba("2026-10-10"), "SÁBADO 10 DE OCTUBRE");
  /* Y no se corre un día al formatear: la fecha no es un instante. */
  assert.equal(diaLargoCuba("2026-01-01"), "JUEVES 1 DE ENERO");
  assert.equal(diaLargoCuba("no-es-fecha"), "");
});

test("el chip del día cabe sin el mes", () => {
  assert.equal(diaChipCuba("2026-10-10"), "SÁBADO 10");
  assert.equal(diaChipCuba(""), "");
});

test("una hora del día de hoy ya pasada no se puede añadir", () => {
  /* Sábado 10 de octubre, 09:30 en Cuba (13:30 UTC). */
  const ahora = new Date("2026-10-10T13:30:00Z");
  assert.equal(esHoraPasadaHoy("2026-10-10", "09:00", ahora), true);
  /* A las 09:30 en punto se considera pasada: el minuto ya empezó. */
  assert.equal(esHoraPasadaHoy("2026-10-10", "09:30", ahora), true);
  assert.equal(esHoraPasadaHoy("2026-10-10", "09:40", ahora), false);
  /* Otro día no se juzga con el reloj de hoy. */
  assert.equal(esHoraPasadaHoy("2026-10-11", "08:00", ahora), false);
});
