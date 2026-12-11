import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { MarcaCliente } from "@/app/estados/marca/marca-cliente";
import { negocioConEstados } from "@/app/estados/negocio";
import { usuarioDeEstados } from "@/app/estados/usuario";
import { leerMarca } from "@/lib/estados/marca-server";
import { productosDe } from "@/lib/productos-server";

export const metadata = {
  title: "Tu marca · Estados de WhatsApp",
};

/**
 * El kit de marca de la fase 2.
 *
 * Solo se abre con el servicio activo **y** el flag `estados_fase2`. El dueño
 * puede volver a esta pantalla cuando quiera: la primera vez abre con una
 * marca sembrada desde su ficha y, al guardar, la fila de `estados_brand`
 * queda creada.
 */
export default async function MarcaPage({
  searchParams,
}: {
  searchParams: Promise<{ negocio?: string }>;
}) {
  const user = await usuarioDeEstados();
  if (!user) redirect("/login?next=/estados/marca");

  const params = await searchParams;
  const negocio = await negocioConEstados(
    user,
    params.negocio?.trim(),
    true,
  );
  if (!negocio) return <SinFase2 />;

  const datos = await leerMarca(negocio.id);
  if (!datos) return <SinFase2 />;

  /* Las categorías salen de la carta, en su orden, para que el dueño pueda
     escribir la descripción corta («RACIÓN DE 3») que va en la cabecera. */
  const categorias = [
    ...new Set(
      (await productosDe(negocio.id))
        .map((p) => p.category?.trim() ?? "")
        .filter(Boolean),
    ),
  ];

  return (
    <MarcaCliente
      placeId={negocio.id}
      nombre={negocio.nombre}
      logoUrl={`/api/business/estados/logo?placeId=${encodeURIComponent(negocio.id)}&lado=512`}
      tieneLogo={Boolean(negocio.logoUrl)}
      marcaInicial={datos.marca}
      guardada={datos.guardada}
      categorias={categorias}
    />
  );
}

/** Lo que se ve si el negocio no tiene la fase 2 encendida. */
function SinFase2() {
  return (
    <main className="estados-flow grid min-h-dvh place-items-center bg-estado-fondo px-4 py-10 text-estado-tinta">
      <div className="w-full max-w-[420px] rounded-2xl border border-estado-borde-control bg-estado-superficie-opaca p-6">
        <p className="font-lv-display text-[11px] font-bold uppercase tracking-[0.18em] text-estado-accion">
          Estados de WhatsApp
        </p>
        <h1 className="mt-2 font-lv-display text-[24px] font-extrabold leading-tight tracking-[-0.03em]">
          La fase 2 no está activa
        </h1>
        <p className="mt-3 text-[14px] leading-relaxed text-estado-tinta-suave">
          El kit de marca se abre cuando administración enciende la fase 2 de
          los estados para este negocio. Mientras tanto, tus estados con frase
          siguen funcionando igual.
        </p>
        <Link
          href="/estados"
          className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-estado-borde-control bg-estado-superficie-opaca px-4 font-lv-display text-[14px] font-semibold text-estado-tinta transition-colors hover:border-estado-accion hover:bg-estado-fondo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo"
        >
          <ArrowLeft size={16} aria-hidden />
          Volver a mis estados
        </Link>
      </div>
    </main>
  );
}
