import assert from "node:assert/strict";
import test from "node:test";
import { ACCIONES_LOG, esAccionLog, labelDeAccion } from "./asistente-log";

test("las acciones que deja el bot se reconocen", () => {
  for (const accion of ACCIONES_LOG) {
    assert.equal(esAccionLog(accion.clave), true, accion.clave);
  }
  assert.equal(esAccionLog("sello"), true);
  assert.equal(esAccionLog("set_precio"), true);
  assert.equal(esAccionLog("set_disponibilidad"), true);
});

test("lo que no es una acción no pasa el filtro", () => {
  for (const valor of ["", "sello_x", "SELLO", "sello ", null, undefined, 1, {}]) {
    assert.equal(esAccionLog(valor), false, String(valor));
  }
});

test("el nombre visible es el de la lista", () => {
  assert.equal(labelDeAccion("sello"), "Sellos");
  assert.equal(labelDeAccion("set_precio"), "Precios");
});

test("una acción desconocida se enseña tal cual en vez de esconderse", () => {
  assert.equal(labelDeAccion("accion_nueva"), "accion_nueva");
});
