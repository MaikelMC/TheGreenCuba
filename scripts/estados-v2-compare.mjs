/**
 * Compara las plantillas v2 de /estados con sus referencias HTML.
 *
 * Herramienta de desarrollo: no es una página ni se publica. Empaqueta el
 * motor real (`src/lib/poster-engine`) con esbuild, lo ejecuta en un Chromium
 * sin ventana y escribe en `docs/estados-v2/salida/`:
 *
 *   - `<n>-<plantilla>.png`       el PNG v2 con los textos de la referencia
 *   - `<n>-comparacion.png`       referencia | v2 | píxeles distintos (rojo)
 *   - `estilos-<plantilla>.png`   la plantilla con los 9 estilos, para mirar
 *   - `limites.png`               los casos límite
 *
 * y en consola el % de píxeles distintos de cada plantilla (tolerancia 10/255
 * por canal, sin contar la zona del QR). El objetivo es < 2 %.
 *
 * Uso:
 *   npm i --no-save playwright && npx playwright install chromium
 *   node scripts/estados-v2-compare.mjs --capturar   # hace las capturas de
 *                                                     # referencia (paso 0)
 *   node scripts/estados-v2-compare.mjs              # solo compara
 *
 * `--capturar` abre cada HTML a 360 × 640 con deviceScaleFactor 3, espera a
 * Inter (la pide a Google Fonts: necesita red) y fotografía la pose de reposo
 * en `docs/estados-v2/capturas/`.
 */

import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCS = path.join(RAIZ, "docs", "estados-v2");
const CAPTURAS = path.join(DOCS, "capturas");
const SALIDA = path.join(DOCS, "salida");

/* Zona del QR en el PNG: en producción es el QR real, no el dibujo de la
   referencia. 56 px CSS en (276, 560), × 3. */
const QR = { x: 828, y: 1680, lado: 168 };
const TOLERANCIA = 10;
const OBJETIVO = 2;

/* La pose de reposo de cada referencia. `animation: none` deja cada elemento
   sin el `transform` de su animación; los que en reposo van girados se giran
   aquí con el valor que pide el diseño. */
const REPOSO = {
  "1-remesas-activas": ".pop{transform:rotate(-3deg)}",
  "2-turnos-disponibles": ".pop{transform:rotate(-2deg)}",
  "3-hoy-hay": "",
  "4-llego-mercancia": ".badge{transform:rotate(12deg)}",
  "5-domicilio-gratis-hoy": "",
  "6-cerrado-hoy": ".swing{transform:rotate(-2deg)}",
};

const MARCA = { nombre: "Tu negocio", colorMarca: "#16A34A", fichaUrl: "https://laverde.app" };

/* Los textos de ejemplo de cada referencia, con su estilo por defecto. */
const CASOS = [
  ["1-remesas-activas", "remesas", "bosque", { frase: "Remesas activas" }],
  ["2-turnos-disponibles", "turnos", "rosa", {
    frase: "Turnos disponibles",
    dia: "SÁBADO",
    horas: ["09:00", "11:00"],
    cuposLimitados: true,
  }],
  ["3-hoy-hay", "hoy_hay", "papel", {
    frase: "Hoy hay",
    productos: ["Pan de gloria", "Croquetas", "Batido de mamey"],
    categoriasProductos: ["Panadería", "Croquetas", "Bebidas"],
  }],
  ["4-llego-mercancia", "mercancia", "noche", {
    frase: "Llegó mercancía",
    etiquetas: ["Ropa", "Calzado", "Aseo"],
  }],
  ["5-domicilio-gratis-hoy", "domicilio", "cielo", {
    frase: "Domicilio gratis hoy",
    cuando: "solo hoy",
    moneda: "CUP",
  }],
  ["6-cerrado-hoy", "cerrado", "aviso", { frase: "Cerrado hoy", horaVuelta: "9:00 am" }],
];

const ESTILOS = ["verde", "bosque", "papel", "noche", "rosa", "limon", "cielo", "aviso", "marca"];

const LIMITES = [
  ["libre 40 car.", "libre", "verde", { frase: "Hoy tenemos todo para la casa y cocina!" }],
  ["turnos 1 hora", "turnos", "rosa", { frase: "Turnos disponibles", dia: "MIÉRCOLES 30 DE SEPTIEMBRE", horas: ["09:00"] }],
  ["turnos 4 horas", "turnos", "rosa", { frase: "Turnos disponibles", dia: "SÁBADO", horas: ["09:00", "10:30", "12:00", "15:00"] }],
  ["hoy hay 1", "hoy_hay", "papel", { frase: "Hoy hay", productos: ["Pan"], categoriasProductos: ["Panadería"] }],
  ["hoy hay 4, sin cat.", "hoy_hay", "papel", { frase: "Hoy hay", productos: ["Arroz", "Un producto de nombre larguísimo", "Detergente", "Cable USB"], categoriasProductos: [null, "Rarezas", "Aseo", "Electrónica"] }],
  ["remesas sin países", "remesas", "bosque", { frase: "Remesas activas", paises: [], monedas: ["USD"] }],
  ["mercancía sin cat.", "mercancia", "noche", { frase: "Llegó mercancía", etiquetas: [] }],
  ["frase máx. 40", "cerrado", "aviso", { frase: "Cerrado por inventario anual del almacén" }],
];

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  console.error(
    "Falta Playwright. Sin tocar package.json:\n" +
      "  npm i --no-save playwright && npx playwright install chromium",
  );
  process.exit(1);
}

const capturar = process.argv.includes("--capturar");
await mkdir(SALIDA, { recursive: true });
await mkdir(CAPTURAS, { recursive: true });

const navegador = await chromium.launch();
try {
  if (capturar) await capturarReferencias();
  await comparar();
} finally {
  await navegador.close();
}

async function capturarReferencias() {
  for (const [nombre, css] of Object.entries(REPOSO)) {
    const pagina = await navegador.newPage({
      viewport: { width: 408, height: 700 },
      deviceScaleFactor: 3,
    });
    await pagina.goto(pathToFileURL(path.join(DOCS, "referencia", `${nombre}.html`)).href, {
      waitUntil: "networkidle",
    });
    await pagina.addStyleTag({ content: `*{animation:none!important}${css}` });
    await pagina.evaluate(async () => {
      await document.fonts.load('900 20px "Inter"');
      await document.fonts.ready;
    });
    await pagina.locator("body > div").first().screenshot({ path: path.join(CAPTURAS, `${nombre}.png`) });
    await pagina.close();
    console.log(`captura  ${nombre}.png`);
  }
}

async function comparar() {
  const { outputFiles } = await build({
    stdin: {
      contents:
        'export { renderizarPoster } from "@/lib/poster-engine";' +
        'export { FAMILIA_INTER } from "@/lib/poster-engine/fuentes";',
      resolveDir: RAIZ,
      loader: "ts",
    },
    bundle: true,
    format: "iife",
    globalName: "V2",
    write: false,
    platform: "browser",
    tsconfig: path.join(RAIZ, "tsconfig.json"),
    logLevel: "error",
  });
  const inter = (await readFile(path.join(RAIZ, "public", "fonts", "inter.woff2"))).toString("base64");

  const pagina = await navegador.newPage({ viewport: { width: 400, height: 400 } });
  await pagina.setContent("<canvas id=c width=1080 height=1920></canvas>");
  await pagina.addScriptTag({ content: outputFiles[0].text });
  await pagina.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const fuente = new FontFace(window.V2.FAMILIA_INTER, bytes, { weight: "400 900" });
    await fuente.load();
    document.fonts.add(fuente);
  }, inter);

  const pintar = (plantilla, estilo, contenido) =>
    pagina.evaluate(
      ({ plantilla, estilo, contenido, marca }) => {
        const canvas = document.getElementById("c");
        window.V2.renderizarPoster(canvas.getContext("2d"), {
          plantilla,
          estilo,
          brand: marca,
          contenido,
          opciones: { qr: false, marcaAgua: false },
          assets: {},
          v2: true,
        });
        return canvas.toDataURL("image/png");
      },
      { plantilla, estilo, contenido, marca: MARCA },
    );

  const guardar = (archivo, dataUrl) =>
    writeFile(path.join(SALIDA, archivo), Buffer.from(dataUrl.split(",")[1], "base64"));

  console.log("\nplantilla                 distintos  objetivo < 2 %");
  let fallos = 0;
  for (const [nombre, plantilla, estilo, contenido] of CASOS) {
    const png = await pintar(plantilla, estilo, contenido);
    await guardar(`${nombre}.png`, png);

    let referencia;
    try {
      referencia = (await readFile(path.join(CAPTURAS, `${nombre}.png`))).toString("base64");
    } catch {
      console.log(`${nombre.padEnd(26)}  sin captura (usa --capturar)`);
      continue;
    }
    const { pct, combo } = await pagina.evaluate(
      async ({ referencia, png, qr, tolerancia }) => {
        const cargar = (src) =>
          new Promise((ok, ko) => {
            const img = new Image();
            img.onload = () => ok(img);
            img.onerror = ko;
            img.src = src;
          });
        const lienzo = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
        const [a, b] = await Promise.all([cargar(`data:image/png;base64,${referencia}`), cargar(png)]);
        const W = 1080, H = 1920;
        const ca = lienzo(W, H), cb = lienzo(W, H), cd = lienzo(W, H);
        ca.getContext("2d").drawImage(a, 0, 0, W, H);
        cb.getContext("2d").drawImage(b, 0, 0, W, H);
        const da = ca.getContext("2d").getImageData(0, 0, W, H).data;
        const db = cb.getContext("2d").getImageData(0, 0, W, H).data;
        const dctx = cd.getContext("2d");
        const dif = dctx.createImageData(W, H);
        let distintos = 0, total = 0;
        for (let y = 0; y < H; y += 1) {
          for (let x = 0; x < W; x += 1) {
            const i = (y * W + x) * 4;
            const enQr = x >= qr.x && x < qr.x + qr.lado && y >= qr.y && y < qr.y + qr.lado;
            const gris = (da[i] + da[i + 1] + da[i + 2]) / 3;
            dif.data[i + 3] = 255;
            if (enQr) {
              dif.data[i] = dif.data[i + 1] = dif.data[i + 2] = 200;
              continue;
            }
            total += 1;
            const d = Math.max(
              Math.abs(da[i] - db[i]),
              Math.abs(da[i + 1] - db[i + 1]),
              Math.abs(da[i + 2] - db[i + 2]),
            );
            if (d > tolerancia) {
              distintos += 1;
              dif.data[i] = 230; dif.data[i + 1] = 30; dif.data[i + 2] = 30;
            } else {
              dif.data[i] = dif.data[i + 1] = dif.data[i + 2] = 180 + gris * 0.29;
            }
          }
        }
        dctx.putImageData(dif, 0, 0);
        const combo = lienzo(1620, 1000);
        const c = combo.getContext("2d");
        c.fillStyle = "#fff";
        c.fillRect(0, 0, 1620, 1000);
        c.drawImage(ca, 0, 40, 540, 960);
        c.drawImage(cb, 540, 40, 540, 960);
        c.drawImage(cd, 1080, 40, 540, 960);
        c.fillStyle = "#111";
        c.font = "600 24px sans-serif";
        c.fillText("Referencia", 12, 28);
        c.fillText("v2", 552, 28);
        c.fillText(`Distintos: ${((distintos / total) * 100).toFixed(2)} %`, 1092, 28);
        return { pct: (distintos / total) * 100, combo: combo.toDataURL("image/png") };
      },
      { referencia, png, qr: QR, tolerancia: TOLERANCIA },
    );
    await guardar(`${nombre.split("-")[0]}-comparacion.png`, combo);
    const ok = pct < OBJETIVO;
    if (!ok) fallos += 1;
    console.log(`${nombre.padEnd(26)}  ${pct.toFixed(2).padStart(6)} %  ${ok ? "OK" : "REVISAR"}`);
  }

  /* Hojas de contacto: 9 estilos por plantilla y los casos límite. */
  const hoja = async (archivo, pngs, etiquetas) => {
    const dataUrl = await pagina.evaluate(
      async ({ pngs, etiquetas }) => {
        const cols = 3;
        const filas = Math.ceil(pngs.length / cols);
        const w = 270, h = 480, pie = 30;
        const c = Object.assign(document.createElement("canvas"), { width: cols * w, height: filas * (h + pie) });
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, c.width, c.height);
        for (let i = 0; i < pngs.length; i += 1) {
          const img = await new Promise((ok) => {
            const im = new Image();
            im.onload = () => ok(im);
            im.src = pngs[i];
          });
          const x = (i % cols) * w;
          const y = Math.floor(i / cols) * (h + pie);
          ctx.drawImage(img, x, y + pie, w, h);
          ctx.fillStyle = "#111";
          ctx.font = "600 16px sans-serif";
          ctx.fillText(etiquetas[i], x + 8, y + 20);
        }
        return c.toDataURL("image/png");
      },
      { pngs, etiquetas },
    );
    await guardar(archivo, dataUrl);
  };

  for (const [, plantilla, , contenido] of CASOS) {
    const pngs = [];
    for (const estilo of ESTILOS) pngs.push(await pintar(plantilla, estilo, contenido));
    await hoja(`estilos-${plantilla}.png`, pngs, ESTILOS);
  }
  const pngs = [];
  for (const [, plantilla, estilo, contenido] of LIMITES) pngs.push(await pintar(plantilla, estilo, contenido));
  await hoja("limites.png", pngs, LIMITES.map(([n]) => n));

  console.log(`\nSalida en ${path.relative(RAIZ, SALIDA)}`);
  if (fallos) process.exitCode = 1;
}
