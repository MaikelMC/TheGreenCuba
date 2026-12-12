import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  construirOferta,
  finDeVigencia,
  textoVigencia,
  validarPayloadOferta,
  validarPrecioOferta,
  vigenciaDeTermina,
  vigenciaValida,
} from "./oferta";
import { ESPACIO_FINO, type ProductoMenu } from "./menu";

const producto = (c: Partial<ProductoMenu> = {}): ProductoMenu => ({
  id: "p1",
  nombre: "Quesadilla de cerdo",
  categoria: "QUESADILLAS",
  variante: "Queso gouda",
  descripcion: "ración de 2",
  precio: "2750",
  moneda: "CUP",
  disponible: true,
  ...c,
});

describe("validarPrecioOferta", () => {
  it("acepta un precio menor", () => {
    const r = validarPrecioOferta("2750", "2400");
    assert.ok(r.ok && r.normal === 2750 && r.oferta === 2400);
  });
  it("rechaza igual, mayor, vacío o con letras", () => {
    for (const o of ["2750", "3000", "", "abc", "0", "-5"]) {
      assert.equal(validarPrecioOferta("2750", o).ok, false, o);
    }
  });
  it("rechaza un precio normal que no es cifra", () => {
    assert.equal(validarPrecioOferta("3–5 USD", "2").ok, false);
    assert.equal(validarPrecioOferta("A convenir", "2").ok, false);
  });
});

describe("vigencia", () => {
  it("escribe cada tipo", () => {
    assert.equal(textoVigencia({ tipo: "hoy" }), "solo hoy");
    assert.equal(textoVigencia({ tipo: "finde" }), "este fin de semana");
    assert.equal(
      textoVigencia({ tipo: "hasta", fecha: "2026-12-11" }),
      "hasta el viernes 11 de diciembre",
    );
  });
  it("una fecha pasada no vale", () => {
    assert.equal(vigenciaValida({ tipo: "hasta", fecha: "2026-12-10" }, "2026-12-11"), false);
    assert.equal(vigenciaValida({ tipo: "hasta", fecha: "2026-12-11" }, "2026-12-11"), true);
  });
  it("una oferta del catálogo que acaba hoy es «solo hoy»", () => {
    const fin = new Date("2026-12-11T23:00:00-05:00").getTime();
    assert.deepEqual(vigenciaDeTermina(fin, "2026-12-11"), { tipo: "hoy" });
    assert.deepEqual(vigenciaDeTermina(fin, "2026-12-09"), {
      tipo: "hasta",
      fecha: "2026-12-11",
    });
  });
});

describe("construirOferta", () => {
  const hoy = "2026-12-11";
  it("calcula ahorro, precio normal y USD con la tasa", () => {
    const r = construirOferta(producto(), {
      precioOferta: "2400",
      vigencia: { tipo: "hoy" },
      tasa: 950,
      hoy,
    });
    assert.ok(r.ok);
    if (!r.ok) return;
    assert.equal(r.oferta.precio.cifra, `2${ESPACIO_FINO}400`);
    assert.equal(r.oferta.precioAntes, `2${ESPACIO_FINO}750`);
    assert.equal(r.oferta.ahorro.cifra, "350");
    assert.equal(r.oferta.linea, "2.53 USD · solo hoy");
    assert.equal(r.oferta.detalle, "Queso gouda · ración de 2");
  });
  it("sin tasa no hay USD", () => {
    const r = construirOferta(producto(), {
      precioOferta: "2400",
      vigencia: { tipo: "finde" },
      hoy,
    });
    assert.ok(r.ok && r.oferta.linea === "este fin de semana");
  });
  it("rechaza agotado, sin producto y precio no menor", () => {
    const o = { precioOferta: "2400", vigencia: { tipo: "hoy" } as const, hoy };
    assert.equal(construirOferta(null, o).ok, false);
    assert.equal(construirOferta(producto({ disponible: false }), o).ok, false);
    assert.equal(construirOferta(producto(), { ...o, precioOferta: "2750" }).ok, false);
  });
});

describe("finDeVigencia", () => {
  it("hoy acaba a medianoche de Cuba", () => {
    const ahora = new Date("2026-12-11T15:00:00-05:00");
    assert.equal(
      finDeVigencia({ tipo: "hoy" }, ahora),
      new Date("2026-12-12T00:00:00-05:00").getTime(),
    );
  });
  it("el fin de semana llega al domingo; el domingo, a hoy", () => {
    const viernes = new Date("2026-12-11T15:00:00-05:00");
    assert.equal(
      finDeVigencia({ tipo: "finde" }, viernes),
      new Date("2026-12-14T00:00:00-05:00").getTime(),
    );
    const domingo = new Date("2026-12-13T10:00:00-05:00");
    assert.equal(
      finDeVigencia({ tipo: "finde" }, domingo),
      new Date("2026-12-14T00:00:00-05:00").getTime(),
    );
  });
  it("hasta una fecha incluye ese día", () => {
    assert.equal(
      finDeVigencia({ tipo: "hasta", fecha: "2026-12-20" }, new Date("2026-12-11T10:00:00-05:00")),
      new Date("2026-12-21T00:00:00-05:00").getTime(),
    );
  });
});

describe("validarPayloadOferta", () => {
  const ok = { productoId: "p1", precioOferta: "2400", vigencia: { tipo: "hoy" } };
  it("acepta un payload correcto", () => {
    assert.equal(validarPayloadOferta(ok, { precio: "2750" }, "2026-12-11"), null);
  });
  it("rechaza producto ausente, precio no menor y vigencia mala", () => {
    assert.ok(validarPayloadOferta(ok, undefined, "2026-12-11"));
    assert.ok(validarPayloadOferta({ ...ok, precioOferta: "2800" }, { precio: "2750" }, "2026-12-11"));
    assert.ok(validarPayloadOferta({ ...ok, vigencia: { tipo: "ayer" } }, { precio: "2750" }, "2026-12-11"));
    assert.ok(validarPayloadOferta({ ...ok, vigencia: { tipo: "hasta", fecha: "2026-12-01" } }, { precio: "2750" }, "2026-12-11"));
    assert.ok(validarPayloadOferta(null, { precio: "2750" }, "2026-12-11"));
  });
});
