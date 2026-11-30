import assert from "node:assert/strict";
import { test } from "node:test";
import {
  aplicarUmbral,
  servicioMasContratado,
  UMBRAL_CIFRAS,
  type ConteosPublicos,
} from "@/lib/landing-social";

const cero: ConteosPublicos = {
  negocios: 0,
  visitasFichas: 0,
  aperturasCarta: 0,
  contactosWhatsapp: 0,
  busquedas: 0,
  pedidos: 0,
};

test("el umbral por defecto es 50", () => {
  assert.equal(UMBRAL_CIFRAS, 50);
});

test("una cifra por debajo del umbral no se enseña", () => {
  const cifras = aplicarUmbral({ ...cero, negocios: 12, visitasFichas: 49 }, 50);
  assert.ok(Object.values(cifras).every((v) => v === null));
});

test("justo en el umbral sí se enseña", () => {
  const cifras = aplicarUmbral(
    { ...cero, negocios: 50, aperturasCarta: 51, busquedas: 1200 },
    50,
  );
  assert.equal(cifras.negocios, 50);
  assert.equal(cifras.aperturasCarta, 51);
  assert.equal(cifras.busquedas, 1200);
  assert.equal(cifras.pedidos, null);
});

test("con umbral 0 se enseña todo, incluso el cero", () => {
  const cifras = aplicarUmbral(cero, 0);
  assert.ok(Object.values(cifras).every((v) => v === 0));
});

test("cada cifra se decide por separado", () => {
  const cifras = aplicarUmbral(
    { ...cero, negocios: 80, visitasFichas: 10, contactosWhatsapp: 60 },
    50,
  );
  assert.equal(cifras.negocios, 80);
  assert.equal(cifras.visitasFichas, null);
  assert.equal(cifras.contactosWhatsapp, 60);
});

/* ── Servicio más contratado ───────────────────────────────────────────── */

const nombres = { esencial: "Esencial", pro: "Pro", menu_pro: "Menú Pro" };
const hoy = new Date("2026-11-30T12:00:00Z");

test("gana el plan o módulo que más negocios tienen activo", () => {
  const top = servicioMasContratado(
    [
      { plan: "esencial", modulos: [] },
      { plan: "esencial", modulos: [{ clave: "menu_pro", hasta: null }] },
      { plan: "pro", modulos: [{ clave: "menu_pro", hasta: null }] },
      { plan: "gratis", modulos: [{ clave: "menu_pro", hasta: null }] },
    ],
    hoy,
    nombres,
  );
  assert.equal(top, "Menú Pro");
});

test("el plan gratis y los módulos vencidos no cuentan", () => {
  const top = servicioMasContratado(
    [
      { plan: "gratis", modulos: [{ clave: "menu_pro", hasta: "2026-10-01" }] },
      { plan: "gratis", modulos: [{ clave: "menu_pro", hasta: "2026-10-01" }] },
      { plan: "esencial", modulos: [] },
      { plan: "esencial", modulos: [] },
    ],
    hoy,
    nombres,
  );
  assert.equal(top, "Esencial");
});

test("con menos de 2 negocios no se nombra ningún servicio", () => {
  assert.equal(servicioMasContratado([{ plan: "pro", modulos: [] }], hoy, nombres), null);
  assert.equal(servicioMasContratado([], hoy, nombres), null);
});
