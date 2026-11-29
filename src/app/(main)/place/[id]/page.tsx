import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  FichaPagina,
  cargarFicha,
  metadataDeFicha,
} from "@/components/place/ficha-pagina";

/**
 * La ficha en su URL antigua, `/place/<id>`.
 *
 * Casi nunca se llega a pintar: el proxy la redirige con un 301 a
 * `/<provincia>/<slug>` (ver `src/proxy.ts`). Se queda para los casos en que
 * esa URL no existe —el negocio de prueba, una ficha sin provincia o con un
 * slug que choca con una categoría— y como respaldo si la base no contestó a
 * tiempo en el proxy. El canonical apunta siempre a la buena.
 *
 * Todo el contenido vive en `components/place/ficha-pagina.tsx`, compartido con
 * la ruta nueva.
 */

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const place = await cargarFicha(id);
  /* Un negocio que no existe no se indexa: 404 también en la metadata. */
  if (!place) notFound();
  return metadataDeFicha(place);
}

export default async function PlacePage({ params }: Params) {
  const { id } = await params;
  const place = await cargarFicha(id);
  /* 404 de verdad, no «Lugar no encontrado» con un 200. Sin `loading.tsx` en
     esta carpeta: abriría el stream antes del 404 y la respuesta volvería a
     ser 200. */
  if (!place) notFound();
  return <FichaPagina place={place} />;
}
