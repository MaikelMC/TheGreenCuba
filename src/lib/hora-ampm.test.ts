import assert from "node:assert/strict";
import { test } from "node:test";
import {
  horaAmPm,
  horaAmPmDeTexto,
  horaEnPuntoAmPm,
  horarioTextoAmPm,
  rangoAmPm,
} from "./hora-ampm";

test("las 24 horas pasan a 12 con AM/PM, sin cero delante de la hora", () => {
  assert.equal(horaAmPm(0), "12:00 AM", "medianoche");
  assert.equal(horaAmPm(5), "12:05 AM");
  assert.equal(horaAmPm(9 * 60 + 30), "9:30 AM");
  assert.equal(horaAmPm(12 * 60), "12:00 PM", "mediodía");
  assert.equal(horaAmPm(12 * 60 + 45), "12:45 PM");
  assert.equal(horaAmPm(14 * 60 + 30), "2:30 PM");
  assert.equal(horaAmPm(23 * 60 + 59), "11:59 PM");
});

test("un cierre pasada la medianoche da la hora del día que toca", () => {
  assert.equal(horaAmPm(24 * 60), "12:00 AM");
  assert.equal(horaAmPm(25 * 60), "1:00 AM");
  assert.equal(horaAmPm(-30), "11:30 PM");
});

test("de `HH:MM` a 12 horas; lo que no es una hora queda vacío", () => {
  assert.equal(horaAmPmDeTexto("18:00"), "6:00 PM");
  assert.equal(horaAmPmDeTexto("08:15"), "8:15 AM");
  assert.equal(horaAmPmDeTexto(" 00:00 "), "12:00 AM");
  assert.equal(horaAmPmDeTexto("24:00"), "");
  assert.equal(horaAmPmDeTexto("9:00"), "", "el formato guardado lleva dos cifras");
  assert.equal(horaAmPmDeTexto("de día"), "");
  assert.equal(horaAmPmDeTexto(""), "");
});

test("un tramo no repite AM/PM si es el mismo, y lo dice si cruza el mediodía", () => {
  assert.equal(rangoAmPm(10 * 60, 10 * 60 + 30), "10:00 – 10:30 AM");
  assert.equal(rangoAmPm(18 * 60, 18 * 60 + 30), "6:00 – 6:30 PM");
  assert.equal(rangoAmPm(11 * 60 + 30, 12 * 60), "11:30 AM – 12:00 PM");
  assert.equal(rangoAmPm(12 * 60, 12 * 60 + 30), "12:00 – 12:30 PM");
  assert.equal(rangoAmPm(23 * 60 + 30, 24 * 60), "11:30 PM – 12:00 AM");
});

test("la hora en punto, para las gráficas", () => {
  assert.equal(horaEnPuntoAmPm(0), "12 AM");
  assert.equal(horaEnPuntoAmPm(9), "9 AM");
  assert.equal(horaEnPuntoAmPm(12), "12 PM");
  assert.equal(horaEnPuntoAmPm(23), "11 PM");
});

test("un horario escrito en 24 horas se enseña en 12 con AM/PM", () => {
  assert.equal(horarioTextoAmPm("9:00 - 18:00"), "9:00 AM - 6:00 PM");
  assert.equal(horarioTextoAmPm("09:00–18:00"), "9:00 AM–6:00 PM");
  assert.equal(horarioTextoAmPm("8:00 – 16:00"), "8:00 AM – 4:00 PM");
  assert.equal(horarioTextoAmPm("12:00 – 24:00"), "12:00 PM – 12:00 AM");
  assert.equal(horarioTextoAmPm("00:00 - 06:00"), "12:00 AM - 6:00 AM");
  assert.equal(
    horarioTextoAmPm("Lun-Vie 9:00-12:00, 14:00-18:00"),
    "Lun-Vie 9:00 AM-12:00 PM, 2:00 PM-6:00 PM",
    "todas las horas del texto se convierten si alguna delata las 24 h",
  );
});

test("lo que no se puede saber, no se toca", () => {
  assert.equal(horarioTextoAmPm("9:00 - 6:00"), "9:00 - 6:00", "mañana o noche: no se sabe");
  assert.equal(horarioTextoAmPm("9:00 - 12:00"), "9:00 - 12:00");
  assert.equal(horarioTextoAmPm("9:00 AM - 6:00 PM"), "9:00 AM - 6:00 PM", "ya está en 12 horas");
  assert.equal(horarioTextoAmPm("10:00 p.m. - 2:00 a.m."), "10:00 p.m. - 2:00 a.m.");
  assert.equal(horarioTextoAmPm("de 9 a 18"), "de 9 a 18", "sin minutos no es una hora");
  assert.equal(horarioTextoAmPm("Cerrado el 14 de agosto"), "Cerrado el 14 de agosto");
  assert.equal(horarioTextoAmPm("24 horas"), "24 horas");
  assert.equal(horarioTextoAmPm("De día"), "De día");
  assert.equal(horarioTextoAmPm(""), "");
});

test("una hora imposible se deja como está", () => {
  assert.equal(horarioTextoAmPm("9:00 - 24:30"), "9:00 - 24:30");
  assert.equal(horarioTextoAmPm("9:00 - 25:00"), "9:00 - 25:00");
});

test("lo convertido lo sigue entendiendo el lector de horarios", async () => {
  const { estadoDesdeTexto } = await import("./ficha/horario");
  const tarde = new Date("2026-12-02T20:00:00Z"); // 3:00 PM en La Habana
  const antes = estadoDesdeTexto("9:00 - 18:00", tarde);
  const despues = estadoDesdeTexto(horarioTextoAmPm("9:00 - 18:00"), tarde);
  assert.deepEqual(despues, antes);
  assert.equal(despues.estado, "abierto");
});
