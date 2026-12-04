/**
 * El contenido editable de `/negocios`, en un solo archivo.
 *
 * Lo que cambia con el tiempo —la chapita de «nuevo», si el 2×1 sigue vigente,
 * los pasos, los bloques del pack— vive aquí y no dentro de los componentes.
 * Así se apaga una oferta sin tocar código ni repartir la misma frase en tres
 * archivos.
 *
 * Los datos de Kynari también van aquí, que es lo que los dos landings leen
 * para pintar «Quién está detrás».
 */

/** La chapita del hero. `vigente: false` la esconde. */
export const CHAPITA_HERO = {
  vigente: true,
  texto: "Nuevo · Menú QR y asistente por Telegram",
};

/**
 * El valor de fábrica del 2×1, para las tarjetas que no reciben el catálogo.
 * Lo vigente —activo y fechas— sale de `cat.ofertas.dosPorUno`, y de ahí sale
 * también lo que se cobra (`diasDelPrimerPago`).
 */
export { OFERTA_2X1_VIGENTE } from "@/lib/plans";

/** El mensaje con el que se abre WhatsApp desde `/negocios`. */
export const WHATSAPP_MENSAJE =
  "Hola, quiero información sobre La Verde para mi negocio";

export const PASOS = [
  {
    titulo: "Nos cuentas de tu negocio",
    texto: "Dos minutos, aquí abajo o por WhatsApp.",
  },
  {
    titulo: "Te armamos tu pack",
    texto:
      "Solo con lo que vas a usar, con el precio en CUP y USD desde el principio.",
  },
  {
    titulo: "Lo activas con el 2×1",
    texto: "Pagas un mes y te llevas dos.",
  },
] as const;

/**
 * Los seis bloques de «Lo que puede llevar tu pack».
 *
 * `ejemplo` enlazaría a un negocio real con permiso que use esa pieza; hoy no
 * hay ninguno registrado, así que se omite el enlace en vez de inventarlo.
 */
export const BLOQUES_PACK = [
  {
    titulo: "Que te encuentren",
    texto: "Tu ficha en el mapa y en las búsquedas con IA, con tu horario y tus monedas.",
  },
  {
    titulo: "Tu carta, al día y sin imprimir",
    texto: "Catálogo online con QR, fotos y «Hoy hay», editable desde el móvil.",
  },
  {
    titulo: "Pedidos sin llamadas",
    texto: "Pedidos por WhatsApp con dirección, zonas de domicilio y horario de cocina.",
  },
  {
    titulo: "Clientes que vuelven",
    texto: "Tarjeta de sellos en el móvil y avisos a quienes siguen tu negocio.",
  },
  {
    titulo: "Que tu barrio se entere",
    texto: "Publicaciones escritas con IA para los grupos de Facebook de tu zona.",
  },
  {
    titulo: "Edita tu negocio hablando",
    texto: "Tu menú y tu estado por Telegram, sin entrar al panel.",
  },
] as const;

export const KYNARI = {
  nombre: "Kynari",
  url: "https://kynari.dev/",
  /** Descripción corta, la misma que se usa en los dos landings. */
  descripcion:
    "Kynari es una empresa internacional de ciberseguridad y desarrollo de software que trabaja con clientes de todo el mundo.",
  ubicacion: "Equipo internacional, clientes en todo el mundo",
  respuesta: "respuesta en menos de 24 h",
  fundadores: [
    {
      nombre: "Maikel de Arma Mourlot",
      rol: "Fundador y CEO, ingeniero en ciberseguridad",
      /** Foto real en `public/`; `null` = se pintan las iniciales. */
      foto: "/fundadores/maikel-de-arma.jpg" as string | null,
      /** Perfiles públicos, URL completa y sin parámetros de seguimiento.
          Vacío = el icono no se pinta. */
      redes: {
        instagram: "https://www.instagram.com/maikel.tc",
        facebook: "https://www.facebook.com/marlon.dfow",
        linkedin: "https://www.linkedin.com/in/maikeldearma",
        github: "https://github.com/MaikelMC",
      },
    },
    {
      nombre: "Mauricio Benitez Mora",
      rol: "Cofundador; producto, SEO y canales digitales",
      foto: "/fundadores/mauricio-benitez-mora.png" as string | null,
      redes: {
        instagram: "https://www.instagram.com/bmau.37",
        facebook: "https://www.facebook.com/share/1DDM4nrTWG/",
        linkedin: "",
        github: "",
      },
    },
  ],
  /** Otros productos de Kynari. Con `url`, la chapita es un enlace; vacío = solo el nombre. */
  productos: [
    { nombre: "Kynari Empleos", url: "https://kynariempleos.com" },
    { nombre: "MBM Invoice", url: "" },
  ],
  /** Las tres garantías que se enseñan en `/negocios`, confirmadas por Kynari. */
  garantias: [
    "Seguridad de tus datos y los de tus clientes",
    "Calidad de servicio, de principio a fin",
    "Te enseñamos a sacarle partido a cada servicio",
  ],
  /** Lo que se promete sobre los datos, en una línea. */
  datos: "tus datos solo se usan para que La Verde funcione",
} as const;
