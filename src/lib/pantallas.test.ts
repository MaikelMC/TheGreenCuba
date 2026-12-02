import assert from "node:assert/strict";
import test from "node:test";
import {
  campoDeCodigo,
  COMANDOS,
  plantillaProductos,
  preguntaCampo,
  preguntaCandidatos,
  textoCarta,
  textoFichaProducto,
  type ItemCarta,
} from "./asistente";
import {
  MAX_LINEAS_PANTALLA,
  revisarPantalla,
  type BotonPantalla,
  type Pantalla,
} from "./pantallas";

/**
 * Pinta cada tipo de pantalla del bot y lo pasa por las reglas fijas de la fase
 * 4 (`pantallas.ts`).
 *
 * Las de navegación y decisión se montan con los mismos botones y textos que
 * envía `asistente-server.ts`; las que nacen de una función pura —la carta, la
 * ficha, la plantilla, el ¿a cuál?, la pregunta de un campo— se pintan con esa
 * función. Las de datos se revisan con `maxLineas` abierto porque hoy pasan del
 * tope: acortarlas es la 2.7 (carta) y la 4.7 (ficha y plantilla), y este test
 * las incluirá en la cuenta cuando estén.
 */

const MENU: BotonPantalla[][] = [
  [
    { text: "Ver mi carta", callback_data: "cmd:carta" },
    { text: "Mis estadísticas", callback_data: "cmd:stats" },
  ],
  [{ text: "Editar mi catálogo", callback_data: "cmd:catalogo" }],
  [{ text: "Añadir productos", callback_data: "cmd:nuevo" }],
  [
    { text: "Marcar agotado", callback_data: "cmd:agotado" },
    { text: "Marcar disponible", callback_data: "cmd:disponible" },
  ],
  [
    { text: "Abrir hoy", callback_data: "cmd:abrir" },
    { text: "Cerrar hoy", callback_data: "cmd:cerrar" },
  ],
];

const MENU_PRINCIPAL: BotonPantalla = {
  text: "Menú principal",
  callback_data: "m",
};

const ayudaGrupo: BotonPantalla[][] = [
  [
    { text: "Carta", callback_data: "ayuda:carta" },
    { text: "Negocio", callback_data: "ayuda:negocio" },
  ],
  [MENU_PRINCIPAL],
];

const productos: ItemCarta[] = [
  {
    id: "p1",
    name: "Café americano",
    price: "50",
    currency: "CUP",
    category: "Bebidas",
  },
  {
    id: "p2",
    name: "Pan de casa",
    price: "120",
    currency: "CUP",
    category: "Panadería",
  },
  {
    id: "p3",
    name: "Torta de chocolate",
    price: "200",
    currency: "CUP",
    category: "Postres",
    disponibilidad: "agotado",
  },
];

const campoPrecio = campoDeCodigo("p");
if (!campoPrecio) throw new Error("falta el campo de precio");

/** Las pantallas de una sola decisión: se les exige el tope de líneas. */
const PANTALLAS: Pantalla[] = [
  {
    nombre: "menú principal",
    texto: "¿Qué quieres hacer?",
    botones: MENU,
  },
  {
    nombre: "saludo",
    texto:
      "¡Hola! Soy el asistente de Café Vista. Dime qué necesitas o toca un botón:",
    botones: MENU,
  },
  {
    nombre: "sin vínculo",
    texto:
      "Este chat no está unido a ningún negocio. Pide el código en el panel y mándame /start CODIGO.",
    botones: [[{ text: "Ver el menú", callback_data: "m" }]],
  },
  {
    nombre: "ayuda",
    texto:
      "¿Qué puedo hacer? Elige un grupo.\nCasi todo lo que cambies lo puedes deshacer.",
    botones: ayudaGrupo,
  },
  {
    nombre: "ayuda de un grupo",
    texto: [
      "/carta — Te manda la carta con precios.",
      "/agotado — Marca un producto.",
      "/disponible — Lo vuelve a poner.",
      "/nuevo — Añade productos.",
    ]
      .map((linea) => linea)
      .join("\n"),
    botones: [
      [{ text: "Volver a la ayuda", callback_data: "ayuda" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "no te entendí",
    texto: "No te entendí. Prueba a decírmelo más corto, o toca un botón:",
    botones: [
      [{ text: "Ver carta", callback_data: "cmd:carta" }],
      [{ text: "Marcar agotado", callback_data: "cmd:agotado" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "¿a cuál?",
    texto: preguntaCandidatos("el café"),
    botones: [
      [{ text: "Café americano", callback_data: "i:p1" }],
      [{ text: "Café con leche", callback_data: "i:p2" }],
      [{ text: "Cancelar", callback_data: "z:log1" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "pregunta de un campo",
    texto: preguntaCampo(campoPrecio, "Café americano", "50 CUP"),
    botones: [
      [{ text: "Volver al producto", callback_data: "i:p1" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "menú de alta",
    texto: "¿Cómo quieres añadir productos?",
    botones: [
      [{ text: "Uno a paso, con botones", callback_data: "a" }],
      [{ text: "Varios de una vez, pegando una lista", callback_data: "a:p" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "estado de cocina",
    texto: "Estado cocina: abierta hasta las 22:00.",
    botones: [
      [
        { text: "Abrir cocina", callback_data: "cocina:abrir" },
        { text: "Cerrar 1h", callback_data: "cocina:1h" },
      ],
      [
        { text: "Cerrar 2h", callback_data: "cocina:2h" },
        { text: "Cerrar (indefinido)", callback_data: "cocina:cerrar" },
      ],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "lista de productos por estado",
    texto: "¿Qué se acabó? Toca el producto (1–5 de 12):",
    botones: [
      [{ text: "Café americano", callback_data: "d:agotado:p1" }],
      [
        { text: "Anterior", callback_data: "p:agotado:0" },
        { text: "Siguiente", callback_data: "p:agotado:5" },
      ],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "confirmación de precio",
    texto: "«Café americano» cuesta hoy 50 CUP. ¿Lo cambio a 1500 CUP?",
    botones: [
      [{ text: "Sí, cambiar a 1500 CUP", callback_data: "y:log1" }],
      [{ text: "No, dejarlo en 50 CUP", callback_data: "n:log1" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "resultado con deshacer",
    texto: "Listo: «Café americano» ahora cuesta 1500 CUP.",
    botones: [
      [{ text: "Deshacer", callback_data: "u:log1" }],
      [{ text: "Volver al producto", callback_data: "i:p1" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "límite del pack",
    texto:
      "Entender frases libres no está en tu pack. Si lo quieres, te lo añadimos.",
    botones: [
      [
        {
          text: "Pedirlo por WhatsApp",
          url: "https://wa.me/5355336238",
        },
      ],
      [MENU_PRINCIPAL],
    ],
  },
];

/** Las de datos: se les revisa todo menos el número de líneas. */
const PANTALLAS_DE_DATOS: Pantalla[] = [
  {
    nombre: "carta",
    texto: textoCarta(productos),
    botones: [
      [{ text: "Abrir mi carta", url: "https://laverde.cu/place/cafe" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "ficha de producto",
    texto: textoFichaProducto(productos[0]!, true),
    botones: [
      [{ text: "Marcar disponible", callback_data: "d:disponible:p1" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "plantilla de productos",
    texto: plantillaProductos(),
    botones: [
      [{ text: "Cancelar", callback_data: "z:log1" }],
      [MENU_PRINCIPAL],
    ],
  },
];

test("cada pantalla de decisión cumple las reglas fijas de la fase 4", () => {
  const fallos = PANTALLAS.flatMap((pantalla) => revisarPantalla(pantalla));
  assert.deepEqual(fallos, []);
});

test("las pantallas de datos cumplen las reglas salvo el tope de líneas", () => {
  const fallos = PANTALLAS_DE_DATOS.flatMap((pantalla) =>
    revisarPantalla(pantalla, { maxLineas: Number.POSITIVE_INFINITY }),
  );
  assert.deepEqual(fallos, []);
});

test("las listas de ayuda no pasan de cinco líneas", () => {
  const grupos = [
    ["carta", "stats", "catalogo", "nuevo", "agotado"],
    ["disponible", "abrir", "cerrar", "tasa", "cocina"],
    ["programados", "tarjeta", "sello"],
  ];
  for (const comandos of grupos) {
    const texto = comandos
      .map((comando) => `/${comando} — ${COMANDOS[comando] ?? ""}`)
      .join("\n");
    assert.ok(
      texto.split("\n").length <= MAX_LINEAS_PANTALLA,
      `el grupo ${comandos.join(",")} pasa de ${MAX_LINEAS_PANTALLA} líneas`,
    );
  }
});

test("el revisor detecta cada regla rota", () => {
  const rota = (pantalla: Pantalla, maxLineas?: number) =>
    revisarPantalla(pantalla, maxLineas ? { maxLineas } : undefined).length > 0;

  assert.ok(
    rota({
      nombre: "larga",
      texto: "1\n2\n3\n4\n5\n6",
      botones: [[MENU_PRINCIPAL]],
    }),
  );
  assert.ok(rota({ nombre: "sin salida", texto: "Hola.", botones: [] }));
  assert.ok(
    rota({
      nombre: "flecha",
      texto: "Hola.",
      botones: [[{ text: "← Menú", callback_data: "m" }]],
    }),
  );
  assert.ok(
    rota({
      nombre: "seco",
      texto: "Hola.",
      botones: [[{ text: "Sí", callback_data: "y:1" }]],
    }),
  );
  assert.ok(
    rota({ nombre: "formato", texto: "*Hola.*", botones: [[MENU_PRINCIPAL]] }),
  );
});
