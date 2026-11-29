import Link from "next/link";
import { CategoryIcon } from "@/components/admin/category-icon";
import type { CategoriaPortada } from "@/lib/portada-server";
import { provincePath } from "@/lib/structured-data";
import { slugify } from "@/lib/utils";
import { Reveal } from "./reveal";

/**
 * «Explora [ciudad]»: solo las categorías que tienen negocios publicados.
 *
 * Cada enlace va al listado de la categoría en la provincia
 * (`/santiago-de-cuba/cafeteria`), una página de servidor que funciona sin
 * JavaScript. Debajo, las otras provincias con fichas: son el otro eje por el
 * que se busca en Cuba.
 */
export function ExploraCiudad({
  ciudad,
  categorias,
  provincias,
}: {
  ciudad: string;
  categorias: CategoriaPortada[];
  provincias: string[];
}) {
  if (categorias.length === 0) return null;

  return (
    <section className="py-8 sm:py-12">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
          Explora
        </p>
        <Reveal
          as="h2"
          text={`Explora ${ciudad}.`}
          accent={ciudad}
          className="mt-3 font-lv-display text-[clamp(26px,4vw,42px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
        />

        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {categorias.map((categoria) => (
            <li key={categoria.label}>
              <Link
                href={categoria.href} data-evento="landing_category_click" data-meta-tipo="categoria" data-meta-valor={categoria.label}
                className="group flex h-full items-center gap-3 rounded-2xl border border-ink/10 bg-white p-4 shadow-soft transition duration-300 ease-outquint hover:-translate-y-0.5 hover:border-verde-300 hover:shadow-card"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-verde-50 text-verde-600">
                  <CategoryIcon icon={categoria.icon} size={18} strokeWidth={1.9} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-lv-display text-sm font-semibold text-ink group-hover:text-verde-700">
                    {categoria.label}
                  </span>
                  <span className="block text-xs text-ink-soft/75">
                    {categoria.total} {categoria.total === 1 ? "negocio" : "negocios"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>

        {provincias.length > 0 && (
          <div className="mt-8">
            <p className="text-sm font-medium text-ink-soft/75">Otras provincias</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {provincias.map((provincia) => (
                <li key={provincia}>
                  <Link
                    href={provincePath(slugify(provincia))} data-evento="landing_category_click" data-meta-tipo="provincia" data-meta-valor={provincia}
                    className="inline-flex min-h-11 items-center rounded-full border border-ink/15 bg-white px-4 font-lv-display text-sm text-ink transition duration-300 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-700"
                  >
                    {provincia}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
