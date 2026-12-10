import { conAlfa, contraste } from "../estilos";
import { partirFrase } from "../texto";
import { apoyoDe } from "../plantillas/comun";
import type { EstiloPoster } from "../tipos";
import {
  ANCHO,
  ajustar,
  caja,
  esTranslucido,
  etiquetaSobreBlanco,
  masContraste,
  primeroVisible,
  recortar,
  rellenar,
  rutaCirculo,
  rutaRrect,
  sinSombra,
  sombra,
  texto,
  textoCircular,
  tintaSobreBlanco,
  trazar,
  viewBox,
  type Letra,
} from "./dibujo";
import { iconoDeCategoria, trazarIcono } from "./iconos";
import { MARGEN, apilar, zonaCentral, type MarcoV2 } from "./marco";
import type { ContextoV2, PlantillaV2 } from "./tipos";

/**
 * «Hoy hay» (`3-hoy-hay.html`): «HOY / HAY» enorme, el sello giratorio con el
 * sol y la tarjeta con los productos del catálogo.
 *
 * El adorno fijo (círculo, puntos, sello) es neutro. Lo único temático son los
 * iconos de los productos, y salen de su categoría en el catálogo.
 */

const MAX_PRODUCTOS = 4;
const CONTENIDO = ANCHO - MARGEN * 2;
const TEXTO_SELLO = "DISPONIBLE HOY · DISPONIBLE HOY ·";
const PUNTOS: readonly [number, number][] = [
  [6, 6], [30, 6], [54, 6], [78, 6], [18, 26], [42, 26], [66, 26], [90, 26],
  [6, 46], [30, 46], [54, 46], [18, 66], [42, 66],
];

function colores(estilo: EstiloPoster, defecto: boolean) {
  if (defecto) {
    return {
      circulo: "#FFEDD5",
      sello: "#7C2D12",
      selloTexto: "#FED7AA",
      sol: "#FDBA74",
      icono: "#C2410C",
      tinta: "#7C2D12",
      separador: "#FED7AA",
      sombra: "rgba(124,45,18,.14)",
      qrBorde: "#FED7AA",
    };
  }
  const sello = estilo.texto;
  /* El texto del sello va en el color de las etiquetas si se lee sobre el
     sello; con etiquetas translúcidas (estilos oscuros), en el fondo. */
  const selloTexto =
    !esTranslucido(estilo.etiquetaFondo) && contraste(estilo.etiquetaFondo, sello) >= 3
      ? estilo.etiquetaFondo
      : estilo.fondo;
  return {
    circulo: esTranslucido(estilo.etiquetaFondo)
      ? conAlfa(estilo.resalte, 0.15)
      : conAlfa(estilo.etiquetaFondo, 0.5),
    sello,
    selloTexto,
    sol: primeroVisible(sello, [estilo.acento2, estilo.resalte], selloTexto),
    icono: primeroVisible(
      "#FFFFFF",
      [estilo.resalte],
      masContraste("#FFFFFF", estilo.texto, estilo.textoResalte),
    ),
    tinta: tintaSobreBlanco(estilo),
    separador: etiquetaSobreBlanco(estilo),
    sombra: "rgba(0,0,0,.12)",
    qrBorde: esTranslucido(estilo.etiquetaFondo) ? undefined : estilo.etiquetaFondo,
  };
}

function dibujar({ ctx, contenido, estilo, defecto }: ContextoV2): MarcoV2 {
  const c = colores(estilo, defecto);

  rellenar(ctx, rutaCirculo(330, 180, 140), c.circulo);
  ctx.save();
  ctx.globalAlpha = 0.6;
  viewBox(ctx, 14, 640 - 96 - 72, 1);
  for (const [x, y] of PUNTOS) rellenar(ctx, rutaCirculo(x, y, 3), estilo.acento2);
  ctx.restore();

  /* ── Título ── */
  const { principal, secundaria } = partirFrase(contenido.frase);
  const lineas = [(principal || "Hoy").toUpperCase(), secundaria.toUpperCase()].filter(Boolean);
  const base: Letra = { tam: 96, peso: 900, ls: -4 };
  const tam = Math.min(...lineas.map((l) => ajustar(ctx, l, base, CONTENIDO, 40).tam));
  const titulo: Letra = { ...base, tam, ls: (-4 * tam) / 96 };
  const pasoLinea = tam * 0.92;

  /* ── Productos ── */
  const productos = (contenido.productos ?? []).slice(0, MAX_PRODUCTOS);
  const categorias = contenido.categoriasProductos ?? [];
  const filas = Math.max(1, productos.length);
  const tarjetaAlto = 12 + filas * 50 + (filas - 1) * 1.5;
  const linea = apoyoDe(contenido, 0, "Hasta que se acabe");
  const letraLinea = ajustar(ctx, linea, { tam: 15, peso: 700 }, CONTENIDO - 26);

  const [yTitulo = 0, yTarjeta = 0, yLinea = 0] = apilar(
    [
      { alto: lineas.length * pasoLinea },
      { alto: tarjetaAlto },
      ...(linea ? [{ alto: caja(letraLinea.tam).alto }] : []),
    ],
    { gap: 14, zona: zonaCentral(), modo: "centro" },
  );

  lineas.forEach((l, i) => {
    texto(
      ctx,
      l,
      MARGEN,
      yTitulo + i * pasoLinea + caja(tam, 0.92).base,
      titulo,
      i === 0 ? estilo.resalte : estilo.texto,
    );
  });

  /* Sello en reposo: sin giro y con el texto empezando a la izquierda. */
  ctx.save();
  viewBox(ctx, MARGEN + CONTENIDO + 4 - 98, yTitulo - 6, 0.98);
  rellenar(ctx, rutaCirculo(50, 50, 48), c.sello);
  textoCircular(ctx, TEXTO_SELLO, 50, 50, 38, { tam: 9, peso: 800, ls: 1.2 }, c.selloTexto);
  rellenar(ctx, rutaCirculo(50, 50, 11), c.sol);
  trazar(ctx, "M50 30v6M50 64v6M30 50h6M64 50h6M36 36l4 4M60 60l4 4M64 36l-4 4M40 60l-4 4", {
    color: c.selloTexto,
    ancho: 3,
    cap: "round",
  });
  ctx.restore();

  /* ── Tarjeta ── */
  ctx.save();
  sombra(ctx, c.sombra, 30, 14);
  rellenar(ctx, rutaRrect(MARGEN, yTarjeta, CONTENIDO, tarjetaAlto, 22), "#FFFFFF");
  sinSombra(ctx);
  ctx.restore();

  const nombre = { tam: 19, peso: 800 } as const;
  if (productos.length === 0) {
    const aviso = { tam: 15, peso: 600 } as const;
    texto(
      ctx,
      recortar(ctx, "Marca lo que hoy tienes en tu catálogo", aviso, CONTENIDO - 32),
      MARGEN + 16,
      yTarjeta + 6 + 25 - caja(15).alto / 2 + caja(15).base,
      aviso,
      conAlfa(c.tinta, 0.7),
    );
  }
  productos.forEach((producto, i) => {
    const top = yTarjeta + 6 + i * 51.5;
    trazarIcono(ctx, iconoDeCategoria(categorias[i]), MARGEN + 16, top + 10, 30, c.icono);
    const x = MARGEN + 16 + 30 + 12;
    texto(
      ctx,
      recortar(ctx, producto, nombre, MARGEN + CONTENIDO - 16 - x),
      x,
      top + 25 - caja(19).alto / 2 + caja(19).base,
      nombre,
      c.tinta,
    );
    if (i < productos.length - 1) {
      trazar(ctx, `M${MARGEN + 16} ${top + 50.75}H${MARGEN + CONTENIDO - 16}`, {
        color: c.separador,
        ancho: 1.5,
        guion: [4.5, 4.5],
      });
    }
  });

  /* ── Línea final ── */
  if (linea) {
    const alto = caja(letraLinea.tam).alto;
    ctx.save();
    viewBox(ctx, MARGEN, yLinea + (alto - 18) / 2, 18 / 24);
    const reloj = { color: estilo.texto, ancho: 2.2, cap: "round" } as const;
    trazar(ctx, rutaCirculo(12, 12, 9), reloj);
    trazar(ctx, "M12 7v5l3 2", reloj);
    ctx.restore();
    texto(ctx, linea, MARGEN + 26, yLinea + caja(letraLinea.tam).base, letraLinea, estilo.texto);
  }

  return { qrBorde: c.qrBorde };
}

export const hoyHayV2: PlantillaV2 = { estilo: "papel", dibujar };
