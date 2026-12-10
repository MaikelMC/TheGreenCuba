import assert from "node:assert/strict";
import { test } from "node:test";
import { ESTILOS_ESTADO, type PlantillaEstado } from "@/lib/estados/frases";
import { renderizarPoster } from "../index";
import type { PosterContenido } from "../tipos";
import { iconoDeCategoria } from "./iconos";
import { PLANTILLAS_V2 } from "./index";

/**
 * Las plantillas v2 sin navegador: que ninguna combinación de plantilla,
 * estilo y caso límite lance ni pinte texto sin coordenadas. Lo visual se
 * compara contra las capturas de referencia (`scripts/estados-v2-compare`).
 */

class Path2DFalso {
  moveTo() {}
  lineTo() {}
  arc() {}
  arcTo() {}
  ellipse() {}
  closePath() {}
  addPath() {}
}
(globalThis as { Path2D?: unknown }).Path2D ??= Path2DFalso;

function contextoFalso() {
  const textos: { texto: string; x: number; y: number }[] = [];
  let font = "700 20px sans-serif";
  const nada = () => {};
  const ctx = {
    get font() {
      return font;
    },
    set font(v: string) {
      font = v;
    },
    letterSpacing: "0px",
    measureText: (t: string) => ({
      width: t.length * Number(/([\d.]+)px/.exec(font)?.[1] ?? 16) * 0.55,
    }),
    fillText: (texto: string, x: number, y: number) => textos.push({ texto, x, y }),
    createRadialGradient: () => ({ addColorStop: nada }),
    ...Object.fromEntries(
      [
        "save", "restore", "clip", "clearRect", "fillRect", "beginPath", "closePath",
        "moveTo", "lineTo", "arc", "fill", "stroke", "translate", "rotate", "scale",
        "setTransform", "setLineDash", "drawImage",
      ].map((m) => [m, nada]),
    ),
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, textos };
}

const CASOS: Record<string, [PlantillaEstado, PosterContenido][]> = {
  referencia: [
    ["remesas", { frase: "Remesas activas" }],
    ["turnos", { frase: "Turnos disponibles", dia: "SÁBADO", horas: ["09:00", "11:00"] }],
    ["hoy_hay", { frase: "Hoy hay", productos: ["Pan de gloria", "Croquetas", "Batido de mamey"], categoriasProductos: ["Panadería", "Frituras", "Bebidas"] }],
    ["mercancia", { frase: "Llegó mercancía", etiquetas: ["Ropa", "Calzado", "Aseo"] }],
    ["domicilio", { frase: "Domicilio gratis hoy", cuando: "solo hoy" }],
    ["cerrado", { frase: "Cerrado hoy", horaVuelta: "9:00 am" }],
  ],
  limites: [
    ["remesas", { frase: "Remesas activas", paises: [], monedas: ["USD"] }],
    ["remesas", { frase: "Remesas activas", paises: ["EE. UU.", "España", "México"], monedas: [] }],
    ["turnos", { frase: "Turnos disponibles", dia: "MIÉRCOLES 30 DE SEPTIEMBRE", horas: ["09:00"] }],
    ["turnos", { frase: "Turnos disponibles", dia: "SÁBADO", horas: ["09:00", "10:30", "12:00", "15:00"], cuposLimitados: false }],
    ["turnos", { frase: "Turnos disponibles", dias: [{ dia: "SÁBADO 10 DE OCTUBRE", horas: ["09:00", "10:30"] }, { dia: "DOMINGO 11 DE OCTUBRE", horas: ["11:00"] }] }],
    ["turnos", { frase: "Turnos disponibles", dias: ["MIÉRCOLES 30 DE SEPTIEMBRE", "JUEVES 1 DE OCTUBRE", "VIERNES 2 DE OCTUBRE"].map((dia) => ({ dia, horas: ["09:00", "10:30", "12:00", "15:00"] })) }],
    ["hoy_hay", { frase: "Hoy hay", productos: ["Pan"] }],
    ["hoy_hay", { frase: "Hoy hay", productos: ["A", "Un producto con un nombre larguísimo de verdad", "C", "D"], categoriasProductos: [null, "Rarezas"] }],
    ["hoy_hay", { frase: "Hoy hay", productos: [] }],
    ["mercancia", { frase: "Llegó mercancía", etiquetas: [] }],
    ["domicilio", { frase: "Domicilio gratis hoy", cuando: "", apoyo: [""] }],
    ["cerrado", { frase: "Cerradísimo por inventario anual del almacén", apoyo: ["", ""] }],
  ],
};

test("las 6 plantillas v2 se pintan con todos los estilos y los casos límite", () => {
  for (const [grupo, casos] of Object.entries(CASOS)) {
    for (const [plantilla, contenido] of casos) {
      for (const estilo of ESTILOS_ESTADO) {
        const { ctx, textos } = contextoFalso();
        const nombre = `${grupo} · ${plantilla} / ${estilo}`;
        assert.doesNotThrow(
          () =>
            renderizarPoster(ctx, {
              plantilla,
              estilo,
              brand: { nombre: "Mercado La Ceiba", colorMarca: "#16A34A", fichaUrl: "https://x/y" },
              contenido,
              opciones: { qr: true, marcaAgua: true },
              assets: { logo: null, qr: null },
              v2: true,
            }),
          nombre,
        );
        assert.ok(textos.length > 0, `${nombre}: no pintó texto`);
        for (const t of textos) {
          assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y), `${nombre}: «${t.texto}»`);
        }
      }
    }
  }
});

test("la frase libre no tiene v2", () => {
  assert.equal(PLANTILLAS_V2.libre, undefined);
});

test("el icono sale de la categoría, y sin categoría es el genérico", () => {
  assert.equal(iconoDeCategoria("Panes y dulces"), "pan");
  assert.equal(iconoDeCategoria("Cafés"), "taza");
  assert.equal(iconoDeCategoria("BEBIDAS FRÍAS"), "vaso");
  assert.equal(iconoDeCategoria("Platos fuertes"), "plato");
  assert.equal(iconoDeCategoria("Calzado"), "zapato");
  assert.equal(iconoDeCategoria("Electrónica"), "enchufe");
  assert.equal(iconoDeCategoria(null), "generico");
  assert.equal(iconoDeCategoria("Cosas raras"), "generico");
});
