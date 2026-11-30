import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAppUser } from "@/lib/auth/user";
import { cargarCatalogo } from "@/lib/catalogo-server";
import { ownerPlaces } from "@/lib/db/queries";
import { PaginaServicios } from "@/components/servicios/pagina-servicios";
import { leerModulos, normalizarSeleccion } from "@/lib/constructor-modulos";
import { categoriaPorSlug } from "@/lib/servicios-catalogo";

/**
 * La vista de comida a domicilio. Es la categoría estándar de `/servicios`
 * con su URL de siempre: lo propio del rubro (las fichas y por dónde empezar)
 * vive en su configuración de `servicios-categorias.ts`, no aquí.
 */

const SLUG = "comida-a-domicilio";

export const revalidate = 600;

export const metadata: Metadata = {
  title: "Servicios para negocios de comida a domicilio",
  description:
    "Todo lo que necesitas para recibir pedidos por WhatsApp, gestionar tu carta y fidelizar clientes. Elige solo lo que uses.",
  alternates: { canonical: `/servicios/${SLUG}` },
  openGraph: {
    title: "Servicios para comida a domicilio | La Verde",
    description:
      "Todo lo que necesitas para recibir pedidos por WhatsApp, gestionar tu carta y fidelizar clientes.",
    images: ["/api/og"],
  },
};

export default async function ComidaADomicilioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const categoria = categoriaPorSlug(SLUG);
  if (!categoria) notFound();
  const { modulos } = await searchParams;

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
      categoria={categoria}
      tipo={SLUG}
      seleccion={normalizarSeleccion(
        leerModulos(Array.isArray(modulos) ? modulos[0] : modulos, catalogo),
        catalogo,
      )}
      sesion={{ autenticado: Boolean(usuario), tieneNegocio }}
    />
  );
}
