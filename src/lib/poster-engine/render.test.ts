import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ESTILOS_ESTADO,
  FRASES_ESTADO,
  PLANTILLAS_ESTADO,
  type PlantillaEstado,
} from "@/lib/estados/frases";
import { renderizarPoster } from "./index";
import { POSTER_ALTO, POSTER_ANCHO } from "./tipos";

/**
 * Un canvas de mentira que solo apunta lo que se escribe.
 *
 * El motor se prueba sin navegador: lo que importa aquí es que ninguna de las
 * 56 combinaciones de plantilla y estilo lance, que el texto se dibuje con
 * coordenadas reales y que nada se salga del lienzo. La comprobación visual
 * —que se vea bonito— no se puede hacer con esto.
 */
function contextoFalso() {
  const llamadas: { texto: string; x: number; y: number; tam: number }[] = [];
  let font = "700 20px sans-serif";

  const ctx = {
    get font() {
      return font;
    },
    set font(valor: string) {
      font = valor;
    },
    textAlign: "left",
    textBaseline: "alphabetic",
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    lineCap: "butt",
    shadowColor: "",
    shadowBlur: 0,
    shadowOffsetY: 0,
    globalAlpha: 1,
    save() {},
    restore() {},
    clip() {},
    clearRect() {},
    fillRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    arc() {},
    fill() {},
    stroke() {},
    translate() {},
    rotate() {},
    setLineDash() {},
    drawImage() {},
    measureText(texto: string) {
      const tam = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16);
      return { width: texto.length * tam * 0.55 };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    fillText(texto: string, x: number, y: number) {
      llamadas.push({
        texto,
        x,
        y,
        tam: Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 0),
      });
    },
  };

  return { ctx, llamadas };
}

const CONTENIDO: Record<PlantillaEstado, Record<string, unknown>> = {
  remesas: { frase: "Remesas activas" },
  turnos: {
    frase: "Turnos disponibles",
    dia: "SÁBADO 10 DE OCTUBRE",
    horas: ["09:00", "10:30", "12:00", "15:00", "17:30", "19:00"],
  },
  hoy_hay: {
    frase: "Hoy hay",
    productos: [
      "Pan de molde",
      "Queso crema",
      "Leche en polvo",
      "Un producto con un nombre bastante largo para probar el ajuste",
    ],
  },
  mercancia: {
    frase: "Llegó mercancía",
    etiquetas: ["Ropa", "Calzado", "Accesorios"],
  },
  domicilio: { frase: "Domicilio gratis hoy" },
  cerrado: { frase: "Cerrado hoy", horaVuelta: "9:00 am" },
  libre: {
    frase: "Hoy tenemos todo lo que necesitas para la casa y la cocina",
  },
};

test("las 7 plantillas se pintan con los 8 estilos sin salirse del lienzo", () => {
  for (const plantilla of PLANTILLAS_ESTADO) {
    for (const estilo of ESTILOS_ESTADO) {
      const { ctx, llamadas } = contextoFalso();

      assert.doesNotThrow(() => {
        renderizarPoster(ctx as unknown as CanvasRenderingContext2D, {
          plantilla,
          estilo,
          brand: {
            nombre: "Mercado La Ceiba",
            logoUrl: null,
            colorMarca: "#16A34A",
            fichaUrl: "/santiago-de-cuba/mercado-la-ceiba",
          },
          contenido: {
            frase: "Remesas activas",
            ...(CONTENIDO[plantilla] as object),
          },
          opciones: { qr: true, marcaAgua: true },
          assets: { logo: null, qr: null },
        });
      }, `${plantilla} / ${estilo}`);

      assert.ok(llamadas.length > 0, `${plantilla} / ${estilo} no pintó texto`);
      for (const llamada of llamadas) {
        assert.ok(
          Number.isFinite(llamada.x) && Number.isFinite(llamada.y),
          `${plantilla} / ${estilo}: «${llamada.texto}» sin coordenadas`,
        );
        assert.ok(
          llamada.y >= 0 && llamada.y <= POSTER_ALTO,
          `${plantilla} / ${estilo}: «${llamada.texto}» se sale por abajo`,
        );
        assert.ok(
          llamada.x >= 0 && llamada.x <= POSTER_ANCHO,
          `${plantilla} / ${estilo}: «${llamada.texto}» se sale por la izquierda`,
        );
        assert.ok(
          llamada.tam > 0 && llamada.tam <= 320,
          `${plantilla} / ${estilo}: «${llamada.texto}» con tamaño raro`,
        );
      }
    }
  }
});

