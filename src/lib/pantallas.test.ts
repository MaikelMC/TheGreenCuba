import assert from "node:assert/strict";
import test from "node:test";
import {
  campoDeCodigo,
  COMANDOS,
  plantillaProductos,
  preguntaCampo,
  paginasCarta,
  preguntaCandidatos,
  textoCarta,
  textoFichaProducto,
  type ItemCarta,
} from "./asistente";
import { ICONO } from "./estilo-bot";
import {
  MAX_LINEAS_PANTALLA,
  revisarPantalla,
  type BotonPantalla,
  type Pantalla,
} from "./pantallas";

/**
 * Pinta cada tipo de pantalla del bot y lo pasa por las reglas fijas de la fase
 * 4 (`pantallas.ts`), más la del estilo: cada pantalla abre con su emoji.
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
    { text: `${ICONO.carta} Ver mi carta`, callback_data: "cmd:carta" },
    { text: `${ICONO.stats} Mis estadísticas`, callback_data: "cmd:stats" },
  ],
  [
    {
      text: `${ICONO.catalogo} Editar mi catálogo`,
      callback_data: "cmd:catalogo",
    },
  ],
  [{ text: `${ICONO.nuevo} Añadir productos`, callback_data: "cmd:nuevo" }],
  [
    { text: `${ICONO.agotado} Marcar agotado`, callback_data: "cmd:agotado" },
    {
      text: `${ICONO.disponible} Marcar disponible`,
      callback_data: "cmd:disponible",
    },
  ],
  [
    { text: `${ICONO.abrir} Abrir hoy`, callback_data: "cmd:abrir" },
    { text: `${ICONO.cerrar} Cerrar hoy`, callback_data: "cmd:cerrar" },
  ],
];

const MENU_PRINCIPAL: BotonPantalla = {
  text: `${ICONO.menu} Menú principal`,
  callback_data: "m",
};

const ayudaGrupo: BotonPantalla[][] = [
  [
    { text: `${ICONO.carta} Carta`, callback_data: "ayuda:carta" },
    { text: `${ICONO.stats} Negocio`, callback_data: "ayuda:negocio" },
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
    texto: `${ICONO.menu} ¿Qué quieres hacer?`,
    botones: MENU,
  },
  {
    nombre: "saludo",
    texto: `${ICONO.saludo} ¡Hola! Soy el asistente de Café Vista.\nDime qué necesitas o toca un botón:`,
    botones: MENU,
  },
  {
    nombre: "sin vínculo",
    texto: `${ICONO.enlace} Este chat no está unido a ningún negocio. Pide el código en el panel y mándame /start CODIGO.`,
    botones: [[{ text: `${ICONO.menu} Ver el menú`, callback_data: "m" }]],
  },
  {
    nombre: "ayuda",
    texto: `${ICONO.ayuda} ¿Qué puedo hacer?\nElige un grupo. Casi todo se deshace.`,
    botones: ayudaGrupo,
  },
  {
    nombre: "ayuda de un grupo",
    texto: [
      "/carta — Te manda la carta con precios.",
      "/agotado — Marca un producto.",
      "/disponible — Lo vuelve a poner.",
      "/nuevo — Añade productos.",
    ].join("\n"),
    botones: [
      [{ text: `${ICONO.volver} Volver a la ayuda`, callback_data: "ayuda" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "no te entendí",
    texto: `${ICONO.noEntendi} No te entendí. Prueba «se acabó pan» o «pon café a 30», o toca un botón:`,
    botones: [
      [{ text: `${ICONO.carta} Ver carta`, callback_data: "cmd:carta" }],
      [
        {
          text: `${ICONO.agotado} Marcar agotado`,
          callback_data: "cmd:agotado",
        },
      ],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "¿a cuál?",
    texto: preguntaCandidatos("el café"),
    botones: [
      [{ text: "Café americano", callback_data: "i:p1" }],
      [{ text: "Café con leche", callback_data: "i:p2" }],
      [{ text: `${ICONO.volver} Cancelar`, callback_data: "z:log1" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "pregunta de un campo",
    texto: preguntaCampo(campoPrecio, "Café americano", "50 CUP"),
    botones: [
      [{ text: `${ICONO.volver} Volver al producto`, callback_data: "i:p1" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "menú de alta",
    texto: `${ICONO.nuevo} ¿Cómo quieres añadir productos?`,
    botones: [
      [{ text: "Uno a paso, con botones", callback_data: "a" }],
      [{ text: "Varios de una vez, pegando una lista", callback_data: "a:p" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "estado de cocina",
    texto: `${ICONO.cocina} Cocina: abierta hasta las 22:00.`,
    botones: [
      [
        { text: `${ICONO.abrir} Abrir cocina`, callback_data: "cocina:abrir" },
        { text: `${ICONO.cerrar} Cerrar 1 hora`, callback_data: "cocina:1h" },
      ],
      [
        { text: `${ICONO.cerrar} Cerrar 2 horas`, callback_data: "cocina:2h" },
        {
          text: `${ICONO.cerrar} Sin hora de vuelta`,
          callback_data: "cocina:cerrar",
        },
      ],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "lista de productos por estado",
    texto: `${ICONO.agotado} ¿Qué se acabó? Toca uno (1–5 de 12):`,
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
    texto: `${ICONO.precio} «Café americano» cuesta hoy 50 CUP. ¿Lo cambio a 1500 CUP?`,
    botones: [
      [{ text: "Sí, cambiar a 1500 CUP", callback_data: "y:log1" }],
      [{ text: "No, dejarlo en 50 CUP", callback_data: "n:log1" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "resultado con deshacer",
    texto: `${ICONO.listo} Listo: «Café americano» ahora cuesta 1500 CUP.`,
    botones: [
      [{ text: `${ICONO.deshacer} Deshacer`, callback_data: "u:log1" }],
      [{ text: `${ICONO.volver} Volver al producto`, callback_data: "i:p1" }],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "límite del pack",
    texto: `${ICONO.aviso} Entender frases libres no está en tu pack. Si lo quieres, te lo añadimos.`,
    botones: [
      [
        {
          text: `${ICONO.whatsapp} Pedirlo por WhatsApp`,
          url: "https://wa.me/5355336238",
        },
      ],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "estadísticas",
    texto: `${ICONO.stats} Tu ficha, hoy\n${ICONO.vistas} 120 visitas · ${ICONO.guardados} 8 guardados\n${ICONO.resenas} 5 reseñas · ${ICONO.fotos} 3 fotos`,
    botones: [[MENU_PRINCIPAL]],
  },
  {
    nombre: "tarjeta de cliente frecuente",
    texto: `${ICONO.tarjeta} Tarjeta de 512••••67\n${ICONO.sello} 3 de 10 sellos · ciclo 2\n• 5 · café gratis · faltan 2`,
    botones: [[MENU_PRINCIPAL]],
  },
];

/** Las de datos: se les revisa todo menos el número de líneas. */
const PANTALLAS_DE_DATOS: Pantalla[] = [
  {
    nombre: "carta",
    texto: paginasCarta(productos, 1_000)[0] ?? "",
    botones: [
      [{ text: `${ICONO.carta} Ver el resto`, callback_data: "ca:1" }],
      [
        {
          text: `${ICONO.enlace} Abrir mi carta`,
          url: "https://laverde.cu/place/cafe",
        },
      ],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "ficha de producto",
    texto: textoFichaProducto(productos[0]!, true),
    botones: [
      [
        {
          text: `${ICONO.disponible} Marcar disponible`,
          callback_data: "d:disponible:p1",
        },
      ],
      [MENU_PRINCIPAL],
    ],
  },
  {
    nombre: "plantilla de productos",
    texto: plantillaProductos(),
    botones: [
      [{ text: `${ICONO.volver} Cancelar`, callback_data: "z:log1" }],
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

test("la carta no repite descripciones ni separa un producto en dos líneas", () => {
  const texto = textoCarta([
    {
      name: "Pan de casa",
      description: "Masa madre",
      price: "120",
      currency: "CUP",
    },
    { name: "Café", price: "50", currency: "CUP" },
  ]);
  assert.doesNotMatch(texto, /Masa madre/);
  assert.match(texto, /• Pan de casa — 120 CUP/);
});

test("un producto agotado se ve en su línea", () => {
  const texto = textoCarta([
    {
      name: "Torta",
      price: "200",
      currency: "CUP",
      disponibilidad: "agotado",
    },
  ]);
  assert.match(texto, /• Torta — 200 CUP · 🚫 agotado/);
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
      texto: `${ICONO.menu} 1\n2\n3\n4\n5\n6`,
      botones: [[MENU_PRINCIPAL]],
    }),
  );
  assert.ok(
    rota({ nombre: "sin salida", texto: `${ICONO.menu} Hola.`, botones: [] }),
  );
  assert.ok(
    rota({
      nombre: "flecha",
      texto: `${ICONO.menu} Hola.`,
      botones: [[{ text: "← Menú", callback_data: "m" }]],
    }),
  );
  assert.ok(
    rota({
      nombre: "seco",
      texto: `${ICONO.menu} Hola.`,
      botones: [[{ text: "Sí", callback_data: "y:1" }]],
    }),
  );
  assert.ok(
    rota({
      nombre: "formato",
      texto: "*Hola.*",
      botones: [[MENU_PRINCIPAL]],
    }),
  );
  assert.ok(
    rota({
      nombre: "sin emoji",
      texto: "Hola.",
      botones: [[MENU_PRINCIPAL]],
    }),
  );
});
