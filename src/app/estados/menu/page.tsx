import { redirect } from "next/navigation";

import { MenuCliente } from "./menu-cliente";
import { usuarioDeEstados } from "@/app/estados/usuario";
import { negocioConEstados } from "@/app/estados/negocio";
import { siteConfig } from "@/config/site";
import { hoyCuba } from "@/lib/estados/dia";
import { leerMarca } from "@/lib/estados/marca-server";
import { fichaPath } from "@/lib/structured-data";
import type { PosterBrand } from "@/lib/poster-engine";

/**
 * El menú de hoy, detrás de `estados_fase2`.
 *
 * La página resuelve la sesión y la marca; el cliente pide el catálogo y dibuja
 * las páginas. Igual que `/estados/marca`, si falta el flag o el permiso se
 * vuelve al flujo normal, que sigue funcionando como siempre.
 */
export default async function MenuPage({
  searchParams,
}: {
  searchParams: Promise<{ negocio?: string }>;
}) {
  const user = await usuarioDeEstados();
  if (!user) redirect("/login?next=/estados/menu");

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

  const iso = hoyCuba();
  const fecha = new Intl.DateTimeFormat("es-CU", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "short",
  })
    .format(new Date(`${iso}T12:00:00Z`))
    .replace(",", "");
  const fechaCapital = fecha.charAt(0).toUpperCase() + fecha.slice(1);

  return (
    <MenuCliente
      placeId={negocio.id}
      brand={brand}
      marca={marca.marca}
      fecha={fechaCapital}
    />
  );
}
