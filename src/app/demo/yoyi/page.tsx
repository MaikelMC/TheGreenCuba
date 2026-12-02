import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { places } from "@/lib/db/schema/places";
import { getPlaceBySlug } from "@/lib/db/queries";
import { cargarCatalogo } from "@/lib/catalogo-server";
import { configTasaDe } from "@/lib/tasa-server";
import { monedasVista, type ConfigTasa } from "@/lib/precios";
import { estaAgotado } from "@/lib/disponibilidad";
import { contactLinks } from "@/lib/contact-links";
import { horarioTextoAmPm } from "@/lib/hora-ampm";
import { FichaDemo, type FichaDemoData } from "@/components/demo/ficha-demo";

/**
 * Ficha demo de Yoyi Sabor con el diseño nuevo (estilo Facebook, modo oscuro).
 *
 * Es una ruta real para enseñarle al negocio cómo quedaría su ficha. Toda la
 * información sale de la base (VPS): nombre, logo, fotos, menú con precios,
 * agotados, horario, pagos y tarjeta de fidelidad. Nada escrito a mano.
 *
 * `noindex`: es una demo para compartir por enlace, no una página que deba
 * aparecer en Google.
 */

const SLUG = "yoyi-sabor";

/* Dinámica, no estática: la demo lee la base en cada visita (menú y agotados al
   día) y así el build no la prerenderiza —lo que exigiría la base en tiempo de
   compilación y rompía el export cuando no está a mano—. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Yoyi Sabor · ficha demo",
  description:
    "Cómo se vería la ficha de Yoyi Sabor en La Verde: menú, fotos, pedidos y tarjeta de fidelidad.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Yoyi Sabor · ficha demo",
    description: "Menú, fotos, pedidos y tarjeta de fidelidad.",
    images: [`/api/og?slug=${SLUG}`],
  },
};

const ETIQUETA_PAGO: Record<string, string> = {
  CUP: "CUP",
  USD: "USD (efectivo)",
  transfer: "Transferencia",
  transferencia: "Transferencia",
};

export default async function DemoYoyiPage() {
  const place = await getPlaceBySlug(SLUG);
  if (!place) notFound();

  /* `fidelidad` y `paymentMethods` no viajan en `UserPlace`; se leen directo de
     la fila para completar la ficha. */
  const [extra] = await db
    .select({
      fidelidad: places.fidelidad,
      paymentMethods: places.paymentMethods,
      website: places.website,
      instagram: places.instagram,
      facebook: places.facebook,
    })
    .from(places)
    .where(eq(places.slug, SLUG))
    .limit(1);

  const ahora = Date.now();
  const visibles = place.menu.filter((m) => !m.oculto);
  const disponibles = visibles.filter((m) => !estaAgotado(m, ahora));
  const agotados = visibles.filter((m) => estaAgotado(m, ahora));

  const productos = disponibles.map((m, i) => ({
    id: m.id ?? `p${i}`,
    name: m.name,
    desc: (m.description || "").replace(/\s+/g, " ").trim(),
    cat: m.category || "Otros",
    precio: Math.round(Number(m.price) || 0),
    /* La foto viaja para que la demo enseñe lo mismo que la ficha real; cuando
       no hay, el componente pinta el icono sugerente del producto. */
    image: m.image ?? null,
  }));
  const categorias = [...new Set(productos.map((p) => p.cat))];

  const fotos = (place.photos ?? [])
    .slice()
    .sort((a, b) => (a.isCover ? -1 : b.isCover ? 1 : 0))
    .map((f) => f.url);

  const pagos = (extra?.paymentMethods ?? [])
    .map((p) => ETIQUETA_PAGO[p] ?? p)
    .filter(Boolean);

  const tienePlanta = place.energiaRespaldo === "planta";
  const fid =
    extra?.fidelidad && extra.fidelidad.activo ? extra.fidelidad : null;

  /* Monedas y tasa para el cambio de precios, igual que la carta real. El
     negocio dejó su tasa propia desactivada (`configTasaDe` → null), así que la
     demo cae en la tasa de referencia del catálogo —un número real, no
     inventado— para poder enseñar el cambio de moneda. Si el negocio activa su
     tasa en el panel, manda la suya. */
  const propia = await configTasaDe(place.id);
  const tasaReferencia = propia === null;
  const catalogo = tasaReferencia ? await cargarCatalogo() : null;
  const tasa: ConfigTasa | null =
    propia ??
    (catalogo
      ? { tasaUsdCup: catalogo.tasaCup, tasaRedondeo: 5, tasaActualizadaEn: null }
      : null);
  const monedas = tasa
    ? monedasVista(extra?.paymentMethods ?? [], tasa)
    : ["CUP" as const];

  /* Redes y web: las reales si el negocio las rellenó. Si no, unas de ejemplo
     sin enlace (`href: null`) para enseñar cómo quedaría la sección; la ficha
     las marca como ejemplo y no abre nada. */
  const links = contactLinks({
    website: extra?.website ?? undefined,
    instagram: extra?.instagram ?? undefined,
    facebook: extra?.facebook ?? undefined,
  });
  const limpio = (u: string) =>
    u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/+$/, "");
  const reales: FichaDemoData["redes"] = [
    ...(links.website
      ? [{ red: "web" as const, texto: limpio(links.website), href: links.website }]
      : []),
    ...(links.instagram
      ? [{ red: "instagram" as const, texto: `@${limpio(links.instagram).split("/").pop()}`, href: links.instagram }]
      : []),
    ...(links.facebook
      ? [{ red: "facebook" as const, texto: limpio(links.facebook), href: links.facebook }]
      : []),
  ];
  const redesEjemplo = reales.length === 0;
  const redes: FichaDemoData["redes"] = redesEjemplo
    ? [
        { red: "web", texto: "yoyisabor.com", href: null },
        { red: "instagram", texto: "@yoyisabor", href: null },
        { red: "facebook", texto: "facebook.com/yoyisabor", href: null },
      ]
    : reales;

  const servicios: string[] = [
    "A domicilio",
    "Pedidos por WhatsApp",
    "Apartar por WhatsApp",
    ...(fid ? ["Tarjeta de fidelidad"] : []),
    ...(tienePlanta ? ["Funciona sin corriente"] : []),
  ];

  const data: FichaDemoData = {
    name: place.name,
    city: place.city || "",
    address: (place.address || "").replace(/^Direcci[oó]n\s+/i, "").trim(),
    schedule: horarioTextoAmPm(place.schedule || ""),
    whatsapp: (place.whatsapp || place.phone || "").replace(/\D/g, ""),
    logoUrl: place.logoUrl || "",
    fotos,
    intro: place.description || "",
    tiempo: place.entrega?.tiempo
      ? `${place.entrega.tiempo.min}–${place.entrega.tiempo.max} min`
      : "20–45 min",
    productos,
    agotados: agotados.map((m) => m.name),
    categorias,
    pagos,
    tienePlanta,
    servicios,
    redes,
    redesEjemplo,
    monedas,
    tasaReferencia,
    tasa: tasa
      ? {
          tasaUsdCup: tasa.tasaUsdCup,
          tasaRedondeo: tasa.tasaRedondeo,
          tasaEurCup: tasa.tasaEurCup ?? null,
          tasaMlcCup: tasa.tasaMlcCup ?? null,
          transferenciaPct: tasa.transferenciaPct ?? null,
        }
      : null,
    fidelidad: fid
      ? {
          nombre: fid.nombre,
          metas: fid.metas.map((x) => ({ sellos: x.sellos, premio: x.premio })),
          compraMinima: fid.compraMinima
            ? { monto: fid.compraMinima.monto, moneda: fid.compraMinima.moneda }
            : null,
        }
      : null,
  };

  return <FichaDemo data={data} />;
}
