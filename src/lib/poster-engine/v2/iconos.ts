/**
 * Los iconos de producto de «Hoy hay», según la categoría del catálogo.
 *
 * Es la única parte temática de la plantilla y sale de los datos: el adorno
 * fijo es neutro y lo propio de cada sector solo aparece si el negocio tiene
 * productos de esa categoría. Todos se trazan a 2 px en un cuadro de 32.
 *
 * La categoría es texto libre del dueño («Panes y dulces», «Bebidas frías»),
 * así que se busca por palabras, sin tildes ni mayúsculas. La primera regla
 * que encaja gana; sin categoría o sin regla, el visto en un círculo.
 */

export type IconoProducto =
  | "pan"
  | "frituras"
  | "plato"
  | "vaso"
  | "taza"
  | "percha"
  | "zapato"
  | "frasco"
  | "llave"
  | "enchufe"
  | "generico";

/** Los trazos de cada icono, en un `viewBox` de 32. */
const TRAZOS_ICONO: Record<IconoProducto, readonly string[]> = {
  pan: ["M5 20c0-7 5-11 11-11s11 4 11 11v3H5z", "M11 14l2 4M16 12v5M21 14l-2 4"],
  /* Las croquetas de la referencia son dos `rect` girados: van en `capsula`. */
  frituras: [],
  plato: ["M16 7a11 11 0 1 0 0 22a11 11 0 1 0 0-22z", "M16 12a6 6 0 1 0 0 12a6 6 0 1 0 0-12z", "M3 4v7M5.5 4v7M3 11a1.25 1.25 0 0 0 2.5 0M4.25 11v17"],
  vaso: ["M8 9h16l-2 19H10z", "M9 15h14", "M18 9l3-6"],
  taza: ["M6 13h16v6a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7z", "M22 15h2a3 3 0 0 1 0 6h-2", "M11 4v5M16 4v5"],
  percha: ["M13 8a3 3 0 1 1 3 3v3", "M16 14L4 23h24z"],
  zapato: ["M4 23V11h6l3 5 9 2a6 6 0 0 1 6 5v1H4z", "M4 27h24"],
  frasco: ["M13 4h6v4h-6z", "M11 8h10l2 4v14a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V12z", "M12 18h8"],
  llave: ["M21 4a7 7 0 0 0-6.6 9.3L5 22.7A2.1 2.1 0 0 0 8 25.7l9.4-9.4A7 7 0 0 0 28 11l-4 4-4-1-1-4 4-4A7 7 0 0 0 21 4z"],
  enchufe: ["M12 4v6M20 4v6", "M8 10h16v5a8 8 0 0 1-16 0z", "M16 23v5"],
  generico: ["M16 5a11 11 0 1 0 0 22a11 11 0 1 0 0-22z", "M11 16l3.5 3.5L21 13"],
};

/* Orden: lo más concreto primero («café» antes que «comida», «frituras»
   antes que «comida»). */
const REGLAS: readonly [RegExp, IconoProducto][] = [
  [/\b(cafe|cafes|infusion|infusiones|te|tes)\b/, "taza"],
  [/(panader|pan\b|panes|dulce|postre|reposter|pastel|dulcer|galleta|bizcoch|helado)/, "pan"],
  [/(croquet|frit|entrante|picar|tapa|bocadit|snack)/, "frituras"],
  [/(bebida|jugo|batido|refresco|cerveza|coctel|trago|licor|vino|ron\b|agua)/, "vaso"],
  [/(comida|plato|almuerzo|cena|desayuno|principal|carne|pollo|cerdo|pescado|marisco|pizza|pasta|arroz|hamburgues|sandwich|bocadillo|cocina|ensalada|sopa)/, "plato"],
  [/(ropa|vestir|moda|camis|pantalon|vestido|blusa|abrigo|interior)/, "percha"],
  [/(calzado|zapat|tenis|sandalia|chancleta|bota)/, "zapato"],
  [/(aseo|higiene|limpieza|cosmetic|perfum|belleza|jabon|champu|detergente)/, "frasco"],
  [/(ferreter|herramienta|construccion|plomeria|pintura|tornill)/, "llave"],
  [/(electr|celular|movil|telefono|tecnolog|computad|cargador|cable|accesorio)/, "enchufe"],
];

/** El icono de una categoría del catálogo. */
export function iconoDeCategoria(categoria: string | null | undefined): IconoProducto {
  if (!categoria) return "generico";
  const limpia = categoria
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  for (const [regla, icono] of REGLAS) {
    if (regla.test(limpia)) return icono;
  }
  return "generico";
}

/**
 * Traza el icono en `(x, y)` a `lado` px. El contexto ya tiene el color y el
 * grosor; las croquetas se giran aparte porque en la referencia son `rect`.
 */
export function trazarIcono(
  ctx: CanvasRenderingContext2D,
  icono: IconoProducto,
  x: number,
  y: number,
  lado: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(lado / 32, lado / 32);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (icono === "frituras") {
    capsula(ctx, 4, 11, -20, 12, 15);
    capsula(ctx, 12, 15, -20, 20, 19);
  } else {
    for (const d of TRAZOS_ICONO[icono]) ctx.stroke(new Path2D(d));
  }
  ctx.restore();
}

/** `<rect width="16" height="9" rx="4.5" transform="rotate(g cx cy)">`. */
function capsula(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  grados: number,
  cx: number,
  cy: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((grados * Math.PI) / 180);
  ctx.translate(-cx, -cy);
  const p = new Path2D();
  p.moveTo(x + 4.5, y);
  p.lineTo(x + 11.5, y);
  p.arc(x + 11.5, y + 4.5, 4.5, -Math.PI / 2, Math.PI / 2);
  p.lineTo(x + 4.5, y + 9);
  p.arc(x + 4.5, y + 4.5, 4.5, Math.PI / 2, (Math.PI * 3) / 2);
  p.closePath();
  ctx.stroke(p);
  ctx.restore();
}
