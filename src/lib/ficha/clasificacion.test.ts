import assert from "node:assert/strict";
import { test } from "node:test";
import {
  capacidadesDe,
  categoriasVisibles,
  conteoPorCategoria,
  enCategoria,
  normalizarEtiquetas,
  planearMigracion,
  schemaDe,
  validarClasificacion,
  type DatosCapacidades,
  type FilaClasificacion,
} from "@/lib/ficha/clasificacion";

test("fuera de «otro» la principal es siempre la del tipo", () => {
  const r = validarClasificacion({ tipo: "belleza", principal: "otro" });
  assert.deepEqual(r, { ok: true, valor: { tipo: "belleza", principal: "belleza", secundaria: null } });
  const m = validarClasificacion({ tipo: "mipyme" });
  assert.equal(m.ok && m.valor.principal, "tienda");
});

test("«otro» elige principal y cualquier secundaria distinta", () => {
  assert.equal(validarClasificacion({ tipo: "otro" }).ok, false);
  const r = validarClasificacion({ tipo: "otro", principal: "servicio", secundaria: "tienda" });
  assert.deepEqual(r, { ok: true, valor: { tipo: "otro", principal: "servicio", secundaria: "tienda" } });
  assert.equal(validarClasificacion({ tipo: "otro", principal: "servicio", secundaria: "servicio" }).ok, false);
});

test("la secundaria tiene que estar entre las permitidas del tipo", () => {
  assert.equal(validarClasificacion({ tipo: "cafeteria", secundaria: "bar" }).ok, true);
  assert.equal(validarClasificacion({ tipo: "cafeteria", secundaria: "belleza" }).ok, false);
  assert.equal(validarClasificacion({ tipo: "belleza", secundaria: "servicio" }).ok, false);
  assert.equal(validarClasificacion({ tipo: "cafeteria", secundaria: "cafeteria" }).ok, false);
  assert.equal(validarClasificacion({ tipo: "cafeteria", secundaria: "inventada" }).ok, false);
  assert.equal(validarClasificacion({ tipo: "cafeteria", secundaria: "" }).ok, true);
  assert.equal(validarClasificacion({ tipo: "hospedaje" }).ok, false);
});

test("etiquetas: minúsculas, sin repetidas, cinco como mucho", () => {
  assert.deepEqual(
    normalizarEtiquetas([" Pizza ", "pizza", "Tacos", 3, "", "dulces", "jugos", "helados", "sushi"]),
    ["pizza", "tacos", "dulces", "jugos", "helados"],
  );
  assert.deepEqual(normalizarEtiquetas("pizza"), []);
});

test("schema.org de belleza afina por etiqueta", () => {
  assert.equal(schemaDe("belleza"), "BeautySalon");
  assert.equal(schemaDe("belleza", ["barbería"]), "HairSalon");
  assert.equal(schemaDe("belleza", ["uñas"]), "NailSalon");
  assert.equal(schemaDe("vida_nocturna"), "NightClub");
  assert.equal(schemaDe("ropa"), "ClothingStore");
});

const BASE: DatosCapacidades = {
  tipo: "comida_domicilio",
  entrega: null,
  comoAtiende: null,
  comoComprar: null,
  energiaRespaldo: null,
  payments: [],
  reservaHabilitada: false,
};

test("capacidades: sin datos, ninguna", () => {
  const c = capacidadesDe(BASE);
  assert.ok(Object.values(c).every((v) => v === false));
});

test("capacidades salen de los datos", () => {
  const c = capacidadesDe({
    ...BASE,
    entrega: { domicilio: true, costo: { modo: "consultar" }, tiempo: { min: 20, max: 45 } } as DatosCapacidades["entrega"],
    energiaRespaldo: "planta",
    payments: ["CUP", "USD", "transfer"],
    reservaHabilitada: true,
  });
  assert.equal(c.aDomicilio, true);
  assert.equal(c.aceptaCup, true);
  assert.equal(c.aceptaUsd, true);
  assert.equal(c.aceptaTransferencia, true);
  assert.equal(c.tienePlanta, true);
  assert.equal(c.haceReservas, true);
  assert.equal(capacidadesDe({ ...BASE, energiaRespaldo: "inversor" }).tienePlanta, false);
});

test("con cita, sin cita y a domicilio solo en los arquetipos que atienden", () => {
  const atiende = { conCita: true, sinCita: true, aDomicilio: true };
  const belleza = capacidadesDe({ ...BASE, tipo: "belleza", comoAtiende: atiende });
  assert.deepEqual([belleza.conCita, belleza.sinCita, belleza.vaADomicilio], [true, true, true]);
  const tecnico = capacidadesDe({ ...BASE, tipo: "servicio_tecnico", comoAtiende: atiende });
  assert.deepEqual([tecnico.conCita, tecnico.vaADomicilio], [false, true]);
  const cafe = capacidadesDe({ ...BASE, tipo: "cafeteria", comoAtiende: atiende });
  assert.equal(cafe.vaADomicilio, false);
  const tienda = capacidadesDe({ ...BASE, tipo: "mipyme", comoComprar: { recoger: true, apartar: false } });
  assert.equal(tienda.recogerEnTienda, true);
});

test("una categoría sin negocios o apagada no se muestra, y se respeta el orden", () => {
  const cats = [
    { clave: "tienda", visible: true, orden: 3 },
    { clave: "cafeteria", visible: true, orden: 1 },
    { clave: "playa", visible: true, orden: 2 },
    { clave: "bar", visible: false, orden: 0 },
  ];
  const conteo = new Map([["tienda", 1], ["cafeteria", 9], ["bar", 4]]);
  assert.deepEqual(categoriasVisibles(cats, conteo).map((c) => c.clave), ["cafeteria", "tienda"]);
});

test("un negocio con secundaria sale en los dos chips", () => {
  const cafeBar = { categoria: "cafeteria", categoriaSecundaria: "bar", tipoNegocio: "cafeteria" as const };
  assert.equal(enCategoria(cafeBar, "cafeteria"), true);
  assert.equal(enCategoria(cafeBar, "bar"), true);
  assert.equal(enCategoria(cafeBar, "restaurante"), false);
});

test("«Comida a domicilio» recoge cafeterías y restaurantes que reparten", () => {
  const reparte = { categoria: "restaurante", tipoNegocio: "restaurante" as const, capacidades: { aDomicilio: true } };
  const noReparte = { ...reparte, capacidades: { aDomicilio: false } };
  const tienda = { categoria: "tienda", tipoNegocio: "mipyme" as const, capacidades: { aDomicilio: true } };
  assert.equal(enCategoria(reparte, "comida-a-domicilio"), true);
  assert.equal(enCategoria(noReparte, "comida-a-domicilio"), false);
  assert.equal(enCategoria(tienda, "comida-a-domicilio"), false);
  const conteo = conteoPorCategoria([reparte, noReparte, tienda], ["comida-a-domicilio", "restaurante", "playa"]);
  assert.deepEqual([...conteo], [["comida-a-domicilio", 1], ["restaurante", 2], ["playa", 0]]);
});

/* Los casos reales de producción (informe, sección 2.3), sin nombres. */
const FILAS: FilaClasificacion[] = [
  { id: "a", nombre: "Barbería en Otro", tipo: "belleza", principal: "otro", secundaria: null },
  { id: "b", nombre: "Barbería en Servicio", tipo: "belleza", principal: "servicio", secundaria: null },
  { id: "c", nombre: "Restaurante en Domicilio", tipo: "restaurante", principal: "comida-a-domicilio", secundaria: null },
  { id: "d", nombre: "Sin tipo en Discoteca", tipo: null, principal: "discoteca", secundaria: null },
  { id: "e", nombre: "Otro en Servicio", tipo: "otro", principal: "servicio", secundaria: null },
  { id: "f", nombre: "Tienda en Mercado", tipo: "mipyme", principal: "mercado", secundaria: null },
  { id: "g", nombre: "Cafetería bien", tipo: "cafeteria", principal: "cafeteria", secundaria: null },
  { id: "h", nombre: "Dudosa", tipo: "comida_domicilio", principal: "cafeteria", secundaria: null },
];

test("la migración corrige lo seguro y deja pendiente lo dudoso", () => {
  const plan = planearMigracion(FILAS, { h: { pendiente: "P1" } });
  const por = new Map(plan.cambios.map((c) => [c.negocioId, c.despues]));

  assert.deepEqual(por.get("a"), { tipo: "belleza", principal: "belleza", secundaria: null });
  assert.deepEqual(por.get("b"), { tipo: "belleza", principal: "belleza", secundaria: null });
  assert.deepEqual(por.get("c"), { tipo: "restaurante", principal: "restaurante", secundaria: "comida-a-domicilio" });
  assert.deepEqual(por.get("d"), { tipo: null, principal: "vida-nocturna", secundaria: null });
  assert.deepEqual(por.get("f"), { tipo: "mipyme", principal: "tienda", secundaria: null });
  assert.equal(por.has("e"), false);
  assert.equal(por.has("g"), false);
  assert.equal(por.has("h"), false);
  assert.deepEqual(plan.pendientes.map((p) => p.negocioId).sort(), ["d", "e", "h"]);
  assert.match(plan.cambios.find((c) => c.negocioId === "a")!.motivo, /se descarta/);
});

test("la migración es idempotente", () => {
  const decisiones = { h: { pendiente: "P1" } } as const;
  const primera = planearMigracion(FILAS, decisiones);
  const aplicadas = FILAS.map((f) => {
    const c = primera.cambios.find((x) => x.negocioId === f.id);
    return c ? { ...f, ...c.despues } : f;
  });
  assert.deepEqual(planearMigracion(aplicadas, decisiones).cambios, []);
});

test("una decisión a mano manda", () => {
  const plan = planearMigracion(FILAS, { h: { tipo: "comida_domicilio", secundaria: null } });
  const h = plan.cambios.find((c) => c.negocioId === "h")!;
  assert.deepEqual(h.despues, { tipo: "comida_domicilio", principal: "comida-a-domicilio", secundaria: null });
  const e = planearMigracion(FILAS, { e: { tipo: "otro", principal: "tienda" } }).cambios.find((c) => c.negocioId === "e")!;
  assert.equal(e.despues.principal, "tienda");
});
