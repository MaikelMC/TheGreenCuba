import { getPlaceById, getPlaceBySlug } from "@/lib/db/queries";
import { DEV_PLACE_ID } from "@/lib/dev-place";
import { logoEnLinea, tarjetaNegocio, tarjetaServicio } from "@/lib/og-card";
import { renderOgImage } from "@/lib/og-image";
import { getServicio } from "@/content/servicios";

/**
 * Una sola función para las tres tarjetas que se comparten.
 *
 * Antes eran tres archivos `opengraph-image.tsx`: uno raíz y uno por cada
 * segmento. La convención de metadatos mete el módulo de cada uno en el chunk
 * de su página, y con él `next/og` y su import dinámico de sharp, que pesan
 * ~12 MB aunque la página no genere ninguna imagen. Servidas desde aquí, solo
 * esta función los carga.
 */
export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const slug = url.searchParams.get("slug");
  const id = url.searchParams.get("place");

  /* La de `/negocios`: misma forma que la de un servicio, con el titular de la
     página para dueños. */
  if (url.searchParams.get("negocios") === "1") {
    return tarjetaServicio({
      nombre: "La Verde para negocios",
      titulo: "Tu negocio en el mapa de Cuba",
      descripcion: "Tu carta con QR, pedidos por WhatsApp y un pack a medida.",
    });
  }

  const servicioSlug = url.searchParams.get("servicio");
  if (servicioSlug) {
    const servicio = getServicio(servicioSlug);
    if (!servicio) return renderOgImage();
    return tarjetaServicio({
      nombre: servicio.nombre,
      titulo: servicio.titulo,
      descripcion: servicio.descripcionCorta,
    });
  }

  if (slug) {
    const place = await getPlaceBySlug(slug, {
      includeDev: slug === DEV_PLACE_ID,
    }).catch(() => null);
    const donde = place?.city || place?.barrio || "Cuba";
    return tarjetaNegocio({
      nombre: place?.name ?? "Menú",
      pie: place ? `${place.category} · ${donde}` : donde,
      titular: "Menú y precios",
      subtitulo: "Pide por WhatsApp desde la carta.",
      logo: await logoEnLinea(place?.logoUrl),
    });
  }

  if (id) {
    const place = await getPlaceById(id, { includeDev: id === DEV_PLACE_ID }).catch(
      () => null,
    );
    const donde = place?.city || place?.barrio || "Cuba";
    return tarjetaNegocio({
      nombre: place?.name ?? "Lugar",
      pie: place ? `${place.category} · ${donde}` : donde,
      titular: "Dirección, horario y precios",
      subtitulo: "Con fotos, mapa y formas de contacto.",
      logo: await logoEnLinea(place?.logoUrl),
    });
  }

  return renderOgImage();
}
