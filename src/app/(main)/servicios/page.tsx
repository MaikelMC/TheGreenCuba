import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { cargarCatalogo } from "@/lib/catalogo-server";
import { PaginaServicios } from "@/components/servicios/pagina-servicios";
import {
  hrefServicios,
  leerModulos,
  normalizarSeleccion,
} from "@/lib/constructor-modulos";
import {
  CATEGORIA_GENERAL,
  categoriaPorSlug,
  contarDisponiblesTotal,
} from "@/lib/servicios-catalogo";
import { sesionDeServicios } from "@/lib/servicios-sesion";

/**
 * Lo que vende La Verde, por tipo de negocio.
 *
 * Esta es la página de «Cualquier negocio»; cada categoría tiene la suya en
 * `/servicios/[categoria]`. La selección del constructor (`?modulos=`) va en
 * la URL: la página se pinta entera en el servidor y funciona sin JavaScript.
 * El `?tipo=` de antes redirige a la ruta de su categoría.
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
  const modulos = uno(params.modulos);

  /* Enlaces viejos y compartidos: `?tipo=cafeteria` vive ahora en
     `/servicios/cafeteria`. Un tipo desconocido se queda aquí. */
  const tipo = categoriaPorSlug(uno(params.tipo) ?? "");
  if (tipo) {
    const destino = hrefServicios(tipo.slug);
    permanentRedirect(modulos ? `${destino}?modulos=${encodeURIComponent(modulos)}` : destino);
  }

  const catalogo = await cargarCatalogo();
  return (
    <PaginaServicios
      catalogo={catalogo}
      categoria={CATEGORIA_GENERAL}
      tipo={null}
      seleccion={normalizarSeleccion(leerModulos(modulos, catalogo), catalogo)}
      sesion={await sesionDeServicios()}
    />
  );
}
