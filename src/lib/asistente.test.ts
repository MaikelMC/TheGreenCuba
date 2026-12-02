import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buscarProducto,
  campoDeCodigo,
  categoriasDe,
  SIN_CATEGORIA,
  comandosTelegram,
  enlaceVinculacion,
  esComandoValido,
  esSaludo,
  generarCodigo,
  ignorarComandoExterno,
  intencionDeTexto,
  leerTelegramUpdate,
  parseComando,
  preguntaCandidatos,
  promptParaLLM,
  promptSistema,
  cambioDePrecioRaro,
  requiereConfirmacion,
  similitudJaccard,
  similitudProducto,
  sinArticulo,
  paginasCarta,
  PRODUCTOS_POR_PAGINA,
  textoCarta,
  type ItemCarta,
  recortarEtiqueta,
  CARTA_MAX_CHARS,
  HERRAMIENTAS_IA,
  TELEGRAM_MAX_CHARS,
  parsearProductos,
  plantillaProductos,
  limpiarCampo,
  preguntaCampo,
  textoFichaProducto,
  valorDeCampo,
} from "./asistente";

/* ── helpers ─────────────────────────────────────────────────────── */
function rawMensaje(
  texto: string,
  chatTipo?: "private" | "group" | "supergroup" | "channel",
) {
  return {
    update_id: 1,
    message: {
      message_id: 10,
      text: texto,
      chat: { id: 12345678, type: chatTipo },
    },
  } as const;
}

function rawCallback(
  data: string,
  chatTipo?: "private" | "group" | "supergroup" | "channel",
) {
  return {
    update_id: 2,
    callback_query: {
      id: "cba_1",
      data,
      message: { message_id: 11, chat: { id: 12345678, type: chatTipo } },
    },
  } as const;
}

/* ── leerTelegramUpdate ─────────────────────────────────────────── */
test("solo chats privados pasan", () => {
  assert.ok(leerTelegramUpdate(rawMensaje("hola")));
  assert.equal(leerTelegramUpdate(rawMensaje("hola", "group")), null);
  assert.equal(leerTelegramUpdate(rawMensaje("hola", "supergroup")), null);
  assert.equal(leerTelegramUpdate(rawMensaje("hola", "channel")), null);
  assert.equal(
    leerTelegramUpdate(
      rawMensaje(
        "hola",
        "pública" as "private" | "group" | "supergroup" | "channel",
      ),
    ),
    null,
  );
});

test("mensajes sin texto se ignoran", () => {
  assert.equal(
    leerTelegramUpdate({
      update_id: 9,
      message: { message_id: 1, chat: { id: 1, type: "private" } },
    }),
    null,
  );
});

test("una nota de voz y un sticker llegan marcados, sin texto", () => {
  const voz = leerTelegramUpdate({
    update_id: 10,
    message: {
      message_id: 2,
      voice: { file_id: "v1" },
      chat: { id: 1, type: "private" },
    },
  });
  assert.equal(voz?.adjunto, "voz");
  assert.equal(voz?.texto, "");

  const sticker = leerTelegramUpdate({
    update_id: 11,
    message: {
      message_id: 3,
      sticker: { file_id: "s1" },
      chat: { id: 1, type: "private" },
    },
  });
  assert.equal(sticker?.adjunto, "sticker");
});

test("los mensajes largos llegan hasta el tope de Telegram", () => {
  assert.ok(leerTelegramUpdate(rawMensaje("x".repeat(500))));
  assert.ok(leerTelegramUpdate(rawMensaje("x".repeat(TELEGRAM_MAX_CHARS))));
  assert.equal(
    leerTelegramUpdate(rawMensaje("x".repeat(TELEGRAM_MAX_CHARS + 1))),
    null,
  );
});

test("los callbacks de botón inline pasan y se normalizan", () => {
  const cb = leerTelegramUpdate(rawCallback("agotado_3"));
  assert.ok(cb);
  assert.equal(cb.chat_tipo, "private");
  assert.equal(cb.chat_id, "12345678");
  assert.equal(cb.callback_data, "agotado_3");
  assert.equal(cb.callback_query_id, "cba_1");
  assert.equal(cb.texto, "");
});

// tests con chat_tipo explícito group/supergroup/channel
test("mensajes de grupos se ignoran", () => {
  assert.equal(leerTelegramUpdate(rawMensaje("hola", "group")), null);
  assert.equal(leerTelegramUpdate(rawMensaje("hola", "supergroup")), null);
  assert.equal(leerTelegramUpdate(rawMensaje("hola", "channel")), null);
});

test("callback de grupo se ignora", () => {
  assert.equal(leerTelegramUpdate(rawCallback("x", "group")), null);
});

test("callback sin data se ignora", () => {
  assert.equal(
    leerTelegramUpdate({
      update_id: 5,
      callback_query: {
        id: "x",
        data: "",
        message: { message_id: 1, chat: { id: 1, type: "private" } },
      },
    }),
    null,
  );
});

/* ── parseComando ───────────────────────────────────────────────── */
test("solo texto que empiece por / tiene comando", () => {
  assert.deepEqual(parseComando("/agotado"), { comando: "agotado", resto: "" });
  assert.deepEqual(parseComando("/agotado pan"), {
    comando: "agotado",
    resto: "pan",
  });
  assert.deepEqual(parseComando("/agotado  pan "), {
    comando: "agotado",
    resto: "pan",
  });
  assert.equal(parseComando("agotado pan"), null);
  assert.equal(parseComando(""), null);
  assert.equal(parseComando("  "), null);
});

test("una mención al bot se quita del comando", () => {
  assert.deepEqual(parseComando("/start@LaVerdeBot"), {
    comando: "start",
    resto: "",
  });
  assert.deepEqual(parseComando("/agotado@LaVerdeBot pan"), {
    comando: "agotado",
    resto: "pan",
  });
});

test("los comandos que existen son reconocidos", () => {
  assert.equal(esComandoValido("agotado"), true);
  assert.equal(esComandoValido("disponible"), true);
  assert.equal(esComandoValido("abrir"), true);
  assert.equal(esComandoValido("cerrar"), true);
  assert.equal(esComandoValido("stats"), true);
  assert.equal(esComandoValido("carta"), true);
  assert.equal(esComandoValido("ayuda"), true);
  assert.equal(esComandoValido("help"), true);
  assert.equal(esComandoValido("mirar"), false);
});

test("los comandos externos se marcan para ignorar", () => {
  assert.equal(ignorarComandoExterno("yikes"), true);
  /* `help` es de todo bot, pero también lo teclea quien quiere ayuda: se atiende
     igual que `/ayuda` en vez de desviarse. */
  assert.equal(ignorarComandoExterno("help"), false);
  assert.equal(ignorarComandoExterno("set_webhook"), false);
});

/* El menú del botón de Telegram, junto al campo de texto. */
test("la lista de comandos sale de COMANDOS y sin duplicar la ayuda", () => {
  const lista = comandosTelegram();
  const nombres = lista.map((c) => c.command);

  assert.deepEqual(nombres, [
    "start",
    "carta",
    "catalogo",
    "nuevo",
    "agotado",
    "disponible",
    "abrir",
    "cerrar",
    "stats",
    "tasa",
    "cocina",
    "programados",
    "tarjeta",
    "sello",
    "ayuda",
  ]);
  /* `help` es el mismo comando que `ayuda`: dos entradas iguales estorban. */
  assert.ok(!nombres.includes("help"));

  /* Los topes de Telegram: nombre en minúsculas sin acentos, descripción corta. */
  for (const { command, description } of lista) {
    assert.match(command, /^[a-z0-9_]{1,32}$/);
    assert.ok(description.length > 0 && description.length <= 256, description);
  }
});

/* ── intencionDeTexto ────────────────────────────────────────────── */
test("detecta patrones simples de disponibilidad", () => {
  const agotado = (producto: string) =>
    ({ tipo: "disponibilidad", estado: "agotado", producto }) as const;
  const disponible = (producto: string) =>
    ({ tipo: "disponibilidad", estado: "disponible", producto }) as const;

  assert.deepEqual(intencionDeTexto("se acabó el pan"), agotado("el pan"));
  assert.deepEqual(intencionDeTexto("te acabó la pizza"), agotado("la pizza"));
  assert.deepEqual(intencionDeTexto("se acabó Spinach"), agotado("Spinach"));
  assert.deepEqual(intencionDeTexto("Agotado el café"), agotado("el café"));
  assert.deepEqual(
    intencionDeTexto("agotadas las bebidas"),
    agotado("las bebidas"),
  );
  assert.deepEqual(intencionDeTexto("ya hay donas"), disponible("donas"));
  assert.deepEqual(intencionDeTexto("hay empanadas"), disponible("empanadas"));
});

/* Las formas que el dueño escribe de verdad y que antes acababan en el modelo
   —o en un «no te entendí», si no había modelo—: cada una costaba una llamada. */
test("detecta las otras formas de decir que algo se acabó", () => {
  const agotado = (producto: string) =>
    ({ tipo: "disponibilidad", estado: "agotado", producto }) as const;

  assert.deepEqual(intencionDeTexto("ya se acabó el pan"), agotado("el pan"));
  assert.deepEqual(
    intencionDeTexto("se me acabó la leche"),
    agotado("la leche"),
  );
  assert.deepEqual(intencionDeTexto("se terminó el flan"), agotado("el flan"));
  assert.deepEqual(intencionDeTexto("acabó el pan"), agotado("el pan"));
  assert.deepEqual(intencionDeTexto("se agotó el arroz"), agotado("el arroz"));
  assert.deepEqual(intencionDeTexto("no hay pan"), agotado("pan"));
  assert.deepEqual(
    intencionDeTexto("no quedan empanadas"),
    agotado("empanadas"),
  );
});

test("detecta las otras formas de decir que algo volvió", () => {
  const disponible = (producto: string) =>
    ({ tipo: "disponibilidad", estado: "disponible", producto }) as const;

  assert.deepEqual(intencionDeTexto("ya llegó el pan"), disponible("el pan"));
  assert.deepEqual(intencionDeTexto("volvió la torta"), disponible("la torta"));
  assert.deepEqual(
    intencionDeTexto("ya tengo empanadas"),
    disponible("empanadas"),
  );
});

/* Un estado sin producto no es un fallo de lectura: es la señal de que hay que
   enseñar la lista con botones. Por eso el producto sale vacío y no `null`. */
test("el estado a secas pide la lista, no el modelo", () => {
  const sinProducto = {
    tipo: "disponibilidad",
    estado: "agotado",
    producto: "",
  } as const;
  assert.deepEqual(intencionDeTexto("Agotado"), sinProducto);
  assert.deepEqual(intencionDeTexto("agotado"), sinProducto);
  assert.deepEqual(intencionDeTexto("se acabó"), sinProducto);
  assert.deepEqual(intencionDeTexto("ya no hay"), sinProducto);
  assert.deepEqual(intencionDeTexto("ya hay"), {
    tipo: "disponibilidad",
    estado: "disponible",
    producto: "",
  });
});

test("detecta los cambios de precio escritos a mano", () => {
  assert.deepEqual(intencionDeTexto("pon el café a 250"), {
    tipo: "precio",
    producto: "café",
    precio: "250",
  });
  assert.deepEqual(intencionDeTexto("pon el precio del pan a 30"), {
    tipo: "precio",
    producto: "pan",
    precio: "30",
  });
  /* El artículo se queda en la frase: quien lo quita es `buscarProducto`, que es
     el único sitio que compara nombres. Así lo ven todos los caminos. */
  assert.deepEqual(intencionDeTexto("cambia el precio de la torta a 3-5 USD"), {
    tipo: "precio",
    producto: "la torta",
    precio: "3-5 USD",
  });
  assert.deepEqual(intencionDeTexto("el precio del café es 150 cup"), {
    tipo: "precio",
    producto: "café",
    precio: "150 cup",
  });
  assert.deepEqual(intencionDeTexto("sube la pizza a 400"), {
    tipo: "precio",
    producto: "pizza",
    precio: "400",
  });
});

/* Sin la exigencia de que el precio empiece por dígito, «pon el pan a la venta»
   entraría como un precio de «la venta» y el bot cambiaría algo que nadie pidió. */
test("una frase de precio sin precio no se toma por un cambio", () => {
  assert.equal(intencionDeTexto("pon el pan a la venta"), null);
  assert.equal(intencionDeTexto("cambia el precio del pan"), null);
});

test("reconoce pedir el alta de productos y el borrado por nombre", () => {
  assert.deepEqual(intencionDeTexto("agregar productos"), {
    tipo: "nuevo_producto",
  });
  assert.deepEqual(intencionDeTexto("quiero añadir un producto"), {
    tipo: "nuevo_producto",
  });
  assert.deepEqual(intencionDeTexto("cómo creo un plato"), {
    tipo: "nuevo_producto",
  });
  assert.deepEqual(intencionDeTexto("elimina el pan"), {
    tipo: "eliminar_producto",
    producto: "pan",
  });
  assert.deepEqual(intencionDeTexto("quita la torta de chocolate"), {
    tipo: "eliminar_producto",
    producto: "torta de chocolate",
  });
});

test("la plantilla enseña los campos y el aviso de la foto", () => {
  const texto = plantillaProductos();
  assert.match(
    texto,
    /Nombre \| Descripción \| Precio \| Moneda \| Categoría \| Etiqueta/,
  );
  assert.match(texto, /fotos van desde el panel/);
});

test("parsearProductos lee varias líneas y salta la cabecera", () => {
  const texto = [
    "Nombre | Descripción | Precio | Moneda | Categoría | Etiqueta",
    "Torta de chocolate | Chocolate con crema | 200 | CUP | Postres | Popular",
    "Café americano | Café negro | 50 | CUP | Bebidas |",
  ].join("\n");

  assert.deepEqual(parsearProductos(texto), [
    {
      nombre: "Torta de chocolate",
      descripcion: "Chocolate con crema",
      precio: "200",
      moneda: "CUP",
      categoria: "Postres",
      etiqueta: "Popular",
    },
    {
      nombre: "Café americano",
      descripcion: "Café negro",
      precio: "50",
      moneda: "CUP",
      categoria: "Bebidas",
      etiqueta: "",
    },
  ]);
});

test("parsearProductos rechaza lo que no es una lista", () => {
  assert.equal(parsearProductos("se acabó el pan"), null);
  assert.equal(parsearProductos(""), null);
  assert.equal(
    parsearProductos("Mira:\nPan | 25 CUP\nEso es todo, gracias"),
    null,
  );
});

test("textos que no calzan devuelven null", () => {
  assert.equal(intencionDeTexto("hola"), null);
  assert.equal(intencionDeTexto("ano"), null); // enfermedad
  assert.equal(intencionDeTexto(""), null);
  assert.equal(intencionDeTexto("  "), null);
});

/* ── sinArticulo ─────────────────────────────────────────────────── */
test("quita el artículo de delante y deja el nombre", () => {
  assert.equal(sinArticulo("el pan"), "pan");
  assert.equal(sinArticulo("  La torta  "), "torta");
  assert.equal(sinArticulo("un café"), "café");
  assert.equal(sinArticulo("de la casa"), "casa");
  assert.equal(sinArticulo("pan"), "pan");
  assert.equal(sinArticulo("el"), "el"); // un artículo suelto no se queda en nada
});

/* El caso que rompía «se acabó el pan» contra una carta de verdad: el artículo
   aportaba trigramas que no están en el nombre y el parecido no llegaba. */
test("el artículo no impide encontrar el producto", () => {
  const lista = [{ id: "1", name: "Pan de casa" }];
  assert.equal(buscarProducto("el pan", lista).nivel, "claro");
  assert.equal(buscarProducto("se acabó el pan", lista).nivel, "ninguno");
  assert.equal(buscarProducto("pan", lista).nivel, "claro");
  /* Y al revés: el artículo de la carta tampoco estorba. */
  assert.equal(
    buscarProducto("rancho", [{ id: "2", name: "El Rancho" }]).nivel,
    "claro",
  );
});

/* ── similitud difusa ───────────────────────────────────────────── */
test("similitudJaccard devuelve 0 entre cadenas sin trigramas", () => {
  assert.equal(similitudJaccard("", "x"), 0);
  assert.equal(similitudJaccard("a", "b"), 0);
});

test("similitudJaccard da 1 entre idénticas", () => {
  assert.equal(similitudJaccard("pan", "pan"), 1);
  assert.equal(similitudJaccard("  PAN  ", "pan"), 1);
});

test("similitudJaccard da algo razonable entre cercanas", () => {
  assert.ok(similitudJaccard("café", "cafet") > 0.4);
});

/* Jaccard solo no llega: «arroz» contra «arroz con» comparte tres trigramas de
   siete y da 0,43. La similitud que empareja la carta —`similitudProducto`—
   mezcla la contención y por eso sí lo da. */
test("similitudProducto premia que una cadena contenga a la otra", () => {
  assert.ok(similitudProducto("café", "cafet") > 0.4);
  assert.ok(similitudProducto("arroz", "arroz con") > 0.6);
  assert.equal(similitudProducto("pan", "pan"), 1);
  assert.equal(similitudProducto("pan", "máquina de coser"), 0);
});

test("buscarProducto elige el claro cuando hay uno inequívoco", () => {
  const lista = [
    { id: "1", name: "Café de especialidad" },
    { id: "2", name: "Torta de chocolate" },
    { id: "3", name: "Capuccino" },
  ];
  const r = buscarProducto("café", lista);
  assert.equal(r.nivel, "claro");
  assert.ok(r.mejor);
  assert.equal(r.mejor.name, "Café de especialidad");
});

test("buscarProducto reporta ambiguo cuando hay varios parecidos", () => {
  const lista = [
    { id: "1", name: "Café" },
    { id: "2", name: "Cafetín" },
    { id: "3", name: "Café de mañana" },
  ];
  const r = buscarProducto("cafe", lista);
  assert.equal(r.nivel, "ambiguo");
  assert.equal(r.mejor, null);
});

test("buscarProducto devuelve ninguno si nada encaja", () => {
  const r = buscarProducto("máquina de coser", [
    { id: "1", name: "Café" },
    { id: "2", name: "Tostada" },
  ]);
  assert.equal(r.nivel, "ninguno");
  assert.equal(r.mejor, null);
});

test("buscarProducto funciona con lista vacía", () => {
  const r = buscarProducto("cualquiera", []);
  assert.equal(r.nivel, "ninguno");
  assert.equal(r.mejor, null);
  assert.deepEqual(r.lista, []);
});

/* ── requiereConfirmacion ───────────────────────────────────────── */
test("no pide confirmación para cambios pequeños sin precios", () => {
  assert.equal(requiereConfirmacion(1, false), "auto");
  assert.equal(requiereConfirmacion(2, false), "auto");
  assert.equal(requiereConfirmacion(0, false), "auto");
});

test("pide confirmación si afecta a muchos productos o a precio/horario", () => {
  assert.equal(requiereConfirmacion(3, false), "confirmar");
  assert.equal(requiereConfirmacion(5, false), "confirmar");
  assert.equal(requiereConfirmacion(1, true), "confirmar");
  assert.equal(requiereConfirmacion(0, true), "confirmar");
});

/* ── cambioDePrecioRaro ─────────────────────────────────────────── */

test("un precio que cambia poco se aplica sin preguntar", () => {
  assert.equal(
    cambioDePrecioRaro({ precio: "50", moneda: "CUP" }, "55"),
    false,
  );
  assert.equal(
    cambioDePrecioRaro({ precio: "50", moneda: "CUP" }, "55 CUP"),
    false,
  );
  assert.equal(
    cambioDePrecioRaro({ precio: "3.50", moneda: "USD" }, "4"),
    false,
  );
});

test("un salto de más de la mitad o de moneda sí se pregunta", () => {
  assert.equal(
    cambioDePrecioRaro({ precio: "50", moneda: "CUP" }, "1500"),
    true,
  );
  assert.equal(
    cambioDePrecioRaro({ precio: "100", moneda: "CUP" }, "40"),
    true,
  );
  /* Otra moneda, o un `$` que en Cuba puede ser dólar o peso. */
  assert.equal(
    cambioDePrecioRaro({ precio: "50", moneda: "CUP" }, "5 USD"),
    true,
  );
  assert.equal(cambioDePrecioRaro({ precio: "50", moneda: "CUP" }, "2€"), true);
  assert.equal(cambioDePrecioRaro({ precio: "50", moneda: "CUP" }, "5$"), true);
});

test("sin precio viejo o sin cifras no hay salto que medir", () => {
  assert.equal(cambioDePrecioRaro({ precio: "", moneda: "CUP" }, "55"), false);
  assert.equal(
    cambioDePrecioRaro({ precio: "A convenir", moneda: "CUP" }, "55"),
    false,
  );
  assert.equal(cambioDePrecioRaro({ precio: "0", moneda: "CUP" }, "55"), true);
});

/* ── etiquetas de botón ─────────────────────────────────────────── */
test("recortarEtiqueta deja pasar lo que cabe", () => {
  assert.equal(recortarEtiqueta("Pan de queso"), "Pan de queso");
  assert.equal(recortarEtiqueta("x".repeat(60)), "x".repeat(60));
});

test("recortarEtiqueta corta y avisa con puntos suspensivos", () => {
  const etiqueta = recortarEtiqueta("x".repeat(200));
  assert.equal(Array.from(etiqueta).length, 60);
  assert.ok(etiqueta.endsWith("…"));
});

test("la pregunta de los candidatos repite lo escrito, recortado", () => {
  assert.equal(
    preguntaCandidatos("café"),
    "🤔 No sé a cuál te refieres con «café». Toca el que sea:",
  );
  const larga = preguntaCandidatos("x".repeat(200));
  assert.ok(larga.includes("…"));
  assert.ok(larga.length < 100, `demasiado larga: ${larga.length}`);
});

/* El caso que rompía `.slice(0, 60)`: cuenta unidades UTF-16, así que el emoji
   cae a la mitad y queda un sustituto suelto —el cuadrito roto—. */
test("recortarEtiqueta no parte un emoji por la mitad", () => {
  const etiqueta = recortarEtiqueta(`${"a".repeat(59)}🍕🍕`, 60);
  for (const caracter of Array.from(etiqueta)) {
    const punto = caracter.codePointAt(0) ?? 0;
    assert.ok(
      punto < 0xd800 || punto > 0xdfff,
      `sustituto suelto: ${punto.toString(16)}`,
    );
  }
  assert.equal(Array.from(etiqueta).length, 60);
});

/* ── prompt de sistema ──────────────────────────────────────────── */
test("el prompt de sistema es corto", () => {
  const sistema = promptSistema();
  assert.ok(sistema.length > 0);
  assert.ok(sistema.length <= 400, `prompt demasiado largo: ${sistema.length}`);
});

test("promptParaLLM devuelve system y, si aplica, cache_control", () => {
  const con = promptParaLLM(true);
  assert.equal(typeof con.system, "string");
  assert.ok(con.system.length > 0);
  assert.ok("cache_control" in con);
  assert.deepEqual(con.cache_control, { type: "ephemeral" });

  const sin = promptParaLLM(false);
  assert.equal(typeof sin.system, "string");
  assert.equal("cache_control" in sin, false);
});

test("las herramientas están definidas con nombres coherentes", () => {
  const nombres = new Set(HERRAMIENTAS_IA.map((h) => h.name));
  assert.equal(nombres.has("set_disponibilidad"), true);
  assert.equal(nombres.has("set_precio"), true);
  assert.equal(nombres.has("set_horario"), true);
  assert.equal(nombres.has("abrir_cerrar_hoy"), true);
  assert.equal(nombres.has("consultar_stats"), true);
  assert.equal(nombres.has("ver_carta"), true);
  assert.equal(nombres.has("agregar_productos"), true);
  assert.equal(nombres.has("editar_producto"), true);
  assert.equal(nombres.has("eliminar_producto"), true);
  assert.equal(nombres.size, 9);
});

/* ── la carta contada ───────────────────────────────────────────── */
test("textoCarta lista nombre, precio y estado, uno por línea", () => {
  const texto = textoCarta(
    [
      { name: "Pan de queso", price: "25", currency: "CUP" },
      {
        name: "Café de especialidad",
        price: "150",
        currency: "CUP",
        disponibilidad: "agotado",
        agotadoHasta: null,
      },
      { name: "Sin precio" },
    ],
    1_000,
  );
  assert.match(texto, /• Pan de queso — 25 CUP/);
  assert.match(texto, /• Café de especialidad — 150 CUP · 🚫 agotado/);
  assert.match(texto, /• Sin precio/);
  /* Una línea por producto, sin la descripción: es lo que hace escaneable la
     carta. La descripción vive en la ficha. */
  assert.equal(texto.split("\n").length, 5);
});

test("textoCarta respeta el fin del agotado", () => {
  const item = {
    name: "Pan",
    price: "25",
    currency: "CUP",
    disponibilidad: "agotado" as const,
  };
  assert.match(
    textoCarta([{ ...item, agotadoHasta: 2_000 }], 1_000),
    /agotado/,
  );
  /* La fecha ya pasó: vuelve solo a estar disponible. */
  assert.doesNotMatch(
    textoCarta([{ ...item, agotadoHasta: 500 }], 1_000),
    /agotado/,
  );
});

test("textoCarta dice cuándo la carta está vacía", () => {
  assert.match(textoCarta([]), /Tu carta está vacía/);
});

test("textoCarta nunca se pasa del tope de Telegram", () => {
  const larga = Array.from({ length: 200 }, (_, i) => ({
    name: `Producto ${i}`,
    price: "10",
    currency: "CUP",
    description: "x".repeat(200),
  }));
  const texto = textoCarta(larga, 1_000);
  assert.ok(
    texto.length <= Math.max(CARTA_MAX_CHARS, 4096),
    `demasiado largo: ${texto.length}`,
  );
  assert.match(texto, /más\./);
});

/* ── la carta por páginas (2.7) ─────────────────────────────────── */

/** 42 productos en cuatro categorías, repartidos como una carta de verdad. */
function cartaLarga(): ItemCarta[] {
  const tamanos = [10, 11, 11, 10];
  const nombres = ["Panadería", "Bebidas", "Postres", "Comida"];
  return tamanos.flatMap((cuantos, c) =>
    Array.from({ length: cuantos }, (_, i) => ({
      name: `${nombres[c]} ${i + 1}`,
      price: "100",
      currency: "CUP",
      category: nombres[c],
    })),
  );
}

test("con 42 productos la carta se ve entera sin escribir y sin /agotado", () => {
  const paginas = paginasCarta(cartaLarga(), 1_000);
  assert.ok(paginas.length > 1, "debería paginarse");

  for (const pagina of paginas) {
    assert.doesNotMatch(pagina, /\/agotado/);
  }

  /* Todos los productos, una vez cada uno, y el total en el titular. */
  const lineas = paginas.flatMap((pagina) =>
    pagina.split("\n").filter((linea) => linea.startsWith("• ")),
  );
  assert.equal(lineas.length, 42);
  assert.equal(new Set(lineas).size, 42);
  for (const pagina of paginas) {
    assert.match(pagina, /^🍽 Tu carta · 42 productos/);
  }
});

test("ninguna categoría se parte si cabe entera en una página", () => {
  const paginas = paginasCarta(cartaLarga(), 1_000);
  /* Las cuatro categorías son menores que una página: cada una empieza en una
     página y no continúa en la siguiente. */
  for (const pagina of paginas) {
    assert.doesNotMatch(pagina, /\(cont\.\)/);
    assert.equal(pagina.split("\n").filter((l) => l.startsWith("🗂")).length, 1);
  }
  assert.equal(paginas.length, 4);
});

test("una categoría que no cabe sola se parte diciéndolo", () => {
  const items = Array.from({ length: 30 }, (_, i) => ({
    name: `Producto ${i + 1}`,
    price: "10",
    currency: "CUP",
    category: "Bebidas",
  }));
  const paginas = paginasCarta(items, 1_000);
  assert.ok(paginas.length > 1);
  assert.match(paginas[1] ?? "", /Bebidas \(cont\.\)/);

  const lineas = paginas.flatMap((p) =>
    p.split("\n").filter((l) => l.startsWith("• ")),
  );
  assert.equal(lineas.length, 30);
});

test("con pocos productos hay una sola página y sin pie de página", () => {
  const paginas = paginasCarta([
    { name: "Pan", price: "25", currency: "CUP", category: "Panadería" },
  ]);
  assert.equal(paginas.length, 1);
  assert.doesNotMatch(paginas[0] ?? "", /Página 1 de/);
});

test("una página nunca pasa de los productos que caben", () => {
  for (const pagina of paginasCarta(cartaLarga(), 1_000)) {
    const productos = pagina.split("\n").filter((l) => l.startsWith("• "));
    assert.ok(productos.length <= PRODUCTOS_POR_PAGINA);
  }
});

/* ── categorías ─────────────────────────────────────────────────── */
test("categoriasDe agrupa sin acentos ni mayúsculas y deja sin categoría al final", () => {
  const items = [
    { name: "Café", category: "Bebidas" },
    { name: "Pan", category: "Comida" },
    { name: "Agua", category: "bebidas" },
    { name: "Suelto" },
  ];
  const categorias = categoriasDe(items);

  assert.deepEqual(
    categorias.map((c) => c.nombre),
    ["Bebidas", "Comida", SIN_CATEGORIA],
  );
  /* Los índices son de la carta, no del grupo: son los que resuelve el servidor. */
  assert.deepEqual(categorias[0]?.indices, [0, 2]);
  assert.deepEqual(categorias[2]?.indices, [3]);
});

test("categoriasDe con una carta sin categorías devuelve un solo grupo", () => {
  const categorias = categoriasDe([{ name: "Pan" }, { name: "Café" }]);
  assert.equal(categorias.length, 1);
  assert.equal(categorias[0]?.nombre, SIN_CATEGORIA);
  assert.deepEqual(categorias[0]?.indices, [0, 1]);
});

/* ── saludo ─────────────────────────────────────────────────────── */
test("un saludo se reconoce con signos, acentos y emojis de sobra", () => {
  assert.equal(esSaludo("Hola"), true);
  assert.equal(esSaludo("¡Hola!"), true);
  assert.equal(esSaludo("  buenas tardes  "), true);
  assert.equal(esSaludo("¿Qué tal?"), true);
  assert.equal(esSaludo("qué bolá"), true);
  assert.equal(esSaludo("Hola 👋"), true);
});

/* Un saludo con una orden detrás no es un saludo: tiene que seguir su camino
   hasta el regex o el modelo, o el cambio no se aplicaría. */
test("el saludo con algo más no cuenta como saludo", () => {
  assert.equal(esSaludo("hola, se acabó el pan"), false);
  assert.equal(esSaludo("se acabó el pan"), false);
  assert.equal(esSaludo(""), false);
  assert.equal(esSaludo("/carta"), false);
});

/* ── código de vinculación ──────────────────────────────────────── */
test("el enlace de vinculación lleva el código sin el prefijo de seguidores", () => {
  const enlace = enlaceVinculacion("@laverde_bot", "AA7K2M");
  assert.equal(enlace, "https://t.me/laverde_bot?start=AA7K2M");
  /* Con `seg_` delante, `negocioDeStart` lo desviaría al alta de seguidores. */
  assert.ok(!enlace!.includes("seg_"));
  assert.equal(enlaceVinculacion("", "AA7K2M"), null);
  assert.equal(enlaceVinculacion("bot", ""), null);
});

test("el código de vinculación tiene el largo pedido y solo usa su alfabeto", () => {
  for (let i = 0; i < 200; i++) {
    const codigo = generarCodigo();
    assert.equal(codigo.length, 6);
    /* Sin las cuatro que se confunden al teclearlas en el móvil. */
    assert.match(codigo, /^[A-HJ-NP-Z2-9]+$/);
  }
});

/* ── catálogo guiado por botones ────────────────────────────────── */
test("los códigos de campo resuelven a su clave y a nada si no existen", () => {
  assert.equal(campoDeCodigo("p")?.clave, "price");
  assert.equal(campoDeCodigo("e")?.clave, "tag");
  assert.equal(campoDeCodigo("zz"), null);
});

test("limpiarCampo recorta al tope y el guion vacía", () => {
  assert.equal(limpiarCampo("price", "  250 CUP  "), "250 CUP");
  assert.equal(limpiarCampo("tag", "-"), "");
  assert.equal(limpiarCampo("description", "-"), "");
  /* En el nombre el guion también da vacío: el servidor lo rechaza antes de
     escribir un producto sin nombre. */
  assert.equal(limpiarCampo("name", "-"), "");
  assert.equal(limpiarCampo("tag", "x".repeat(50)).length, 20);
});

test("la ficha enseña todos los datos y marca los vacíos", () => {
  const texto = textoFichaProducto(
    {
      name: "Pan de queso",
      description: "",
      price: "25",
      currency: "CUP",
    },
    true,
  );
  assert.match(texto, /🍽 Pan de queso/);
  assert.match(texto, /🚫 Agotado/);
  assert.match(texto, /📝 —/);
  assert.match(texto, /💵 25 CUP/);
  assert.match(texto, /🗂 —/);
  /* Cuatro líneas: titular, precio con categoría, estado y descripción. */
  assert.equal(texto.split("\n").length, 4);
});

test("valorDeCampo devuelve lo que hay hoy en el campo", () => {
  assert.equal(valorDeCampo({ name: "Pan", price: "25" }, "price"), "25");
  assert.equal(valorDeCampo({ name: "Pan" }, "tag"), "");
});

test("la pregunta del campo repite el valor actual y enseña cómo vaciar", () => {
  const campo = campoDeCodigo("p");
  assert.ok(campo);
  const texto = preguntaCampo(campo, "Pan", "25 CUP");
  assert.match(texto, /nuevo valor de «precio» para «Pan»/);
  assert.match(texto, /Ahora mismo: 25 CUP/);
  assert.match(texto, /guion «-»/);

  /* El nombre no se puede vaciar, así que no se ofrece el guion. */
  const nombre = campoDeCodigo("n");
  assert.ok(nombre);
  assert.doesNotMatch(preguntaCampo(nombre, "Pan", "Pan"), /guion/);
});
