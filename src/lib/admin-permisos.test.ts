import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { isValidAdminKey } from "./admin-clave";

/**
 * La clave de administración, que comparten las rutas de planes y de versiones
 * en la cabecera `x-admin-key`. El otro camino —la sesión con rol `admin`— se
 * resuelve contra la base y el contexto de la petición, y no se prueba aquí.
 */

const CLAVE = "clave-de-prueba-123";
let previa: string | undefined;

beforeEach(() => {
  previa = process.env.ADMIN_KEY;
  process.env.ADMIN_KEY = CLAVE;
});

afterEach(() => {
  if (previa === undefined) delete process.env.ADMIN_KEY;
  else process.env.ADMIN_KEY = previa;
});

test("la clave correcta pasa", () => {
  assert.equal(isValidAdminKey(CLAVE), true);
});

test("una clave equivocada o vacía no pasa", () => {
  assert.equal(isValidAdminKey("clave-de-prueba-124"), false);
  assert.equal(isValidAdminKey(""), false);
  assert.equal(isValidAdminKey(CLAVE.toUpperCase()), false);
});

test("sin `ADMIN_KEY` configurada no pasa nadie, ni con la cadena vacía", () => {
  delete process.env.ADMIN_KEY;
  assert.equal(isValidAdminKey(""), false);
  assert.equal(isValidAdminKey(CLAVE), false);

  /* Una variable con espacios es lo mismo que no tenerla. */
  process.env.ADMIN_KEY = "   ";
  assert.equal(isValidAdminKey(""), false);
  assert.equal(isValidAdminKey("   "), false);
});

test("la clave configurada se compara recortada, no con los espacios", () => {
  process.env.ADMIN_KEY = `  ${CLAVE}  `;
  assert.equal(isValidAdminKey(CLAVE), true);
  assert.equal(isValidAdminKey(`  ${CLAVE}  `), false);
});
