import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  index,
  unique,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

/**
 * La biblioteca de stickers de La Verde.
 *
 * Cada sticker es un PNG/WebP con fondo transparente que se dibuja en el
 * canvas de los estados. Vive en el bucket, no en la base: aquí quedan la URL
 * de la versión de 1024 px, la miniatura de 256 y los datos para buscarlo.
 *
 * Las categorías de stickers se relacionan con las categorías de la carta por
 * su nombre (`categorias_catalogo`), no por id: la carta guarda la categoría
 * como texto libre y no hay tabla que referenciar.
 */
export const stickerCategories = pgTable(
  "sticker_categories",
  {
    id: text("id").primaryKey(),
    nombre: text("nombre").notNull(),
    slug: text("slug").notNull(),
    orden: integer("orden").notNull().default(0),
    /** Nombres de categorías de la carta: «Tacos», «Bebidas»… */
    categoriasCatalogo: text("categorias_catalogo")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    creadoEn: timestamp("creado_en", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    slugUnique: unique("sticker_categories_slug_unique").on(table.slug),
    ordenIdx: index("sticker_categories_orden_idx").on(table.orden),
  }),
);

export const stickers = pgTable(
  "stickers",
  {
    id: text("id").primaryKey(),
    categoriaId: text("categoria_id")
      .notNull()
      .references(() => stickerCategories.id, { onDelete: "cascade" }),
    nombre: text("nombre").notNull(),
    /** Palabras para el buscador: «burrito», «picante», «comida». */
    etiquetas: text("etiquetas")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** URL pública de la versión de 1024 px (WebP con alfa). */
    archivo: text("archivo").notNull(),
    /** URL pública de la miniatura de 256 px. */
    miniatura: text("miniatura").notNull(),
    ancho: integer("ancho").notNull(),
    alto: integer("alto").notNull(),
    activo: boolean("activo").notNull().default(true),
    orden: integer("orden").notNull().default(0),
    creadoEn: timestamp("creado_en", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    categoriaOrdenIdx: index("stickers_categoria_orden_idx").on(
      table.categoriaId,
      table.orden,
    ),
    activoIdx: index("stickers_activo_idx").on(table.activo),
  }),
);

export const stickerCategoryRelations = relations(
  stickerCategories,
  ({ many }) => ({
    stickers: many(stickers),
  }),
);

export const stickerRelations = relations(stickers, ({ one }) => ({
  categoria: one(stickerCategories, {
    fields: [stickers.categoriaId],
    references: [stickerCategories.id],
  }),
}));

export type StickerCategoryRow = typeof stickerCategories.$inferSelect;
export type StickerRow = typeof stickers.$inferSelect;
