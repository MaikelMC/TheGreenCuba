import assert from "node:assert/strict";
import test from "node:test";
import { migrarCatalogo } from "./catalogo-migracion";
import { ESQUEMA_CATALOGO } from "./catalogo-normalizar";
import { CATALOGO } from "./plans";

/**
 * El catálogo tal como podía estar guardado antes del rediseño: textos libres,
 * `tasaCup` en vez de `tasaRespaldo` y sin `esquema`.
 */
function guardadoViejo(): Record<string, unknown> {
  return {
    tasaCup: 780,
    gratisNombre: "Gratis para siempre · hasta 12 productos",
    modulos: {
      menu_pro: {
        nombre: "Menú Pro",
        lema: "Tu carta, siempre al día",
        usd: 5,
        texto: "QR listo para imprimir\nTodo el Menú Pro\nSoporte por WhatsApp",
        funciones: ["qr_sin_marca", "fotos_ilimitadas"],
      },
      pedidos_reservas: {
        nombre: "Reservas y pedidos",
        lema: "Encargos sin llamadas",
        usd: 8,
        texto: "Pedidos del día\nReservas",
        funciones: ["pedidos", "reservas"],
      },
    },
    packs: {
      esencial: {
        nombre: "Esencial",
        lema: "Presencia y respuestas",
        usd: 13,
        texto: "Tu ficha y el asistente juntos",
        funciones: ["qr_sin_marca", "asistente_telegram"],
      },
    },
  };
}

test("el catálogo viejo pasa al esquema nuevo y conserva lo que valía", () => {
  const migracion = migrarCatalogo(guardadoViejo());

  assert.equal(migracion.yaMigrado, false);
  /* La marca del esquema viaja con lo que se escribe: sin ella la próxima
     lectura volvería a tratarlo como catálogo viejo. */
  assert.equal(migracion.datos.esquema, ESQUEMA_CATALOGO);
  assert.equal(migracion.catalogo.modulos.menu_pro.usd, 5);
  assert.equal(migracion.catalogo.modulos.pedidos_reservas.usd, 8);
  assert.equal(migracion.catalogo.packs.esencial.usd, 13);
  assert.equal(migracion.catalogo.tasaRespaldo, 780);
});

test("los textos libres se retiran del catálogo pero no se pierden", () => {
  const migracion = migrarCatalogo(guardadoViejo());

  assert.equal(migracion.textosRetirados.length, 3);
  assert.ok(
    migracion.textosRetirados.some(
      (t) => t.pieza === "Módulo menu_pro" && t.texto.includes("QR listo"),
    ),
  );
  /* El catálogo nuevo no tiene `texto` en ninguna pieza: lo que incluye cada
     una sale de sus funciones. */
  assert.equal(
    Object.values(migracion.catalogo.modulos).some(
      (m) => "texto" in (m as unknown as Record<string, unknown>),
    ),
    false,
  );
  /* Y el catálogo viejo queda intacto en `anterior`, que es lo que va al
     historial y lo que permite revertir. */
  assert.equal(
    (migracion.anterior as { modulos: { menu_pro: { texto: string } } }).modulos
      .menu_pro.texto,
    "QR listo para imprimir\nTodo el Menú Pro\nSoporte por WhatsApp",
  );
});

test("la migración es idempotente: pasarla dos veces no cambia nada", () => {
  const primera = migrarCatalogo(guardadoViejo());
  const segunda = migrarCatalogo(primera.datos);

  assert.equal(segunda.yaMigrado, true);
  assert.deepEqual(segunda.textosRetirados, []);
  assert.deepEqual(segunda.cambios, []);
  assert.deepEqual(segunda.catalogo, primera.catalogo);
});

test("la tasa de respaldo vieja se conserva y el límite del texto se avisa", () => {
  const migracion = migrarCatalogo(guardadoViejo());

  assert.equal(migracion.catalogo.tasaRespaldo, 780);
  /* El número del texto no se adivina como límite: se avisa en el informe. */
  assert.equal(migracion.catalogo.limiteProductos, CATALOGO.limiteProductos);
  assert.ok(
    migracion.cambios.some(
      (c) => c.includes("12 productos") && c.includes("límite"),
    ),
    `cambios: ${migracion.cambios.join(" | ")}`,
  );
});

test("sin catálogo guardado se parte del de fábrica", () => {
  const migracion = migrarCatalogo(null);
  assert.equal(migracion.yaMigrado, false);
  assert.deepEqual(migracion.catalogo, CATALOGO);
  assert.equal(migracion.textosRetirados.length, 0);
});
