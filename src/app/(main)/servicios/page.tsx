import type { Metadata } from "next";
import { getAppUser } from "@/lib/auth/user";
import { cargarCatalogo } from "@/lib/catalogo-server";
import { ownerPlaces } from "@/lib/db/queries";
import { PaginaServicios } from "@/components/servicios/pagina-servicios";
import { leerModulos, normalizarSeleccion } from "@/lib/constructor-modulos";
import {
  CATEGORIA_GENERAL,
  categoriaPorSlug,
  contarDisponiblesTotal,
} from "@/lib/servicios-catalogo";

/**
 * Lo que vende La Verde, por tipo de negocio.
 *
 * La categoría (`?tipo=`) y la selección del constructor (`?modulos=`) van en
 * la URL: la página se pinta entera en el servidor y funciona sin JavaScript.
 * Lo que está en «Próximamente» no se publica.
 */

/** Los precios en CUP cambian con la tasa: misma cadencia que CambioCUP. */
export const revalidate = 600;

export const metadata: Metadata = {
  title: "Servicios para negocios",
  description: `${contarDisponiblesTotal()} herramientas para tu negocio en La Verde, por tipo de negocio y con un pack recomendado para cada uno. Pagas solo lo que usas.`,
  alternates: { canonical: "/servicios" },
  openGraph: {
    title: "Servicios para negocios | La Verde",
    description:
      "Elige tu tipo de negocio y mira lo que te sirve, con el precio en USD y CUP.",
    images: ["/api/og"],
  },
};

export default async function ServiciosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const elegida = categoriaPorSlug(uno(params.tipo) ?? "");

  const [catalogo, usuario] = await Promise.all([
    cargarCatalogo(),
    getAppUser().catch(() => null),
  ]);

  let tieneNegocio = false;
  if (usuario) {
    const lugares = await ownerPlaces(usuario.id).catch(() => []);
    tieneNegocio = lugares.length > 0;
  }

  return (
    <PaginaServicios
      catalogo={catalogo}
      categoria={elegida ?? CATEGORIA_GENERAL}
      tipo={elegida && elegida !== CATEGORIA_GENERAL ? elegida.slug : null}
      seleccion={normalizarSeleccion(leerModulos(uno(params.modulos), catalogo), catalogo)}
      sesion={{ autenticado: Boolean(usuario), tieneNegocio }}
    />
  );
}
