import assert from "node:assert/strict";
import { test } from "node:test";
import {
  barraDe,
  categoriaConSecundaria,
  diasParaReservar,
  diasQueAbre,
  pestanaDeUrl,
  pestanasDe,
  type ContextoBarra,
} from "@/lib/ficha/estructura";
import { ARQUETIPOS, type Arquetipo } from "@/lib/ficha/tipos";
import {
  canalDe,
  hrefCanal,
  mensajeApartar,
  mensajeCita,
  mensajePresupuesto,
  mensajeReservaMesa,
} from "@/lib/ficha/whatsapp";

const URL_FICHA = "https://laverde.app/santiago-de-cuba/cafe-catedral";

/* ── Mensajes ───────────────────────────────────────────────────────────── */

test("reserva: nombre, personas, día, hora y enlace", () => {
  assert.equal(
    mensajeReservaMesa({ negocio: "Café Catedral", personas: 2, dia: "Hoy", hora: "Esta tarde", url: URL_FICHA }),
    `Hola, Café Catedral. Quiero reservar mesa para 2, hoy, esta tarde. Lo vi en La Verde: ${URL_FICHA}`,
  );
});

test("apartar, cita y presupuesto llevan lo elegido", () => {
  assert.equal(
    mensajeApartar({ negocio: "Ventas Garzón", productos: ["Aceite vegetal 1 L", "Arroz 1 kg"], url: URL_FICHA }),
    `Hola, Ventas Garzón. ¿Me apartan esto?: Aceite vegetal 1 L, Arroz 1 kg. Lo vi en La Verde: ${URL_FICHA}`,
  );
  assert.equal(
    mensajeCita({
      negocio: "elitoBarber",
      servicios: [{ nombre: "Corte", duracionMin: 30 }, { nombre: "Barba", duracionMin: 15 }],
      dia: "Hoy",
      franja: "Tarde",
      url: URL_FICHA,
    }),
    `Hola, elitoBarber. Quiero cita para Corte + Barba (45 min), hoy por la tarde. Lo vi en La Verde: ${URL_FICHA}`,
  );
  /* Sin duraciones no se inventa una. */
  assert.ok(!mensajeCita({ negocio: "X", servicios: [{ nombre: "Corte" }], dia: "Mañana", franja: "Noche", url: URL_FICHA }).includes("min"));
  assert.equal(
    mensajePresupuesto({ negocio: "TecnoFix", equipo: "Móvil", problema: "no carga ", url: URL_FICHA }),
    `Hola, TecnoFix. Necesito presupuesto para un móvil: no carga. Lo vi en La Verde: ${URL_FICHA}`,
  );
  assert.ok(mensajePresupuesto({ negocio: "T", equipo: "Lavadora", problema: "", url: URL_FICHA }).includes("para una lavadora."));
  assert.ok(mensajePresupuesto({ negocio: "T", equipo: "Otro", problema: "x", url: URL_FICHA }).includes("presupuesto: x"));
});

test("canal: WhatsApp, si no teléfono, si no nada", () => {
  assert.deepEqual(canalDe({ whatsapp: "https://wa.me/5351234567", telefono: "22 123456" }), { tipo: "whatsapp", numero: "5351234567" });
  assert.deepEqual(canalDe({ whatsapp: "+53 5 123 4567" }), { tipo: "whatsapp", numero: "5351234567" });
  assert.deepEqual(canalDe({ whatsapp: "", telefono: "+53 22 123456" }), { tipo: "telefono", numero: "+5322123456" });
  assert.equal(canalDe({}), null);
  assert.equal(hrefCanal({ tipo: "whatsapp", numero: "535" }, "a b"), "https://wa.me/535?text=a%20b");
  assert.equal(hrefCanal({ tipo: "telefono", numero: "+535" }, "a"), "tel:+535");
  assert.equal(hrefCanal(null, "a"), "");
});

/* ── Pestañas ───────────────────────────────────────────────────────────── */

test("las pestañas sin contenido no salen; Todo, Reseñas e Información siempre", () => {
  const vacio = { catalogo: false, fotos: false, trabajos: false };
  for (const a of ARQUETIPOS) {
    assert.deepEqual(
      pestanasDe(a, vacio).map((p) => p.clave),
      ["todo", "resenas", "info"],
      a,
    );
  }
  const lleno = { catalogo: true, fotos: true, trabajos: true };
  assert.deepEqual(pestanasDe("pedir_comida", lleno).map((p) => p.label), ["Todo", "Menú", "Fotos", "Reseñas", "Información"]);
  assert.deepEqual(pestanasDe("plan", lleno).map((p) => p.label), ["Todo", "Carta", "Ambiente", "Reseñas", "Información"]);
  assert.deepEqual(pestanasDe("presupuesto", lleno).map((p) => p.label), ["Todo", "Precios", "Trabajos", "Reseñas", "Información"]);
});

test("la pestaña de la URL vale solo si existe en esta ficha", () => {
  const p = pestanasDe("comer_local", { catalogo: true, fotos: false, trabajos: false });
  assert.equal(pestanaDeUrl("carta", p), "carta");
  assert.equal(pestanaDeUrl("fotos", p), "todo");
  assert.equal(pestanaDeUrl("menu", p), "todo");
  assert.equal(pestanaDeUrl(null, p), "todo");
});

/* ── Barra ──────────────────────────────────────────────────────────────── */

function ctx(arquetipo: Arquetipo, extra: Partial<ContextoBarra> = {}): ContextoBarra {
  return {
    arquetipo,
    canal: "whatsapp",
    ubicacion: true,
    catalogo: true,
    seleccion: { cuenta: 0 },
    ...extra,
  };
}

test("pedir comida: invita al menú y luego resume el pedido", () => {
  assert.deepEqual(barraDe(ctx("pedir_comida", { aDomicilio: true, tiempoEntrega: { min: 20, max: 45 } })), {
    dato: "A domicilio · 20–45 min",
    linea: "Elige del menú",
    boton: "Ver menú",
    accion: { tipo: "pestana", pestana: "menu" },
  });
  assert.deepEqual(barraDe(ctx("pedir_comida", { seleccion: { cuenta: 2, total: "4,900 CUP" } })), {
    dato: "2 productos",
    linea: "4,900 CUP",
    boton: "Ver pedido",
    accion: { tipo: "ver_pedido" },
  });
});

test("comer en el local y plan: reservar; sin canal, cómo llegar", () => {
  const local = barraDe(ctx("comer_local", { estado: "Abierto · cierra a las 18:00", especial: { titulo: "Ropa vieja" } }))!;
  assert.equal(local.dato, "Abierto · cierra a las 18:00");
  assert.equal(local.linea, "Especial de hoy");
  assert.deepEqual(local.accion, { tipo: "hoja", hoja: "reservar" });

  const noche = barraDe(ctx("plan", { especial: { titulo: "Noche de salsa", desde: "22:00" }, entrada: "500 CUP" }))!;
  assert.equal(noche.dato, "Esta noche · desde las 22:00");
  assert.equal(noche.linea, "Entrada 500 CUP");
  const sinEspecial = barraDe(ctx("plan", { estado: "Abre hoy a las 22:00", diasQueAbre: "Vie y sáb" }))!;
  assert.equal(sinEspecial.dato, "Abre hoy a las 22:00");
  assert.equal(sinEspecial.linea, "Vie y sáb");

  assert.deepEqual(barraDe(ctx("comer_local", { canal: null }))!.accion, { tipo: "como_llegar" });
  assert.equal(barraDe(ctx("comer_local", { canal: null, ubicacion: false })), null);
});

test("comprar: aparta y luego envía", () => {
  const antes = barraDe(ctx("comprar", { recoger: true, aDomicilio: true }))!;
  assert.equal(antes.dato, "Recoger en tienda o a domicilio");
  assert.equal(antes.boton, "Ver productos");
  const despues = barraDe(ctx("comprar", { seleccion: { cuenta: 3 } }))!;
  assert.equal(despues.dato, "3 productos apartados");
  assert.deepEqual(despues.accion, { tipo: "enviar" });
});

test("cita: elige servicio y luego pide la cita con duración y cuándo", () => {
  assert.equal(barraDe(ctx("cita", { conCita: true, sinCita: true }))!.dato, "Con cita o sin cita");
  const despues = barraDe(ctx("cita", { seleccion: { cuenta: 2, nombres: ["Corte", "Barba"], minutos: 45, cuando: "Hoy por la tarde" } }))!;
  assert.equal(despues.dato, "Corte + Barba · 45 min");
  assert.equal(despues.linea, "Hoy por la tarde");
  assert.equal(despues.boton, "Pedir cita");
});

test("presupuesto y básica abren su canal; con teléfono, Llamar", () => {
  const p = barraDe(ctx("presupuesto", { respondeEn: "1 hora" }))!;
  assert.equal(p.dato, "Sin compromiso · responde en 1 hora");
  assert.deepEqual(p.accion, { tipo: "hoja", hoja: "presupuesto" });
  assert.deepEqual(barraDe(ctx("basica")), {
    dato: "Responde por WhatsApp",
    linea: "Escríbele y pregunta",
    boton: "Escribir",
    accion: { tipo: "contactar" },
  });
  assert.equal(barraDe(ctx("basica", { canal: "telefono" }))!.boton, "Llamar");
});

test("ninguna barra ofrece enviar sin canal", () => {
  for (const a of ARQUETIPOS) {
    const b = barraDe(ctx(a, { canal: null, seleccion: { cuenta: 2, nombres: ["x"] } }));
    if (a === "pedir_comida") continue; // el carrito tiene su propio canal (el del pedido)
    assert.ok(!b || (b.accion.tipo !== "enviar" && b.accion.tipo !== "contactar" && b.accion.tipo !== "hoja"), a);
  }
});

test("días que abre y días para reservar", () => {
  const franja = [{ abre: "22:00", cierra: "03:00" }];
  const noche = { semana: { vie: franja, sab: franja } };
  assert.equal(diasQueAbre(noche), "Vie y sáb");
  assert.equal(diasQueAbre(null), null);
  // Jueves 2026-12-10: abre mañana (viernes) y el sábado.
  const jueves = { dia: 4, fecha: "2026-12-10" };
  assert.deepEqual(diasParaReservar(noche, jueves, true), [
    { label: "Mañana", fecha: "2026-12-11" },
    { label: "Sábado", fecha: "2026-12-12" },
  ]);
  // Sin horario, o fuera de la noche: Hoy, Mañana y Otro día.
  assert.deepEqual(
    diasParaReservar(null, jueves, true).map((d) => d.label),
    ["Hoy", "Mañana", "Otro día"],
  );
  assert.equal(diasParaReservar(noche, jueves, false)[2]!.fecha, null);
});

test("la secundaria solo entra en el subtítulo si aporta", () => {
  assert.equal(categoriaConSecundaria("Cafetería", "cafeteria", "bar"), "Cafetería y bar");
  assert.equal(categoriaConSecundaria("Cafetería", "cafeteria", null), "Cafetería");
  assert.equal(categoriaConSecundaria("Cafetería", "cafeteria", "cafeteria"), "Cafetería");
  assert.equal(categoriaConSecundaria("Cafetería y bar", "cafeteria", "bar"), "Cafetería y bar");
  assert.equal(categoriaConSecundaria("Bar", "bar", "otro"), "Bar");
});

test("apartar y cita: la barra resume lo elegido y envía", () => {
  const apartar = barraDe(ctx("comprar", { seleccion: { cuenta: 2 } }))!;
  assert.deepEqual(
    [apartar.dato, apartar.linea, apartar.boton, apartar.accion],
    ["2 productos apartados", "Pregunta y aparta", "Enviar", { tipo: "enviar" }],
  );
  const cita = barraDe(
    ctx("cita", {
      seleccion: { cuenta: 2, nombres: ["Corte", "barba"], minutos: 45, cuando: "Hoy por la tarde" },
    }),
  )!;
  assert.deepEqual(
    [cita.dato, cita.linea, cita.boton],
    ["Corte + barba · 45 min", "Hoy por la tarde", "Pedir cita"],
  );
  // Sin elegir nada, invitan a ver el catálogo.
  assert.equal(barraDe(ctx("comprar"))!.boton, "Ver productos");
  assert.equal(barraDe(ctx("cita"))!.boton, "Ver servicios");
});

test("sin función contratada la plantilla cae a su versión sencilla", () => {
  // Sin pedidos: la barra de comida a domicilio escribe por el canal, sin carrito.
  const sinPedidos = barraDe(ctx("pedir_comida", { pedidos: false, aDomicilio: true }))!;
  assert.deepEqual([sinPedidos.boton, sinPedidos.accion], ["Escribir", { tipo: "contactar" }]);
  assert.equal(barraDe(ctx("pedir_comida", { pedidos: true, aDomicilio: true }))!.boton, "Ver menú");
  // Sin pedidos ni canal: no hay nada que enviar, queda cómo llegar.
  assert.deepEqual(barraDe(ctx("pedir_comida", { pedidos: false, canal: null }))!.accion, { tipo: "como_llegar" });
  // Sin catálogo: las pestañas de catálogo desaparecen y la barra no manda a una pestaña que no existe.
  const sinCatalogo = { catalogo: false, fotos: false, trabajos: false };
  for (const a of ["comprar", "cita", "comer_local"] as const) {
    assert.ok(pestanasDe(a, sinCatalogo).every((p) => !["productos", "servicios", "carta"].includes(p.clave)), a);
  }
  assert.notEqual(barraDe(ctx("comprar", { catalogo: false }))!.accion.tipo, "pestana");
  assert.notEqual(barraDe(ctx("cita", { catalogo: false }))!.accion.tipo, "pestana");
  // Sin canal: apartar y cita no ofrecen enviar aunque haya algo elegido.
  assert.equal(barraDe(ctx("comprar", { canal: null, seleccion: { cuenta: 1 } }))!.boton, "Ver productos");
  // Sin reservas por sistema, reservar sigue siendo la hoja (envía por WhatsApp); sin canal, no hay barra de reserva.
  assert.deepEqual(barraDe(ctx("comer_local"))!.accion, { tipo: "hoja", hoja: "reservar" });
  assert.deepEqual(barraDe(ctx("comer_local", { canal: null }))!.accion, { tipo: "como_llegar" });
});
