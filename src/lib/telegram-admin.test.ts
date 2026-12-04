import { test } from "node:test";
import assert from "node:assert/strict";

import {
  ADMIN_MAX_CHARS,
  codigoAdminDeStart,
  comandosTelegramAdmin,
  comandoAdminDeTexto,
  parseComandoAdmin,
  recortarAdmin,
  textoAlertaFallo,
} from "./telegram-admin";

test("el código de admin exige el prefijo y seis caracteres válidos", () => {
  assert.equal(codigoAdminDeStart("adm_ABC234"), "ABC234");
  assert.equal(codigoAdminDeStart("  ADM_abc234 "), "ABC234");
  assert.equal(codigoAdminDeStart("seg_ABC234"), null);
  assert.equal(codigoAdminDeStart("adm_ABC23"), null);
  assert.equal(codigoAdminDeStart("adm_ABC23O"), null);
});

test("parseComandoAdmin quita la mención del bot y conserva el resto", () => {
  assert.deepEqual(parseComandoAdmin("/panel@laverde_bot ahora"), {
    comando: "panel",
    resto: "ahora",
  });
  assert.equal(parseComandoAdmin("panel"), null);
});

test("el texto libre reconoce las consultas frecuentes aunque lleve signos", () => {
  assert.equal(comandoAdminDeTexto("pendientes"), "pendientes");
  assert.equal(comandoAdminDeTexto("¿Cómo va el dinero?"), "ingresos");
  assert.equal(comandoAdminDeTexto("hay fallos"), "diagnostico");
  assert.equal(comandoAdminDeTexto("Menú"), "ayuda");
  assert.equal(comandoAdminDeTexto("una frase cualquiera"), null);
});

test("el menú de Telegram no repite start", () => {
  const comandos = comandosTelegramAdmin().map((c) => c.command);
  assert.ok(comandos.includes("panel"));
  assert.ok(comandos.includes("diagnostico"));
  assert.equal(comandos.includes("start"), false);
});

test("la alerta de fallo limpia correo y teléfono y conserva la pila", () => {
  const texto = textoAlertaFallo({
    tipo: "servidor",
    mensaje: "Servidor: boom en ana@ejemplo.com desde 51234567",
    ruta: "/api/places/123",
    metodo: "POST",
    pila: "Error: boom\n    at handler (/app/x.js:1:2)",
  });

  assert.match(texto, /FALLO · SERVIDOR/);
  assert.match(texto, /POST \/api\/places\/123/);
  assert.match(texto, /\[correo\]/);
  assert.match(texto, /\[teléfono\]/);
  assert.match(texto, /Pila:/);
  assert.ok(!texto.includes("ana@ejemplo.com"));
});

test("recortarAdmin no parte un emoji ni pasa del tope", () => {
  const texto = "a".repeat(ADMIN_MAX_CHARS + 10);
  const recortado = recortarAdmin(texto);
  assert.equal(Array.from(recortado).length, ADMIN_MAX_CHARS);
  assert.ok(recortado.endsWith("…"));

  const conEmoji = recortarAdmin("😀😀😀", 2);
  assert.equal(conEmoji, "😀…");
});
