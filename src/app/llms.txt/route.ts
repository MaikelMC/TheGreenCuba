import { siteConfig } from "@/config/site";

/**
 * `llms.txt`: el índice legible por agentes de IA.
 *
 * No duplica el catálogo ni inventa fichas: apunta a las superficies que ya
 * existen y que el sitemap también declara. Las páginas concretas se descubren
 * por el sitemap, que es la fuente que se actualiza con la base.
 */
export const dynamic = "force-static";

export function GET() {
  const base = siteConfig.url.replace(/\/$/, "");

  const body = [
    "# La Verde",
    `> ${siteConfig.description}`,
    "",
    "La Verde es una guía de Cuba para encontrar dónde comer, comprar y resolver,",
    "con fichas de negocios, cartas públicas, directorios por categoría y ciudad,",
    "guías y un ranking de lugares.",
    "",
    "## Páginas principales",
    `- [Inicio](${base}/)`,
    `- [Explorar lugares](${base}/lugares)`,
    `- [Negocios](${base}/negocios)`,
    `- [Servicios](${base}/servicios)`,
    `- [Guías](${base}/guias)`,
    `- [Ranking](${base}/ranking)`,
    "",
    "## Para negocios",
    `- [Crear una cuenta](${base}/register)`,
    `- [Publicar un negocio](${base}/profile?seccion=negocio)`,
    "",
    "## Descubrimiento",
    `- [Sitemap](${base}/sitemap.xml)`,
    `- [Robots](${base}/robots.txt)`,
    "",
    "## Nota",
    "Las fichas, cartas, precios y disponibilidad se publican desde la base de",
    "La Verde. No se deben inventar datos que no aparezcan en la página citada.",
    "",
  ].join("\n");

  return new Response(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
