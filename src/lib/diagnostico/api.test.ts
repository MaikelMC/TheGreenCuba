import assert from "node:assert/strict";
import { test } from "node:test";
import { falloApi } from "./api";

test("se registran los 5xx, los 429 y los 4xx de acceso", () => {
  assert.equal(falloApi("/api/negocios", "GET", 500)?.estado, 500);
  assert.equal(falloApi("/api/negocios", "GET", 502)?.estado, 502);
  assert.equal(falloApi("/api/negocios", "GET", 429)?.estado, 429);
  assert.equal(
    falloApi("/api/auth/sign-in/email", "POST", 401)?.estado,
    401,
  );
  assert.equal(
    falloApi("/api/auth/sign-up/email", "POST", 422)?.estado,
    422,
  );
});

test("no se registran los 4xx esperados, lo ajeno a la API ni el propio reporte", () => {
  assert.equal(falloApi("/api/places/1", "GET", 404), null);
  assert.equal(falloApi("/api/admin/planes", "GET", 403), null);
  assert.equal(falloApi("/api/places/1", "PATCH", 400), null);
  assert.equal(falloApi("/sitio/negocios", "GET", 500), null);
  assert.equal(falloApi("/api/diagnostico", "POST", 500), null);
});

test("el mensaje lleva estado, método y endpoint, ya normalizado", () => {
  const fallo = falloApi("/api/negocios", "post", 500);
  assert.equal(fallo?.mensaje, "API 500 POST /api/negocios");
  assert.equal(fallo?.metodo, "POST");
  assert.equal(fallo?.endpoint, "/api/negocios");
});

test("los identificadores de la ruta se agrupan en `[id]`", () => {
  assert.equal(
    falloApi("/api/places/550e8400-e29b-41d4-a716-446655440000", "GET", 500)
      ?.endpoint,
    "/api/places/[id]",
  );
  assert.equal(
    falloApi("/api/pedidos/42", "GET", 500)?.endpoint,
    "/api/pedidos/[id]",
  );
  /* Un slug de servicio no es un id: se queda como está. */
  assert.equal(
    falloApi("/api/servicios/alimentos", "GET", 500)?.endpoint,
    "/api/servicios/alimentos",
  );
});
