import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  construirDinamica,
  textoFechaResultado,
  validarPayloadDinamica,
  type DatosDinamica,
} from "./dinamica";

const productos = [{ id: "p1", nombre: "Tequeños Yoyi'Sabor" }];
const hoy = "2026-12-10";

const sorteo = (c: Partial<DatosDinamica> = {}): DatosDinamica => ({
  tipo: "sorteo",
  etiqueta: "sorteo",
  titulo: "¿Cuál es tu tequeño favorito?",
  pasos: ["Comenta", "Etiqueta a un amigo", "Comparte"],
  premio: { tipo: "catalogo", productoId: "p1", cantidad: 1 },
  fecha: "2026-12-11",
  hora: "21:00",
  bases: "",
  ...c,
});

describe("textoFechaResultado", () => {
  it("escribe día, fecha y hora", () => {
    assert.equal(textoFechaResultado("2026-12-11", "21:00"), "viernes 11 dic, 9 pm");
    assert.equal(textoFechaResultado("2026-12-11", "09:30"), "viernes 11 dic, 9:30 am");
    assert.equal(textoFechaResultado("2026-12-11", "00:00"), "viernes 11 dic, 12 am");
    assert.equal(textoFechaResultado("2026-12-11", ""), "viernes 11 dic");
    assert.equal(textoFechaResultado("", "10:00"), "");
  });
});

describe("construirDinamica", () => {
  it("arma el sorteo de la referencia", () => {
    const r = construirDinamica(sorteo(), productos, hoy);
    assert.ok(r.ok);
    if (!r.ok) return;
    assert.equal(r.dinamica.etiqueta, "SORTEO");
    assert.equal(r.dinamica.pasos[0]?.marca, "1");
    assert.equal(r.dinamica.premio?.texto, "1 Tequeños Yoyi'Sabor");
    assert.equal(r.dinamica.resultado, "Ganador: viernes 11 dic, 9 pm");
  });
  it("la encuesta usa letras, 2–4 opciones y no lleva premio", () => {
    const r = construirDinamica(
      sorteo({ tipo: "encuesta", pasos: ["Tacos", "Burritos"], fecha: "", hora: "" }),
      productos,
      hoy,
    );
    assert.ok(r.ok && r.dinamica.pasos[1]?.marca === "B" && r.dinamica.premio === null);
    assert.equal(construirDinamica(sorteo({ tipo: "encuesta", pasos: ["Solo una"] }), productos, hoy).ok, false);
  });
  it("sorteo exige premio y fecha; premio de texto libre vale", () => {
    assert.equal(construirDinamica(sorteo({ premio: null }), productos, hoy).ok, false);
    assert.equal(construirDinamica(sorteo({ fecha: "" }), productos, hoy).ok, false);
    const r = construirDinamica(sorteo({ premio: { tipo: "texto", texto: "Una cena" } }), productos, hoy);
    assert.ok(r.ok && r.dinamica.premio?.texto === "Una cena");
  });
  it("límites: 4 pasos, fecha pasada, producto ajeno, cantidad 0", () => {
    assert.equal(construirDinamica(sorteo({ pasos: ["a", "b", "c", "d"] }), productos, hoy).ok, false);
    assert.equal(construirDinamica(sorteo({ fecha: "2026-12-09" }), productos, hoy).ok, false);
    assert.equal(construirDinamica(sorteo({ premio: { tipo: "catalogo", productoId: "x", cantidad: 1 } }), productos, hoy).ok, false);
    assert.equal(construirDinamica(sorteo({ premio: { tipo: "catalogo", productoId: "p1", cantidad: 0 } }), productos, hoy).ok, false);
  });
  it("recorta títulos largos al tope", () => {
    const r = construirDinamica(sorteo({ titulo: "x".repeat(80) }), productos, hoy);
    assert.ok(r.ok && r.dinamica.titulo.length === 50);
  });
});

describe("validarPayloadDinamica", () => {
  it("acepta lo válido y rechaza basura", () => {
    assert.equal(validarPayloadDinamica(sorteo() as unknown as Record<string, unknown>, productos, hoy), null);
    assert.ok(validarPayloadDinamica(null, productos, hoy));
    assert.ok(validarPayloadDinamica({ tipo: "otro" }, productos, hoy));
  });
});
