/**
 * Las acciones que el asistente deja en `asistente_log`, con su nombre visible.
 *
 * Vive aparte porque la comparten la ruta que lee el historial —necesita saber
 * qué valores son legítimos para filtrar— y la tarjeta que los pinta. Una lista
 * copiada en los dos sitios se desincroniza el día que el bot estrene una
 * acción, y entonces el filtro deja de ofrecer algo que sí existe.
 *
 * El orden es el de los botones: primero lo que se mira a diario.
 */
export const ACCIONES_LOG = [
  { clave: "sello", label: "Sellos" },
  { clave: "set_precio", label: "Precios" },
  { clave: "set_disponibilidad", label: "Disponibilidad" },
  { clave: "editar_producto", label: "Edición de productos" },
  { clave: "agregar_productos", label: "Productos nuevos" },
  { clave: "eliminar_producto", label: "Productos quitados" },
  { clave: "abrir_cerrar_hoy", label: "Abierto y cerrado" },
  { clave: "set_horario", label: "Horario" },
  { clave: "lote", label: "Varios cambios" },
  { clave: "campo_producto", label: "Campos sin aplicar" },
] as const;

export type AccionLog = (typeof ACCIONES_LOG)[number]["clave"];

const CLAVES = new Set<string>(ACCIONES_LOG.map((accion) => accion.clave));

/** ¿Es una acción que se puede filtrar? Lo inventado se ignora, no se consulta. */
export function esAccionLog(valor: unknown): valor is AccionLog {
  return typeof valor === "string" && CLAVES.has(valor);
}

/**
 * El nombre visible de una acción.
 *
 * Lo que no esté en la lista se devuelve tal cual: un historial con una acción
 * sin traducir es feo, pero un historial que esconde una fila porque su nombre
 * cambió es peor.
 */
export function labelDeAccion(accion: string): string {
  return ACCIONES_LOG.find((conocida) => conocida.clave === accion)?.label ?? accion;
}
