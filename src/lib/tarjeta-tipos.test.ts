import assert from "node:assert/strict";
import { test } from "node:test";
import { TIPOS_NEGOCIO } from "./ficha/tipos";
import {
  esFidelidadConfig,
  estadoTarjeta,
  fraseTarjeta,
  paraTuPremio,
  sigueUnaPlantilla,
} from "./fidelidad";
import {
  ofreceTarjeta,
  reglasPorDefecto,
  selloDe,
  sellosDelTipo,
} from "./tarjeta-tipos";

test("las reglas por defecto de cada tipo son válidas y siguen una plantilla", () => {
  for (const tipo of [...TIPOS_NEGOCIO, null]) {
    const config = reglasPorDefecto(tipo);
    assert.ok(esFidelidadConfig(config), String(tipo));
    assert.ok(sigueUnaPlantilla(config.metas[0]!.premio), String(tipo));
  }
});

test("cada tipo arranca con sus sellos y su icono", () => {
  assert.equal(reglasPorDefecto("comida_domicilio").metas[0]!.sellos, 8);
  assert.equal(reglasPorDefecto("cafeteria").metas[0]!.sellos, 8);
  assert.equal(reglasPorDefecto("belleza").metas[0]!.sellos, 6);
  assert.equal(reglasPorDefecto("mipyme").metas[0]!.sellos, 10);
  assert.equal(reglasPorDefecto("vida_nocturna").metas[0]!.sellos, 5);
  assert.equal(selloDe("comida_domicilio", null), "pizza");
  assert.equal(selloDe("cafeteria", null), "taza");
  assert.equal(selloDe("belleza", null), "tijeras");
  assert.equal(selloDe("ropa", null), "bolsa");
  assert.equal(selloDe("vida_nocturna", null), "ticket");
  assert.equal(selloDe("otro", null), "estrella");
});

test("el sello elegido se respeta solo si es de su tipo, y la estrella vale siempre", () => {
  assert.equal(selloDe("comida_domicilio", "plato"), "plato");
  assert.equal(selloDe("comida_domicilio", "tijeras"), "pizza");
  assert.equal(selloDe("comida_domicilio", "inventado"), "pizza");
  for (const tipo of TIPOS_NEGOCIO) {
    assert.ok(sellosDelTipo(tipo).includes("estrella"), tipo);
  }
});

test("servicio técnico no ofrece tarjeta", () => {
  assert.equal(ofreceTarjeta("servicio_tecnico"), false);
  assert.equal(ofreceTarjeta("comida_domicilio"), true);
  assert.equal(ofreceTarjeta(null), true);
});

test("se marcan los premios que no siguen una plantilla", () => {
  for (const premio of [
    "Una bambina gratis",
    "Un refresco gratis.",
    "10 % de descuento en tu próximo pedido",
    "15% de descuento en tu compra",
    "Pizza familiar a mitad de precio",
    "Tu corte gratis",
    "Tu entrada gratis",
  ]) {
    assert.ok(sigueUnaPlantilla(premio), premio);
  }
  for (const premio of ["Un pedido completo en transferencia", "Premio sorpresa", "Gratis"]) {
    assert.ok(!sigueUnaPlantilla(premio), premio);
  }
});

test("el premio entra en la frase con su artículo", () => {
  assert.equal(paraTuPremio("Una bambina gratis"), "tu bambina gratis");
  assert.equal(paraTuPremio("Unas papas gratis"), "tus papas gratis");
  assert.equal(paraTuPremio("Tu corte gratis"), "tu corte gratis");
  assert.equal(paraTuPremio("10 % de descuento en tu compra"), "el 10 % de descuento en tu compra");
  assert.equal(paraTuPremio("Bambina a mitad de precio"), "tu bambina a mitad de precio");
});

test("una sola frase según el estado de la tarjeta", () => {
  const config = {
    activo: true,
    nombre: "Tarjeta",
    metas: [
      { sellos: 5, premio: "Una bambina gratis" },
      { sellos: 10, premio: "Una pizza familiar gratis" },
    ],
    compraMinima: null,
  };
  assert.equal(
    fraseTarjeta(estadoTarjeta(config, 0, 1), "pedido"),
    "Tu primer sello llega con tu próximo pedido",
  );
  assert.equal(fraseTarjeta(estadoTarjeta(config, 3, 1), "pedido"), "Te faltan 2 para tu bambina gratis");
  assert.equal(fraseTarjeta(estadoTarjeta(config, 4, 1), "pedido"), "Te falta 1 para tu bambina gratis");
  assert.equal(fraseTarjeta(estadoTarjeta(config, 5, 1), "pedido"), "Tu premio está listo para canjear");
  assert.equal(
    fraseTarjeta(estadoTarjeta(config, 6, 1, [0]), "pedido"),
    "Te faltan 4 para tu pizza familiar gratis",
  );
  assert.equal(
    fraseTarjeta(estadoTarjeta(config, 0, 2), "cita"),
    "Tu primer sello llega en tu próxima cita",
  );
});
