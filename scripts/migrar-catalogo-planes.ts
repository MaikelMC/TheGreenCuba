import { desc, eq } from "drizzle-orm";
import { migrarCatalogo } from "@/lib/catalogo-migracion";
import { alertasCatalogo } from "@/lib/catalogo-reglas";
import { db } from "@/lib/db";
import { catalogoPlanes, CATALOGO_ID } from "@/lib/db/schema/catalogo_planes";
import { catalogoVersiones } from "@/lib/db/schema/catalogo_versiones";
import { generateId } from "@/lib/utils";

/**
 * Migra el catálogo guardado al esquema 2 (el del rediseño) y deja la vuelta
 * atrás.
 *
 * Qué hace, en este orden:
 *
 * 1. Lee `catalogo_planes.datos` **tal como está**.
 * 2. Enseña el informe: precios que cambian, límite de Gratis y los textos
 *    libres que el esquema nuevo retira.
 * 3. Con `--apply`, en una transacción: guarda ese catálogo viejo como **versión
 *    inicial** del historial —con sus textos, que es lo único que los conserva—
 *    y escribe el catálogo migrado como vigente.
 *
 * La vuelta atrás es `--revertir`: devuelve a `catalogo_planes` el catálogo de
 * la versión inicial. No borra el historial; restaurar es añadir, como en la
 * pantalla de versiones.
 *
 * Uso:
 *   npx tsx --env-file-if-exists=.env scripts/migrar-catalogo-planes.ts
 *   npx tsx --env-file-if-exists=.env scripts/migrar-catalogo-planes.ts --apply
 *   npx tsx --env-file-if-exists=.env scripts/migrar-catalogo-planes.ts --revertir
 *
 * Sin `--apply` no escribe nada.
 */

const aplicar = process.argv.includes("--apply");
const revertir = process.argv.includes("--revertir");

/** La primera línea de `cambios` de la versión que guarda el catálogo viejo. */
const MARCA_INICIAL =
  "Versión inicial: catálogo anterior al esquema 2 (con sus textos libres)";

function linea(): void {
  console.log("─".repeat(72));
}

async function main(): Promise<void> {
  if (revertir) {
    await revertirMigracion();
    return;
  }

  const [fila] = await db
    .select({
      datos: catalogoPlanes.datos,
      updatedAt: catalogoPlanes.updatedAt,
    })
    .from(catalogoPlanes)
    .where(eq(catalogoPlanes.id, CATALOGO_ID))
    .limit(1);

  if (!fila) {
    console.log(
      "No hay catálogo guardado: la aplicación usa el de fábrica. No hay nada que migrar.",
    );
    return;
  }

  const migracion = migrarCatalogo(fila.datos);

  linea();
  console.log("MIGRACIÓN DEL CATÁLOGO DE PLANES");
  linea();

  if (migracion.yaMigrado) {
    console.log(
      "El catálogo guardado ya está en el esquema 2. Nada que hacer.",
    );
    return;
  }

  console.log(`Versión guardada: ${fila.updatedAt.toISOString()}`);
  console.log("");
  console.log(
    `Textos libres que se retiran: ${migracion.textosRetirados.length}`,
  );
  for (const { pieza, texto } of migracion.textosRetirados) {
    console.log(`  · ${pieza}: «${texto}»`);
  }

  console.log("");
  console.log(`Cambios de datos: ${migracion.cambios.length}`);
  for (const cambio of migracion.cambios) {
    console.log(`  · ${cambio}`);
  }

  const alertas = alertasCatalogo(migracion.catalogo);
  console.log("");
  console.log(`Alertas del catálogo migrado: ${alertas.length}`);
  for (const alerta of alertas) {
    console.log(
      `  · [${alerta.gravedad}] ${alerta.pieza.tipo} ${alerta.pieza.clave}: ${alerta.mensaje} → ${alerta.accion}`,
    );
  }

  linea();
  if (!aplicar) {
    console.log("Sin --apply no se escribe nada. Nada cambiado.");
    return;
  }

  await db.transaction(async (tx) => {
    /* Si ya hay una versión inicial de una migración anterior, no se duplica:
       volver a pasarlo dejaría dos «vueltas atrás» distintas en el historial. */
    const versiones = await tx
      .select({ cambios: catalogoVersiones.cambios })
      .from(catalogoVersiones);
    const yaHayInicial = versiones.some((v) => v.cambios[0] === MARCA_INICIAL);

    if (!yaHayInicial) {
      await tx.insert(catalogoVersiones).values({
        id: generateId(),
        adminNombre: "Migración",
        cambios: [
          MARCA_INICIAL,
          ...migracion.textosRetirados.map((t) => `${t.pieza}: «${t.texto}»`),
        ],
        catalogo: migracion.anterior as Record<string, unknown>,
      });
    }

    await tx
      .update(catalogoPlanes)
      .set({ datos: migracion.datos, updatedAt: new Date() })
      .where(eq(catalogoPlanes.id, CATALOGO_ID));
  });

  console.log(
    "Migrado. El catálogo viejo quedó guardado como versión inicial.",
  );
}

/** Devuelve a `catalogo_planes` el catálogo de la versión inicial. */
async function revertirMigracion(): Promise<void> {
  const versiones = await db
    .select({
      id: catalogoVersiones.id,
      catalogo: catalogoVersiones.catalogo,
      cambios: catalogoVersiones.cambios,
    })
    .from(catalogoVersiones)
    .orderBy(desc(catalogoVersiones.creadaEn));
  const inicial = versiones.find((v) => v.cambios[0] === MARCA_INICIAL);

  if (!inicial) {
    console.log(
      "No hay versión inicial de la migración en el historial: no se puede revertir desde aquí.",
    );
    return;
  }

  await db
    .update(catalogoPlanes)
    .set({
      datos: inicial.catalogo as Record<string, unknown>,
      updatedAt: new Date(),
    })
    .where(eq(catalogoPlanes.id, CATALOGO_ID));

  console.log(
    `Revertido al catálogo de la versión ${inicial.id}. El historial no se borra: la restauración es otra entrada cuando se guarde desde el panel.`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("[migrar-catalogo] falló:", error);
    process.exit(1);
  });
