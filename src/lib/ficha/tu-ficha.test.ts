import assert from "node:assert/strict";
import { test } from "node:test";
import { validarDatosTipo } from "@/lib/ficha/datos-tipo";
import { puntosTipo, teFalta, type DatosTuFicha } from "@/lib/ficha/tu-ficha";
import { ARQUETIPOS } from "@/lib/ficha/tipos";

const base: DatosTuFicha = {
  arquetipo: "basica",
  fotosLocal: 0,
  fotosTrabajos: 0,
  datosTipo: null,
  entrega: null,
  comoAtiende: null,
  comoComprar: null,
  atributos: [],
  tieneEspecial: false,
  tieneHorario: false,
};

test("cada plantilla pide lo suyo y la básica nada", () => {
  assert.deepEqual(puntosTipo(base), []);
  const noms = (a: (typeof ARQUETIPOS)[number]) => puntosTipo({ ...base, arquetipo: a }).map((x) => x.nombre);
  assert.deepEqual(noms("presupuesto"), ["Qué reparas", "Revisión", "Garantía", "Zona", "Trabajos"]);
  assert.ok(noms("plan").includes("Fotos del ambiente"));
  assert.ok(noms("pedir_comida").includes("Pedido mínimo"));
});

test("los imprescindibles son fotos del lugar y trabajos", () => {
  const imp = (a: (typeof ARQUETIPOS)[number]) =>
    puntosTipo({ ...base, arquetipo: a }).filter((x) => x.imprescindible).map((x) => x.nombre);
  assert.deepEqual(imp("comer_local"), ["Fotos del lugar"]);
  assert.deepEqual(imp("plan"), ["Fotos del ambiente"]);
  assert.deepEqual(imp("cita"), ["Trabajos realizados"]);
  assert.deepEqual(imp("presupuesto"), ["Trabajos"]);
  assert.deepEqual(imp("comprar"), []);
});

test("lo que ya está se marca hecho y «Te falta» solo nombra lo pendiente", () => {
  const d = { ...base, arquetipo: "presupuesto" as const, datosTipo: { equipos: ["movil"], revision: "Gratis", garantiaDias: 0 }, fotosTrabajos: 1 };
  const puntos = puntosTipo(d);
  assert.equal(teFalta(puntos), "Te falta: zona");
  assert.equal(teFalta(puntosTipo({ ...d, datosTipo: { ...d.datosTipo, zona: "Centro" } })), null);
});

test("datosTipo: limpia, recorta y rechaza lo que no vale", () => {
  assert.deepEqual(validarDatosTipo({ revision: " Gratis ", zona: "", garantiaDias: 30, equipos: ["movil", "movil"], basura: 1 }), {
    revision: "Gratis",
    garantiaDias: 30,
    equipos: ["movil"],
  });
  assert.deepEqual(validarDatosTipo({}), {});
  assert.equal(validarDatosTipo({ equipos: ["nave"] }), null);
  assert.equal(validarDatosTipo({ umbralPocas: 0 }), null);
  assert.equal(validarDatosTipo({ garantiaDias: 1.5 }), null);
  assert.equal(validarDatosTipo({ entrada: "x".repeat(41) }), null);
  assert.equal(validarDatosTipo("hola"), null);
  assert.equal(validarDatosTipo([]), null);
});
