import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { firmarIdentidad, firmaValida } from "./proxy-identity";

const VALOR = encodeURIComponent(
  JSON.stringify({ id: "abc", email: "dueno@ejemplo.cu", name: "Dueño" }),
);

const original = process.env.BETTER_AUTH_SECRET;

before(() => {
  process.env.BETTER_AUTH_SECRET = "secreto-de-prueba-para-la-firma";
});

after(() => {
  if (original === undefined) delete process.env.BETTER_AUTH_SECRET;
  else process.env.BETTER_AUTH_SECRET = original;
});

test("la firma del proxy vale para su propio valor", () => {
  const firma = firmarIdentidad(VALOR);
  assert.ok(firma);
  assert.equal(firmaValida(VALOR, firma), true);
});

test("una firma de otro valor o inventada no vale", () => {
  const otra = firmarIdentidad("otro-valor");
  assert.equal(firmaValida(VALOR, otra), false);
  assert.equal(firmaValida(VALOR, "firma-inventada"), false);
  assert.equal(firmaValida(VALOR, null), false);
  assert.equal(firmaValida(VALOR, ""), false);
});

test("sin secreto no hay firma que aceptar", () => {
  const guardado = process.env.BETTER_AUTH_SECRET;
  delete process.env.BETTER_AUTH_SECRET;
  try {
    assert.equal(firmarIdentidad(VALOR), null);
    assert.equal(firmaValida(VALOR, "lo-que-sea"), false);
  } finally {
    if (guardado !== undefined) process.env.BETTER_AUTH_SECRET = guardado;
  }
});
