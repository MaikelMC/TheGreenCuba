import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  planearMigracion,
  type Decision,
  type FilaClasificacion,
} from "@/lib/ficha/clasificacion";
import { CATEGORIAS, CATEGORIAS_FUSIONADAS } from "@/lib/ficha/tipos";

/**
 * Migra la clasificación de los negocios al modelo de tipo + categoría
 * principal + secundaria (`prompt-plantillas-ficha-y-clasificacion.md`, 1.4).
 *
 * Solo lee e imprime lo que cambiaría. Idempotente: una segunda pasada sobre
 * datos ya migrados no propone nada. Las reglas viven en
 * `planearMigracion` (`src/lib/ficha/clasificacion.ts`) y tienen pruebas.
 *
 * Uso:
 *   npx tsx --env-file-if-exists=.env scripts/migrar-clasificacion.ts
 *
 * La escritura (`--aplicar`) se añade junto con la migración de esquema que
 * crea `categoria_secundaria` y `clasificacion_cambios`: sin esas columnas no
 * hay dónde guardar el resultado ni el historial para deshacer.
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

if (process.argv.includes("--aplicar")) {
  console.error("--aplicar todavía no existe: llega con la migración de esquema (sesión 2).");
  process.exit(1);
}

type FilaBase = {
  id: string;
  nombre: string;
  tipo: string | null;
  principal: string;
  secundaria: string | null;
};
type FilaCategoria = { slug: string; name: string; sort_order: number; negocios: number };

async function main() {
  /* `to_jsonb(p)->>'categoria_secundaria'` lee la columna si ya existe y da
     `null` si no: el mismo script vale antes y después de la migración. */
  const negocios = await db.execute<FilaBase>(sql`
    select p.id, p.name as nombre, p.tipo_negocio as tipo, c.slug as principal,
           (select c2.slug from categories c2
             where c2.id = to_jsonb(p)->>'categoria_secundaria') as secundaria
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
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
