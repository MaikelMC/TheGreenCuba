import { pgTable, text, jsonb, timestamp, index } from "drizzle-orm/pg-core";
import { users } from "./users";

/**
 * El historial del catálogo de planes: una fila por cada guardado.
 *
 * `catalogo_planes` guarda **solo el catálogo vigente** (una fila); esta tabla
 * guarda cada versión que hubo, con quién la guardó, cuándo y qué cambió, para
 * poder verla y restaurarla. Restaurar no borra nada: crea una versión nueva con
 * el catálogo de la vieja (`restauraDe`), así el historial solo crece.
 *
 * `catalogo` es el jsonb **tal como se guardó** —ya normalizado—, no una
 * referencia: la versión tiene que seguir siendo legible aunque el modelo cambie
 * después. `cambios` es la lista de cambios respecto a la versión anterior,
 * escrita para leerse. La versión inicial de la migración guarda el catálogo
 * anterior al rediseño (con su `texto` libre) en `catalogo`: es lo que permite
 * deshacer la migración.
 *
 * `adminId` referencia viva y `adminNombre` copia plana, igual que en
 * `admin_actividad`: borrar la cuenta de un administrador no vacía el historial.
 */
export const catalogoVersiones = pgTable(
  "catalogo_versiones",
  {
    id: text("id").primaryKey(),
    creadaEn: timestamp("creada_en").defaultNow().notNull(),
    adminId: text("admin_id").references(() => users.id, { onDelete: "set null" }),
    adminNombre: text("admin_nombre").notNull(),
    /** Qué cambió respecto a la versión anterior, una entrada por pieza. */
    cambios: jsonb("cambios").$type<string[]>().notNull(),
    /** El catálogo completo de esa versión. */
    catalogo: jsonb("catalogo").notNull(),
    /** Si esta versión es una restauración, el `id` de la que se restauró. */
    restauraDe: text("restaura_de"),
  },
  (table) => ({
    creadaIdx: index("catalogo_versiones_creada_idx").on(table.creadaEn),
  }),
);
