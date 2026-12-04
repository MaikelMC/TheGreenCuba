import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ConflictoDeVersion,
  restaurarCatalogo,
  type AlmacenRestauracion,
  type ResultadoGuardado,
} from "./catalogo-restaurar";
import { CATALOGO, type Catalogo } from "./plans";

/**
 * La restauración sin base de datos: se comprueba a qué catálogo apunta, con
 * qué control de versión escribe y qué hace cuando la versión no existe. La
 * escritura real —crear la versión, `restauraDe` y el registro de actividad—
 * vive en `guardarCatalogo`, que aquí se sustituye por un doble.
 */

/** El catálogo que dejó una versión anterior: Esencial costaba 2,5. */
const ANTERIOR: Catalogo = {
  ...CATALOGO,
  packs: {
    ...CATALOGO.packs,
    esencial: { ...CATALOGO.packs.esencial, usd: 2.5 },
  },
};

interface Guardado {
  catalogo: Catalogo;
  esperada: Date | null;
  restauraDe?: string | null;
}

/** Un almacén en memoria: las versiones que existían y lo que se guardó. */
function almacenDePrueba(versiones: Record<string, Catalogo> = { VIEJA: ANTERIOR }) {
  const guardados: Guardado[] = [];
  const almacen: AlmacenRestauracion = {
    async catalogoDeVersion(id) {
      return versiones[id] ?? null;
    },
    async guardarCatalogo(opciones) {
      guardados.push(opciones);
      return {
        version: "2026-12-04T00:00:00.000Z",
        versionId: `nueva-${guardados.length}`,
        cambios: ["Restauró una versión del catálogo de planes y precios"],
      };
    },
  };
  return { almacen, guardados, versiones };
}

test("restaurar guarda el catálogo de la versión elegida, con `restauraDe` y su control de versión", async () => {
  const { almacen, guardados } = almacenDePrueba();
  const esperada = new Date("2026-12-01T10:00:00.000Z");

  const resultado = await restaurarCatalogo("VIEJA", esperada, almacen);

  assert.equal(guardados.length, 1);
  /* Se guarda el catálogo de la versión, no el vigente: Esencial vuelve a 2,5. */
  assert.deepEqual(guardados[0]!.catalogo, ANTERIOR);
  assert.equal(guardados[0]!.catalogo.packs.esencial.usd, 2.5);
  /* El rastro de que esto es una restauración, para el historial. */
  assert.equal(guardados[0]!.restauraDe, "VIEJA");
  /* La versión que tenía el editor: si otro guardó mientras tanto, no se pisa. */
  assert.equal(guardados[0]!.esperada, esperada);
  const esperado: ResultadoGuardado = {
    version: "2026-12-04T00:00:00.000Z",
    versionId: "nueva-1",
    cambios: ["Restauró una versión del catálogo de planes y precios"],
  };
  assert.deepEqual(resultado, esperado);
});

test("restaurar no borra la versión: sigue disponible y se puede volver a restaurar", async () => {
  const { almacen, guardados, versiones } = almacenDePrueba();

  await restaurarCatalogo("VIEJA", null, almacen);
  await restaurarCatalogo("VIEJA", null, almacen);

  /* La original sigue ahí, intacta. */
  assert.deepEqual(versiones.VIEJA, ANTERIOR);
  /* Cada restauración es una versión nueva, no un cambio de la anterior. */
  assert.equal(guardados.length, 2);
  assert.ok(guardados.every((g) => g.restauraDe === "VIEJA"));
});

test("una versión que no existe devuelve `null` y no guarda nada", async () => {
  const { almacen, guardados } = almacenDePrueba();

  assert.equal(await restaurarCatalogo("NO-EXISTE", null, almacen), null);
  assert.equal(guardados.length, 0);
});

test("el conflicto con otro administrador sube tal cual para responder 409", async () => {
  const almacen: AlmacenRestauracion = {
    async catalogoDeVersion() {
      return ANTERIOR;
    },
    async guardarCatalogo() {
      throw new ConflictoDeVersion();
    },
  };

  await assert.rejects(
    restaurarCatalogo("VIEJA", null, almacen),
    ConflictoDeVersion,
  );
});
