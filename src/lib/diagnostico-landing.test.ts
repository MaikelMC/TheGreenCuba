import assert from "node:assert/strict";
import { test } from "node:test";
import { esMovilCubano, validarDiagnostico } from "@/lib/diagnostico-landing";

function valido(extra: Record<string, unknown> = {}) {
  return {
    categoriaSlug: "restaurante",
    motivos: ["pedidos", "encontrar"],
    consentimiento: true,
    whatsapp: "5 123 4567",
    ...extra,
  };
}

test("un diagnóstico completo pasa y normaliza el móvil", () => {
  const resultado = validarDiagnostico(valido());
  assert.equal(resultado.ok, true);
  if (!resultado.ok) return;
  assert.equal(resultado.datos.whatsapp, "+5351234567");
  assert.equal(resultado.datos.categoria, "Restaurante o paladar");
  assert.deepEqual(resultado.datos.motivos, ["pedidos", "encontrar"]);
  assert.match(resultado.datos.problemas, /pierde pedidos/);
  assert.equal(resultado.trampa, false);
});

test("solo se aceptan motivos de la lista, sin repetir", () => {
  const resultado = validarDiagnostico(
    valido({ motivos: ["pedidos", "inventado", "pedidos"] }),
  );
  assert.equal(resultado.ok, true);
  if (!resultado.ok) return;
  assert.deepEqual(resultado.datos.motivos, ["pedidos"]);
});

test("sin motivos válidos no se guarda nada", () => {
  const resultado = validarDiagnostico(valido({ motivos: ["inventado"] }));
  assert.equal(resultado.ok, false);
});

test("sin consentimiento no se guarda nada", () => {
  const resultado = validarDiagnostico(valido({ consentimiento: false }));
  assert.equal(resultado.ok, false);
});

test("una categoría que no existe se rechaza", () => {
  const resultado = validarDiagnostico(valido({ categoriaSlug: "nave-espacial" }));
  assert.equal(resultado.ok, false);
});

test("un fijo cubano no sirve: no se le puede escribir por WhatsApp", () => {
  assert.equal(esMovilCubano("7 123 4567"), false);
  assert.equal(esMovilCubano("+53 7 123 4567"), false);
  assert.equal(esMovilCubano("+53 5 123 4567"), true);
  assert.equal(esMovilCubano("51234567"), true);
});

test("el detalle y el negocio se recortan y los vacíos quedan en null", () => {
  const resultado = validarDiagnostico(
    valido({ negocio: "  Paladar El Rincón  ", detalle: "   " }),
  );
  assert.equal(resultado.ok, true);
  if (!resultado.ok) return;
  assert.equal(resultado.datos.negocio, "Paladar El Rincón");
  assert.equal(resultado.datos.detalle, null);
  assert.doesNotMatch(resultado.datos.problemas, /Además/);
});

test("el campo trampa marcado delata al bot pero no invalida el diagnóstico", () => {
  const resultado = validarDiagnostico(valido({ trampa: "http://spam" }));
  assert.equal(resultado.ok, true);
  if (!resultado.ok) return;
  assert.equal(resultado.trampa, true);
});
