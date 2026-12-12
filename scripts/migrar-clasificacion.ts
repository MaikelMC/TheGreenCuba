import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  planearMigracion,
  type Decision,
  type FilaClasificacion,
} from "@/lib/ficha/clasificacion";
import { CATEGORIAS, CATEGORIAS_FUSIONADAS } from "@/lib/ficha/tipos";
import { generateId } from "@/lib/utils";

/**
 * Migra la clasificación de los negocios al modelo de tipo + categoría
 * principal + secundaria (`prompt-plantillas-ficha-y-clasificacion.md`, 1.4).
 *
 * Sin `--aplicar` solo lee e imprime lo que cambiaría. Idempotente: una
 * segunda pasada sobre datos ya migrados no propone nada. Las reglas viven en
 * `planearMigracion` (`src/lib/ficha/clasificacion.ts`) y tienen pruebas.
 *
 * Uso (con la migración 0081 ya aplicada para `--aplicar`):
 *   npx tsx --env-file-if-exists=.env scripts/migrar-clasificacion.ts
 *   npx tsx --env-file-if-exists=.env scripts/migrar-clasificacion.ts --aplicar
 *
 * Deshacer: `src/lib/db/migrations-down/0082_clasificacion.down.sql`.
 */

/* Respuestas del dueño a las PREGUNTAS (INFORME-PLANTILLAS.md, sección 10),
   2026-12-11. Un negocio nuevo con dudas entra como `{ pendiente: "…" }`. */
const DECISIONES: Record<string, Decision> = {
  /* P1: no son cafeterías. */
  jbhapLR1GcSU: { tipo: "comida_domicilio", secundaria: null }, // PQTT? Pizzería
  "31KGbB5u92jO": { tipo: "comida_domicilio", secundaria: null }, // The Twins
  /* P2 y P3: negocios de prueba, inactivos. */
  "-hSP1qDk8u_r": { tipo: "otro", principal: "otro", secundaria: null }, // Negocio Mauricio
  "5Fodi8peyH3I": { tipo: "otro", principal: "otro", secundaria: null }, // Algo nuevo
  /* P4 a P7. */
  aj9iU5NA4MIR: { tipo: "bar", secundaria: null }, // Bar sotolongo
  "4P0pzx-yxx6L": { tipo: "comida_domicilio", secundaria: null }, // Cariñitos de Luna
  "p-ZlBmXo4w6z": { tipo: "otro", principal: "servicio", secundaria: null }, // Kynari Dev
  poFO3OsaxYv0: { tipo: "cafeteria", secundaria: null }, // Café Catedral
  yYnYe2r9o29Z: { tipo: "belleza", secundaria: null }, // Beleza do Cabelo
};

/* Etiquetas que se ponen al migrar (respuesta a P1). */
const ETIQUETAS: Record<string, string[]> = {
  jbhapLR1GcSU: ["pizza"], // PQTT? Pizzería
};

const aplicar = process.argv.includes("--aplicar");

type FilaBase = {
  id: string;
  nombre: string;
  tipo: string | null;
  principal: string;
  secundaria: string | null;
};
type FilaCategoria = { slug: string; name: string; sort_order: number; negocios: number };

async function main() {
  /* `to_jsonb(p)->>'categoria_secundaria_id'` lee la columna si ya existe y da
     `null` si no: el mismo script vale antes y después de la migración. */
  const negocios = await db.execute<FilaBase>(sql`
    select p.id, p.name as nombre, p.tipo_negocio as tipo, c.slug as principal,
           (select c2.slug from categories c2
             where c2.id = to_jsonb(p)->>'categoria_secundaria_id') as secundaria
      from places p join categories c on c.id = p.category_id
     order by p.name`);
  const categorias = await db.execute<FilaCategoria>(sql`
    select c.slug, c.name, c.sort_order, count(p.id)::int as negocios
      from categories c left join places p on p.category_id = c.id
     group by c.id order by c.sort_order, c.slug`);

  const filas: FilaClasificacion[] = negocios.rows;
  const plan = planearMigracion(filas, DECISIONES);

  console.log("# Migración de la clasificación · MODO DE PRUEBA (no escribe nada)\n");

  console.log("## Categorías");
  const enBase = new Set(categorias.rows.map((c) => c.slug));
  for (const c of categorias.rows) {
    const destino = CATEGORIAS_FUSIONADAS[c.slug];
    if (destino === "vida-nocturna" && !enBase.has(destino)) {
      console.log(`- ${c.slug} → se renombra a «${destino}» (mismo id; ${c.negocios} negocios siguen apuntando a ella)`);
    } else if (destino) {
      console.log(`- ${c.slug} → se une a «${destino}»: ${c.negocios} negocios se mueven y la fila se borra (el down la recrea)`);
    } else if (!(CATEGORIAS as readonly string[]).includes(c.slug)) {
      console.log(`- ${c.slug} → NO está en la configuración: revisar a mano`);
    }
  }
  const orden = CATEGORIAS.map((slug, i) => `${slug}=${i + 1}`).join(", ");
  console.log(`- orden nuevo (sort_order, hoy hay repetidos): ${orden}`);
  console.log("- todas nacen `visible = true`; la ficha y los chips esconden solas las que no tienen negocios\n");

  console.log(`## Negocios: ${filas.length} leídos, ${plan.cambios.length} con cambios, ${plan.pendientes.length} pendientes\n`);
  console.log("| Negocio | Antes (tipo / principal / secundaria) | Después | Motivo |");
  console.log("|---|---|---|---|");
  const t = (x: { tipo: string | null; principal: string; secundaria: string | null }) =>
    `${x.tipo ?? "—"} / ${x.principal} / ${x.secundaria ?? "—"}`;
  for (const c of plan.cambios) {
    console.log(`| ${c.nombre} | ${t(c.antes)} | ${t(c.despues)} | ${c.motivo} |`);
  }

  console.log("\n## Pendientes (no se tocan hasta que haya respuesta)\n");
  for (const p of plan.pendientes) console.log(`- ${p.nombre}: ${p.motivo}`);
  if (plan.pendientes.length === 0) console.log("- ninguno");

  if (!aplicar) return;

  /* Todo o nada. Cada paso es idempotente: una segunda pasada no cambia nada. */
  await db.transaction(async (tx) => {
    /* Categorías fusionadas. `discoteca` se renombra (mismo id: FK y
       estadísticas siguen cuadrando); `mercado` mueve sus negocios a `tienda`
       y se borra. */
    for (const [vieja, nueva] of Object.entries(CATEGORIAS_FUSIONADAS)) {
      const destino = await tx.execute<{ id: string }>(
        sql`select id from categories where slug = ${nueva}`,
      );
      if (destino.rows.length === 0) {
        await tx.execute(sql`update categories set slug = ${nueva} where slug = ${vieja}`);
        continue;
      }
      const nuevaId = destino.rows[0]!.id;
      await tx.execute(sql`
        update places set category_id = ${nuevaId}
         where category_id = (select id from categories where slug = ${vieja})`);
      await tx.execute(sql`
        update places set categoria_secundaria_id = ${nuevaId}
         where categoria_secundaria_id = (select id from categories where slug = ${vieja})`);
      await tx.execute(sql`delete from categories where slug = ${vieja}`);
    }
    for (const [i, slug] of CATEGORIAS.entries()) {
      await tx.execute(sql`update categories set sort_order = ${i + 1} where slug = ${slug}`);
    }

    for (const c of plan.cambios) {
      await tx.execute(sql`
        update places set
          tipo_negocio = ${c.despues.tipo},
          category_id = (select id from categories where slug = ${c.despues.principal}),
          categoria_secundaria_id = (select id from categories where slug = ${c.despues.secundaria})
         where id = ${c.negocioId}`);
      await tx.execute(sql`
        insert into clasificacion_cambios
          (id, negocio_id, tipo_antes, principal_antes, secundaria_antes,
           tipo_despues, principal_despues, secundaria_despues, motivo, autor)
        values (${generateId()}, ${c.negocioId}, ${c.antes.tipo}, ${c.antes.principal},
                ${c.antes.secundaria}, ${c.despues.tipo}, ${c.despues.principal},
                ${c.despues.secundaria}, ${c.motivo}, 'migracion')`);
    }

    for (const [id, etiquetas] of Object.entries(ETIQUETAS)) {
      for (const etiqueta of etiquetas) {
        await tx.execute(sql`
          update places set tags = array_append(coalesce(tags, '{}'), ${etiqueta})
           where id = ${id} and not (${etiqueta} = any(coalesce(tags, '{}')))`);
      }
    }
  });

  console.log(`\n✅ Aplicado: ${plan.cambios.length} negocios, historial en clasificacion_cambios.`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
