/**
 * La cara del bot: un emoji por idea, y siempre el mismo.
 *
 * El chat se lee de un vistazo o no se lee. Un emoji delante del titular dice de
 * qué va la pantalla antes de la primera palabra, y repetirlo para la misma idea
 * —la carta es la carta en `/carta`, en el catálogo y en la ficha— es lo que
 * hace que el bot parezca uno solo y no cinco.
 *
 * Tres reglas de uso:
 *
 * 1. **Uno por pantalla en el titular**, no uno por línea. Debajo del titular el
 *    emoji se gana su sitio solo cuando cambia el significado de la línea: un
 *    precio, un «agotado».
 * 2. **Nunca dos seguidos ni uno a mitad de frase.** El emoji señala, no adorna.
 * 3. **Sin flechas de teclado**: se mandan sin `parse_mode`, y una flecha
 *    dibujada en texto se lee como un carácter suelto.
 *
 * Todo esto es lo más cerca de la negrita que se puede llegar sin activar
 * `parse_mode`, que hoy está apagado a propósito: nada de lo que escriba el dueño
 * puede romper el mensaje. Si algún día se enciende, este archivo es el único
 * sitio donde hay que decidir cómo.
 */
export const ICONO = {
  /* La carta y lo que la compone. */
  carta: "🍽",
  precio: "💵",
  descripcion: "📝",
  categoria: "🗂",
  etiqueta: "🏷",

  /* El estado de un producto y del negocio. */
  disponible: "✅",
  agotado: "🚫",
  abrir: "▶️",
  cerrar: "⏸",

  /* Las pantallas del día a día. */
  menu: "🏠",
  ayuda: "❓",
  volver: "🔙",
  noEntendi: "🤔",
  saludo: "👋",
  listo: "✅",
  aviso: "⚠️",
  deshacer: "🔄",

  /* Lo que se mide y lo que se vende. */
  stats: "📊",
  vistas: "👀",
  guardados: "❤️",
  resenas: "⭐",
  fotos: "📸",
  catalogo: "✏️",
  nuevo: "➕",
  cocina: "🍳",
  programados: "🕐",
  tarjeta: "💳",
  sello: "⭐",
  premio: "🎁",
  pedido: "🛵",
  total: "💰",
  avisos: "🔔",
  whatsapp: "💬",
  enlace: "🔗",
} as const;
