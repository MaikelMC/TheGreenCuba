import { productosCanonicos } from "@/lib/productos-server";

/**
 * Las ofertas públicas de un producto, agrupadas por negocio.
 *
 * La página `/producto/[nombre]` lee la base directamente; esta ruta queda para
 * clientes externos y para depurar. Comparte `productosCanonicos` con la página
 * para que las dos no puedan discrepar en el filtro de negocios activos.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const nombre = (searchParams.get("nombre") ?? "").trim();

  if (!nombre) {
    return Response.json({ error: "nombre requerido" }, { status: 400 });
  }

  const limitePedido = Number(searchParams.get("limite"));
  const limite =
    Number.isFinite(limitePedido) && limitePedido > 0
      ? Math.min(Math.floor(limitePedido), 50)
      : 10;

  const resultados = (await productosCanonicos(nombre))
    .slice(0, limite)
    .map(({ placeId, placeSlug, placeName, item }) => ({
      placeId,
      negocio: placeName,
      nombre: item.name,
      categoria: item.category ?? null,
      precio: item.price,
      moneda: item.currency,
      descripcion: item.description,
      imagen: item.image ?? null,
      disponibilidad: item.disponibilidad ?? "disponible",
      url: `/m/${placeSlug}`,
    }));

  return Response.json({
    nombre,
    limite: resultados.length,
    resultados,
  });
}
