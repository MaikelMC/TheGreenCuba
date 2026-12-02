import assert from "node:assert/strict";
import { test } from "node:test";
import { cupDeCentavos, cupDeUsd } from "./cup";

test("el CUP se redondea a pesos enteros, no a la decena", () => {
  assert.equal(cupDeUsd(3.5, 1165), 4078);
  assert.equal(cupDeUsd(1, 1165), 1165);
  assert.equal(cupDeUsd(2.5, 780), 1950);
  assert.equal(cupDeUsd(0, 1165), 0);
});

test("desde centavos da lo mismo que desde dólares", () => {
  for (const usd of [0.5, 1, 1.5, 2.5, 3.5, 4, 10]) {
    assert.equal(cupDeCentavos(Math.round(usd * 100), 1165.3), cupDeUsd(usd, 1165.3));
  }
});
