import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import {
  BUSQUEDAS_INVITADO_DIA,
  TECHO_IA_INVITADO_POR_IP_DIA,
  consumirBusquedaInvitado,
  idInvitadoValido,
} from "@/lib/ia-invitado";

test("un invitado tiene 2 búsquedas al día y la tercera pide cuenta", () => {
  assert.equal(BUSQUEDAS_INVITADO_DIA, 2);
  const dispositivo = randomUUID();
  const ip = `10.0.0.${Math.floor(Math.random() * 250)}`;
  assert.equal(consumirBusquedaInvitado(dispositivo, ip), true);
  assert.equal(consumirBusquedaInvitado(dispositivo, ip), true);
  assert.equal(consumirBusquedaInvitado(dispositivo, ip), false);
});

test("la cuota es por dispositivo: dos móviles detrás de la misma IP no se la comen", () => {
  const ip = `10.1.0.${Math.floor(Math.random() * 250)}`;
  const a = randomUUID();
  const b = randomUUID();
  assert.equal(consumirBusquedaInvitado(a, ip), true);
  assert.equal(consumirBusquedaInvitado(a, ip), true);
  assert.equal(consumirBusquedaInvitado(b, ip), true);
});

test("la IP pone un techo aunque se borre la cookie", () => {
  const ip = `10.2.0.${Math.floor(Math.random() * 250)}`;
  for (let i = 0; i < TECHO_IA_INVITADO_POR_IP_DIA; i++) {
    assert.equal(consumirBusquedaInvitado(randomUUID(), ip), true);
  }
  assert.equal(consumirBusquedaInvitado(randomUUID(), ip), false);
});

test("solo vale un id de dispositivo con forma de UUID o similar", () => {
  assert.ok(idInvitadoValido(randomUUID()));
  assert.ok(!idInvitadoValido(undefined));
  assert.ok(!idInvitadoValido("corto"));
  assert.ok(!idInvitadoValido("con espacios y ; raro que no vale"));
});
