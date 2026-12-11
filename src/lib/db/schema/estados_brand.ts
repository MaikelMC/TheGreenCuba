import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { places } from "./places";
import {
  FRANJAS_ESTADO,
  TIPOGRAFIAS_ESTADO,
  type FranjaEstado,
  type TipografiaEstado,
} from "@/lib/estados/marca";

/**
 * El kit de marca de los estados de la fase 2, uno por negocio.
 *
 * Vive aparte de `places` porque son seis colores, una franja y una tipografía:
 * meterlo en la ficha llenaría la tabla de columnas que solo usa `/estados`.
 *
 * El logo **no** se guarda aquí: se toma de la ficha (`places.logo_url`) y se
 * sirve cuadrado desde el endpoint de siempre. `whatsapp` y `horario` son
 * overrides: vacíos significan «los de la ficha».
 *
 * Las categorías de la carta son texto libre, así que su descripción corta
 * («RACIÓN DE 3») va en `categorias_descripcion`, un mapa por nombre exacto.
 * No hay tabla de categorías que ampliar.
 */
export const estadosBrand = pgTable("estados_brand", {
  placeId: text("place_id")
    .primaryKey()
    .references(() => places.id, { onDelete: "cascade" }),

  fondo: text("fondo").notNull().default("#13262F"),
  superficie: text("superficie").notNull().default("#F4E6C8"),
  acento: text("acento").notNull().default("#F2B01E"),
  /** Color de los precios de la lista y de las etiquetas rojas. */
  precio: text("precio").notNull().default("#B23A22"),
  secundario: text("secundario").notNull().default("#2A9D8F"),
  /** Color del texto sobre la tarjeta y la pastilla. Sobre el fondo se usa `superficie`. */
  texto: text("texto").notNull().default("#13262F"),

  franja: text("franja", { enum: FRANJAS_ESTADO })
    .$type<FranjaEstado>()
    .notNull()
    .default("geometrico"),
  tipografia: text("tipografia", { enum: TIPOGRAFIAS_ESTADO })
    .$type<TipografiaEstado>()
    .notNull()
    .default("fraunces"),

  /** Vacío = el WhatsApp de la ficha. */
  whatsapp: text("whatsapp"),
  /** Vacío = el horario de la ficha (`places.schedule`). */
  horario: text("horario"),

  /** Nombre de categoría → descripción corta. */
  categoriasDescripcion: jsonb("categorias_descripcion")
    .$type<Record<string, string>>()
    .notNull()
    .default({}),

  creadoEn: timestamp("creado_en", { withTimezone: true }).defaultNow().notNull(),
  actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export const estadosBrandRelations = relations(estadosBrand, ({ one }) => ({
  negocio: one(places, {
    fields: [estadosBrand.placeId],
    references: [places.id],
  }),
}));

export type EstadoBrandRow = typeof estadosBrand.$inferSelect;
export type EstadoBrandInsert = typeof estadosBrand.$inferInsert;
