import type { Metadata } from "next";
import { cache } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Image as ImageIcon } from "lucide-react";
import { estaAgotado } from "@/lib/disponibilidad";
import { productosCanonicos } from "@/lib/productos-server";
import { slugProducto } from "@/lib/productos";
import { absoluteUrl } from "@/lib/structured-data";
import { formatMenuPrice } from "@/lib/utils";

/**
 * La comparación de un producto entre negocios.
 *
 * La URL es el slug del producto (`/producto/cafe-con-leche`), no el `id` de
 * una fila: el mismo plato puede estar en varias cartas y esta página las
 * reúne. La lectura va directa a la base —sin `fetch` interno— porque es un
 * Server Component y necesita las filas en el mismo render.
 *
 * `cache` comparte la consulta entre `generateMetadata` y la página: sin él,
 * cada visita pediría dos veces lo mismo.
 */
const cargarProducto = cache(productosCanonicos);

type ProductoParams = { params: Promise<{ nombre: string }> };

export async function generateMetadata({
  params,
}: ProductoParams): Promise<Metadata> {
  const { nombre } = await params;
  const resultados = await cargarProducto(nombre).catch(() => []);
  const producto = resultados[0]?.item.name ?? nombre;
  const slug = slugProducto(producto);
  const url = slug ? absoluteUrl(`/producto/${slug}`) : undefined;
  const imagen = resultados[0]?.item.image;
  const imagenAbsoluta = imagen
    ? /^https?:\/\//i.test(imagen)
      ? imagen
      : absoluteUrl(imagen)
    : undefined;

  return {
    title: `${producto} en Cuba · La Verde`,
    description:
      resultados.length > 1
        ? `Compara precios y disponibilidad de ${producto} en ${resultados.length} negocios cubanos.`
        : `Precio, disponibilidad y menú de ${producto} en La Verde.`,
    alternates: url ? { canonical: url } : undefined,
    openGraph: {
      type: "website",
      title: `${producto} en Cuba · La Verde`,
      description: `Precio y disponibilidad de ${producto} en los negocios de La Verde.`,
      url,
      images: imagenAbsoluta
        ? [{ url: imagenAbsoluta, alt: producto }]
        : undefined,
    },
  };
}

export default async function ProductoComparadorPage({
  params,
}: ProductoParams) {
  const { nombre } = await params;
  const resultados = await cargarProducto(nombre);

  /* Sin coincidencias no hay página que enseñar: un 404 es más honesto que un
     200 con «no encontrado» y evita que el buscador indexe una URL vacía. */
  if (resultados.length === 0) notFound();

  const producto = resultados[0]!.item.name;

  return (
    <section className="mx-auto w-full max-w-[960px] px-gutter py-12">
      <nav
        aria-label="Migas de pan"
        className="mb-6 flex flex-wrap items-center gap-2 text-small text-ink-soft/75"
      >
        <Link href="/" className="transition-colors hover:text-verde-700">
          Inicio
        </Link>
        <span aria-hidden>/</span>
        <Link
          href="/lugares"
          className="transition-colors hover:text-verde-700"
        >
          Lugares
        </Link>
      </nav>

      <h1 className="mb-4 font-lv-display text-[32px] font-bold text-ink">
        {producto}
      </h1>
      <p className="mb-8 text-ink-soft/75 text-lead">
        {resultados.length === 1
          ? "Lo encontramos en este negocio:"
          : `Precios y disponibilidad en ${resultados.length} negocios:`}
      </p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {resultados.map(({ placeId, placeSlug, placeName, item }) => {
          const hrefMenu = `/m/${placeSlug}`;
          const precio =
            item.tipoPrecio === "consultar"
              ? "A consultar"
              : formatMenuPrice(item.price, item.currency);
          const agotado = estaAgotado(item);

          return (
            <article
              key={placeId}
              className="flex flex-col overflow-hidden rounded-lv-lg border border-ink/10 bg-white shadow-soft transition-colors duration-300 hover:border-verde-300"
            >
              <Link
                href={hrefMenu}
                aria-label={`Ver la carta de ${placeName}`}
                className="relative block aspect-[4/3] w-full overflow-hidden bg-sand-deep text-verde-600"
              >
                {item.image ? (
                  <Image
                    src={item.image}
                    alt={`Foto de ${item.name}`}
                    fill
                    sizes="(min-width: 1024px) 300px, (min-width: 640px) 45vw, 90vw"
                    quality={70}
                    className={
                      agotado ? "object-cover grayscale" : "object-cover"
                    }
                  />
                ) : (
                  <span className="absolute inset-0 grid place-items-center">
                    <ImageIcon
                      size={32}
                      strokeWidth={1.8}
                      className="opacity-50"
                    />
                  </span>
                )}
              </Link>

              <div className="flex flex-1 flex-col p-4">
                <Link
                  href={hrefMenu}
                  className="font-lv-display text-body font-semibold leading-snug text-ink transition-colors hover:text-verde-700"
                >
                  {placeName}
                </Link>
                <p className="mt-1 text-small text-ink-soft/75">
                  {item.category?.trim() || "Sin categoría"}
                </p>
                {item.description ? (
                  <p className="mt-2 line-clamp-2 text-small leading-snug text-ink-soft/75">
                    {item.description}
                  </p>
                ) : null}

                <div className="mt-auto border-t border-ink/10 pt-4">
                  <p className="font-lv-display text-body font-medium text-ink">
                    {precio ? (
                      <span className="text-verde-700">{precio}</span>
                    ) : (
                      <span className="text-ink-soft/75">
                        Precio no disponible
                      </span>
                    )}
                  </p>
                  <p
                    className={
                      agotado
                        ? "text-small text-ink-soft/75"
                        : "text-small text-verde-600"
                    }
                  >
                    {agotado ? "Agotado" : "Disponible"}
                  </p>
                </div>

                <Link
                  href={hrefMenu}
                  className="mt-4 inline-flex items-center justify-center rounded-full border border-verde-200 bg-verde-50 px-4 py-2 text-center font-lv-display text-small font-semibold text-verde-700 transition-colors duration-300 hover:border-verde-300 hover:bg-verde-100"
                >
                  Ver menú
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
