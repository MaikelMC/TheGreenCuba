import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LARGO_MAX_FRASE,
  esFechaISO,
  limpiarFrase,
  limpiarIdeas,
  palabraClaveDe,
  validarFrase,
  validarPayloadTurnos,
} from "./validar";

test("limpia la frase sin cambiar lo que se lee", () => {
  assert.equal(limpiarFrase("  Remesas   activas  "), "Remesas activas");
  assert.equal(limpiarFrase("Llegó\tmercancía"), "Llegó mercancía");
  assert.equal(limpiarFrase(null), "");
});

test("la frase no puede estar vacía ni pasar del tope", () => {
  assert.deepEqual(validarFrase("  "), {
    ok: false,
    error: "Escribe una frase",
  });
  assert.deepEqual(validarFrase("Turnos disponibles"), {
    ok: true,
    frase: "Turnos disponibles",
  });

  const justa = "a".repeat(LARGO_MAX_FRASE);
  assert.equal(validarFrase(justa).ok, true);

  const pasada = validarFrase("a".repeat(LARGO_MAX_FRASE + 1));
  assert.deepEqual(pasada, {
    ok: false,
    error: `La frase no puede pasar de ${LARGO_MAX_FRASE} caracteres`,
  });
});

test("la palabra clave es la más larga, sin signos", () => {
  assert.equal(palabraClaveDe("Hoy hay"), "HOY");
  assert.equal(palabraClaveDe("¡Llegó mercancía nueva!"), "MERCANCÍA");
  assert.equal(palabraClaveDe("Remesas activas hoy"), "REMESAS");
  assert.equal(palabraClaveDe("¿?"), "");
});

test("una fecha ISO tiene que existir", () => {
  assert.equal(esFechaISO("2026-10-08"), true);
  assert.equal(esFechaISO("2026-02-30"), false);
  assert.equal(esFechaISO("2026-13-01"), false);
  assert.equal(esFechaISO("8/10/2026"), false);
  assert.equal(esFechaISO(null), false);
});

test("el payload de turnos exige día y horas válidas", () => {
  assert.deepEqual(
    validarPayloadTurnos({ dia: "2026-10-10", horas: ["11:00", "9:00"] }),
    {
      ok: true,
      payload: { dias: [{ dia: "2026-10-10", horas: ["09:00", "11:00"] }] },
    },
  );

  /* Varios días: se ordenan y no se repiten. */
  assert.deepEqual(
    validarPayloadTurnos({
      dias: [
        { dia: "2026-10-12", horas: ["10:00"] },
        { dia: "2026-10-10", horas: ["9:00"] },
      ],
    }),
    {
      ok: true,
      payload: {
        dias: [
          { dia: "2026-10-10", horas: ["09:00"] },
          { dia: "2026-10-12", horas: ["10:00"] },
        ],
      },
    },
  );
  assert.deepEqual(
    validarPayloadTurnos({
      dias: [
        { dia: "2026-10-10", horas: ["09:00"] },
        { dia: "2026-10-10", horas: ["10:00"] },
      ],
    }),
    { ok: false, error: "Ese día ya está" },
  );
  assert.deepEqual(
    validarPayloadTurnos({
      dias: ["2026-10-10", "2026-10-11", "2026-10-12", "2026-10-13"].map(
        (dia) => ({ dia, horas: ["09:00"] }),
      ),
    }),
    { ok: false, error: "Máximo 3 días por estado" },
  );
  assert.deepEqual(validarPayloadTurnos({ dias: [] }), {
    ok: false,
    error: "Falta el día y las horas",
  });

  assert.deepEqual(validarPayloadTurnos(null), {
    ok: false,
    error: "Falta el día y las horas",
  });
  assert.deepEqual(validarPayloadTurnos({ dia: "2026-02-30", horas: [] }), {
    ok: false,
    error: "Elige un día válido",
  });
  assert.deepEqual(
    validarPayloadTurnos({ dia: "2026-10-10", horas: [] }),
    { ok: false, error: "Añade al menos una hora" },
  );
  assert.deepEqual(
    validarPayloadTurnos({ dia: "2026-10-10", horas: ["09:00", "9:00"] }),
    { ok: false, error: "Esa hora ya está" },
  );
});

test("las ideas de la IA se limpian, sin repetir, y se completan con el respaldo", () => {
  const ia = ["  Pan  caliente ", "«Pan caliente»", 42, "", "x".repeat(41), "Hoy hay batidos"];
  assert.deepEqual(limpiarIdeas(ia, ["Hoy hay batidos", "Abiertos"]), [
    "Pan caliente",
    "Hoy hay batidos",
    "Abiertos",
  ]);
  /* Respuesta que no es lista: solo el respaldo. */
  assert.deepEqual(limpiarIdeas({ frases: "no" }, ["A", "B"]), ["A", "B"]);
  /* Nunca más de seis. */
  assert.equal(limpiarIdeas(["1", "2", "3", "4", "5", "6", "7"]).length, 6);
});
