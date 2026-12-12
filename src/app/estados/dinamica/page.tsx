import { redirect } from "next/navigation";

import { DestacadoCliente } from "@/app/estados/destacado/destacado-cliente";
import { usuarioDeEstados } from "@/app/estados/usuario";
import { negocioConEstados } from "@/app/estados/negocio";
import { siteConfig } from "@/config/site";
import { leerMarca } from "@/lib/estados/marca-server";
import { fichaPath } from "@/lib/structured-data";
import type { PosterBrand } from "@/lib/poster-engine";

/**
 * La dinámica, detrás de `estados_fase2`.
 *
 * Igual que `/estados/menu`: la página resuelve la sesión y la marca y el
 * cliente pide el catálogo y dibuja. Sin flag o sin permiso se vuelve al flujo
 * de siempre.
 */
export default async function DinamicaPage({
  searchParams,
}: {
  searchParams: Promise<{ negocio?: string }>;
}) {
  const user = await usuarioDeEstados();
  if (!user) redirect("/login?next=/estados/dinamica");

  const params = await searchParams;
  const negocio = await negocioConEstados(user, params.negocio?.trim(), true);
  if (!negocio) redirect("/estados");

  const marca = await leerMarca(negocio.id);
  if (!marca) redirect("/estados");

  const brand: PosterBrand = {
    nombre: negocio.nombre,
    logoUrl: `/api/business/estados/logo?placeId=${encodeURIComponent(negocio.id)}&lado=512`,
    colorMarca: negocio.colorMarca,
    fichaUrl: `${siteConfig.url.replace(/\/$/, "")}${fichaPath(negocio)}`,
  };

  return (
    <DestacadoCliente
      modo="dinamica"
      placeId={negocio.id}
      brand={brand}
      marca={marca.marca}
    />
  );
}
