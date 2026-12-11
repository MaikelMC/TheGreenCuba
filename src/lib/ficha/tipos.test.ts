import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ARQUETIPOS,
  CATEGORIAS,
  RECETAS,
  TIPOS,
  arquetipoDe,
  categoriaVigente,
  esTipoNegocio,
  familiaDe,
  normalizarModulos,
  posicionPortada,
  TIPOS_NEGOCIO,
} from "@/lib/ficha/tipos";

test("los 10 tipos son válidos y los viejos no", () => {
  assert.equal(TIPOS_NEGOCIO.length, 10);
  for (const tipo of TIPOS_NEGOCIO) assert.equal(esTipoNegocio(tipo), true);
  for (const viejo of ["dulceria", "hospedaje", "taller", "ferreteria", "clases", "transporte", "eventos"]) {
    assert.equal(esTipoNegocio(viejo), false, viejo);
  }
  assert.equal(esTipoNegocio(null), false);
});

test("arquetipoDe da la plantilla de cada tipo", () => {
  assert.equal(arquetipoDe("comida_domicilio"), "pedir_comida");
  assert.equal(arquetipoDe("cafeteria"), "comer_local");
  assert.equal(arquetipoDe("restaurante"), "comer_local");
  assert.equal(arquetipoDe("bar"), "comer_local");
  assert.equal(arquetipoDe("vida_nocturna"), "plan");
  assert.equal(arquetipoDe("belleza"), "cita");
  assert.equal(arquetipoDe("mipyme"), "comprar");
  assert.equal(arquetipoDe("ropa"), "comprar");
  assert.equal(arquetipoDe("servicio_tecnico"), "presupuesto");
  assert.equal(arquetipoDe("otro"), "basica");
  assert.equal(arquetipoDe(null), "basica");
});

test("cada tipo apunta a categorías que existen y cada arquetipo tiene receta", () => {
  for (const tipo of TIPOS_NEGOCIO) {
    const { categoria, secundarias } = TIPOS[tipo];
    if (categoria) assert.ok(CATEGORIAS.includes(categoria), `${tipo}: ${categoria}`);
    if (secundarias !== "todas") {
      for (const s of secundarias) {
        assert.ok(CATEGORIAS.includes(s), `${tipo}: ${s}`);
        assert.notEqual(s, categoria);
      }
    }
  }
  for (const a of ARQUETIPOS) {
    assert.equal(RECETAS[a].pestanas[0], "todo");
    assert.ok(RECETAS[a].pestanas.includes("info"));
  }
  assert.equal(CATEGORIAS.length, 13);
});

test("las claves fusionadas llevan a la vigente", () => {
  assert.equal(categoriaVigente("mercado"), "tienda");
  assert.equal(categoriaVigente("discoteca"), "vida-nocturna");
  assert.equal(categoriaVigente("cafeteria"), "cafeteria");
  assert.equal(categoriaVigente("pizzerias"), null);
  assert.equal(categoriaVigente(null), null);
});

test("familiaDe sigue respondiendo mientras haya lectores viejos", () => {
  assert.equal(familiaDe("cafeteria"), "cafeteria_restaurante");
  assert.equal(familiaDe("vida_nocturna"), "cafeteria_restaurante");
  assert.equal(familiaDe("comida_domicilio"), "comida_domicilio");
  assert.equal(familiaDe("ropa"), "tienda_mipyme");
  assert.equal(familiaDe("servicio_tecnico"), "servicios");
  assert.equal(familiaDe("otro"), "servicios");
});

test("los módulos se desduplican y se descarta lo desconocido", () => {
  assert.deepEqual(
    normalizarModulos(["domicilio", "local", "domicilio", "inventado"]),
    ["domicilio", "local"],
  );
  assert.deepEqual(normalizarModulos("domicilio"), []);
  assert.deepEqual(normalizarModulos(undefined), []);
});

test("el encuadre se traduce a object-position", () => {
  assert.equal(posicionPortada("arriba"), "center top");
  assert.equal(posicionPortada("abajo"), "center bottom");
  assert.equal(posicionPortada(null), "center center");
});

test("las URL de las categorías fusionadas redirigen con 301 a la vigente", async () => {
  const { default: config } = await import("../../../next.config");
  const reglas = (await config.redirects!()).map((r) => [r.source, r.destination, "statusCode" in r ? r.statusCode : 0]);
  for (const [vieja, nueva] of [["discoteca", "vida-nocturna"], ["mercado", "tienda"]]) {
    assert.ok(reglas.some(([s, d, c]) => s === `/lugares/${vieja}` && d === `/lugares/${nueva}` && c === 301));
    assert.ok(reglas.some(([s, d]) => s === `/lugares/${vieja}/:ciudad` && d === `/lugares/${nueva}/:ciudad`));
    assert.ok(reglas.some(([s, d]) => s === `/:provincia/${vieja}` && d === `/:provincia/${nueva}`));
  }
});
