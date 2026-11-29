import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { puedeVolverAtras, registrarRuta } from "./navegacion-historial";

/* La pila vive en `sessionStorage`; en Node se simula con un mapa. */
const almacen = new Map<string, string>();
const sesion = {
  get length() {
    return almacen.size;
  },
  clear: () => almacen.clear(),
  getItem: (clave: string) => almacen.get(clave) ?? null,
  key: (indice: number) => [...almacen.keys()][indice] ?? null,
  removeItem: (clave: string) => {
    almacen.delete(clave);
  },
  setItem: (clave: string, valor: string) => {
    almacen.set(clave, String(valor));
  },
} as Storage;

beforeEach(() => {
  almacen.clear();
  (globalThis as unknown as { window: { sessionStorage: Storage } }).window = {
    sessionStorage: sesion,
  };
});

test("sin una página anterior de La Verde no se puede volver", () => {
  assert.equal(puedeVolverAtras(), false);
  registrarRuta("/profile");
  assert.equal(puedeVolverAtras(), false);
});

test("al entrar en otra ruta queda una página a la que volver", () => {
  registrarRuta("/home");
  registrarRuta("/profile");
  assert.equal(puedeVolverAtras(), true);
});

test("retroceder desapila y avanzar vuelve a apilar", () => {
  registrarRuta("/home");
  registrarRuta("/profile");

  /* El navegador vuelve a /home: la ruta ya era la penúltima. */
  registrarRuta("/home");
  assert.equal(puedeVolverAtras(), false);

  /* Y desde ahí se entra otra vez en /profile. */
  registrarRuta("/profile");
  assert.equal(puedeVolverAtras(), true);
});

test("visitar la misma ruta otra vez no apila duplicados", () => {
  registrarRuta("/home");
  registrarRuta("/profile");
  registrarRuta("/profile");
  assert.equal(puedeVolverAtras(), true);
  registrarRuta("/home");
  assert.equal(puedeVolverAtras(), false);
});
