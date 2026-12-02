import assert from "node:assert/strict";
import test from "node:test";
import {
  fechaHoraCuba,
  horaCuba,
  inicioDelDiaCuba,
  inicioDelDiaSiguienteCuba,
  partesEnCuba,
} from "./hora-cuba";

test("la hora se lee en La Habana aunque el instante esté en UTC", () => {
  /* Invierno: UTC-5. Las 20:30 UTC son las 15:30 en La Habana. */
  assert.equal(horaCuba(new Date("2026-12-01T20:30:00Z")), "3:30 PM");
});

test("la hora de La Habana cambia con el horario de verano", () => {
  /* Verano: UTC-4. Las 19:30 UTC son las 15:30 de Cuba; en invierno esa misma
     hora UTC serían las 14:30. */
  assert.equal(horaCuba(new Date("2026-07-15T19:30:00Z")), "3:30 PM");
  assert.equal(horaCuba(new Date("2026-12-01T19:30:00Z")), "2:30 PM");
});

test("la hora va en 12 con AM/PM y la medianoche es 12:00 AM, no las 24", () => {
  assert.equal(horaCuba(new Date("2026-12-02T04:59:00Z")), "11:59 PM");
  assert.equal(horaCuba(new Date("2026-12-02T05:00:00Z")), "12:00 AM");
  assert.equal(horaCuba(new Date("2026-12-02T17:00:00Z")), "12:00 PM");
  assert.equal(horaCuba(new Date("2026-12-02T14:05:00Z")), "9:05 AM");
});

test("el día de Cuba empieza a medianoche de Cuba, no de UTC", () => {
  /* 15:00 UTC del 1 de diciembre son las 10:00 en Cuba: el día empezó a las
     00:00 cubanas, que son las 05:00 UTC. */
  assert.equal(
    inicioDelDiaCuba(new Date("2026-12-01T15:00:00Z")).toISOString(),
    "2026-12-01T05:00:00.000Z",
  );
});

test("las 21:00 de Cuba siguen siendo el mismo día de Cuba", () => {
  /* 02:00 UTC del 2 son las 21:00 del 1 en Cuba. */
  assert.equal(
    inicioDelDiaCuba(new Date("2026-12-02T02:00:00Z")).toISOString(),
    "2026-12-01T05:00:00.000Z",
  );
});

test("en verano el día empieza una hora antes en UTC", () => {
  assert.equal(
    inicioDelDiaCuba(new Date("2026-07-15T15:00:00Z")).toISOString(),
    "2026-07-15T04:00:00.000Z",
  );
});

test("el día siguiente se cuenta en el calendario de Cuba", () => {
  /* 15:30 en Cuba: la medianoche siguiente es la del 9, a las 04:00 UTC. */
  assert.equal(
    inicioDelDiaSiguienteCuba(new Date("2026-10-08T19:30:00Z")).toISOString(),
    "2026-10-09T04:00:00.000Z",
  );
});

test("pasada la medianoche cubana, «el día siguiente» es el de después", () => {
  /* 00:30 del 9 en Cuba: el siguiente día ya es el 10. */
  assert.equal(
    inicioDelDiaSiguienteCuba(new Date("2026-10-09T04:30:00Z")).toISOString(),
    "2026-10-10T04:00:00.000Z",
  );
});

test("las partes del reloj cubano son las que se ven en La Habana", () => {
  const partes = partesEnCuba(new Date("2026-12-01T20:30:00Z"));
  assert.deepEqual(
    {
      anio: partes.anio,
      mes: partes.mes,
      dia: partes.dia,
      hora: partes.hora,
      minuto: partes.minuto,
    },
    { anio: 2026, mes: 12, dia: 1, hora: 15, minuto: 30 },
  );
});

test("la fecha con hora se lee en castellano y en hora de Cuba", () => {
  const texto = fechaHoraCuba(new Date("2026-12-01T20:30:00Z"));
  assert.match(texto, /1 de diciembre/);
  assert.match(texto, /3:30 PM/);
});
