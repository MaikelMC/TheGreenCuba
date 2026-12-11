import { inicialesDe } from "../lienzo";
import type { PosterAssets, PosterBrand } from "../tipos";
import { familiaTitulo, type TipografiaPoster } from "../fuentes";
import { mezclar, type FranjaEstado, type MarcaEstado } from "@/lib/estados/marca";
import type { FilaMenu, PaginaMenu } from "@/lib/estados/menu";
import {
  ajustar,
  caja,
  medir,
  recortar,
  rellenar,
  rutaRrect,
  sinSombra,
  sombra,
  texto,
  type Letra,
} from "./dibujo";
import { dibujarFranja } from "./franjas";

/**
 * La página del menú de hoy, tal como la maqueta la referencia 1/2.
 *
 * Igual que el resto de la v2, dibuja en px CSS con `ctx.scale(3, 3)`; las
 * medidas de este archivo se leen al lado del HTML de referencia. El texto de
 * la tarjeta es todo Inter; los títulos y los precios, Fraunces.
 */

const ANCHO = 360;
const ALTO = 640;
const MARGEN = 18;
/* La caja total del logo: 86 de imagen + 4 de borde por cada lado. */
const LOGO = 94;
const LOGO_IMAGEN = 86;
const TARJETA_X = 14;
const TARJETA_ANCHO = 332;
const TARJETA_TOP = 124;
const PAD_X = 16;
const PAD_Y = 12;
const FILA = 23;
const SECCION = 29;

export interface MenuPaginaInput {
  pagina: PaginaMenu;
  totalPaginas: number;
  marca: MarcaEstado;
  brand: PosterBrand;
  assets: PosterAssets;
  /** «Jueves 10 dic». */
  fecha: string;
  /** «Menú de hoy». */
  titulo: string;
  /** «solo lo que hay». */
  subtitulo: string;
  telefono: string;
  horario: string;
}

function familia(marca: MarcaEstado): string {
  return familiaTitulo(marca.tipografia as TipografiaPoster);
}

/**
 * Pinta una página completa en un canvas de 1080 × 1920. Se llama por cada
 * página, con el mismo input salvo `pagina`.
 */
export function renderizarMenuPagina(
  ctx: CanvasRenderingContext2D,
  input: MenuPaginaInput,
): void {
  const { marca, assets, brand, pagina } = input;
  const familiaT = familia(marca);

  ctx.save();
  ctx.setTransform(3, 0, 0, 3, 0, 0);
  ctx.clearRect(0, 0, ANCHO, ALTO);
  ctx.fillStyle = marca.fondo;
  ctx.fillRect(0, 0, ANCHO, ALTO);

  /* Franja de 56 px. */
  dibujarFranja(ctx, marca.franja as FranjaEstado, ANCHO, 56, {
    fondo: marca.secundario,
    trazo: marca.precio,
    /* La greca de la referencia alterna rojo y verde; el verde es un detalle
       del patrón, no el acento del negocio (que va en el título). */
    detalle: marca.franja === "geometrico" ? "#2F7D3A" : marca.acento,
  });

  cabecera(ctx, input, familiaT);
  tarjeta(ctx, input, familiaT);
  pie(ctx, input, familiaT);

  ctx.restore();
}

function cabecera(
  ctx: CanvasRenderingContext2D,
  input: MenuPaginaInput,
  familiaT: string,
): void {
  const { marca, brand, assets } = input;
  const x = MARGEN;
  const y = 22;

  /* Logo: 86 px totales, borde de 4 px del color del fondo. */
  const marco = rutaRrect(x, y, LOGO, LOGO, 18);
  ctx.save();
  sombra(ctx, "rgba(0,0,0,.35)", 22, 10);
  rellenar(ctx, marco, marca.fondo);
  sinSombra(ctx);
  ctx.clip(rutaRrect(x + 4, y + 4, LOGO_IMAGEN, LOGO_IMAGEN, 14));
  if (assets.logo) {
    cover(ctx, assets.logo, x + 4, y + 4, LOGO_IMAGEN, LOGO_IMAGEN);
  } else {
    ctx.fillStyle = marca.acento;
    ctx.fillRect(x + 4, y + 4, LOGO_IMAGEN, LOGO_IMAGEN);
    ctx.font = `900 24px "${familiaT}"`;
    ctx.fillStyle = marca.texto;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(inicialesDe(brand.nombre), x + LOGO / 2, y + LOGO / 2);
  }
  ctx.restore();

  /* Título y fecha, alineados con el borde inferior del logo. */
  const textoX = x + LOGO + 12;
  const abajo = y + LOGO - 4;
  const letraFecha = caja(11);
  const fechaBase = abajo - (letraFecha.alto - letraFecha.base);
  /* Fraunces de Google se pinta con `opsz` 9 en canvas, más estrecha que la
     referencia (que usa `opsz` automático a 31 px). A 35 px coincide el ancho
     y el alto del titular sin tocar la fecha. */
  const letraTit = caja(35, 1);
  const tituloBase = fechaBase - letraFecha.alto - 2 - (letraTit.alto - letraTit.base);

  ctx.font = `900 35px "${familiaT}"`;
  ctx.fillStyle = marca.acento;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(input.titulo, textoX, tituloBase);

  texto(
    ctx,
    `${input.fecha} · ${input.subtitulo}`,
    textoX,
    fechaBase,
    { tam: 11, peso: 700 },
    marca.superficie,
  );
}

function tarjeta(
  ctx: CanvasRenderingContext2D,
  input: MenuPaginaInput,
  familiaT: string,
): void {
  const { marca, pagina } = input;
  const interior = TARJETA_ANCHO - PAD_X * 2;
  const derecha = TARJETA_X + TARJETA_ANCHO - PAD_X;

  /* Primera pasada: alto de cada fila, para poder pintar la tarjeta entera
     antes que su contenido (la sombra no debe caer sobre los textos). */
  let alto = PAD_Y;
  for (const fila of pagina.filas) {
    if (fila.tipo === "categoria") alto += SECCION;
    else alto += FILA;
    if (fila.tipo === "categoria" && fila !== pagina.filas[0]) {
      /* El separador va antes de la cabecera, salvo en la primera. */
    }
  }
  /* Separadores entre categorías: 1,5 px + 16 px de márgenes. */
  const categorias = pagina.filas.filter((f) => f.tipo === "categoria").length;
  alto += Math.max(0, categorias - 1) * 17.5;
  if (pagina.agotados) alto += 8 + altoAviso(ctx, pagina.agotados, interior) + 0;
  alto += PAD_Y;

  const marco = rutaRrect(TARJETA_X, TARJETA_TOP, TARJETA_ANCHO, alto, 22);
  ctx.save();
  sombra(ctx, "rgba(0,0,0,.35)", 40, 18);
  rellenar(ctx, marco, marca.superficie);
  sinSombra(ctx);
  ctx.restore();

  let y = TARJETA_TOP + PAD_Y;
  let primeraCategoria = true;
  for (const fila of pagina.filas) {
    if (fila.tipo === "categoria") {
      if (!primeraCategoria) {
        y += 8;
        rellenar(
          ctx,
          `M${TARJETA_X + PAD_X} ${y}h${interior}v1.5H${TARJETA_X + PAD_X}z`,
          mezclar(marca.superficie, marca.precio, 0.18),
        );
        y += 1.5 + 8;
      }
      primeraCategoria = false;
      cabeceraCategoria(ctx, fila, marca, familiaT, y, interior);
      y += SECCION;
      continue;
    }

    filaProducto(ctx, fila, marca, familiaT, y, interior, derecha);
    y += FILA;
  }

  if (pagina.agotados) {
    y += 8;
    aviso(ctx, pagina.agotados, marca, y, interior);
  }
}

function cabeceraCategoria(
  ctx: CanvasRenderingContext2D,
  fila: Extract<FilaMenu, { tipo: "categoria" }>,
  marca: MarcaEstado,
  familiaT: string,
  y: number,
  interior: number,
) {
  const nombre = `${fila.nombre.toUpperCase()}${fila.continua ? " (sigue)" : ""}`;
  const letra = { tam: 19, peso: 900 as const, ls: 0.3 };
  ctx.font = `900 19px "${familiaT}"`;
  const anchoNombre = medir(ctx, nombre, letra);
  texto(ctx, nombre, TARJETA_X + PAD_X, y + 2 + caja(19).base, letra, marca.texto);
  if (fila.descripcion) {
    const x = TARJETA_X + PAD_X + anchoNombre + 8;
    const disponible = TARJETA_X + PAD_X + interior - x;
    if (disponible > 20) {
      const letraDesc = ajustar(
        ctx,
        fila.descripcion,
        { tam: 10, peso: 800, ls: 0.6 },
        disponible,
        7,
      );
      texto(
        ctx,
        fila.descripcion,
        x,
        y + 2 + caja(19).base,
        letraDesc,
        marca.precio,
      );
    }
  }
}

function filaProducto(
  ctx: CanvasRenderingContext2D,
  fila: Extract<FilaMenu, { tipo: "producto" }>,
  marca: MarcaEstado,
  familiaT: string,
  y: number,
  interior: number,
  derecha: number,
) {
  const { producto, precio } = fila;
  const base = y + (FILA - caja(13.5).alto) / 2 + caja(13.5).base;

  const letraUsd = { tam: 9.5, peso: 700 as const };
  const anchoUsd = precio.secundario ? 50 : 0;
  const xPrecioFin = derecha - anchoUsd;
  ctx.save();
  ctx.font = `900 16px "${familiaT}"`;
  const anchoPrecio = ctx.measureText(precio.principal).width;
  ctx.restore();
  const xPrecio = xPrecioFin - anchoPrecio;
  const finNombre = xPrecio - 6;

  /* La etiqueta va pegada al nombre, como en la referencia. */
  let x = TARJETA_X + PAD_X;
  const nombre = recortar(
    ctx,
    producto.nombre,
    { tam: 13.5, peso: 700 },
    Math.max(40, finNombre - x - (producto.variante ? 60 : 0)),
  );
  texto(
    ctx,
    nombre,
    x,
    base,
    ajustar(ctx, nombre, { tam: 13.5, peso: 700 }, finNombre - x, 12),
    marca.texto,
  );
  x += medir(ctx, nombre, { tam: 13.5, peso: 700 }) + 6;

  if (producto.variante) {
    const letraTag = { tam: 9, peso: 800 as const, ls: 0.4 };
    const anchoTag = medir(ctx, producto.variante, letraTag) + 12;
    const altoTag = caja(9).alto + 4;
    const fondo = producto.especialidad
      ? marca.precio
      : producto.varianteAcento
        ? marca.acento
        : "#FFFFFF";
    const color = producto.especialidad ? "#FFFFFF" : marca.texto;
    rellenar(
      ctx,
      rutaRrect(x, y + (FILA - altoTag) / 2, anchoTag, altoTag, 999),
      fondo,
    );
    texto(
      ctx,
      producto.variante,
      x + 6,
      y + (FILA - altoTag) / 2 + 2 + caja(9).base,
      letraTag,
      color,
    );
    x += anchoTag + 4;
  }

  if (producto.especialidad && !producto.variante) {
    const letraTag = { tam: 9, peso: 800 as const, ls: 0.4 };
    const anchoTag = medir(ctx, "DE LA CASA", letraTag) + 12;
    const altoTag = caja(9).alto + 4;
    rellenar(
      ctx,
      rutaRrect(x, y + (FILA - altoTag) / 2, anchoTag, altoTag, 999),
      marca.precio,
    );
    texto(
      ctx,
      "DE LA CASA",
      x + 6,
      y + (FILA - altoTag) / 2 + 2 + caja(9).base,
      letraTag,
      "#FFFFFF",
    );
    x += anchoTag + 4;
  }

  /* Línea de puntos entre el nombre y el precio. */
  if (x < xPrecio - 8) {
    ctx.save();
    ctx.strokeStyle = mezclar(marca.superficie, marca.precio, 0.28);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([1.5, 3]);
    ctx.beginPath();
    ctx.moveTo(x, base - 4);
    ctx.lineTo(xPrecio - 6, base - 4);
    ctx.stroke();
    ctx.restore();
  }

  ctx.font = `900 16px "${familiaT}"`;
  ctx.fillStyle = marca.precio;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(precio.principal, xPrecio, base);

  if (precio.secundario) {
    const letra = ajustar(
      ctx,
      precio.secundario,
      letraUsd,
      anchoUsd - 2,
      7,
    );
    texto(
      ctx,
      precio.secundario,
      derecha,
      base,
      letra,
      mezclar(marca.texto, marca.superficie, 0.35),
      "right",
    );
  }
}

function altoAviso(
  ctx: CanvasRenderingContext2D,
  aviso: string,
  interior: number,
): number {
  const letra = { tam: 10.5, peso: 700 as const };
  const lineas = partirLineas(ctx, aviso, letra, interior - 20);
  return 14 + lineas.length * 14.2;
}

function aviso(
  ctx: CanvasRenderingContext2D,
  avisoTexto: string,
  marca: MarcaEstado,
  y: number,
  interior: number,
) {
  const alto = altoAviso(ctx, avisoTexto, interior);
  rellenar(
    ctx,
    rutaRrect(TARJETA_X + PAD_X, y, interior, alto, 12),
    mezclar(marca.superficie, marca.precio, 0.12),
  );
  const letra = { tam: 10.5, peso: 700 as const };
  const lineas = partirLineas(ctx, avisoTexto, letra, interior - 20);
  lineas.forEach((linea, i) => {
    texto(
      ctx,
      linea,
      TARJETA_X + PAD_X + 10,
      y + 7 + caja(10.5, 1.35).base + i * 14.2,
      letra,
      mezclar(marca.texto, marca.precio, 0.25),
    );
  });
}

function partirLineas(
  ctx: CanvasRenderingContext2D,
  cadena: string,
  letra: Letra,
  max: number,
): string[] {
  if (medir(ctx, cadena, letra) <= max) return [cadena];
  const palabras = cadena.split(/\s+/);
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of palabras) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (medir(ctx, prueba, letra) <= max) {
      actual = prueba;
    } else {
      if (actual) lineas.push(actual);
      actual = palabra;
    }
  }
  if (actual) lineas.push(actual);
  return lineas.slice(0, 3);
}

function pie(
  ctx: CanvasRenderingContext2D,
  input: MenuPaginaInput,
  familiaT: string,
): void {
  const { marca, assets } = input;
  const x = MARGEN;
  const y = ALTO - MARGEN - 56;

  const letraContacto = { tam: 10.5, peso: 700 as const };
  const letraTelefono = { tam: 22, peso: 900 as const, ls: 0.5 };
  const letraPie = { tam: 10, peso: 700 as const };
  const altoBloque =
    caja(10.5).alto + 1 + caja(22).alto + 1 + caja(10).alto;
  let cursor = y + (56 - altoBloque) / 2;

  texto(
    ctx,
    `${input.horario ? `Pide por WhatsApp · ${input.horario}` : "Pide por WhatsApp"}`,
    x,
    cursor + caja(10.5).base,
    letraContacto,
    mezclar(marca.secundario, "#FFFFFF", 0.42),
  );
  cursor += caja(10.5).alto + 1;

  ctx.font = `900 22px "${familiaT}"`;
  ctx.fillStyle = marca.acento;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(input.telefono, x, cursor + caja(22).base);
  cursor += caja(22).alto + 1;

  const prefijo = "Búscanos en ";
  const anchoPrefijo = medir(ctx, prefijo, letraPie);
  texto(ctx, prefijo, x, cursor + caja(10).base, letraPie, marca.superficie);
  const anchoMarca = texto(
    ctx,
    "La Verde",
    x + anchoPrefijo,
    cursor + caja(10).base,
    { tam: 10, peso: 900 as const },
    marca.superficie,
  );
  texto(
    ctx,
    ` · ${input.pagina.numero}/${input.totalPaginas}`,
    x + anchoPrefijo + anchoMarca,
    cursor + caja(10).base,
    letraPie,
    marca.superficie,
  );

  /* QR real, con el mismo respiro blanco de producción. */
  const qrX = ANCHO - MARGEN - 56;
  if (assets.qr) {
    ctx.save();
    sombra(ctx, "rgba(0,0,0,.25)", 10, 6);
    rellenar(ctx, rutaRrect(qrX, y, 56, 56, 10), "#FFFFFF");
    sinSombra(ctx);
    ctx.restore();
    ctx.drawImage(assets.qr, qrX + 7, y + 7, 42, 42);
  }
}

/** `object-fit: cover` para el logo cuadrado. */
function cover(
  ctx: CanvasRenderingContext2D,
  imagen: CanvasImageSource,
  x: number,
  y: number,
  ancho: number,
  alto: number,
): void {
  const fuente = imagen as {
    naturalWidth?: number;
    naturalHeight?: number;
    width?: number;
    height?: number;
  };
  const anchoFuente = fuente.naturalWidth || fuente.width || 0;
  const altoFuente = fuente.naturalHeight || fuente.height || 0;
  if (!anchoFuente || !altoFuente) {
    ctx.drawImage(imagen, x, y, ancho, alto);
    return;
  }
  const escala = Math.max(ancho / anchoFuente, alto / altoFuente);
  const sw = ancho / escala;
  const sh = alto / escala;
  ctx.drawImage(
    imagen,
    (anchoFuente - sw) / 2,
    (altoFuente - sh) / 2,
    sw,
    sh,
    x,
    y,
    ancho,
    alto,
  );
}
