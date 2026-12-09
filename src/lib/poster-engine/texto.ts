/**
 * El ajuste de texto del póster, sin canvas.
 *
 * Vive aparte del dibujo porque es lo único que se puede probar sin un
 * navegador: cuánto se encoge una frase, cómo se parte en líneas y dónde se
 * corta con puntos suspensivos. Las plantillas llaman a esto a través de
 * `lienzo.ts`, que es quien sabe medir con la fuente puesta.
 */

export interface Medidor {
  measureText(texto: string): { width: number };
}

/** Ancho de un texto con la fuente que ya tenga puesta el medidor. */
export function anchoDe(medidor: Medidor, texto: string): number {
  return medidor.measureText(texto).width;
}

/** Mide a un tamaño concreto, sin tocar el medidor. */
export type MedirAncho = (texto: string, tam: number) => number;

export interface AjusteTamano {
  medir: MedirAncho;
  maxAncho: number;
  tamMax: number;
  tamMin: number;
  /** Cuánto baja en cada intento. */
  paso?: number;
}

/**
 * El tamaño más grande —desde `tamMax`— con el que el texto cabe en el ancho.
 *
 * Baja de dos en dos píxeles y se detiene en `tamMin` sin lanzar: si ni así
 * cabe, devuelve `tamMin` y quien dibuja parte el texto en líneas. Nunca
 * devuelve un tamaño que se salga por sí solo de la caja cuando hay margen.
 */
export function ajustarTamano(texto: string, opciones: AjusteTamano): number {
  const { medir, maxAncho, tamMax, tamMin, paso = 2 } = opciones;
  for (let tam = tamMax; tam > tamMin; tam -= paso) {
    if (medir(texto, tam) <= maxAncho) return tam;
  }
  return tamMin;
}

/**
 * Parte un texto en líneas por palabras, sin pasar del ancho.
 *
 * No recorta: si una sola palabra es más ancha que la caja, la deja entera y
 * será `ajustarTamano` quien la encoja. El espacio sobrante de la última línea
 * no importa.
 */
export function partirEnLineas(
  medidor: Medidor,
  texto: string,
  maxAncho: number,
): string[] {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [""];

  const lineas: string[] = [];
  let actual = "";

  for (const palabra of palabras) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (!actual || anchoDe(medidor, prueba) <= maxAncho) {
      actual = prueba;
    } else {
      lineas.push(actual);
      actual = palabra;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/**
 * Las líneas que caben, con puntos suspensivos en la última si sobran.
 *
 * Se usa para la frase libre, que admite dos líneas como máximo. La elipsis se
 * añade a la última línea aceptada y, si con ella se pasa, se van quitando
 * palabras hasta que quepa.
 */
export function limitarLineas(
  medidor: Medidor,
  texto: string,
  maxAncho: number,
  maxLineas: number,
): string[] {
  const lineas = partirEnLineas(medidor, texto, maxAncho);
  if (lineas.length <= maxLineas) return lineas;

  const recortadas = lineas.slice(0, maxLineas);
  let ultima = recortadas[maxLineas - 1] ?? "";
  ultima = `${ultima.replace(/\s+\S*$/, "")}…`;
  while (ultima.length > 1 && anchoDe(medidor, ultima) > maxAncho) {
    ultima = `${ultima.replace(/\s*\S+…$/, "")}…`;
  }
  recortadas[maxLineas - 1] = ultima;
  return recortadas;
}

/**
 * La frase partida en dos: la primera palabra y el resto.
 *
 * Es la composición de casi todas las plantillas —`REMESAS` grande y `ACTIVAS`
 * en la etiqueta— y así una frase editada («Remesas ya») sigue teniendo
 * sentido sin tocar la plantilla. Con una sola palabra, el resto va vacío.
 */
export function partirFrase(frase: string): {
  principal: string;
  secundaria: string;
} {
  const limpia = frase.trim().replace(/\s+/g, " ");
  const corte = limpia.indexOf(" ");
  return corte < 0
    ? { principal: limpia, secundaria: "" }
    : {
        principal: limpia.slice(0, corte),
        secundaria: limpia.slice(corte + 1),
      };
}

/** Quita una palabra del texto, sin distinguir mayúsculas ni tildes de más. */
export function quitarPalabra(frase: string, palabra: string): string {
  const buscada = palabra.trim();
  if (!buscada) return frase;
  const palabras = frase.split(/\s+/);
  const indice = palabras.findIndex(
    (p) => p.localeCompare(buscada, "es", { sensitivity: "base" }) === 0,
  );
  if (indice < 0) return frase;
  palabras.splice(indice, 1);
  return palabras.join(" ").trim();
}
