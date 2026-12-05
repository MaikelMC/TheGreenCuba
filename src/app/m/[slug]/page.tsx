import type { Metadata } from "next";
import { cache } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowUpRight,
  Image as ImageIcon,
  MessageCircle,
  Phone,
} from "lucide-react";
import { getPlaceBySlug, listCategories } from "@/lib/db/queries";
import {
  DEV_PLACE_ID,
  canViewDevPlace,
  devPlaceIndexable,
} from "@/lib/dev-place";
import { getAppUser } from "@/lib/auth/user";
import { whatsappDePedido, whatsappHref } from "@/lib/contact-links";
import { configReserva, hrefCitaServicio } from "@/lib/reserva";
import { familiaDe } from "@/lib/ficha/tipos";
import { configSeguidores } from "@/lib/seguidores";
import {
  absoluteUrl,
  breadcrumbJsonLd,
  categoryPath,
  fichaPath,
  menuJsonLd,
  menuUrl,
  placeJsonLd,
} from "@/lib/structured-data";
import { slugsDeCategorias } from "@/lib/ficha-url-server";
import { placeIcon } from "@/lib/places";
import { tieneFuncion } from "@/lib/plans-server";
import { configTasaDe } from "@/lib/tasa-server";
import { configEntregaPublica } from "@/lib/entrega-server";
import type { ResumenEntrega } from "@/components/menu/menu-header";
import {
  monedaBase,
  monedasVista,
  preciosDeItem,
  type ConfigTasa,
  type MonedaVista,
} from "@/lib/precios";
import { PieTasa } from "@/components/business/tasa-del-dia-card";
import { PrecioMonedas } from "@/components/menu/precio-monedas";
import { SelectorMonedas } from "@/components/menu/selector-monedas";
import {
  cn,
  formatMenuPrice,
  menuTagFallback,
  menuTagStyles,
  slugify,
} from "@/lib/utils";
import { estaAgotado, type Disponibilidad } from "@/lib/disponibilidad";
import { ofertaDe, ofertasVigentes, precioConOferta } from "@/lib/ofertas";
import {
  BotonAgregar,
  PedidoProvider,
  type ProductoPedible,
} from "@/components/menu/pedido-whatsapp";
import { EventosMenu } from "@/components/menu/eventos-menu";
import { MarcaAgregos } from "@/components/menu/marca-agregos";
import {
  cartaConAgregos,
  opcionesDeAgregos,
  sinAgregosSueltos,
} from "@/lib/agregos";
import { PildoraTarjeta } from "@/components/menu/pildora-tarjeta";
import { configFidelidadDe } from "@/lib/fidelidad-server";
import { CartaMenu, type CartaGrupo } from "@/components/menu/carta-menu";
import { MenuHeader } from "@/components/menu/menu-header";
import { siteConfig } from "@/config/site";
import {
  OfertasHero,
  type OfertaDestacada,
} from "@/components/menu/ofertas-hero";
import { ReservaWhatsApp } from "@/components/place/reserva-whatsapp";
import { SeguidorBoton } from "@/components/place/seguidor-boton";
import { MarcaCarta } from "@/components/menu/marca-carta";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { CategoryIcon } from "@/components/admin/category-icon";

/**
 * El menú público: la URL corta y estable que se reparte.
 *
 * Es `/m/{slug}` y no `/place/{id}/carta`. El `slug` es único y no se recalcula
 * al renombrar, así que un QR impreso no se rompe; y el id sigue siendo válido
 * porque la ruta vieja redirige aquí con un 301 (ver
 * `place/[id]/carta/page.tsx`).
 *
 * **A propósito fuera de `(main)`.** Ese layout es un componente de cliente que
 * monta `PlacesProvider` —el catálogo entero, en el navegador—, `SearchProvider`,
 * `MotionConfig` y el `Header`: para una carta que se abre desde un QR y que la
 * mayoría de las veces se mira una sola vez, todo eso es peso muerto. Aquí solo
 * se hereda el layout raíz.
 *
 * **Todo se resuelve en el servidor** —las filas, con la oferta ya emparejada y
 * sin `motion`— y `CartaMenu` tampoco es isla de cliente: sus chips son anclas
 * a los grupos, que están todos en la página. Quien tocaba una categoría cuando
 * esto filtraba perdía de vista el resto de la carta, y el filtro costaba
 * estado en el navegador para esconder lo que ya venía pintado.
 *
 * Las islas de cliente son dos, y ninguna pinta la carta. `EventosMenu` solo
 * cuenta visitas, clics de contacto y productos que entran en pantalla —pide un
 * beacon por visita, no uno por producto, porque la carta la abre gente con
 * datos contados— y `ThemeToggle` es el disco de claro/oscuro.
 *
 * El tema lo pone el sistema por defecto; en la carta se puede cambiar a mano
 * porque quien la abre desde un QR puede venir con el móvil en oscuro y estar a
 * pleno sol.
 *
 * El tope `productos_max` no se aplica al pintar: es antiabuso y ya corta al
 * guardar (ver `PATCH /api/places/[id]`). El menú se enseña completo.
 *
 * `revalidate` deja que la página sea ISR; el contenido cacheado detrás
 * (`getPlaceBySlug`) se invalida con `revalidateTag(CATALOG_TAG)` en cuanto el
 * dueño guarda, así que editar el menú se ve sin esperar al TTL.
 */
export const revalidate = 300;

/**
 * El tamaño de los botones de contacto del encabezado, en móvil.
 *
 * En la carta ancha van sueltos en una fila que envuelve; en un teléfono de
 * 360 px cada pastilla de 44 px ocupaba una línea entera y la cabecera se comía
 * la pantalla antes de la primera entrada del menú. Aquí bajan a 40 px, con
 * menos relleno, letra de 12 px e icono de 14 px, y la fila pasa a rejilla de
 * dos columnas (ver el contenedor) para que caigan alineados y del mismo ancho.
 *
 * 40 px sigue por debajo de los 44 que pide la guía táctil; el hueco de 8 px que
 * los separa hace que el gesto no roce al botón de al lado, y quien abre la
 * carta viene de un QR y toca una sola vez. De `sm` en adelante recuperan los
 * 44 px.
 */
const BTN_CONTACTO =
  "h-auto min-h-10 w-full justify-center px-gap-sm text-meta [&_svg]:size-3.5 sm:h-11 sm:w-auto sm:px-gap-md sm:text-small sm:[&_svg]:size-4";

const getPlace = cache(async (slug: string, overrideFor?: string) => {
  try {
    /* La carta del negocio de prueba es pública a propósito (se reparte por QR);
       `overrideFor` solo añade encima la copia personal de quien la mira, si es
       su dueño autorizado. Ver `dev-place-server.ts`. */
    return await getPlaceBySlug(slug, {
      includeDev: slug === DEV_PLACE_ID,
      overrideFor,
    });
  } catch {
    return null;
  }
});

/** El slug real de la categoría, para una miga que no invente URLs. */
const getCategorySlug = cache(async (name: string) => {
  try {
    const categories = await listCategories();
    return (
      categories.find((category) => category.label === name)?.value ?? null
    );
  } catch {
    return null;
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const place = await getPlace(slug);

  /* Sin `loading.tsx` propio, por lo mismo que la ficha: el límite de Suspense
     mandaba la cáscara con 200 antes de que la página dijera 404. */
  if (!place) notFound();

  const where = place.city || place.barrio || "Cuba";
  /* Los ocultos no cuentan: el dueño los sacó de la carta pública. */
  const count = place.menu.filter((item) => !item.oculto).length;
  const title = `Menú de ${place.name} — ${place.category} en ${where}`;
  const description = count
    ? `${count} ${count === 1 ? "entrada" : "entradas"} con precios y fotos en el menú de ${place.name}.`
    : `${place.name}, ${place.category} en ${where}.`;
  const cover = place.logoUrl ?? place.photos?.[0]?.url;

  /* La carta online se puede añadir a la pantalla de inicio igual que la app y
     que la tarjeta de sellos. Aquí se sobreescribe el manifiesto global por el
     de la carta: así la app instalada abre en `/m/{slug}` —no en `/home`— y el
     icono es el logo del negocio con la insignia de menú. Safari lee el link al
     parsear el HTML, antes de que corra cualquier JS, así que tiene que salir
     del servidor y no de un swap en el cliente. */
  return {
    title,
    description,
    alternates: { canonical: `/m/${place.slug}` },
    manifest: `/api/menu/${place.slug}/manifest`,
    /* iOS Safari usa `<link rel="apple-touch-icon">` para el icono de pantalla
       de inicio, no los `icons` del manifiesto. No sirve apuntarlo al logo
       guardado: es WebP, vive en el bucket y el iPhone exige un PNG cuadrado y
       opaco. La ruta lo entrega con la insignia ya puesta. */
    icons: {
      apple: [
        {
          url: `/api/menu/${place.slug}/icono/180`,
          sizes: "180x180",
          type: "image/png",
        },
      ],
    },
    /* La etiqueta del icono en iOS. Se queda el nombre del negocio: la insignia
       del icono ya dice «menú», y así no se corta ni se confunde con la tarjeta
       de sellos («Sellos · …») del mismo negocio. */
    appleWebApp: {
      capable: true,
      title: place.name,
      statusBarStyle: "default",
    },
    openGraph: {
      type: "website",
      title,
      description,
      url: menuUrl(place.slug),
      /* La foto del negocio manda cuando la hay. Cuando no, la tarjeta del
         negocio la genera `/api/og`: antes la servía `opengraph-image.tsx`,
         pero la convención de metadatos metía `next/og` y sharp (~12 MB) en
         el chunk de la página. */
      images: cover ? [cover] : [`/api/og?slug=${place.slug}`],
    },
    twitter: { card: "summary_large_image", title, description },
    /* Solo se indexa un menú publicado y con algo dentro. El negocio de prueba
       nunca: fuera de desarrollo es una ficha privada a la que se llega por URL
       (ver `dev-place.ts`). */
    robots:
      place.isActive &&
      place.status === "active" &&
      count > 0 &&
      devPlaceIndexable(place.id)
        ? undefined
        : { index: false, follow: true },
  };
}

/* Clases del precio: las comparten el original y sus versiones convertidas. */
const PRECIO =
  "font-lv-display text-body font-bold leading-snug text-ink sm:text-h3";
const PRECIO_DE = "font-lv-display text-meta text-ink-soft/75 line-through";
const PRECIO_POR = "font-lv-display text-small font-semibold text-verde-600";

/** Una entrada del menú, resuelta en el servidor. Sin `motion` ni estado. */
function MenuRow({
  item,
  conAgregos = false,
  productoId,
  pedible,
  whatsappCita,
  oferta,
  configTasa = null,
  monedas = [],
}: {
  item: {
    name: string;
    description: string;
    price: string;
    currency: string;
    tag?: string;
    category?: string;
    image?: string;
    disponibilidad?: Disponibilidad;
    agotadoHasta?: number | null;
    admiteAgregos?: boolean;
  };
  /** La carta tiene agregos que ofrecer: los productos marcados enseñan la marca. */
  conAgregos?: boolean;
  /** Identificador estable del producto, para el carrito. */
  productoId: string;
  /** `true` si el plan incluye pedidos y el producto se puede pedir hoy. */
  pedible: boolean;
  /** WhatsApp al que se pide la cita cuando el negocio reserva servicios. */
  whatsappCita?: string;
  /**
   * El precio de la oferta flash, ya resuelto arriba. `undefined` cuando no hay
   * ninguna viva sobre este producto o cuando no hay cifra que tachar.
   */
  oferta?: { de: string; por: string };
  configTasa?: ConfigTasa | null;
  /** Monedas a las que se puede ver la carta (precios mixtos). */
  monedas?: MonedaVista[];
}) {
  const priceText = formatMenuPrice(item.price, item.currency);
  const { secundario } = preciosDeItem(item, configTasa ?? null);
  const enOferta = Boolean(oferta && priceText);
  /* Agotado no es «no está»: el producto sigue en la carta, apagado y con la
     etiqueta, para que quien lo buscaba sepa que hoy no hay sin creer que
     desapareció del menú.
     Pasa por `estaAgotado`, como la ficha y el panel: un «agotado hasta
     mañana» vuelve solo a pedirse cuando pasa `agotadoHasta`. */
  const agotado = estaAgotado(item);

  return (
    <div
      /* `data-producto` lo lee la isla de eventos para contar qué se ve. Es el
         nombre y no el id porque el id puede faltar en las entradas viejas.
         `data-buscar` es el texto que mira el buscador: nombre y descripción,
         para que «sin cebolla» también encuentre el plato. */
      data-producto={item.name}
      data-buscar={`${item.name} ${item.description}`}
      /* El apagado de lo agotado va por token, no con `opacity` en la caja: la
         opacidad arrastra también las chapitas de dentro y «Agotado» caía a
         2,3:1. Lo que se apaga es lo que el ojo lee —la foto y el nombre—, y así
         la chapita que dice por qué se ve a plena tinta.

         El borde verde de «ya está en el pedido» sale de `:has()` mirando el
         `data-en-pedido` que pone `BotonAgregar`: esta tarjeta se sirve desde el
         servidor y no puede saber nada del carrito, pero sí puede reaccionar a
         lo que el cliente deja escrito dentro. Donde `:has()` no llegue no pasa
         nada: el botón relleno sigue diciendo lo mismo. */
      className="flex min-w-0 flex-col rounded-2xl border border-ink/10 bg-white p-gap-xs shadow-soft has-[[data-en-pedido]]:border-verde-400 sm:p-gap-sm"
    >
      {/* La foto cuadrada manda la tarjeta y el texto va debajo, dentro de la
          misma caja: el contorno es lo que separa un producto del siguiente, y
          el relleno de la tarjeta es lo que la deja más recogida. */}
      <div
        className={cn(
          "relative aspect-square w-full overflow-hidden rounded-lv-lg border border-ink/5 bg-sand-deep text-verde-600",
          agotado && "grayscale",
        )}
      >
        {item.image ? (
          <Image
            src={item.image}
            alt={item.name ? `Foto de ${item.name}` : ""}
            fill
            sizes="(min-width: 768px) 440px, 45vw"
            quality={70}
            className="object-cover"
          />
        ) : (
          /* El mismo hueco que la ficha: quien no subió foto ve el icono de
             «aquí iría una foto», no un plato dibujado por la fuente del
             sistema, que en Windows y en Android sale distinto. */
          <span className="absolute inset-0 grid place-items-center">
            <ImageIcon size={28} strokeWidth={1.8} className="opacity-50" />
          </span>
        )}
      </div>

      {/* `flex-1` + `flex-col`: la tarjeta estirada por la rejilla reparte el
          alto sobrante en el cuerpo del texto, y el precio cae al fondo. */}
      <div className="mt-gap-sm flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 flex-wrap items-center gap-gap-xs">
          {/* Nombre a 16 px en el teléfono y a 22 desde `sm`: a 360 px la
              tarjeta mide ~154 px y un nombre de 22 px se come tres líneas.
              `line-clamp` y `overflow-wrap:anywhere` lo cortan a dos líneas,
              también si el dueño escribe una palabra sin espacios. */}
          <span
            className={cn(
              "min-w-0 line-clamp-2 font-lv-display text-body font-bold leading-snug [overflow-wrap:anywhere] sm:text-h3",
              agotado ? "text-ink-soft" : "text-ink",
            )}
          >
            {item.name}
          </span>
          {enOferta && (
            <span className="rounded-full bg-verde-400 px-[8px] py-[2px] font-lv-display text-[10px] font-semibold uppercase tracking-[0.16em] text-verde-950">
              Oferta
            </span>
          )}
          {conAgregos && item.admiteAgregos && !agotado && <MarcaAgregos />}
          {/* Arena y no el rojo del sistema: `text-destructive` sobre su propio
              tinte a 10 px daba 3,8:1 y no llegaba al 4,5:1 de la letra
              pequeña. «Agotado» es un estado, no una alarma, y el gris lo dice
              sin gritar al lado del verde de «Oferta». */}
          {agotado && (
            <span className="rounded-full bg-sand-deep px-[8px] py-[2px] font-lv-display text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
              Agotado
            </span>
          )}
        </div>
        {item.description && (
          <div className="line-clamp-2 text-small leading-snug text-ink-soft/75 sm:text-body">
            {item.description}
          </div>
        )}
        {(priceText || item.tag || pedible || whatsappCita) && (
          <div className="mt-auto flex flex-wrap items-center gap-gap-xs pt-[6px]">
            {/* `flex-wrap`: en el teléfono la tarjeta mide ~154 px y un precio
                con chapita y «+» ya no cabe en una línea. Que baje el bloque de
                la derecha antes que desbordar. */}
            {enOferta && oferta ? (
              <span className="flex items-baseline gap-gap-xs">
                <PrecioMonedas
                  price={oferta.de}
                  currency={item.currency}
                  config={configTasa}
                  monedas={monedas}
                  className={PRECIO_DE}
                >
                  <span className={PRECIO_DE}>
                    {formatMenuPrice(oferta.de, item.currency)}
                  </span>
                </PrecioMonedas>
                <PrecioMonedas
                  price={oferta.por}
                  currency={item.currency}
                  config={configTasa}
                  monedas={monedas}
                  className={PRECIO_POR}
                >
                  <span className={PRECIO_POR}>
                    {formatMenuPrice(oferta.por, item.currency)}
                  </span>
                </PrecioMonedas>
              </span>
            ) : (
              priceText && (
                <span className="flex flex-col">
                  <PrecioMonedas
                    price={item.price}
                    currency={item.currency}
                    config={configTasa}
                    monedas={monedas}
                    className={PRECIO}
                  >
                    <span className={PRECIO}>{priceText}</span>
                  </PrecioMonedas>
                  {secundario && (
                    <span
                      data-secundario
                      className="tabular-nums text-[13px] leading-none text-muted-foreground"
                    >
                      {secundario}
                    </span>
                  )}
                </span>
              )
            )}
            {/* La chapita y el «añadir» van juntos a la derecha: el
                `ml-auto` es de los dos, así que da igual cuál de ellos falte. */}
            {(item.tag || pedible || whatsappCita) && (
              <span className="ml-auto flex items-center gap-gap-xs">
                {item.tag && (
                  <span
                    className={cn(
                      "rounded-full px-[8px] py-[2px] font-lv-display text-[10px] font-semibold uppercase tracking-[0.16em]",
                      menuTagStyles[item.tag] ?? menuTagFallback,
                    )}
                  >
                    {item.tag}
                  </span>
                )}
                {whatsappCita ? (
                  <a
                    href={hrefCitaServicio(whatsappCita, item)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Reservar ${item.name}`}
                    className="inline-flex h-9 items-center justify-center gap-[5px] rounded-full border border-verde-500 px-gap-sm font-lv-display text-meta font-semibold text-verde-700 transition-colors duration-300 hover:bg-verde-50 active:scale-95"
                  >
                    <MessageCircle size={13} strokeWidth={1.8} />
                    Reservar
                  </a>
                ) : pedible ? (
                  <BotonAgregar
                    producto={{
                      id: productoId,
                      name: item.name,
                      /* El precio que va al pedido es el de la oferta: el
                         carrito arma el mensaje de WhatsApp con esta cifra, y
                         mandarle el de la carta sería pedirle al cliente que
                         pague de más. */
                      price: enOferta && oferta ? oferta.por : item.price,
                      currency: item.currency,
                      admiteAgregos: conAgregos && item.admiteAgregos,
                      description: item.description,
                      image: item.image,
                    }}
                  />
                ) : null}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default async function MenuPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  /* Solo el negocio de prueba pregunta por la sesión; el resto de cartas no
     paga nada por esto. */
  const devUser = slug === DEV_PLACE_ID ? await getAppUser() : null;
  const overrideFor =
    devUser?.id && canViewDevPlace(devUser.email) ? devUser.id : undefined;
  const place = await getPlace(slug, overrideFor);
  if (!place) notFound();

  /* Lo que el dueño ocultó desde el panel no sale en la carta pública: ni en
     los grupos, ni en las ofertas, ni en el carrito. Se filtra una vez aquí y
     todo lo de abajo lee de esta lista. */
  const menu = place.menu.filter((item) => !item.oculto);

  /* Agregos: los productos marcados abren un modal para elegirlos, y los
     agregos dejan de salir como productos sueltos en la lista. */
  const conAgregos = cartaConAgregos(menu);
  const opcionesAgregos = opcionesDeAgregos(menu);
  const menuLista = sinAgregosSueltos(menu);

  const categorySlug = await getCategorySlug(place.category);
  const breadcrumbs = breadcrumbJsonLd([
    { name: "Inicio", url: absoluteUrl("/") },
    { name: "Directorio", url: absoluteUrl("/lugares") },
    ...(categorySlug
      ? [{ name: place.category, url: absoluteUrl(categoryPath(categorySlug)) }]
      : []),
    { name: place.name, url: absoluteUrl(`/m/${place.slug}`) },
  ]);

  const brand = place.logoUrl ?? place.photos?.[0]?.url ?? null;
  const whatsapp = place.whatsapp ? whatsappHref(place.whatsapp) : "";
  const phone = place.phone?.trim() ?? "";
  const closed = place.status !== "active";
  const showFichaLink =
    place.id !== DEV_PLACE_ID || canViewDevPlace(devUser?.email);
  /* La ficha en su URL legible (`/<provincia>/<slug>`); el negocio de prueba
     se queda en `/place/<id>`, que es la única ruta que lo sirve. */
  const fichaHref =
    place.id === DEV_PLACE_ID
      ? `/place/${place.id}`
      : fichaPath(place, await slugsDeCategorias());

  /* El carrito necesita **tres** síes, y se comprueban aquí, en el servidor: el
     navegador solo pinta lo que le llega.

     1. Lo tiene contratado (`whatsapp_pedido`, del módulo Pedidos y reservas).
     2. El dueño no lo ha apagado en Ajustes (`pedidosWhatsapp`).
     3. Hay número al que mandar el pedido.

     El orden importa: los dos que no cuestan nada van primero, así que una
     carta vacía o un negocio sin número —que son la mayoría— no pagan la
     consulta de los permisos. */
  /* `whatsappDePedido` cae al teléfono cuando el dueño no puso un WhatsApp
     aparte: el móvil que atiende el local recibe los dos. */
  const whatsappPedidos = whatsappDePedido(place.whatsapp, place.phone) ?? "";
  const puedePedir =
    menu.length > 0 &&
    place.pedidosWhatsapp &&
    Boolean(whatsappPedidos) &&
    (await tieneFuncion(place.id, "whatsapp_pedido"));

  /* La tarjeta de sellos, solo si el negocio la tiene contratada **y** activa.
     La comprobación del módulo va antes que la lectura de la columna: una carta
     sin la función —la mayoría— no paga la consulta del jsonb. */
  const configTarjeta =
    puedePedir && (await tieneFuncion(place.id, "cliente_frecuente"))
      ? await configFidelidadDe(place.id)
      : null;
  const tarjetaPedido =
    configTarjeta?.activo && configTarjeta.metas[0]
      ? {
          nombre: configTarjeta.nombre,
          metaSellos: configTarjeta.metas[0].sellos,
          premio: configTarjeta.metas[0].premio,
        }
      : null;

  /* Las ofertas vivas, filtradas una vez con el «ahora» de esta petición. La
     carta se sirve sin caché de Next —esta página no está en `unstable_cache`—
     así que una oferta que caduque deja de salir en la siguiente visita, sin
     cron y sin escribir nada. Ver `src/lib/ofertas.ts`. */
  const ofertas = ofertasVigentes(place.ofertas);

  /* El botón de reserva, resuelto con el mismo ayudante que la ficha. El plan lo
     decidió `reservaHabilitada` en el mapeo; aquí solo se traduce a botón. */
  const reserva = configReserva(place);
  /* En servicios con reserva, la tarjeta reserva en vez de añadir al pedido:
     es el mismo criterio que la ficha y evita que una barbería parezca un
     carrito de comida. */
  const familiaNegocio = place.tipoNegocio
    ? familiaDe(place.tipoNegocio)
    : null;
  const esFamiliaServicios = familiaNegocio === "servicios";
  const whatsappReserva = reserva?.whatsapp || place.whatsapp || "";
  const usaReserva =
    (Boolean(reserva) && (esFamiliaServicios || reserva?.tipo === "cita")) ||
    (esFamiliaServicios && Boolean(whatsappReserva));
  const whatsappCita = usaReserva ? whatsappReserva : "";
  const pedidosActivos = puedePedir && !usaReserva;

  /* Las que se pueden destacar: la oferta tiene que apuntar a una entrada que
     siga en la carta (una huérfana no tiene ni precio ni foto que enseñar) y
     una sola tarjeta por producto. `ofertas` ya viene ordenada por caducidad,
     así que la primera que gana es la más urgente, igual que en la fila. */
  const ofertasDestacadas: OfertaDestacada[] = [];
  const productosConOferta = new Set<string>();
  for (const oferta of ofertas) {
    if (productosConOferta.has(oferta.productoId)) continue;
    const item = menu.find((entrada) => entrada.id === oferta.productoId);
    if (!item) continue;
    productosConOferta.add(oferta.productoId);
    ofertasDestacadas.push({
      oferta,
      item,
      productoId: oferta.productoId,
      precios: precioConOferta(item.price, oferta),
      pedible: pedidosActivos && !estaAgotado(item),
      agotado: estaAgotado(item),
    });
  }

  /* Y el de los avisos, con el mismo reparto: el enlace solo llega resuelto si
     el plan lo incluye y hay bot. La carta es donde alguien ve las ofertas, así
     que aquí el botón vale el doble. */
  const seguidores = configSeguidores(place);

  /* La tasa del día: si está activa y el negocio tiene el plan, viaja a la carta
     para pintar el equivalente en CUP en cada producto. `configTasaDe` ya
     devuelve `null` si está desactivada o sin plan. */
  const configTasa = await configTasaDe(place.id);
  /* Precios mixtos: monedas que acepta y tienen tasa. Sus precios se pintan
     todos y `SelectorMonedas` elige cuál se ve. */
  const monedasCarta = monedasVista(place.payments, configTasa);

  /* Zonas de domicilio: solo si el negocio tiene el plan y zonas configuradas. */
  const configEntrega = await configEntregaPublica(place.id);
  const zonasActivas =
    configEntrega?.costo.modo === "zonas"
      ? configEntrega.costo.zonas.filter((z) => z.activa)
      : [];
  const resumenEntrega: ResumenEntrega | null =
    zonasActivas.length > 0
      ? (() => {
          const minimo = Math.min(...zonasActivas.map((z) => z.monto));
          const partes: string[] = [];
          if (configEntrega?.domicilio) {
            partes.push(
              minimo === 0
                ? "Domicilio gratis"
                : `Domicilio desde ${minimo} ${zonasActivas[0]!.moneda}`,
            );
          }
          if (configEntrega?.recogida) partes.push("Recogida en local");
          return partes.length > 0 ? { texto: partes.join(" · ") } : null;
        })()
      : null;

  /* Agrupación estable por categoría, en el orden en que el dueño la escribió.
     `Map` conserva la inserción, así que «Entrantes» sale antes que «Postres»
     sin ordenar alfabéticamente. Las entradas sin categoría caen en un grupo
     sin nombre que va donde aparezca la primera. */
  const groups: { name: string | null; items: typeof place.menu }[] = [];
  const groupIndex = new Map<string, number>();
  for (const item of menuLista) {
    const name = item.category?.trim() || null;
    const key = name ?? "__sin_categoria__";
    let i = groupIndex.get(key);
    if (i === undefined) {
      i = groups.length;
      groupIndex.set(key, i);
      groups.push({ name, items: [] });
    }
    const group = groups[i];
    if (group) group.items.push(item);
  }
  /* El catálogo tal como está hoy, para que el carrito pueda contrastar lo que
     guardó en el navegador. Se llena aquí dentro, en el mismo sitio que decide
     el identificador del producto y el precio de la oferta, porque es
     exactamente lo que acaba recibiendo `BotonAgregar`: con el cálculo copiado
     fuera, el día que cambie una de las dos copias el carrito reconciliaría
     contra un precio que no es el que se pidió. Ver `PedidoProvider`. */
  const productos: ProductoPedible[] = [];

  /* Cada grupo, ya montado aquí, con su oferta emparejada. Se enseñan todos:
     los chips de `CartaMenu` solo saltan de uno a otro. */
  const groupsUi: CartaGrupo[] = groups.map((group) => {
    /* El mismo `id` lo usan la sección y el chip que salta a ella. Se calcula
       aquí una vez y viaja en el grupo: con el cálculo copiado en los dos
       sitios, renombrar un grupo dejaba las anclas apuntando al vacío. */
    const id = `cat-${slugify(group.name ?? "") || "general"}`;
    return {
      name: group.name,
      id,
      node: (
        <div
          id={id}
          /* `data-grupo` lo lee el buscador para esconder la categoría entera
             cuando ninguno de sus productos coincide. */
          data-grupo
          /* El desplazamiento del ancla tiene que librar el encabezado pegajoso;
           si no, el titular del grupo amanece debajo de él. `--menu-header-h`
           lo escribe `MenuHeader` con el alto real medido. */
          className="scroll-mt-[calc(var(--menu-header-h)_+_var(--gap-md))]"
        >
          {group.name && (
            <h3 className="mt-gap-md mb-gap-sm font-lv-display text-h3 font-bold uppercase tracking-tight text-ink">
              {group.name}
            </h3>
          )}
          {/* Dos columnas siempre, con el hueco corto entre tarjetas. `auto-rows-fr`
            iguala la altura de todas las filas: sin él la tarjeta sin descripción
            queda más baja que la de al lado y la rejilla se ve desalineada. */}
          <div className="grid grid-cols-2 auto-rows-fr gap-gap-sm">
            {group.items.map((item, index) => {
              /* El mismo emparejado que hace la ficha: por `id` del producto, que
               es lo que guarda la oferta. */
              const oferta = item.id ? ofertaDe(ofertas, item.id) : undefined;
              /* Las entradas nuevas ya traen `id`; las viejas no, y ahí el
                 nombre con su posición es lo único estable que hay. */
              const productoId = item.id ?? `${item.name}-${index}`;
              const precioOferta = oferta
                ? (precioConOferta(item.price, oferta) ?? undefined)
                : undefined;
              productos.push({
                id: productoId,
                name: item.name,
                /* El de la oferta, que es el mismo que le llega al botón. */
                price: precioOferta?.por ?? item.price,
                currency: item.currency,
                admiteAgregos: conAgregos && item.admiteAgregos,
              });
              return (
                <MenuRow
                  key={`${item.name}-${index}`}
                  item={item}
                  conAgregos={conAgregos}
                  productoId={productoId}
                  pedible={pedidosActivos && !estaAgotado(item)}
                  whatsappCita={whatsappCita || undefined}
                  oferta={precioOferta}
                  configTasa={configTasa}
                  monedas={monedasCarta}
                />
              );
            })}
          </div>
        </div>
      ),
    };
  });

  /* Solo los grupos con nombre tienen chip: las entradas sueltas van al final
     de la carta y no hay categoría que las aisle. */
  const chipsMenu = groupsUi.flatMap((group) =>
    group.name ? [{ name: group.name, id: group.id }] : [],
  );

  const carta = (
    <div
      data-carta
      className="mx-auto w-full max-w-[680px] px-gutter py-gap-lg"
    >
      {/* El negocio y su miga, para que la carta indexada no sea una página
          huérfana de entidad: apunta a la ficha y al hub de su categoría. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(placeJsonLd(place)).replace(/</g, "\\u003c"),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(menuJsonLd(place, menu)).replace(
            /</g,
            "\\u003c",
          ),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbs).replace(/</g, "\\u003c"),
        }}
      />
      {/* La isla que cuenta la carta. No pinta nada; ver `EventosMenu`. */}
      <EventosMenu negocioId={place.id} />
      {/* `flex-wrap`: en un teléfono de 320 px los controles no caben en una
          línea, y preferimos que la fila baje a que la carta se desplace en
          horizontal, que además arrastraría la barra pegajosa. */}
      <div className="flex flex-wrap items-center justify-between gap-gap-sm pb-gap-md">
        {/* La marca y el interruptor de tema, pegados: el disco no es de la
            carta sino de la página —no cambia de sección ni de vista—, y ahí
            queda como un utensilio junto al nombre en vez de competir con la
            ficha, que sí lleva a algún sitio. */}
        <div className="flex shrink-0 items-center gap-gap-sm">
          {/* La marca, en texto con flecha como el «Ver ficha» de abajo, y no
              en pastilla: con borde, fondo blanco y 44 px de alto era lo más
              llamativo de la pantalla, por encima del nombre del negocio, y
              quien abre una carta desde un QR viene a ver el negocio, no la
              plataforma. El dibujo se queda —se reconoce— pero al tamaño del
              texto que acompaña.

              A dónde lleva depende de por dónde se entró, y eso lo resuelve el
              componente: al dueño que la abrió desde su panel lo devuelve ahí,
              al que barrió el QR lo deja en la portada. Ver `MarcaCarta`. */}
          <MarcaCarta panelHref={`/business?negocio=${place.id}`} />
          {/* El mando del tema, explícito: quien abre una carta de un QR puede
              venir con el móvil en oscuro y estar a pleno sol, y en la carta el
              sistema no acierta. Pierde el disco —borde y fondo— para no volver
              a ser un botón que compite con el nombre; el `size-11` se queda,
              que es el alto del gesto. */}
          <ThemeToggle className="border-transparent bg-transparent shadow-none" />
        </div>

        {showFichaLink && (
          <Link
            href={fichaHref}
            className="inline-flex h-11 shrink-0 items-center gap-gap-xs rounded-full border border-verde-200 bg-verde-50 px-gap-md font-lv-display text-meta font-semibold text-verde-700 transition-colors duration-500 ease-outquint hover:border-verde-300 hover:bg-verde-100 sm:text-small"
          >
            {/* El nombre corto solo en el teléfono: con el texto entero, la
                fila —el disco de La Verde, este botón y el interruptor de
                tema— no cabe en 360 px. Es el mismo recorte que hace el botón
                de WhatsApp. */}
            <span className="sm:hidden">Ver ficha</span>
            <span className="hidden sm:inline">Ver la ficha completa</span>
            <ArrowUpRight size={13} strokeWidth={2} className="shrink-0" />
          </Link>
        )}
      </div>

      <header className="relative rounded-3xl border border-ink/5 bg-white p-gap-md shadow-soft">
        {/* Llamar, en la esquina y sin texto.

            Ocupaba una casilla entera de la rejilla para decir una palabra, y
            es el gesto menos frecuente de los cuatro. Arriba a la derecha no
            compite con la carta y el icono de teléfono ya se entiende; el
            `aria-label` es el que lo nombra para quien no lo ve.

            `size-10` son 40 px, el mismo alto táctil que el resto de la fila en
            móvil. Va posicionado a `gap-md` del borde, así que ocupa 56 px desde
            la derecha y la fila lleva ese `pr-14` para que la primera línea del
            nombre no se meta debajo. */}
        {phone && (
          <a
            href={`tel:${phone.replace(/[^\d+]/g, "")}`}
            data-evento="click_llamar"
            aria-label={`Llamar a ${place.name}`}
            title={`Llamar a ${place.name}`}
            className="absolute right-gap-md top-gap-md grid size-10 place-items-center rounded-full border border-ink/10 bg-white text-ink shadow-soft transition-colors duration-500 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-600"
          >
            <Phone size={16} strokeWidth={2} />
          </a>
        )}

        <div className={cn("flex items-center gap-gap-md", phone && "pr-14")}>
          {/* El logo del negocio: 72 px en el teléfono y 80 a partir de `sm`.
              Es la única imagen de la cabecera y quien abre la carta desde un
              QR viene a reconocer el negocio, así que aguanta el aumento; el
              límite está en que el nombre no se parta de más en 360 px, que es
              el caso que este bloque tiene que seguir salvando. El `sizes` del
              `Image` va con él: declarar menos de lo que se pinta sería pedirle
              al navegador la foto de menos. */}
          {brand ? (
            <span className="relative block size-[72px] shrink-0 overflow-hidden rounded-full border border-ink/10 bg-white sm:size-20">
              <Image
                src={brand}
                alt=""
                fill
                sizes="(min-width: 640px) 80px, 72px"
                quality={70}
                className="object-cover"
              />
            </span>
          ) : (
            <span
              aria-hidden
              className="grid size-[72px] shrink-0 place-items-center rounded-full bg-sand-deep sm:size-20"
            >
              <CategoryIcon
                icon={placeIcon(place.icon, place.category)}
                strokeWidth={1.5}
                className="size-8 text-verde-700/55 sm:size-9"
              />
            </span>
          )}

          <div className="min-w-0">
            {/* El nombre y el estado, en la misma fila: el estado es lo que
                quien abre la carta desde un QR viene a comprobar, así que va
                pegado al nombre en vez de debajo del todo, donde se leía como
                una nota al pie.

                `flex-wrap` y no una fila fija porque en un teléfono no caben:
                a 360 px, entre el avatar, el relleno y el hueco del botón de
                llamar, al nombre le quedan unos 190 px, y uno de 28 px ya come
                más que eso. Donde cabe —de `sm` en adelante— la pastilla va a
                la derecha; donde no, baja a la línea siguiente, que es donde
                estaba antes. `shrink-0` en la pastilla para que sea ella la que
                baje: partir «Abierto» en dos líneas no lo arregla nadie. */}
            <div className="flex flex-wrap items-center gap-x-gap-xs gap-y-[5px]">
              {/* El nombre del negocio es lo más grande de la pantalla, y a
                  propósito: es lo único que quien llega por un QR venía a ver. A
                  22 px empataba con los titulares de categoría de la carta, que
                  son los que deberían ir por debajo. */}
              <h1 className="font-lv-display text-[28px] font-bold leading-tight tracking-[-0.02em] text-ink sm:text-[32px]">
                {place.name}
              </h1>
              {/* El estado, siempre y no solo cuando está cerrado: quien abre la
                  carta desde un QR quiere saber si puede ir ahora, y «no pone
                  nada» se lee como que el negocio existe pero no dice nada, no
                  como que está abierto. Es la misma pastilla que la ficha —punto
                  de color y texto—, en la paleta clara de esta cabecera, que aquí
                  el fondo es blanco y no la foto. */}
              <p
                className={cn(
                  "inline-flex shrink-0 items-center gap-[5px] rounded-full border px-[10px] py-[3px] font-lv-display text-[10px] font-semibold uppercase tracking-[0.14em]",
                  closed
                    ? "border-ink/10 bg-sand-deep text-ink-soft/75"
                    : "border-verde-200 bg-verde-50 text-verde-700",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-[6px] shrink-0 rounded-full",
                    closed ? "bg-ink/30" : "bg-verde-500",
                  )}
                />
                {place.status === "temporary_closed"
                  ? "Cerrado temporalmente"
                  : closed
                    ? "Cerrado"
                    : "Abierto"}
              </p>
            </div>
            <p className="mt-[3px] text-small text-ink-soft/75">
              {[place.category, place.barrio].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>

        {/* Solo el selector «Precios en»: las monedas que acepta el negocio
            ya no se listan aquí. Sin monedas con tasa no se pinta nada. */}
        <SelectorMonedas
          convertibles={monedasCarta}
          base={monedaBase(menuLista)}
        />

        {(reserva || seguidores || whatsapp) && (
          /* Rejilla de dos columnas en móvil y fila que envuelve de `sm` en
             adelante. La rejilla es lo que los ordena: con `flex-wrap` cada
             pastilla medía lo que pedía su texto y las líneas salían de anchos
             distintos y escalonadas. */
          <div className="mt-gap-md grid grid-cols-2 gap-gap-xs sm:flex sm:flex-wrap">
            {/* La reserva va primero: es el gesto que más vale para el negocio
                y el que conviene encontrar sin buscarlo. */}
            {reserva && (
              <ReservaWhatsApp
                reserva={reserva}
                negocioId={place.id}
                className={BTN_CONTACTO}
              />
            )}
            {seguidores && (
              <SeguidorBoton
                seguidores={seguidores}
                negocioId={place.id}
                variant={reserva ? "outline" : "primary"}
                className={BTN_CONTACTO}
              />
            )}
            {whatsapp && (
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                data-evento="click_whatsapp"
                className={cn(
                  "inline-flex items-center gap-gap-xs rounded-full bg-verde-400 px-gap-md font-lv-display text-small font-semibold text-verde-950 shadow-primary-halo transition-colors duration-500 ease-outquint hover:bg-verde-300",
                  BTN_CONTACTO,
                )}
              >
                <MessageCircle
                  size={16}
                  strokeWidth={1.8}
                  className="shrink-0"
                />
                {/* «Escribir por» no cabe en la columna de móvil y era lo que
                    dejaba el hueco de dentro del botón: el texto partía en dos
                    líneas y la segunda no llenaba el ancho. El icono de burbuja
                    y el verde ya dicen de qué va. */}
                <span className="sm:hidden">WhatsApp</span>
                <span className="hidden sm:inline">Escribir por WhatsApp</span>
              </a>
            )}
          </div>
        )}
      </header>

      {/* Las ofertas vivas, antes que la carta: es lo que el negocio quiere que
          se vea sin bajar. El componente no pinta nada si no hay ninguna. */}
      <OfertasHero
        ofertas={ofertasDestacadas}
        configTasa={configTasa}
        monedas={monedasCarta}
      />

      <section
        id="menu"
        /* Las tarjetas de oferta sin categoría enlazan aquí; el salto tiene que
           librar el encabezado pegajoso, igual que los chips. */
        className="mt-gap-lg scroll-mt-[calc(var(--menu-header-h)_+_var(--gap-md))]"
      >
        {/* A `text-h3`, el mismo alto que los titulares de categoría: a 16 px
            el titular de la sección quedaba más pequeño que los `h3` que
            encabeza, y la vista decía lo contrario que el marcado. */}
        <h2 className="mb-gap-sm font-lv-display text-h3 font-semibold text-ink">
          Menú
        </h2>

        {menu.length === 0 ? (
          <p className="rounded-3xl border border-ink/5 bg-white p-gap-md text-small text-ink-soft/75 shadow-soft">
            {place.name} todavía no ha publicado su menú aquí.
          </p>
        ) : (
          <>
            {/* La barra de siempre —buscador y chips— vuelve a su sitio,
                dentro de la sección del menú; al bajar se queda pegada arriba
                y solo entonces enseña el negocio en pequeño. */}
            <MenuHeader
              negocio={{
                name: place.name,
                status: place.status,
                brand,
                icon: placeIcon(place.icon, place.category),
              }}
              fichaHref={showFichaLink ? fichaHref : null}
              laVerdeHref={absoluteUrl(fichaHref)}
              groups={chipsMenu}
              resumenEntrega={resumenEntrega}
            />
            <CartaMenu groups={groupsUi} />
          </>
        )}
      </section>

      {configTasa && (
        <div className="mx-auto mt-gap-sm w-full max-w-[680px] px-gutter">
          <PieTasa config={configTasa} />
        </div>
      )}

      <footer className="mt-gap-lg border-t border-ink/5 pt-gap-md">
        {/* La invitación a unirse, en una línea y sin tarjeta: quien llega por
            un QR viene a ver la carta de un negocio, no a que le vendan una
            cuenta. El enlace es el mismo gesto que «Ver la ficha completa» de
            arriba —texto con flecha—, no un botón que compita con la carta. */}
        <div className="flex flex-wrap items-center justify-between gap-gap-sm">
          <p className="text-small text-ink-soft/75">
            Únete a La Verde, descubre lugares en Cuba y obtén tu propio
            catálogo online.
          </p>
          <Link
            href="/register"
            className="inline-flex items-center gap-[3px] font-lv-display text-small font-semibold text-verde-700 transition-colors duration-500 ease-outquint hover:text-verde-600"
          >
            Crear cuenta
            <ArrowUpRight size={13} strokeWidth={2} />
          </Link>
        </div>

        <p className="mt-gap-md text-meta leading-relaxed text-ink-soft/75">
          Los precios y la disponibilidad los pone el negocio. La Verde no
          gestiona los pedidos: se hacen por WhatsApp o por teléfono, como
          siempre.
          {pedidosActivos &&
            " El pedido queda guardado en el historial del negocio."}
        </p>
      </footer>
    </div>
  );

  /* Sin el plan, sin número o en una carta vacía, el carrito no existe: se
     devuelve la carta tal cual y no se manda ni un byte de JavaScript de más. */
  if (!pedidosActivos) return carta;

  const tieneProgramados = await tieneFuncion(place.id, "pedidos_programados");

  return (
    <PedidoProvider
      placeId={place.id}
      negocio={place.name}
      whatsapp={whatsappPedidos}
      productos={productos}
      configTasa={configTasa ?? undefined}
      configEntrega={configEntrega}
      tieneProgramados={tieneProgramados}
      fidelidad={tarjetaPedido}
      agregos={opcionesAgregos}
    >
      <PildoraTarjeta placeId={place.id} slug={place.slug} />
      {carta}
    </PedidoProvider>
  );
}
