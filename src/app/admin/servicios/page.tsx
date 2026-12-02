import type { Metadata } from "next";
import { Clock, Package, Tags } from "lucide-react";
import { CATEGORIAS } from "@/content/servicios-categorias";
import { cargarCatalogo } from "@/lib/catalogo-server";
import {
  precioPackCategoria,
  textoUsd,
} from "@/lib/constructor-modulos";
import { FUNCIONES } from "@/lib/plans";
import { contarDisponibles, contarDisponiblesTotal } from "@/lib/servicios-catalogo";
import { ChapitaEstado } from "@/components/admin/ui/chapita";
import { TarjetaAdmin, TarjetaKpi } from "@/components/admin/ui/tarjeta";

export const metadata: Metadata = {
  title: "Servicios",
  robots: { index: false, follow: false },
};

/**
 * El catálogo de servicios que todavía no existe, solo para el equipo.
 *
 * La página pública `/servicios` pinta únicamente los servicios con
 * `estado: "ya"`. Los `"proximo"` se quedan aquí a propósito: enseñar el plan de
 * producto a la competencia no aporta nada al dueño y sí cuenta lo que viene.
 *
 * Vive bajo `/admin`, así que hereda la puerta del layout —solo un
 * administrador entra— y su armazón. No consulta la base: el catálogo es
 * contenido estático, el mismo que lee la web.
 */
export default async function ServiciosAdminPage() {
  /* El catálogo vivo: los precios de los packs salen de lo guardado en
     /admin/planes, igual que en /servicios. */
  const cat = await cargarCatalogo();
  /* Lo que viene: lo escrito en `proximos` y las funciones del catálogo que la
     categoría usa pero siguen en «Próximamente». Usa el catálogo de fábrica:
     un cambio de `disponible` en /admin/planes se ve en /servicios. */
  const grupos = CATEGORIAS.map((categoria) => ({
    ...categoria,
    publicados: contarDisponibles(categoria),
    proximos: [
      ...categoria.proximos,
      ...categoria.funciones
        .filter((f) => !FUNCIONES[f.id].disponible)
        .map((f) => f.nombre ?? FUNCIONES[f.id].texto),
    ],
  })).filter((categoria) => categoria.proximos.length > 0);

  const totalProximos = grupos.reduce(
    (suma, categoria) => suma + categoria.proximos.length,
    0,
  );
  const totalPublicados = contarDisponiblesTotal();

  return (
    <div className="max-w-4xl">
      <h1 className="font-lv-display text-h3 font-bold text-ink">
        Servicios
      </h1>
      <p className="mt-1 text-small text-ink-soft/75">
        Packs por categoría y lo que está en preparación · lo que está en
        preparación no se publica en la web
      </p>

      <div className="mt-gap-md grid grid-cols-1 gap-gap-sm sm:grid-cols-3">
        <TarjetaKpi
          etiqueta="En preparación"
          valor={totalProximos}
          detalle="servicios que todavía no existen"
          icono={Clock}
        />
        <TarjetaKpi
          etiqueta="Publicados"
          valor={totalPublicados}
          detalle="funciones visibles en /servicios"
          icono={Package}
        />
        <TarjetaKpi
          etiqueta="Categorías"
          valor={grupos.length}
          detalle="con servicios en camino"
          icono={Tags}
        />
      </div>

      <TarjetaAdmin className="mt-gap-md">
        <h2 className="font-lv-display text-body font-bold text-ink">
          Packs por categoría
        </h2>
        <p className="mt-1 text-meta text-ink-soft/75">
          Lo que se ve en /servicios: los módulos de cada pack por separado y con
          el precio del pack. «Lo quiero» manda una solicitud con este precio
          como sugerido. Los packs, los módulos y sus precios se cambian en
          Planes y precios.
        </p>
        <ul className="mt-gap-sm divide-y divide-ink/5">
          {CATEGORIAS.map((categoria) => {
            const precio = precioPackCategoria(categoria.slug, cat);
            const packCat = cat.packsCategoria[categoria.slug]!;
            return (
              <li
                key={categoria.slug}
                className="flex flex-wrap items-baseline justify-between gap-x-gap-sm gap-y-1 py-2.5"
              >
                <span className="min-w-0">
                  <span className="block text-small font-semibold text-ink">
                    {packCat.nombre}
                  </span>
                  <span className="block text-meta text-ink-soft/75">
                    {categoria.corto} ·{" "}
                    {packCat.modulos.map((m) => cat.modulos[m].nombre).join(" + ")}
                  </span>
                </span>
                <span className="shrink-0 text-right text-small tabular-nums text-ink">
                  <s className="text-ink-soft/60">{textoUsd(precio.suelto)}</s>{" "}
                  <b>{textoUsd(precio.pack)} USD</b>
                </span>
              </li>
            );
          })}
        </ul>
      </TarjetaAdmin>

      <h2 className="mt-gap-lg font-lv-display text-body font-bold text-ink">
        En preparación
      </h2>
      <div className="mt-gap-sm flex flex-col gap-gap-sm">
        {grupos.map((categoria) => (
          <TarjetaAdmin key={categoria.slug}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-lv-display text-body font-bold text-ink">
                  {categoria.nombre}
                </h2>
                <p className="mt-1 text-meta text-ink-soft/75">
                  {categoria.descripcion}
                </p>
              </div>
              <ChapitaEstado tono="info">
                {categoria.proximos.length} en preparación
              </ChapitaEstado>
            </div>

            <ul className="mt-gap-sm border-t border-ink/5">
              {categoria.proximos.map((nombre) => (
                <li
                  key={nombre}
                  className="flex items-baseline justify-between gap-3 border-b border-ink/5 py-2.5 last:border-b-0"
                >
                  <span className="text-small text-ink">{nombre}</span>
                  <span className="shrink-0 text-meta text-ink-soft/55">
                    Sin fecha
                  </span>
                </li>
              ))}
            </ul>

            <p className="mt-gap-sm text-meta text-ink-soft/60">
              {categoria.publicados}{" "}
              {categoria.publicados === 1
                ? "función publicada"
                : "funciones publicadas"}{" "}
              en esta categoría, contando las de cualquier negocio.
            </p>
          </TarjetaAdmin>
        ))}
      </div>

      <p className="mt-gap-md text-meta text-ink-soft/60">
        Cuando uno exista, se añade como función en <code>src/lib/plans.ts</code>{" "}
        y la categoría la referencia en{" "}
        <code>src/content/servicios-categorias.ts</code>. Las funciones del
        catálogo se publican al marcarlas disponibles en /admin/planes.
      </p>
    </div>
  );
}
