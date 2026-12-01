import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

/**
 * El vigilante de los textos del bot.
 *
 * Todo lo que el asistente manda va **sin `parse_mode`**, así que un `*` no pone
 * nada en negrita: se ve tal cual. Ya pasó con «\*Sello sumado.\*» en la
 * tarjeta, y un test de mensajes no lo habría visto porque los textos están
 * dentro de un archivo de tres mil líneas que no se puede importar sin base de
 * datos.
 *
 * Así que esto lee el código fuente y mira **las cadenas**, no el archivo: se
 * saltan los comentarios, las expresiones regulares y las plantillas de SQL
 * —`count(*)` es legítimo—, y de las plantillas con interpolación solo se mira
 * el texto literal, porque `${Math.max(0, desde - A.TAMANO_PAGINA)}` es código
 * y lleva guiones bajos a propósito.
 *
 * **Qué se vigila se descubre, no se enumera.** Se recorren las fuentes y entran
 * los archivos que llaman a un emisor de Telegram; además, de cada uno se
 * miran sus importaciones puras —sin base de datos, sin `next`, sin `ai`—,
 * porque `asistente.ts` y `seguidores.ts` no mandan nada: devuelven el texto que
 * otro manda, y sin ellos `textoCarta` y `mensajeAviso` quedarían sin vigilar.
 * Un archivo nuevo que empiece a mandar mensajes entra solo.
 *
 * Tampoco cuenta el `_` que va dentro de un identificador (`ver_carta`): es el
 * nombre de una herramienta del prompt, no énfasis.
 *
 * Lo que no distingue: una cadena de una sola palabra. `"*Hola*"` se escapa,
 * porque sin saber a qué función va no se puede diferenciar de una clave como
 * `"content-type"`. Los mensajes del bot son frases, así que el hueco es
 * pequeño; está anotado para que nadie crea que el test lo cubre todo.
 */

/** `src/`, que es lo que se recorre. */
const RAIZ = fileURLToPath(new URL("..", import.meta.url));

/** Las funciones que acaban escribiendo en el chat. `apiTelegram` es la base. */
const EMISOR =
  /\b(?:enviarTexto|enviarBotones|editarTexto|responderCallback|responderTelegram|enviarTelegram|apiTelegram|sendChatAction)\s*\(/;

/** Lo que hace que un módulo deje de ser puro y no pueda aportar textos. */
const IMPORTA_SERVIDOR =
  /from\s+["'](?:@\/lib\/db|@\/lib\/ai|next\/|ai["'/]|node:)/;

/**
 * ¿Este texto enseña un símbolo de formato?
 *
 * El `*` y la tilde invertida siempre cuentan. El `_` solo cuando no va dentro
 * de un identificador: el prompt del modelo nombra herramientas (`ver_carta`,
 * `agregar_productos`) y esos guiones bajos son el nombre, no énfasis; con
 * `parse_mode` apagado se leen tal cual y no molestan a nadie.
 */
function tieneFormato(texto: string): boolean {
  if (texto.includes("*") || texto.includes("`")) return true;
  return texto.replace(/\w+_\w+/g, "").includes("_");
}

/** ¿Esto parece un mensaje y no una clave, una ruta o una opción de `Intl`? */
function esMensaje(texto: string): boolean {
  return /\s/.test(texto) && /[a-záéíóúüñ]/i.test(texto);
}

/**
 * Lee una cadena desde su comilla y devuelve su contenido literal.
 *
 * En las plantillas se saltan los `${…}` con una pila de llaves: lo de dentro
 * es código, y ahí un `_` es un identificador. Las comillas anidadas dentro de
 * una interpolación se saltan con la misma función.
 */
function leerLiteral(
  fuente: string,
  inicio: number,
): { texto: string; fin: number } {
  const comilla = fuente[inicio]!;
  let i = inicio + 1;
  let texto = "";

  while (i < fuente.length) {
    const c = fuente[i]!;
    if (c === "\\") {
      texto += fuente.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (c === comilla) return { texto, fin: i + 1 };
    if (comilla === "`" && c === "$" && fuente[i + 1] === "{") {
      i = saltarInterpolacion(fuente, i + 2);
      continue;
    }
    texto += c;
    i += 1;
  }

  /* Sin cierre: se devuelve lo leído para no comerse el archivo entero. */
  return { texto, fin: fuente.length };
}

/** El índice justo después del `}` que cierra la interpolación. */
function saltarInterpolacion(fuente: string, desde: number): number {
  let i = desde;
  let profundidad = 1;

  while (i < fuente.length && profundidad > 0) {
    const c = fuente[i]!;
    if (c === "\\") {
      i += 2;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      i = leerLiteral(fuente, i).fin;
      continue;
    }
    if (c === "{") profundidad += 1;
    else if (c === "}") profundidad -= 1;
    i += 1;
  }

  return i;
}

/** Caracteres tras los que un `/` abre una expresión regular y no divide. */
const ANTES_DE_REGEX = new Set("(,=:[!&|?{};+*%-<>~^".split(""));

/** ¿El `/` de esta posición abre una expresión regular? */
function abreRegex(fuente: string, i: number): boolean {
  let j = i - 1;
  while (j >= 0 && /\s/.test(fuente[j]!)) j -= 1;
  if (j < 0) return true;
  if (ANTES_DE_REGEX.has(fuente[j]!)) return true;

  const palabra = fuente
    .slice(Math.max(0, j - 6), j + 1)
    .split(/[^\w]/)
    .pop();
  return /^(return|typeof|case|in|of|delete|void|throw)$/.test(palabra ?? "");
}

/** Salta la expresión regular y devuelve el índice después de su `/` final. */
function saltarRegex(fuente: string, inicio: number): number {
  let i = inicio + 1;
  let enClase = false;

  while (i < fuente.length) {
    const c = fuente[i]!;
    if (c === "\\") {
      i += 2;
      continue;
    }
    if (c === "[") enClase = true;
    else if (c === "]") enClase = false;
    else if (c === "/" && !enClase) return i + 1;
    else if (c === "\n") return i;
    i += 1;
  }

  return i;
}

/**
 * Los textos con formato que encontraría un dueño en el chat.
 *
 * Exportada para poder probar el vigilante con fuentes falsas: un test que solo
 * mira que la lista esté vacía pasa igual si el detector está roto.
 */
export function textosConFormato(fuente: string): string[] {
  const malos: string[] = [];
  let i = 0;

  while (i < fuente.length) {
    const c = fuente[i]!;
    const siguiente = fuente[i + 1];

    /* Comentarios: fuera. Llevan asteriscos de JSDoc y no se mandan a nadie. */
    if (c === "/" && siguiente === "/") {
      const fin = fuente.indexOf("\n", i + 2);
      if (fin === -1) break;
      i = fin + 1;
      continue;
    }
    if (c === "/" && siguiente === "*") {
      const fin = fuente.indexOf("*/", i + 2);
      i = fin === -1 ? fuente.length : fin + 2;
      continue;
    }
    if (c === "/" && abreRegex(fuente, i)) {
      i = saltarRegex(fuente, i);
      continue;
    }

    if (c === '"' || c === "'" || c === "`") {
      const { texto, fin } = leerLiteral(fuente, i);
      /* SQL y regex construidos con plantilla: `count(*)` y `\s` no son texto. */
      const antes = fuente.slice(Math.max(0, i - 12), i);
      const esCodigo = /\bsql\s*$/.test(antes) || /String\.raw\s*$/.test(antes);
      if (!esCodigo && tieneFormato(texto) && esMensaje(texto)) {
        malos.push(texto);
      }
      i = fin;
      continue;
    }

    i += 1;
  }

  return malos;
}

/** Todos los `.ts`/`.tsx` de un directorio, sin los tests ni las migraciones. */
function archivosFuente(directorio: string): string[] {
  const salida: string[] = [];

  for (const entrada of readdirSync(directorio, { withFileTypes: true })) {
    const ruta = join(directorio, entrada.name);
    if (entrada.isDirectory()) {
      if (entrada.name === "node_modules" || entrada.name === "migrations") {
        continue;
      }
      salida.push(...archivosFuente(ruta));
      continue;
    }
    if (!/\.tsx?$/.test(entrada.name)) continue;
    if (/\.test\.tsx?$/.test(entrada.name)) continue;
    salida.push(ruta);
  }

  return salida;
}

/**
 * Los módulos `@/lib/…` que un archivo importa y que no tocan el servidor.
 *
 * Ahí viven los textos que no se mandan desde casa: `asistente.ts` devuelve la
 * carta y las plantillas, `seguidores.ts` arma el aviso, y quien los manda es
 * otro. Sin este salto, el vigilante solo vería las frases escritas al lado del
 * `enviarTexto` y se perdería justo las que se reutilizan.
 */
function modulosPurosDe(fuente: string): string[] {
  const rutas: string[] = [];

  for (const [, modulo] of fuente.matchAll(/from\s+["']@\/lib\/([\w./-]+)["']/g)) {
    const ruta = join(RAIZ, "lib", `${modulo}.ts`);
    try {
      if (!IMPORTA_SERVIDOR.test(readFileSync(ruta, "utf8"))) rutas.push(ruta);
    } catch {
      /* No existe como archivo —un `index.ts`, un tipo— y no hay nada que leer. */
    }
  }

  return rutas;
}

/** Las fuentes que hablan en el chat, descubiertas y ordenadas. */
export function descubrirFuentes(): string[] {
  const encontradas = new Set<string>();

  for (const ruta of archivosFuente(RAIZ)) {
    const fuente = readFileSync(ruta, "utf8");
    if (!EMISOR.test(fuente)) continue;
    encontradas.add(ruta);
    for (const puro of modulosPurosDe(fuente)) encontradas.add(puro);
  }

  return [...encontradas].sort();
}

/* ── el tope de líneas de una pantalla ─────────────────────────────────────
   Una pantalla es un mensaje con botones debajo: un `enviarBotones` o el
   `editarTexto` que reescribe el mismo mensaje. El texto se cuenta solo cuando
   se puede leer del código —una cadena, una constante o una lista unida con
   saltos de línea—. Si hay una función o una interpolación de por medio, el
   número que sale es el **mínimo**, y por eso solo se falla cuando ya pasa de
   cinco: lo que no se sabe no se inventa. */

/** Las llamadas que pintan una pantalla con botones. */
const PANTALLA = /\b(?:enviarBotones|editarTexto)\s*\(/g;

/** El índice del `)` que cierra el paréntesis abierto en `desde`. */
function cierreDe(fuente: string, desde: number): number {
  let i = desde;
  let profundidad = 1;

  while (i < fuente.length && profundidad > 0) {
    const c = fuente[i]!;
    if (c === "/" && fuente[i + 1] === "/") {
      const fin = fuente.indexOf("\n", i + 2);
      if (fin === -1) return fuente.length;
      i = fin + 1;
      continue;
    }
    if (c === "/" && fuente[i + 1] === "*") {
      const fin = fuente.indexOf("*/", i + 2);
      i = fin === -1 ? fuente.length : fin + 2;
      continue;
    }
    if (c === "/" && abreRegex(fuente, i)) {
      i = saltarRegex(fuente, i);
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      i = leerLiteral(fuente, i).fin;
      continue;
    }
    if (c === "(" || c === "[" || c === "{") profundidad += 1;
    else if (c === ")" || c === "]" || c === "}") profundidad -= 1;
    i += 1;
  }

  return i - 1;
}

/** Trocea los argumentos de una llamada, sin partir dentro de nada. */
function argumentosDe(fuente: string, desde: number, hasta: number): string[] {
  const partes: string[] = [];
  let inicio = desde;
  let i = desde;
  let profundidad = 0;

  while (i < hasta) {
    const c = fuente[i]!;
    if (c === '"' || c === "'" || c === "`") {
      i = leerLiteral(fuente, i).fin;
      continue;
    }
    if (c === "(" || c === "[" || c === "{") profundidad += 1;
    else if (c === ")" || c === "]" || c === "}") profundidad -= 1;
    else if (c === "," && profundidad === 0) {
      partes.push(fuente.slice(inicio, i));
      inicio = i + 1;
    }
    i += 1;
  }
  partes.push(fuente.slice(inicio, hasta));
  return partes;
}

/** Los elementos de un arreglo literal, por comas de primer nivel.
 *
 * La coma final deja un hueco en blanco que no es una línea: se descarta. */
function elementosDe(arreglo: string): string[] {
  return argumentosDe(arreglo, 1, arreglo.length - 1).filter(
    (elemento) => elemento.trim() !== "",
  );
}

/** El valor de `const NOMBRE = …`, y solo si aparece una vez en el archivo. */
function valorDeConst(fuente: string, nombre: string): string | null {
  const inicios = [...fuente.matchAll(new RegExp(`\\bconst\\s+${nombre}\\s*(?::[^=]+)?=`, "g"))];
  if (inicios.length !== 1) return null;
  const desde = inicios[0]!.index! + inicios[0]![0].length;

  let i = desde;
  let profundidad = 0;
  while (i < fuente.length) {
    const c = fuente[i]!;
    if (c === '"' || c === "'" || c === "`") {
      i = leerLiteral(fuente, i).fin;
      continue;
    }
    if (c === "(" || c === "[" || c === "{") profundidad += 1;
    else if (c === ")" || c === "]" || c === "}") profundidad -= 1;
    else if (c === ";" && profundidad === 0) return fuente.slice(desde, i);
    i += 1;
  }

  return null;
}

/**
 * Cuántas líneas ocupa como mínimo el texto de una expresión, o `null` si no se
 * puede saber sin ejecutarla.
 */
function lineasDe(fuente: string, expresion: string, saltos = 0): number | null {
  const expr = expresion.trim();
  if (!expr) return null;

  /* `[…].join("\n")`: cada elemento es una línea. */
  const unido = /^([\s\S]+?)\.join\(\s*["']\\n["']\s*\)$/.exec(expr);
  if (unido) {
    const arreglo = unido[1]!.trim();
    if (!arreglo.startsWith("[") || !arreglo.endsWith("]")) return null;
    let total = 0;
    for (const elemento of elementosDe(arreglo)) {
      total += lineasDe(fuente, elemento, saltos) ?? 1;
    }
    return total;
  }

  if (expr.startsWith('"') || expr.startsWith("'") || expr.startsWith("`")) {
    const { texto, fin } = leerLiteral(expr, 0);
    /* Una concatenación no se cuenta: se quedaría corta y pasaría el tope. */
    if (expr.slice(fin).trim() !== "") return null;
    return texto.replace(/\\n/g, "\n").split("\n").length;
  }

  if (/^[A-Za-z_$][\w$]*$/.test(expr) && saltos < 2) {
    const valor = valorDeConst(fuente, expr);
    return valor === null ? null : lineasDe(fuente, valor, saltos + 1);
  }

  return null;
}

/** Las pantallas que ya pasan de cinco líneas antes del primer botón. */
export function pantallasLargas(
  fuente: string,
): Array<{ texto: string; lineas: number }> {
  const salida: Array<{ texto: string; lineas: number }> = [];

  for (const coincidencia of fuente.matchAll(PANTALLA)) {
    const desde = coincidencia.index! + coincidencia[0].length;
    const hasta = cierreDe(fuente, desde);
    const args = argumentosDe(fuente, desde, hasta);
    const expr = coincidencia[0].startsWith("editarTexto") ? args[2] : args[1];
    if (expr === undefined) continue;

    const lineas = lineasDe(fuente, expr);
    if (lineas !== null && lineas > 5) {
      salida.push({ texto: expr.trim().slice(0, 30), lineas });
    }
  }

  return salida;
}

test("ningún texto que manda el bot lleva asteriscos, guiones bajos ni tildes invertidas", () => {
  const hallazgos: string[] = [];

  for (const ruta of descubrirFuentes()) {
    const fuente = readFileSync(ruta, "utf8");
    for (const texto of textosConFormato(fuente)) {
      hallazgos.push(`${relative(RAIZ, ruta).replaceAll("\\", "/")}: «${texto}»`);
    }
  }

  assert.deepEqual(
    hallazgos,
    [],
    "Telegram no recibe parse_mode, así que estos símbolos se ven tal cual: " +
      hallazgos.join(" | "),
  );
});

test("el vigilante encuentra los archivos que hablan con el bot, sin lista escrita a mano", () => {
  const rutas = descubrirFuentes().map((ruta) =>
    relative(RAIZ, ruta).replaceAll("\\", "/"),
  );

  /* Los tres caminos por los que sale un mensaje: el asistente, los avisos a
     seguidores y el cron de pedidos programados. */
  for (const esperado of [
    "lib/asistente-server.ts",
    "lib/seguidores-server.ts",
    "app/api/cron/recordatorios-pedidos/route.ts",
  ]) {
    assert.ok(
      rutas.includes(esperado),
      `no se encontró ${esperado}; descubiertos: ${rutas.join(", ")}`,
    );
  }

  /* Y los textos puros que esos archivos usan: si el salto a las importaciones
     se rompiera, `textoCarta` y `mensajeAviso` quedarían sin vigilar. */
  for (const esperado of ["lib/asistente.ts", "lib/seguidores.ts"]) {
    assert.ok(
      rutas.includes(esperado),
      `no se encontró el módulo de textos ${esperado}; descubiertos: ${rutas.join(", ")}`,
    );
  }
});

test("el vigilante ve el formato cuando lo hay", () => {
  assert.deepEqual(textosConFormato('const t = "*Sello sumado.*";'), [
    "*Sello sumado.*",
  ]);
  assert.deepEqual(textosConFormato('const t = "Tarjeta de _cliente_";'), [
    "Tarjeta de _cliente_",
  ]);
});

test("el nombre de una herramienta no es formato, pero un _ suelto sí", () => {
  assert.deepEqual(
    textosConFormato('const p = "Si piden la carta, usa ver_carta. Dilo claro.";'),
    [],
  );
  assert.deepEqual(textosConFormato('const t = "Tarjeta de _cliente_";'), [
    "Tarjeta de _cliente_",
  ]);
});

test("comentarios, SQL e interpolaciones no son falsos positivos", () => {
  const fuente = [
    "/** Un comentario con *asteriscos* y _guiones_ */",
    "const total = sql`select count(*)::int from asistente_log`;",
    "const fila = { callback_data: `p:${estado}:${Math.max(0, desde - A.TAMANO_PAGINA)}` };",
    'const ruta = "https://t.me/bot?start=${PREFIJO_SEGUIR}";',
  ].join("\n");

  assert.deepEqual(textosConFormato(fuente), []);
});

test("el tope de líneas distingue cinco de seis, también en una lista unida", () => {
  const cinco = 'enviarBotones(chatId, "a\\nb\\nc\\nd\\ne", filas);';
  const seis = 'enviarBotones(chatId, "a\\nb\\nc\\nd\\ne\\nf", filas);';
  const unida = 'enviarBotones(chatId, ["a", "b", "c", "d", "e", "f"].join("\\n"), filas);';

  assert.deepEqual(pantallasLargas(cinco), []);
  assert.equal(pantallasLargas(seis)[0]?.lineas, 6);
  assert.equal(pantallasLargas(unida)[0]?.lineas, 6);
});

test("ninguna pantalla pasa de cinco líneas antes del primer botón", () => {
  const hallazgos: Array<{ ruta: string; texto: string; lineas: number }> = [];

  for (const ruta of descubrirFuentes()) {
    for (const pantalla of pantallasLargas(readFileSync(ruta, "utf8"))) {
      hallazgos.push({
        ruta: relative(RAIZ, ruta).replaceAll("\\", "/"),
        ...pantalla,
      });
    }
  }

  assert.deepEqual(
    hallazgos,
    [],
    "pantallas de más de cinco líneas: " +
      hallazgos.map((p) => `${p.ruta} «${p.texto}» (${p.lineas})`).join(" | "),
  );
});
