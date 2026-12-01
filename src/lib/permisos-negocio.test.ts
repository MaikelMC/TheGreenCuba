import assert from "node:assert/strict";
import test from "node:test";
import { recibeAvisosDePedidos } from "./permisos-negocio";

/** Un trabajador con permiso de pedidos, que es el caso que debe pasar. */
const EMPLEADO = { userId: "u2", rol: "editor" };

test("el dueño recibe siempre, aunque tenga la lista de permisos vacía", () => {
  assert.equal(
    recibeAvisosDePedidos({ userId: "u1", rol: "owner", permisos: [] }),
    true,
  );
});

test("un vínculo sin usuario es anterior a los trabajadores y cuenta como dueño", () => {
  assert.equal(
    recibeAvisosDePedidos({ userId: null, rol: null, permisos: null }),
    true,
  );
});

test("el trabajador con permiso de pedidos recibe", () => {
  assert.equal(
    recibeAvisosDePedidos({ ...EMPLEADO, permisos: ["catalogo", "pedidos"] }),
    true,
  );
});

test("el trabajador sin permiso de pedidos no recibe", () => {
  for (const permisos of [[], ["catalogo"], ["telegram"], null, ["pedidos_x"]]) {
    assert.equal(
      recibeAvisosDePedidos({ ...EMPLEADO, permisos }),
      false,
      String(permisos),
    );
  }
});

test("un permiso inventado no vale como permiso de pedidos", () => {
  assert.equal(
    recibeAvisosDePedidos({ ...EMPLEADO, permisos: ["PEDIDOS"] }),
    false,
  );
});

test("a un chat con usuario y sin fila se le quitó el acceso: no recibe", () => {
  assert.equal(
    recibeAvisosDePedidos({ userId: "u3", rol: null, permisos: ["pedidos"] }),
    false,
  );
});
