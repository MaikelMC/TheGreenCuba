import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { bloqueado, decidirEntitlements } from "./entitlements";

const base = { lock: true, premiumHasta: null, plan: "gratis", modulos: [], packMedida: false };
const ahora = new Date("2026-12-12T12:00:00Z");

describe("decidirEntitlements", () => {
  it("con el flag apagado todo está desbloqueado", () => {
    const e = decidirEntitlements({ ...base, lock: false });
    assert.ok(e.unlocked);
    assert.equal(bloqueado(e, "menu_estados"), false);
  });
  it("plan gratis sin piezas: bloqueado", () => {
    const e = decidirEntitlements({ ...base, ahora });
    assert.equal(e.unlocked, false);
    assert.ok(bloqueado(e, "oferta_catalogo"));
  });
  it("cualquier plan de pago, módulo o pack a medida desbloquea", () => {
    assert.ok(decidirEntitlements({ ...base, plan: "esencial", ahora }).unlocked);
    assert.ok(decidirEntitlements({ ...base, plan: "pro", ahora }).unlocked);
    assert.equal(decidirEntitlements({ ...base, modulos: ["menu_pro"], ahora }).via, "menu_pro");
    assert.equal(decidirEntitlements({ ...base, modulos: ["pedidos_reservas"], ahora }).unlocked, true);
    assert.equal(decidirEntitlements({ ...base, packMedida: true, ahora }).via, "pack_a_medida");
  });
  it("un módulo que no es de estos no desbloquea", () => {
    assert.equal(decidirEntitlements({ ...base, modulos: ["facebook"], ahora }).unlocked, false);
  });
  it("el fundador vale hasta su fecha y deja de valer después", () => {
    const hasta = new Date("2027-02-07T00:00:00Z");
    assert.equal(decidirEntitlements({ ...base, premiumHasta: hasta, ahora }).via, "fundador");
    assert.equal(
      decidirEntitlements({ ...base, premiumHasta: hasta, ahora: new Date("2027-02-08T00:00:00Z") }).unlocked,
      false,
    );
  });
});
