import assert from "node:assert/strict";
import test from "node:test";

import {
  construirMenu,
  formatoCupMenu,
  paginarCategorias,
  precioDeFila,
  resumenAgotados,
  type ProductoMenu,
} from "./menu";

function producto(
  i: number,
  categoria = "TACOS",
  extra: Partial<ProductoMenu> = {},
): ProductoMenu {
  return {
    id: `p${i}`,
    nombre: `Producto ${i}`,
    categoria,
    precio: String(1000 + i * 100),
    moneda: "CUP",
    disponible: true,
    ...extra,
  };
}

function productos(cantidad: number, categoria = "TACOS"): ProductoMenu[] {
  return Array.from({ length: cantidad }, (_, i) =>
    producto(i, categoria),
  );
}

test("sin productos disponibles no hay páginas", () => {
  const r = construirMenu([producto(1, "TACOS", { disponible: false })]);
  assert.equal(r.paginas.length, 0);
  assert.equal(r.total, 0);
  assert.deepEqual(r.categorias, []);
});

test("un producto ocupa una página y no deja hueco raro", () => {
  const r = construirMenu(productos(1));
  assert.equal(r.paginas.length, 1);
  assert.equal(r.paginas[0]!.filas.length, 2);
  assert.equal(r.paginas[0]!.filas[0]!.tipo, "categoria");
});

test("14 productos de una categoría se reparten sin pasarse", () => {
  const r = construirMenu(productos(14));
  assert.equal(r.paginas.length, 2);
  assert.equal(r.paginas[0]!.filas.filter((f) => f.tipo === "producto").length, 13);
  assert.equal(r.paginas[1]!.filas.filter((f) => f.tipo === "producto").length, 1);
});

test("15 productos y 30 productos no pierden ninguno", () => {
  for (const cantidad of [15, 30, 60]) {
    const r = construirMenu(productos(cantidad));
    const filas = r.paginas
      .flatMap((p) => p.filas)
      .filter((f) => f.tipo === "producto");
    assert.equal(filas.length, cantidad, `faltan productos con ${cantidad}`);
    assert.ok(r.paginas.length > 1);
  }
});

test("una categoría de 20 se parte y la segunda cabecera dice «sigue»", () => {
  const r = construirMenu(productos(20));
  assert.equal(r.paginas.length, 2);
  const segunda = r.paginas[1]!.filas[0];
  assert.equal(segunda?.tipo, "categoria");
  if (segunda?.tipo === "categoria") assert.equal(segunda.continua, true);
});

test("las categorías que ya no caben empiezan página nueva sin partirse", () => {
  const lista = [
    ...productos(3, "TACOS"),
    ...productos(3, "QUESADILLAS"),
    ...productos(3, "BURRITOS"),
  ];
  const r = construirMenu(lista);
  const paginas = r.paginas.map((p) =>
    p.filas.filter((f) => f.tipo === "categoria").map((f) => f.nombre),
  );
  assert.deepEqual(paginas, [["TACOS", "QUESADILLAS", "BURRITOS"]]);
});

test("la referencia 1 cabe en una página: 10 filas y 3 cabeceras", () => {
  const lista = [
    ...productos(3, "TACOS"),
    ...productos(4, "QUESADILLAS"),
    ...productos(3, "BURRITOS"),
  ];
  const r = construirMenu(lista);
  assert.equal(r.paginas.length, 1);
  assert.equal(r.paginas[0]!.filas.length, 13);
});

test("las categorías elegidas filtran productos y agotados", () => {
  const lista = [
    ...productos(2, "TACOS"),
    ...productos(2, "BEBIDAS"),
    producto(99, "BEBIDAS", { disponible: false }),
  ];
  const r = construirMenu(lista, { categorias: ["BEBIDAS"] });
  assert.deepEqual(r.categorias, ["BEBIDAS"]);
  assert.equal(r.total, 2);
  assert.ok(r.paginas[0]!.agotados?.includes("Hoy no hay"));
});

test("el aviso de agotados agrupa por relleno y se puede apagar", () => {
  const lista = [
    producto(1),
    producto(2, "TACOS", { nombre: "Taco de camarón", disponible: false }),
    producto(3, "TACOS", { nombre: "Taco de res", disponible: false }),
    producto(4, "TACOS", { nombre: "Taco de atún", disponible: false }),
    producto(5, "TACOS", { nombre: "Taco de pollo", disponible: false }),
  ];
  const con = construirMenu(lista);
  assert.equal(con.paginas[0]!.agotados, "Hoy no hay camarón, res, atún ni pollo.");
  const sin = construirMenu(lista, { mostrarAgotados: false });
  assert.equal(sin.paginas[0]!.agotados, null);
});

test("más de cinco agotados se resumen", () => {
  const nombres = ["camarón", "res", "atún", "pollo", "cerdo", "jamón"].map(
    (n) => `Taco de ${n}`,
  );
  const texto = resumenAgotados(nombres);
  assert.ok(texto?.includes("y 1 más"));
});

test("el precio en CUP lleva espacio fino y su USD", () => {
  const precio = precioDeFila({ precio: "2100", moneda: "CUP" }, 950);
  assert.equal(precio.principal, `2${formatoCupMenu(2100).slice(1)}`);
  assert.equal(precio.principal, "2\u202F100");
  assert.equal(precio.secundario, "2.21 USD");
});

test("sin tasa no hay precio secundario y la columna desaparece", () => {
  const precio = precioDeFila({ precio: "2100", moneda: "CUP" }, null);
  assert.equal(precio.secundario, null);
});

test("un precio en USD se pinta al revés", () => {
  const precio = precioDeFila({ precio: "2.50", moneda: "USD" }, 950);
  assert.equal(precio.principal, "2.50 USD");
  assert.equal(precio.secundario, "2\u202F375 CUP");
});

test("un precio que no es cifra se enseña tal cual, sin convertir", () => {
  const precio = precioDeFila({ precio: "3–5", moneda: "USD" }, 950);
  assert.equal(precio.principal, "3–5 USD");
  assert.equal(precio.secundario, null);
});

test("la paginación directa calcula 13 y 7 para una categoría de 20", () => {
  const paginas = paginarCategorias(
    [{ nombre: "TACOS", productos: productos(20) }],
    14,
    1.5,
  );
  assert.deepEqual(
    paginas.map((p) => p[0]!.productos.length),
    [13, 7],
  );
});

test("más de cuatro páginas avisa", () => {
  const r = construirMenu(productos(60));
  assert.equal(r.paginas.length, 5);
  assert.equal(r.demasiadoLargo, true);
});
