import assert from "node:assert/strict";
import { test } from "node:test";
import { aplicarUmbral, UMBRAL_CIFRAS } from "@/lib/landing-social";

test("el umbral por defecto es 50", () => {
  assert.equal(UMBRAL_CIFRAS, 50);
});

test("una cifra por debajo del umbral no se enseña", () => {
  const cifras = aplicarUmbral(
    { negocios: 12, visitasMes: 49, pedidosMes: 0 },
    50,
  );
  assert.deepEqual(cifras, { negocios: null, visitasMes: null, pedidosMes: null });
});

test("justo en el umbral sí se enseña", () => {
  const cifras = aplicarUmbral(
    { negocios: 50, visitasMes: 51, pedidosMes: 1200 },
    50,
  );
  assert.deepEqual(cifras, { negocios: 50, visitasMes: 51, pedidosMes: 1200 });
});

test("con umbral 0 se enseña todo, incluso el cero", () => {
  const cifras = aplicarUmbral({ negocios: 0, visitasMes: 0, pedidosMes: 3 }, 0);
  assert.deepEqual(cifras, { negocios: 0, visitasMes: 0, pedidosMes: 3 });
});

test("cada cifra se decide por separado", () => {
  const cifras = aplicarUmbral(
    { negocios: 80, visitasMes: 10, pedidosMes: 60 },
    50,
  );
  assert.deepEqual(cifras, { negocios: 80, visitasMes: null, pedidosMes: 60 });
});
