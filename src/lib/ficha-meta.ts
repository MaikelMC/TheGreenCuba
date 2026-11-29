/**
 * El título y la descripción de una ficha para buscadores y vistas previas:
 * «Yoyi Sabor · Restaurante en Santiago de Cuba» (la plantilla del layout añade
 * «| La Verde»).
 *
 * Aparte de la página para poder probarlo sin cargar la vista de la ficha.
 */
export function describirFicha(place: {
  name: string;
  category: string;
  city?: string;
  province?: string;
  barrio: string;
  description: string;
  shortDescription?: string;
}): { title: string; description: string } {
  /* Ciudad y provincia cuando las dos aportan, deduplicadas porque en muchas
     fichas dicen lo mismo. */
  const where =
    [place.city, place.province]
      .filter(Boolean)
      .filter((value, index, list) => list.indexOf(value) === index)
      .join(", ") ||
    place.barrio ||
    "Cuba";
  /* El subtítulo manda si existe; si no, la descripción recortada a lo que
     enseña Google; y si tampoco hay, una frase con los datos que sí están. */
  const resumen =
    place.shortDescription?.trim() || place.description?.trim() || "";

  return {
    title: `${place.name} · ${place.category} en ${where}`,
    description: resumen
      ? resumen.slice(0, 160)
      : `${place.name}, ${place.category} en ${where}. Dirección, horario, precios y métodos de pago en La Verde.`,
  };
}
