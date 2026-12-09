import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_HORAS,
  agregarHora,
  esHoraValida,
  formatearHora,
  minutosDeHora,
  normalizarHora,
  ordenarHoras,
  quitarHora,
  validarHoras,
} from "./franjas";

test("normaliza la hora que escribe el dueño", () => {
  assert.equal(normalizarHora("9:00"), "09:00");
  assert.equal(normalizarHora(" 07:05 "), "07:05");
  assert.equal(normalizarHora("23:30"), "23:30");
});

test("rechaza horas que no existen", () => {
  assert.equal(normalizarHora("24:00"), null);
  assert.equal(normalizarHora("12:60"), null);
  assert.equal(normalizarHora("9"), null);
  assert.equal(normalizarHora(null), null);
  assert.equal(esHoraValida("9:00"), false);
  assert.equal(esHoraValida("09:00"), true);
});

test("añade en orden y sin repetir", () => {
  const primera = agregarHora([], "9:00");
  assert.deepEqual(primera, { ok: true, horas: ["09:00"] });
  if (!primera.ok) return;

  const segunda = agregarHora(primera.horas, "08:30");
  assert.deepEqual(segunda, { ok: true, horas: ["08:30", "09:00"] });
  if (!segunda.ok) return;

  assert.deepEqual(agregarHora(segunda.horas, "09:00"), {
    ok: false,
    error: "Esa hora ya está",
  });
  assert.deepEqual(agregarHora(segunda.horas, "25:00"), {
    ok: false,
    error: "Hora no válida",
  });
});

test("no deja pasar del máximo de horas", () => {
  const llenas = Array.from({ length: MAX_HORAS }, (_, i) =>
    `${String(8 + i).padStart(2, "0")}:00`,
  );
  const resultado = agregarHora(llenas, "20:00");
  assert.deepEqual(resultado, {
    ok: false,
    error: `Máximo ${MAX_HORAS} horas por estado`,
  });
});

test("quita una hora sin tocar el resto", () => {
  assert.deepEqual(quitarHora(["08:00", "09:00"], "08:00"), ["09:00"]);
  assert.deepEqual(quitarHora(["08:00"], "10:00"), ["08:00"]);
});

test("valida la lista que llega del cliente", () => {
  assert.deepEqual(validarHoras(["11:00", "9:00"]), {
    ok: true,
    horas: ["09:00", "11:00"],
  });
  assert.deepEqual(validarHoras([]), {
    ok: false,
    error: "Añade al menos una hora",
  });
  assert.deepEqual(validarHoras("9:00"), {
    ok: false,
    error: "Añade al menos una hora",
  });
  assert.deepEqual(validarHoras(["09:00", "09:00"]), {
    ok: false,
    error: "Esa hora ya está",
  });
  assert.deepEqual(validarHoras(["09:00", "9:99"]), {
    ok: false,
    error: "Hora no válida",
  });
});

test("ordena y mide sin mutar la entrada", () => {
  const original = ["14:00", "09:00", "11:30"];
  assert.deepEqual(ordenarHoras(original), ["09:00", "11:30", "14:00"]);
  assert.deepEqual(original, ["14:00", "09:00", "11:30"]);
  assert.equal(minutosDeHora("11:30"), 690);
});

test("pinta en 12 horas", () => {
  assert.equal(formatearHora("09:00"), "9:00 AM");
  assert.equal(formatearHora("13:05"), "1:05 PM");
  assert.equal(formatearHora("00:00"), "12:00 AM");
  assert.equal(formatearHora("24:00"), "");
});
