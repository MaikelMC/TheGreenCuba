import assert from "node:assert/strict";
import { test } from "node:test";
import { estaAgotado, hastaManana, separarAgotados } from "./disponibilidad";

const AHORA = new Date("2026-10-08T12:00:00").getTime();

test("sin marcar, un producto nunca está agotado", () => {
  assert.equal(estaAgotado({}, AHORA), false);
  assert.equal(estaAgotado({ disponibilidad: "disponible" }, AHORA), false);
});

test("agotado sin fecha de vuelta sigue agotado", () => {
  assert.equal(estaAgotado({ disponibilidad: "agotado" }, AHORA), true);
  assert.equal(
    estaAgotado({ disponibilidad: "agotado", agotadoHasta: null }, AHORA),
    true,
  );
});

test("agotado con fecha futura sigue agotado", () => {
  assert.equal(
    estaAgotado({ disponibilidad: "agotado", agotadoHasta: AHORA + 1000 }, AHORA),
    true,
  );
});

test("agotado con la fecha ya pasada se considera disponible, sin cron", () => {
  assert.equal(
    estaAgotado({ disponibilidad: "agotado", agotadoHasta: AHORA - 1 }, AHORA),
    false,
  );
  /* El borde: justo en el instante de vuelta ya cuenta como disponible. */
  assert.equal(
    estaAgotado({ disponibilidad: "agotado", agotadoHasta: AHORA }, AHORA),
    false,
  );
});

test("«hasta mañana» cae en la medianoche siguiente de Cuba, no en la del servidor", () => {
  /* Las 19:30 UTC del 8 de octubre son las 15:30 en La Habana (UTC-4): la vuelta
     es la medianoche cubana del 9, que son las 04:00 UTC. */
  const tarde = new Date("2026-10-08T19:30:00Z");
  assert.equal(
    new Date(hastaManana(tarde)).toISOString(),
    "2026-10-09T04:00:00.000Z",
  );
});

test("marcarlo de noche no se salta un día entero", () => {
  /* La 01:00 UTC del 9 son las 21:00 del 8 en Cuba: todavía es «hoy» allí, así
     que la vuelta son tres horas después y no las 23 que daba la medianoche del
     servidor. */
  const noche = new Date("2026-10-09T01:00:00Z");
  assert.equal(
    new Date(hastaManana(noche)).toISOString(),
    "2026-10-09T04:00:00.000Z",
  );
});

test("el 31 de diciembre devuelve el 1 de enero", () => {
  /* 13:00 en Cuba el último día del año. */
  const finDeAnio = new Date("2026-12-31T18:00:00Z");
  assert.equal(
    new Date(hastaManana(finDeAnio)).toISOString(),
    "2027-01-01T05:00:00.000Z",
  );
});

test("separarAgotados: un agotadoHasta vencido vuelve a disponibles", () => {
  const ahora = Date.UTC(2026, 10, 18, 12, 0, 0);
  const items = [
    { id: "sin-marca" },
    { id: "agotado-sin-fecha", disponibilidad: "agotado" as const, agotadoHasta: null },
    { id: "agotado-futuro", disponibilidad: "agotado" as const, agotadoHasta: ahora + 60_000 },
    { id: "agotado-vencido", disponibilidad: "agotado" as const, agotadoHasta: ahora - 60_000 },
  ];

  const { disponibles, agotados } = separarAgotados(items, ahora);

  assert.deepEqual(
    disponibles.map((i) => i.id),
    ["sin-marca", "agotado-vencido"],
  );
  assert.deepEqual(
    agotados.map((i) => i.id),
    ["agotado-sin-fecha", "agotado-futuro"],
  );
});
