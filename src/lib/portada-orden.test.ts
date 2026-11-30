import assert from "node:assert/strict";
import { test } from "node:test";
import { ordenarDomicilio, ordenarPorInteracciones } from "@/lib/portada-orden";
import type { LugarPortada } from "@/lib/portada-server";

function lugar(id: string, aDomicilio = false): LugarPortada {
  return {
    id,
    slug: id,
    href: `/santiago-de-cuba/${id}`,
    aDomicilio,
    name: id,
    category: "Restaurante",
    barrio: "",
    city: "Santiago de Cuba",
    province: "Santiago de Cuba",
    logoUrl: null,
    foto: null,
    colorMarca: null,
    abierto: true,
    horarioTexto: "",
  };
}

test("el top va de más a menos interacciones y numera desde 1", () => {
  const top = ordenarPorInteracciones(
    [lugar("a"), lugar("b"), lugar("c")],
    new Map([["a", 3], ["b", 10], ["c", 7]]),
  );
  assert.deepEqual(top.map((l) => [l.id, l.posicion]), [["b", 1], ["c", 2], ["a", 3]]);
});

test("a igualdad de interacciones manda el nombre", () => {
  const top = ordenarPorInteracciones([lugar("zeta"), lugar("alfa")], new Map());
  assert.deepEqual(top.map((l) => l.id), ["alfa", "zeta"]);
});

test("el destacado de domicilio va primero y es Top si de verdad lo es", () => {
  const top = ordenarPorInteracciones(
    [lugar("yoyi-sabor", true), lugar("otro", true), lugar("sin-domicilio")],
    new Map([["yoyi-sabor", 20], ["otro", 5], ["sin-domicilio", 99]]),
  );
  const { lista, primeroEsTop } = ordenarDomicilio(top, "yoyi-sabor");
  assert.deepEqual(lista.map((l) => l.id), ["yoyi-sabor", "otro"]);
  assert.equal(primeroEsTop, true);
});

test("si el destacado no es el de más interacciones, no se llama Top", () => {
  const top = ordenarPorInteracciones(
    [lugar("yoyi-sabor", true), lugar("otro", true)],
    new Map([["yoyi-sabor", 2], ["otro", 9]]),
  );
  const { lista, primeroEsTop } = ordenarDomicilio(top, "yoyi-sabor");
  assert.equal(lista[0]!.id, "yoyi-sabor");
  assert.equal(primeroEsTop, false);
});

test("un destacado que no reparte no entra en la sección", () => {
  const top = ordenarPorInteracciones(
    [lugar("yoyi-sabor", false), lugar("otro", true)],
    new Map([["otro", 1]]),
  );
  const { lista } = ordenarDomicilio(top, "yoyi-sabor");
  assert.deepEqual(lista.map((l) => l.id), ["otro"]);
});
