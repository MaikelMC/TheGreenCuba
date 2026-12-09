/**
 * Frases de respaldo para «Dame ideas», agrupadas por tipo de negocio.
 *
 * Se usan cuando la IA no responde, tarda más de la cuenta o el negocio ya
 * gastó sus ideas del día. Todas caben en los 40 caracteres del póster.
 */

const GRUPOS: ReadonlyArray<{ patron: RegExp; frases: readonly string[] }> = [
  {
    patron: /comida|restaurante|cafeter|bar|pizz|dulcer|panader|paladar/i,
    frases: [
      "Pan caliente recién salido",
      "Almuerzo del día listo",
      "Pizzas hasta las 10 pm",
      "Dulces frescos de hoy",
      "Pide antes de las 12",
      "Hoy hay batidos",
    ],
  },
  {
    patron: /belleza|barber|peluquer|uñas|estetic|spa/i,
    frases: [
      "Turnos libres esta tarde",
      "Uñas nuevas para el finde",
      "Corte y barba hoy",
      "Últimos turnos del sábado",
      "Reserva tu turno por WhatsApp",
      "Peinados para fiestas",
    ],
  },
  {
    patron: /tienda|mercado|ropa|calzado|ferreter|electr|mipyme|bodega/i,
    frases: [
      "Llegó mercancía nueva",
      "Precios rebajados hoy",
      "Pocas unidades disponibles",
      "Aceite y arroz en existencia",
      "Pregunta por tu talla",
      "Envío a domicilio hoy",
    ],
  },
];

const GENERALES: readonly string[] = [
  "Abiertos hasta tarde hoy",
  "Escríbenos por WhatsApp",
  "Oferta solo por hoy",
  "Ya estamos abiertos",
  "Domicilio en tu zona",
  "Gracias por preferirnos",
];

/** Seis frases para el tipo de negocio; si no encaja en ninguno, las generales. */
export function frasesDeRespaldo(categoria: string | null | undefined): string[] {
  const grupo = categoria
    ? GRUPOS.find((g) => g.patron.test(categoria))
    : undefined;
  return [...(grupo?.frases ?? GENERALES)];
}
