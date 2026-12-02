import assert from "node:assert/strict";
import test from "node:test";
import type { LineaPedido } from "./pedido";
import {
  modoDePedido,
  textoAvisoPedido,
  textoAvisosAgrupados,
  urlPedidoEnPanel,
  urlPedidosEnPanel,
  type PedidoParaAviso,
} from "./pedidos-bot";

function linea(name: string, qty = 1, price = "100"): LineaPedido {
  return { id: name, name, price, currency: "CUP", qty };
}

function pedido(
  codigo: string,
  lineas: LineaPedido[],
  extra: Partial<PedidoParaAviso> = {},
): PedidoParaAviso {
  return {
    codigo,
    lineas,
    modoEntrega: "domicilio",
    zonaNombre: "Vista Alegre",
    ...extra,
  };
}

test("el aviso lleva código, entrega, líneas y total", () => {
  const texto = textoAvisoPedido(pedido("A1B2", [linea("Pan de casa", 2)]));
  assert.equal(
    texto,
    "🛵 Pedido nuevo #A1B2 · Domicilio a Vista Alegre\n• Pan de casa ×2\n💰 Total: 200 CUP",
  );
});

test("con muchas líneas se resumen y no pasa de cinco", () => {
  const texto = textoAvisoPedido(
    pedido("A1B2", [
      linea("Pan", 1),
      linea("Café", 1),
      linea("Tortilla", 1),
      linea("Jugo", 1),
    ]),
  );
  const lineas = texto.split("\n");
  assert.equal(lineas.length, 5);
  assert.equal(lineas.at(-2), "• y 2 más");
});

test("sin modo de entrega no inventa una", () => {
  assert.equal(
    modoDePedido(pedido("A1B2", [], { modoEntrega: null, zonaNombre: null })),
    "",
  );
  const texto = textoAvisoPedido(
    pedido("A1B2", [linea("Pan")], { modoEntrega: null, zonaNombre: null }),
  );
  assert.ok(texto.startsWith("🛵 Pedido nuevo #A1B2\n"));
});

test("la ráfaga va en una línea por pedido, con tope", () => {
  const pedidos = ["A1", "B2", "C3", "D4", "E5", "F6"].map((codigo) =>
    pedido(codigo, [linea("Pan", 1)]),
  );
  const lineas = textoAvisosAgrupados(pedidos).split("\n");
  assert.equal(lineas[0], "🛵 6 pedidos nuevos");
  assert.equal(lineas.length, 5);
  assert.equal(lineas.at(-1), "y 3 más");
  assert.ok(
    lineas[1]?.startsWith("• #A1 · Domicilio a Vista Alegre · 100 CUP"),
  );
});

test("los enlaces del panel llevan negocio y sección", () => {
  const uno = urlPedidoEnPanel("https://laverde.cu/", "neg1", "ped1");
  assert.equal(
    uno,
    "https://laverde.cu/business?negocio=neg1&seccion=pedidos&pedido=ped1",
  );
  assert.equal(
    urlPedidosEnPanel("https://laverde.cu", "neg1"),
    "https://laverde.cu/business?negocio=neg1&seccion=pedidos",
  );
});
