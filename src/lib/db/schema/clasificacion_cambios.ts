import { pgTable, text, timestamp, index } from "drizzle-orm/pg-core";
import { places } from "./places";

/**
 * Historial de la clasificación de cada negocio: tipo, categoría principal y
 * secundaria, antes y después.
 *
 * Sirve para tres cosas: deshacer (el `down` de la migración restaura `antes`),
 * enseñar el historial en el admin y mapear las estadísticas históricas, que
 * guardan la categoría del día en que se registraron.
 *
 * Las categorías van por **clave** (`slug`), no por `id`, para que la fila se
 * lea sola aunque la categoría se haya borrado.
 */
export const clasificacionCambios = pgTable(
  "clasificacion_cambios",
  {
    id: text("id").primaryKey(),
    negocioId: text("negocio_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    tipoAntes: text("tipo_antes"),
    principalAntes: text("principal_antes"),
    secundariaAntes: text("secundaria_antes"),
    tipoDespues: text("tipo_despues"),
    principalDespues: text("principal_despues"),
    secundariaDespues: text("secundaria_despues"),
    motivo: text("motivo").notNull(),
    /** Quién: «migración», o el id del usuario del admin o del panel. */
    autor: text("autor").notNull(),
    creadoEn: timestamp("creado_en", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    negocioIdx: index("clasificacion_cambios_negocio_idx").on(
      table.negocioId,
      table.creadoEn,
    ),
  }),
);
