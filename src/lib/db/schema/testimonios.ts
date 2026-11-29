import { pgTable, text, boolean, timestamp, index } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { places } from "./places";

/**
 * Los testimonios de negocios que se pintan en la landing.
 *
 * No hay testimonios «de ejemplo»: una fila existe porque un dueño dijo algo y
 * dio permiso para publicarlo. `permiso` es la puerta —la administración lo
 * marca cuando el negocio lo autoriza— y `permisoEn` deja la fecha. Sin
 * `permiso` la fila se guarda pero la landing no la muestra.
 *
 * `negocioId` apunta a la ficha para que la cita enlace a su carta
 * («Ver su carta en La Verde →») y para saber a quién pertenece. `ciudad` no se
 * guarda: sale del negocio, que es la fuente de verdad y no se duplica.
 */
export const testimonios = pgTable(
  "testimonios",
  {
    id: text("id").primaryKey(),
    negocioId: text("negocio_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    /** La cita, tal como la dijo el dueño. Sin reescribirla. */
    texto: text("texto").notNull(),
    /** Quién la dijo (nombre y apellidos, o solo el nombre). */
    autor: text("autor").notNull(),
    /** Permiso registrado para publicarla. Solo con `true` se muestra. */
    permiso: boolean("permiso").default(false).notNull(),
    permisoEn: timestamp("permiso_en"),
    creadoEn: timestamp("creado_en").defaultNow().notNull(),
    actualizadoEn: timestamp("actualizado_en")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    negocioIdx: index("testimonios_negocio_idx").on(table.negocioId),
    permisoIdx: index("testimonios_permiso_idx").on(table.permiso),
  }),
);

export const testimoniosRelations = relations(testimonios, ({ one }) => ({
  negocio: one(places, {
    fields: [testimonios.negocioId],
    references: [places.id],
  }),
}));
