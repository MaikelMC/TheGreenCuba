/**
 * Las opciones del diagnóstico del landing, en un solo sitio.
 *
 * Las leen los dos lados: el formulario para pintar el select y los chips, y la
 * ruta para validar que lo que llega es una opción de verdad. Si vivieran solo
 * en el componente, el servidor tendría que fiarse de textos que llegan del
 * navegador; si vivieran solo en la ruta, el formulario y la IA podrían hablar
 * de categorías distintas.
 */

export const CATEGORIAS_DIAGNOSTICO = [
  { slug: "restaurante", label: "Restaurante o paladar" },
  { slug: "cafeteria", label: "Cafetería" },
  { slug: "comida-a-domicilio", label: "Comida a domicilio" },
  { slug: "dulceria", label: "Dulcería / Repostería" },
  { slug: "bar", label: "Bar o club" },
  { slug: "barberia", label: "Barbería / Salón de belleza" },
  { slug: "hostal", label: "Hostal o renta de habitaciones" },
  { slug: "servicios-tecnicos", label: "Servicios técnicos" },
  { slug: "taller", label: "Taller mecánico o ponchera" },
  { slug: "ropa", label: "Tienda de ropa, calzado o accesorios" },
  { slug: "ferreteria", label: "Ferretería o materiales" },
  { slug: "gimnasio", label: "Gimnasio, academia o clases" },
  { slug: "transporte", label: "Transporte o mensajería" },
  { slug: "fotografia", label: "Fotografía, eventos o decoración" },
  { slug: "alimentos", label: "Venta de alimentos y productos" },
  { slug: "cualquier-negocio", label: "Otro tipo de negocio" },
] as const;

export type CategoriaDiagnostico = (typeof CATEGORIAS_DIAGNOSTICO)[number]["slug"];

/** Lo que el dueño marca en «¿Qué quieres resolver?». */
export const MOTIVOS = [
  {
    clave: "pedidos",
    label: "No perder pedidos",
    /** Lo que se le dice a la IA, en palabras del dueño. */
    contexto: "pierde pedidos porque no da abasto contestando WhatsApp",
  },
  {
    clave: "encontrar",
    label: "Que me encuentren",
    contexto: "casi nadie lo encuentra cuando la gente busca en el móvil",
  },
  {
    clave: "volver",
    label: "Que vuelvan",
    contexto: "los clientes compran una vez y no vuelven",
  },
  {
    clave: "facebook",
    label: "Publicar en Facebook",
    contexto: "necesita publicar en los grupos de Facebook de su zona",
  },
] as const;

export type ClaveMotivo = (typeof MOTIVOS)[number]["clave"];
