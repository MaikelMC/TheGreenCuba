import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";

import {
  STICKER_MAX_SIDE,
  STICKER_THUMB_SIDE,
  etiquetasDeTexto,
  procesarSticker,
  slugDeSticker,
  validarSticker,
} from "./stickers";

/** Un PNG de 1024 con un círculo opaco y el resto transparente. */
async function stickerPng(lado = 1024): Promise<Buffer> {
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}">
       <circle cx="${lado / 2}" cy="${lado / 2}" r="${lado * 0.35}" fill="#F2B01E"/>
     </svg>`,
  );
  return sharp(svg).png().toBuffer();
}

test("acepta un PNG con transparencia real y el tamaño mínimo", async () => {
  const r = await validarSticker(await stickerPng());
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.formato, "png");
    assert.equal(r.ancho, 1024);
  }
});

test("rechaza un JPEG aunque tenga 1024 px", async () => {
  const jpeg = await sharp({
    create: {
      width: 1024,
      height: 1024,
      channels: 3,
      background: { r: 20, g: 20, b: 20 },
    },
  })
    .jpeg()
    .toBuffer();
  const r = await validarSticker(jpeg);
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.error, /PNG o WebP/);
});

test("rechaza un PNG sin ningún píxel transparente", async () => {
  const opaco = await sharp({
    create: {
      width: 1024,
      height: 1024,
      channels: 4,
      background: { r: 200, g: 200, b: 200, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
  const r = await validarSticker(opaco);
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.error, /píxel transparente/);
});

test("rechaza un PNG transparente pero de menos de 1024 px", async () => {
  const r = await validarSticker(await stickerPng(512));
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.error, /1024/);
});

test("rechaza un archivo que no es una imagen", async () => {
  const r = await validarSticker(Buffer.from("no soy una imagen"));
  assert.equal(r.ok, false);
});

test("recorta al contenido y genera la versión grande y la miniatura", async () => {
  const procesado = await procesarSticker(await stickerPng());
  assert.ok(procesado.ancho <= STICKER_MAX_SIDE);
  assert.ok(procesado.alto <= STICKER_MAX_SIDE);

  const grande = await sharp(procesado.grande).metadata();
  assert.equal(grande.format, "webp");
  assert.equal(grande.hasAlpha, true);
  assert.ok(Math.max(grande.width ?? 0, grande.height ?? 0) <= STICKER_MAX_SIDE);

  const mini = await sharp(procesado.mini).metadata();
  assert.equal(mini.format, "webp");
  assert.ok(Math.max(mini.width ?? 0, mini.height ?? 0) <= STICKER_THUMB_SIDE);
});

test("el slug quita tildes y signos", () => {
  assert.equal(slugDeSticker("Tequeños Yoyi'Sabor"), "tequenos-yoyi-sabor");
});

test("las etiquetas se separan, se limpian y no se repiten", () => {
  assert.deepEqual(
    etiquetasDeTexto("Burrito, picante; burrito\nComida"),
    ["burrito", "picante", "comida"],
  );
});
