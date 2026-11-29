import { pgTable, text, timestamp, jsonb, index } from "drizzle-orm/pg-core";

/**
 * Las solicitudes de pack que llegan desde el diagnóstico de la landing.
 *
 * Son de personas que todavía **no tienen cuenta ni ficha**: por eso no hay FK a
 * `places` ni a `users`, y el negocio se guarda como nombre escrito a mano. La
 * tabla `packs_medida` no sirve aquí porque exige un negocio ya existente.
 *
 * Cada envío guarda lo que pidió el dueño, la recomendación que devolvió la IA
 * (si llegó) y el WhatsApp normalizado. La administración las ve en
 * `/admin/solicitudes` y en el registro de actividad; ese es el aviso.
 *
 * `recomendacion` es la foto del momento: si el catálogo cambia mañana, la
 * solicitud no cambia. `creadoEn` sirve para caducar lo que ya no se atienda.
 */
export const solicitudesLanding = pgTable(
  "solicitudes_landing",
  {
    id: text("id").primaryKey(),
    /** Nombre del negocio, como lo escribió el dueño. Puede venir vacío. */
    negocio: text("negocio").default("").notNull(),
    /** Categoría elegida (slug y etiqueta), tal como viajan a la IA. */
    categoriaSlug: text("categoria_slug").notNull(),
    categoria: text("categoria").notNull(),
    /** «Lo que quiere resolver», en una línea, separado por comas. */
    problemas: text("problemas").default("").notNull(),
    /** Detalle libre opcional. */
    detalle: text("detalle"),
    /** WhatsApp normalizado: `+53` y los ocho dígitos nacionales. */
    whatsapp: text("whatsapp").notNull(),
    /** Lo que devolvió la IA. `null` si falló: la solicitud se guarda igual. */
    recomendacion: jsonb("recomendacion").$type<Record<string, unknown> | null>(),
    estado: text("estado", { enum: ["nueva", "atendida"] })
      .default("nueva")
      .notNull(),
    creadoEn: timestamp("creado_en").defaultNow().notNull(),
  },
  (table) => ({
    fechaIdx: index("solicitudes_landing_fecha_idx").on(table.creadoEn),
    estadoIdx: index("solicitudes_landing_estado_idx").on(table.estado),
  }),
);
