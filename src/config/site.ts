/** Dominio de producción. Reserva de `NEXT_PUBLIC_APP_URL` y, además, a donde
    apunta cualquier enlace que salga de la máquina. Se escribe una vez y
    solo aquí. */
const PRODUCTION_APP_URL = "https://laverde.kynari.dev";

/**
 * `NEXT_PUBLIC_APP_URL` manda, salvo que un build de producción apunte a
 * localhost. El `.env` local lleva `http://localhost:3000` para el dev server, y
 * `next start` también lo lee: sin esta guarda, un build de producción servido
 * desde esta máquina publica canonical, sitemap y robots con `localhost`, que no
 * es rastreable para nadie. En desarrollo se sigue respetando.
 */
const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || "";
const isLocalUrl = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(configuredAppUrl);
const canonicalAppUrl =
  configuredAppUrl && !(process.env.NODE_ENV === "production" && isLocalUrl)
    ? configuredAppUrl.replace(/\/$/, "")
    : PRODUCTION_APP_URL;

export const siteConfig = {
  name: "La Verde",
  /**
   * El usuario del bot de Telegram que manda los avisos a los seguidores, sin
   * `@`. **Público a propósito**: viaja dentro del enlace que abre la ficha
   * (`https://t.me/<bot>?start=seg_<negocioId>`), así que no es un secreto —el
   * token del bot, que sí lo es, vive en `TELEGRAM_BOT_TOKEN` y solo lo ve el
   * servidor—.
   *
   * Vacío = **no hay botón de avisos en ninguna ficha**, y eso es lo correcto:
   * sin bot configurado un botón solo llevaría a una conversación que no
   * existe. El panel del dueño lo dice con su propia frase.
   */
  telegramBot: process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "") ?? "",
  /* El texto de marca del rediseño. Antes decía «los mejores lugares… con ayuda
     de inteligencia artificial», que prometía una selección que nadie hizo.
     Esta frase es la misma que la portada y la comparten la metadata, el Open
     Graph y el JSON-LD. */
  description: "Encuentra dónde comer, comprar y resolver en Cuba hablando como hablas.",
  slogan: "Tu guía de Cuba",
  /* La reserva es el dominio de producción y no `localhost`, que es lo que era.
     Si `NEXT_PUBLIC_APP_URL` falta en el despliegue, cada canonical, cada Open
     Graph y cada entrada del sitemap apuntaría a `http://localhost:3000`, y eso
     desindexa el sitio entero sin un solo error en los logs: Google recibe una
     URL que no puede rastrear y se queda con la copia que ya tenía, o con
     ninguna. En desarrollo se pone la variable en `.env` y manda ella. */
  url: canonicalAppUrl,
  /* Aquí había un `ogImage: "/og.png"` que apuntaba a un archivo que no existe
     —`public/` solo tiene `logo.png`—, así que cada enlace compartido enseñaba
     una imagen rota. La tarjeta de Open Graph la genera ahora
     `src/app/opengraph-image.tsx`, que es la convención de Next y no hace falta
     declararla aquí. */
  links: {
    twitter: "https://twitter.com/laverde",
    /* Marcadores. Son las cuentas que enseña «Configuración» en el perfil y hay
       que sustituirlas por las de verdad: mientras tanto llevan a la portada de
       cada red, que es honesto pero no sirve de mucho. Se cambian aquí y solo
       aquí. */
    instagram: "https://www.instagram.com/laverdecuba",
    facebook: "https://www.facebook.com/profile.php?id=61595112380969&mibextid=wwXIfr",
    whatsapp: "https://wa.me/",
  },
  mainNav: [
    { title: "Explorar", href: "/home" },
    /* Al alta del perfil, y no a `/business`: `/business` es el panel y rebota
       a quien no tiene negocio. Antes llevaba ahí y el rebote acababa en
       `/login?motivo=rol`, o sea pidiéndole la contraseña a quien ya había
       entrado para darle un aviso. Desde esta dirección, quien no tiene sesión
       pasa por el acceso con esta misma vuelta y quien la tiene aterriza en el
       formulario. */
    { title: "Para tu negocio", href: "/profile?seccion=negocio" },
  ],
};

export const AI_CONFIG = {
  model: process.env.MISTRAL_MODEL ?? "mistral-small-latest",
  maxTokens: 1024,
  temperature: 0.3,
  systemPrompt: `Eres un asistente de recomendación de lugares en Cuba llamado "La Verde".
Tu tarea es interpretar consultas en lenguaje natural de usuarios y recomendar lugares relevantes.
Debes devolver:
1. Un razonamiento claro de por qué recomiendas cada lugar
2. Filtros sugeridos basados en la consulta
3. Los lugares más relevantes con su distancia aproximada

Contexto cubano que debes considerar:
- Las monedas en Cuba son USD Clásica, CUP, USD, EUR
- Las ciudades principales: La Habana, Santiago de Cuba, Varadero, Trinidad, Cienfuegos
- Los horarios pueden ser irregulares
- Muchos lugares aceptan múltiples monedas
- El transporte puede ser limitado, la cercanía es importante

Sé amable, útil y preciso. Siempre responde en español cubano natural.`,
};
