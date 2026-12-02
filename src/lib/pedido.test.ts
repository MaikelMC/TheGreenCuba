import assert from "node:assert/strict";
import { test } from "node:test";
import {
  claveLinea,
  hrefPedido,
  mensajePedido,
  precioDeLinea,
  precioUnitario,
  totalDePedido,
  type LineaPedido,
} from "./pedido";
import { normalizarWhatsappCubano } from "./contact-links";

const linea = (extra: Partial<LineaPedido> = {}): LineaPedido => ({
  id: "p1",
  name: "Arroz con pollo",
  price: "1200",
  currency: "CUP",
  qty: 1,
  ...extra,
});

test("una cifra pelada se lee; un rango toma su suelo; sin cifra no hay precio", () => {
  assert.equal(precioDeLinea("1200"), 1200);
  assert.equal(precioDeLinea("3.50"), 3.5);
  assert.equal(precioDeLinea("3,50 USD"), 3.5);
  assert.equal(precioDeLinea("3–5 USD"), 3);
  assert.equal(precioDeLinea("Desde 8"), 8);
  assert.equal(precioDeLinea("A convenir"), null);
  assert.equal(precioDeLinea(""), null);
});

test("el total suma cantidad por precio con una sola moneda", () => {
  const total = totalDePedido([
    linea({ qty: 2 }),
    linea({ id: "p2", name: "Refresco", price: "150", qty: 3 }),
  ]);
  assert.deepEqual(total, { total: 2850, currency: "CUP" });
});

test("sin cifra en alguna línea no hay total, pero las líneas siguen", () => {
  assert.equal(totalDePedido([linea({ price: "A convenir" })]), null);
  assert.equal(
    totalDePedido([linea(), linea({ id: "p2", price: "A convenir" })]),
    null,
  );
  assert.equal(totalDePedido([]), null);
});

test("dos monedas a la vez no dan un total", () => {
  assert.equal(
    totalDePedido([linea(), linea({ id: "p2", currency: "USD" })]),
    null,
  );
});

test("el mensaje lleva las líneas, las cantidades y el cierre de La Verde", () => {
  const texto = mensajePedido({
    negocio: "El Sabroso",
    lineas: [linea({ qty: 2, name: "Arroz con pollo" })],
  });
  assert.match(texto, /\*Pedido — El Sabroso\*/);
  /* El precio sale formateado —millar y dos decimales— cuando es una cifra
     limpia; lo que no lo es va tal cual lo escribió el dueño. Ver
     `formatMenuPrice`. */
  assert.match(texto, /• Arroz con pollo x2 — 1,200\.00 CUP/);
  assert.match(texto, /\*Total: 2400\.00 CUP\*/);
  assert.ok(texto.endsWith("Pedido desde La Verde"));
});

test("la dirección va entre las líneas y el total, y solo si hay algo escrito", () => {
  const texto = mensajePedido({
    negocio: "El Sabroso",
    lineas: [linea()],
    direccion: "  Calle 23, nº 410, entre 4 y 6  ",
  });
  assert.match(texto, /\*Dirección:\* Calle 23, nº 410, entre 4 y 6/);
  /* El recorte importa: un campo que solo tiene espacios no es una dirección,
     y una línea `*Dirección:*` vacía en el mensaje hace que el dueño conteste
     preguntando por ella. */
  assert.ok(texto.indexOf("Dirección:") < texto.indexOf("Total:"));
  assert.doesNotMatch(
    mensajePedido({
      negocio: "El Sabroso",
      lineas: [linea()],
      direccion: "   ",
    }),
    /Dirección:/,
  );
  assert.doesNotMatch(
    mensajePedido({ negocio: "El Sabroso", lineas: [linea()] }),
    /Dirección:/,
  );
});

test("sin total calculable el mensaje va sin la línea de total", () => {
  const texto = mensajePedido({
    negocio: "El Sabroso",
    lineas: [linea({ price: "A convenir" })],
  });
  assert.doesNotMatch(texto, /Total:/);
  assert.match(texto, /• Arroz con pollo x1 — A convenir CUP/);
});

test("el enlace lleva el número sin signos y el mensaje escapado", () => {
  assert.equal(
    hrefPedido("+53 5 123 4567", "uno\ndos"),
    "https://wa.me/5351234567?text=uno%0Ados",
  );
  assert.equal(hrefPedido("", "x"), "");
});

test("el número cubano se normaliza; lo que no lo es, no", () => {
  assert.equal(normalizarWhatsappCubano("+53 5 123 4567"), "+5351234567");
  assert.equal(normalizarWhatsappCubano("5351234567"), "+5351234567");
  assert.equal(normalizarWhatsappCubano("0053 51234567"), "+5351234567");
  assert.equal(normalizarWhatsappCubano("5 123 4567"), "+5351234567");
  assert.equal(normalizarWhatsappCubano("7 866 1234"), "+5378661234");
  assert.equal(normalizarWhatsappCubano("+53"), null);
  assert.equal(normalizarWhatsappCubano("llámame"), null);
  assert.equal(normalizarWhatsappCubano(""), null);
});

/* ── Agregos ────────────────────────────────────────────────────────────── */

test("el total suma el producto y sus agregos por cada unidad", () => {
  const taco = linea({
    id: "t",
    name: "Taco de queso",
    price: "2000",
    currency: "CUP",
    qty: 2,
    agregos: [{ id: "j", name: "Jamón", price: "500", currency: "CUP" }],
  });
  assert.equal(precioUnitario(taco), 2500);
  assert.deepEqual(totalDePedido([taco]), { total: 5000, currency: "CUP" });
});

test("un agrego sin cifra deja el total sin calcular, no a medias", () => {
  const taco = linea({
    price: "2000",
    currency: "CUP",
    agregos: [{ id: "j", name: "Jamón", price: "A convenir", currency: "CUP" }],
  });
  assert.equal(precioUnitario(taco), null);
  assert.equal(totalDePedido([taco]), null);
});

test("el mismo producto con otros agregos es otra línea; el orden de los agregos no importa", () => {
  const a = { id: "a", name: "A", price: "1", currency: "CUP" };
  const b = { id: "b", name: "B", price: "1", currency: "CUP" };
  assert.equal(claveLinea({ id: "t" }), "t");
  assert.notEqual(claveLinea({ id: "t", agregos: [a] }), claveLinea({ id: "t" }));
  assert.equal(
    claveLinea({ id: "t", agregos: [a, b] }),
    claveLinea({ id: "t", agregos: [b, a] }),
  );
});

test("el mensaje lleva los agregos como subpuntos y el precio de la unidad completa", () => {
  const mensaje = mensajePedido({
    negocio: "Taquería",
    lineas: [
      linea({
        id: "t",
        name: "Taco de queso",
        price: "2000",
        currency: "CUP",
        qty: 2,
        agregos: [
          { id: "j", name: "Jamón", price: "500", currency: "CUP" },
          { id: "q", name: "Queso extra", price: "300", currency: "CUP" },
        ],
      }),
    ],
  });
  const lineas = mensaje.split("\n");
  const i = lineas.findIndex((l) => l.startsWith("• Taco de queso x2"));
  assert.ok(i >= 0, "la línea del producto está");
  assert.match(lineas[i]!, /2,?800/, "el precio es el de una unidad con sus agregos");
  assert.match(lineas[i + 1]!, /^ {3}\+ Jamón \(\+/);
  assert.match(lineas[i + 2]!, /^ {3}\+ Queso extra \(\+/);
  assert.match(mensaje, /Total: 5600\.00/);
});

test("sin agregos el mensaje no cambia", () => {
  const mensaje = mensajePedido({ negocio: "X", lineas: [linea({ qty: 1 })] });
  assert.ok(!mensaje.includes("   + "));
});
