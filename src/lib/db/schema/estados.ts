import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  index,
  unique,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { places } from "./places";
import { users } from "./users";

/**
 * De dónde salió el estado. Sirve para saber si la gente entra por el panel,
 * por el icono instalado, por un atajo del manifiesto o desde el bot de
 * Telegram, que es lo que dirá qué entrada merece la pena mantener.
 */
export const ORIGENES_ESTADO = ["panel", "icono", "atajo", "telegram"] as const;
export type OrigenEstado = (typeof ORIGENES_ESTADO)[number];

/**
 * Un estado de WhatsApp ya creado.
 *
 * **No se guarda el PNG.** La imagen se dibuja en el móvil del dueño y se
 * comparte desde ahí; el servidor solo apunta qué plantilla, qué estilo y qué
 * frase se usaron, para poder contar el tope del plan y saber qué funciona.
 * Guardar cada PNG llenaría el bucket de imágenes que caducan en 24 horas.
 *
 * `semana` + `orden` son la plaza del tope semanal, copiando el patrón de
 * `publicaciones` (`src/lib/db/schema/publicaciones.ts`): el `unique` de abajo
 * **es** el tope. El recuento de la ruta solo lo explica; dos altas a la vez por
 * la misma plaza no pueden cuajar porque la segunda choca aquí y la ruta la
 * traduce a un 409. Una plaza liberada por un borrado se reutiliza.
 *
 * `semana` es la clave ISO de la semana **en hora de Cuba** («2026-W50»),
 * calculada al crear (`semanaCubaDe`, `src/lib/estados/semana.ts`) y no
 * recalculada después: es una clave de agrupación, no un instante.
 *
 * `payload` guarda lo que la plantilla necesita para pintarse y no merece una
 * columna: el día y las horas de «Turnos», los productos de «Hoy hay», los
 * textos opcionales. Es libre a propósito, para que la fase 2 (menú) no tenga
 * que migrar la tabla.
 *
 * `marcaAgua` se guarda con el estado y no se recalcula al leer: si el negocio
 * contrató el complemento después de crearlo, lo que se compartió aquel día
 * llevaba la firma y no se puede reescribir la historia.
 */
export const estadosPublicados = pgTable(
  "estados_publicados",
  {
    id: text("id").primaryKey(),
    negocioId: text("negocio_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    /** Quién lo creó. `set null`: dar de baja la cuenta no borra el recuento. */
    creadoPor: text("creado_por").references(() => users.id, {
      onDelete: "set null",
    }),

    /** Clave de composición: `remesas`, `turnos`, `hoy_hay`… Ver `estados/frases`. */
    plantilla: text("plantilla").notNull(),
    /** Clave de estilo: `verde`, `papel`, `noche`… */
    estilo: text("estilo").notNull(),
    /** La frase tal como la escribió el dueño (máx. 40 caracteres). */
    frase: text("frase").notNull(),
    /** La palabra que se resalta en la etiqueta, en mayúsculas. */
    palabraClave: text("palabra_clave"),

    /** Día, horas, productos y textos opcionales de la plantilla. */
    payload: jsonb("payload").$type<Record<string, unknown>>(),

    /** Lleva «Hecho con La Verde». Ver el comentario de la tabla. */
    marcaAgua: boolean("marca_agua").default(true).notNull(),
    /** Entrada por la que se creó. Ver `ORIGENES_ESTADO`. */
    origen: text("origen", { enum: ORIGENES_ESTADO })
      .default("panel")
      .notNull(),

    /** Semana ISO en hora de Cuba («2026-W50»). */
    semana: text("semana").notNull(),
    /** Plaza dentro de la semana, en `[0, tope)`. */
    orden: integer("orden").notNull(),

    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    /* El tope del plan, impuesto por la base. Ver el comentario de la tabla. */
    plazaUnique: unique("estados_publicados_plaza_unique").on(
      table.negocioId,
      table.semana,
      table.orden,
    ),
    /* El panel lista los últimos de un negocio; el prefijo por negocio cubre
       también los recuentos por semana. */
    negocioCreatedIdx: index("estados_publicados_negocio_idx").on(
      table.negocioId,
      table.createdAt,
    ),
  }),
);

/**
 * Cuántas veces pidió «Dame ideas» cada negocio en un día de Cuba.
 *
 * Va aparte de `estados_publicados` porque una idea no es un estado: se piden
 * frases y se descartan, y ese gasto de modelo también hay que limitar. La
 * fecha es «YYYY-MM-DD» en hora de Cuba y la clave es el negocio con el día:
 * un contador por día que se reinicia solo al cambiar la fecha, sin cron.
 */
export const estadosIdeasUso = pgTable(
  "estados_ideas_uso",
  {
    negocioId: text("negocio_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    /** «YYYY-MM-DD» en hora de Cuba. */
    fecha: text("fecha").notNull(),
    conteo: integer("conteo").default(0).notNull(),
  },
  (table) => ({
    claveUnique: unique("estados_ideas_uso_clave_unique").on(
      table.negocioId,
      table.fecha,
    ),
  }),
);

export const estadoPublicadoRelations = relations(
  estadosPublicados,
  ({ one }) => ({
    negocio: one(places, {
      fields: [estadosPublicados.negocioId],
      references: [places.id],
    }),
    autor: one(users, {
      fields: [estadosPublicados.creadoPor],
      references: [users.id],
    }),
  }),
);
