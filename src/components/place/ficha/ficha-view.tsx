"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarCheck,
  ChevronRight,
  Clock,
  CreditCard,
  Facebook,
  FileText,
  Globe,
  Instagram,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Phone,
  Share2,
  ShoppingBag,
  Stamp,
  Truck,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { resolveCategoryIcon } from "@/lib/category-icons";
import { placeIcon } from "@/lib/places";
import { cn } from "@/lib/utils";
import type {
  PlaceDetailProps,
  PlaceMenu,
  PlacePhoto,
} from "@/lib/ficha/place-data";
import {
  arquetipoDe,
  familiaDe,
  RECETAS,
  type Accion,
  type Arquetipo,
  type Bloque,
  type Pestana,
} from "@/lib/ficha/tipos";
import {
  barraDe,
  diasQueAbre,
  pestanaCatalogo,
  pestanaDeUrl,
  pestanasDe,
  type AccionBarraFicha,
} from "@/lib/ficha/estructura";
import {
  antesDeIr,
  antesDespuesDe,
  atributosDe,
  cartaPorCategorias,
  comoComprarDe,
  cuandoCita,
  especialDeHoy,
  mosaicoDe,
  novedadesDe,
  precioOrientativo,
  queReparamos,
  tiraClave,
} from "@/lib/ficha/bloques";
import { estadoApertura, relojEn } from "@/lib/ficha/horario";
import {
  canalDe,
  hrefCanal,
  mensajeApartar,
  mensajeCita,
  mensajeConsulta,
} from "@/lib/ficha/whatsapp";
import { COPY, textoEstado, tituloCatalogo } from "@/config/ficha";
import {
  isSaved as isPlaceSaved,
  recordVisit,
  toggleSaved,
} from "@/lib/activity-store";
import { trackPlaceSaveToggled, trackPlaceViewed } from "@/lib/analytics";
import { trackClientEvent } from "@/lib/analytics/client";
import { trackPlaceMetric } from "@/lib/place-metrics";
import { trackEvento } from "@/lib/eventos-client";
import { fetchMe } from "@/lib/session-client";
import { guardarLugar, quitarLugar } from "@/lib/saved-places-client";
import { toast } from "sonner";
import {
  PedidoProvider,
  useCarritoPedido,
} from "@/components/menu/pedido-whatsapp";
import {
  convertirPrecio,
  monedaBase,
  monedasVista,
  MONEDAS_VISTA,
  type MonedaVista,
} from "@/lib/precios";
import { etiquetaPago } from "@/lib/ficha/pagos";
import { etiquetaEnergia } from "@/lib/energia";
import type { CostoEntrega } from "@/lib/ficha/entrega";
import { unirPartes } from "@/lib/texto-lugar";
import { estaAgotado } from "@/lib/disponibilidad";
import {
  cartaConAgregos,
  opcionesDeAgregos,
  sinAgregosSueltos,
} from "@/lib/agregos";
import { estadoCocina } from "@/lib/ficha/cocina";
import { OfferBanner } from "../offer-banner";
import { ReviewDialog } from "../review-dialog";
import { ReservaWhatsApp } from "../reserva-whatsapp";
import { SeguidorBoton } from "../seguidor-boton";
import { CabeceraFicha } from "./cabecera-ficha";
import { Catalogo, FilaServicio, TarjetaCuadricula } from "./catalogo";
import { DelMenu } from "./del-menu";
import { Distintivos } from "./distintivos";
import { EstadoApertura } from "./estado-apertura";
import { Galeria } from "./galeria";
import { ProductoModal } from "./producto-modal";
import { PortadaMarca } from "./portada-marca";
import { ResenasResumen } from "./resenas-resumen";
import { TarjetaClave } from "./tarjeta-clave";
import {
  AntesDeIr,
  AntesDespues,
  Atributos,
  CartaTexto,
  ComoComprar,
  CuandoCita,
  EspecialDeHoy,
  EstaNoche,
  LoQueOfrecemos,
  MosaicoFotos,
  PreciosOrientativos,
  QueReparamos,
  Seccion,
  TarjetaSellos,
  TiraClave,
} from "./bloques";
import { HojaFicha, HojaPresupuesto, HojaReserva } from "./hojas";

/* Las piezas de la demo de Yoyi (`/demo/yoyi`), en tokens. */
const CARD =
  "flex flex-col gap-[10px] rounded-2xl border border-ink/5 bg-white p-gap-md";
const H2 = "font-lv-display text-[20px] font-semibold text-ink";
const H3 = "font-lv-display text-body font-semibold text-ink";
const LINK =
  "inline-flex min-h-11 items-center px-[4px] font-lv-display text-small font-semibold text-verde-700 transition-colors duration-500 ease-outquint hover:text-verde-600";
const BTN_SEC =
  "inline-flex items-center justify-center gap-gap-xs rounded-full border border-ink/15 bg-white font-lv-display font-semibold text-ink transition-colors duration-500 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-600";
const BTN_PRI =
  "inline-flex items-center justify-center gap-gap-xs rounded-full bg-verde-400 font-lv-display font-semibold text-verde-950 shadow-primary-halo transition-colors duration-500 ease-outquint hover:bg-verde-300";
const CHIP =
  "rounded-full border border-ink/15 bg-sand-deep px-[10px] py-1 font-lv-display text-meta font-semibold text-ink-soft/75";
const CHIP_FUERTE =
  "rounded-full border border-verde-200 bg-verde-50 px-[10px] py-1 font-lv-display text-meta font-semibold text-verde-700";

/* Disco translúcido sobre la portada: se lee encima de cualquier foto. Fijo en
   los dos temas, como el toaster: es tinta sobre imagen, no una superficie. */
const BTN_PORTADA =
  "pointer-events-auto grid size-11 place-items-center rounded-full border-0 bg-ink/55 text-white shadow-none backdrop-blur-[8px] transition-colors duration-500 ease-outquint hover:bg-ink/70 hover:text-white";

/* Un botón de la cabecera: enlace (WhatsApp, llamar) o acción. */
interface DescBoton {
  clave: string;
  label: string;
  Icono: LucideIcon;
  onClick?: () => void;
  href?: string;
  externo?: boolean;
}

/* Lo que dice «Avísame…» en la hoja «Más acciones», según la plantilla. */
const AVISAME: Partial<Record<Arquetipo, string>> = {
  comer_local: "Avísame de sus especiales",
  plan: "Avísame de sus noches",
  comprar: "Avísame de sus novedades",
  cita: "Avísame de sus novedades",
};

const TITULO_MOSAICO: Partial<Record<Arquetipo, string>> = {
  comer_local: "Fotos del lugar",
  comprar: "Fotos de la tienda",
  plan: "Ambiente",
};

const RED: Record<
  "website" | "instagram" | "facebook",
  { label: string; Icono: LucideIcon }
> = {
  website: { label: COPY.sitioWeb, Icono: Globe },
  instagram: { label: "Instagram", Icono: Instagram },
  facebook: { label: "Facebook", Icono: Facebook },
};

/** «gratis», «a consultar», «150 CUP»… para la fila de reparto. */
function textoEnvio(costo: CostoEntrega): string {
  switch (costo.modo) {
    case "gratis":
      return "envío gratis";
    case "fijo":
      return `envío ${costo.monto} ${costo.moneda}`;
    case "gratis_desde":
      return `envío gratis desde ${costo.desde} ${costo.moneda}`;
    default:
      return "envío a consultar por WhatsApp";
  }
}

/**
 * El presupuesto estimado: del producto más barato al más caro de lo que hay
 * hoy, en la moneda en que el dueño escribe la mayoría de sus precios. Los
 * agotados, los «a consultar» y los precios que no son una cifra no cuentan.
 * `null` si no queda ningún precio con el que estimar.
 */
function rangoPresupuesto(menu: PlaceMenu[], moneda: string): string | null {
  const ahora = Date.now();
  const cifras = menu
    .filter(
      (item) =>
        item.currency === moneda &&
        item.tipoPrecio !== "consultar" &&
        !estaAgotado(item, ahora),
    )
    .map((item) =>
      Number((item.oferta?.por ?? item.price).replace(/[^\d.]/g, "")),
    )
    .filter((n) => Number.isFinite(n) && n > 0);
  if (cifras.length === 0) return null;
  const nf = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
  const min = Math.min(...cifras);
  const max = Math.max(...cifras);
  return min === max
    ? `${nf.format(min)} ${moneda}`
    : `${nf.format(min)}–${nf.format(max)} ${moneda}`;
}

/* Un dato del resumen: icono a la izquierda y el texto a su lado. */
function Fila({ Icono, children }: { Icono: LucideIcon; children: ReactNode }) {
  return (
    <div className="flex items-start gap-[14px]">
      <Icono
        size={22}
        strokeWidth={1.8}
        className="shrink-0 text-ink-soft/75"
      />
      <div className="min-w-0 text-[15px] leading-snug text-ink">
        {children}
      </div>
    </div>
  );
}

/**
 * La ficha pública de un negocio, con la estructura visual de la demo de Yoyi
 * Sabor (`/demo/yoyi`): portada deslizable de 210 px, logo montado sobre ella,
 * nombre, estado, presentación, tres botones (pedir, WhatsApp, más) y pestañas
 * pegajosas —Todo, catálogo, fotos, reseñas e información—. Una columna de
 * 440 px, también en escritorio.
 *
 * Todo lo que enseña sale de la ficha real: el carrito es el de la carta
 * online, las reseñas, el guardado y las métricas son los de siempre.
 *
 * La maqueta de proyectos no pasa por aquí: `PlaceDetail` la deja intacta en su
 * rama de siempre.
 */
function FichaContenido({
  place,
  state = "normal",
  onBack,
  onShare,
  onNavigate,
  footerSlot,
  className,
  nowIso,
  configTasa = null,
  configPedido = null,
}: PlaceDetailProps) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [sesionResuelta, setSesionResuelta] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewsKey, setReviewsKey] = useState(0);
  const [pestana, setPestana] = useState<Pestana>("todo");
  const [introAbierta, setIntroAbierta] = useState(false);
  const [hoja, setHoja] = useState<
    null | "mas" | "reservar" | "presupuesto"
  >(null);
  /* Lo marcado para apartar (tienda) o para la cita (servicios), por id. */
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(new Set());
  const [diaCita, setDiaCita] = useState<string | null>(null);
  const [franjaCita, setFranjaCita] = useState<string | null>(null);
  const anclaRef = useRef<HTMLDivElement | null>(null);
  /* El carrito es el de la carta online (`PedidoProvider`): mismas preguntas
     al confirmar —entrega, dirección, hora, tarjeta— y el pedido queda en el
     panel. `null` cuando el negocio no recibe pedidos. */
  const pedido = useCarritoPedido();
  /* Varias líneas pueden ser del mismo producto (con agregos distintos): el
     número que ve el cliente es el total de unidades. */
  const carrito: Record<string, number> = {};
  for (const linea of pedido?.lineas ?? []) {
    carrito[linea.id] = (carrito[linea.id] ?? 0) + linea.qty;
  }
  const [monedaVista, setMonedaVista] = useState<MonedaVista | null>(null);
  const [productoAbierto, setProductoAbierto] = useState<PlaceMenu | null>(
    null,
  );

  useEffect(() => {
    fetchMe<{ authenticated: boolean; user: { id?: string } | null }>()
      .then((data) => {
        if (data.authenticated && data.user?.id) setUserId(data.user.id);
      })
      .catch(() => {})
      /* Hasta saber quién mira no se cuenta la visita: se guardaba en el
         historial de invitado y el perfil de la cuenta no la veía nunca. */
      .finally(() => setSesionResuelta(true));
  }, []);

  const viewTracked = useRef<string | null>(null);
  useEffect(() => {
    if (!sesionResuelta || viewTracked.current === place.id) return;
    viewTracked.current = place.id;
    recordVisit(
      { id: place.id, name: place.name, category: place.category },
      userId,
    );
    trackPlaceMetric(place.id, "view");
    trackEvento({ tipo: "vista_perfil", negocioId: place.id });
    trackPlaceViewed({
      id: place.id,
      name: place.name,
      category: place.category,
      barrio: place.barrio,
    });
  }, [
    place.id,
    place.name,
    place.category,
    place.barrio,
    userId,
    sesionResuelta,
  ]);

  useEffect(() => {
    setSaved(isPlaceSaved(place.id, userId));
  }, [place.id, userId]);

  const isClosed = state === "closed" || (!place.isOpen && state !== "oferta");

  /* La carta que se enseña. Con agregos de por medio, los agregos no salen como
     productos sueltos —se eligen dentro del modal del producto— y solo los
     productos marcados llevan la marca; sin agregos que ofrecer, la marca no
     tiene a qué apuntar y se quita. */
  const conAgregos = cartaConAgregos(place.menu);
  const menuLista = sinAgregosSueltos(place.menu).map((item) =>
    conAgregos || !item.admiteAgregos
      ? item
      : { ...item, admiteAgregos: undefined },
  );

  /* Moneda elegida en el selector del menú: la carta se pinta convertida con
     la tasa del dueño. Solo afecta a lo que se ve; el carrito y el pedido por
     WhatsApp siguen con los precios originales, que son los que cobra. */
  const base = monedaBase(menuLista);
  const convertibles = monedasVista(place.payments, configTasa).filter(
    (m) => m !== base,
  );
  const menuVista =
    monedaVista && configTasa
      ? menuLista.map((item) => {
          const conv = (p: string) =>
            convertirPrecio(p, item.currency, monedaVista, configTasa);
          const price = conv(item.price);
          const oferta = item.oferta && {
            de: conv(item.oferta.de),
            por: conv(item.oferta.por),
          };
          if (price === null || (oferta && (!oferta.de || !oferta.por)))
            return item;
          return {
            ...item,
            price,
            currency: monedaVista,
            oferta: oferta ? { de: oferta.de!, por: oferta.por! } : undefined,
          };
        })
      : menuLista;
  /* Con la carta convertida, la línea secundaria (USD↔CUP) sobraría. */
  const tasaCatalogo = monedaVista ? null : configTasa;

  /* El modal siempre trabaja con la entrada original y la tasa del negocio:
     aunque la carta esté convertida a otra moneda, el precio que se compara es
     el que escribió el dueño. Además de las monedas que acepta, entran las que
     de verdad aparecen en la carta (precios mixtos). */
  const monedasMenu = [
    ...new Set(menuLista.map((item) => item.currency)),
  ].filter((moneda): moneda is MonedaVista =>
    MONEDAS_VISTA.includes(moneda as MonedaVista),
  );
  const monedasModal: MonedaVista[] = MONEDAS_VISTA.filter(
    (moneda) =>
      moneda === base ||
      convertibles.includes(moneda) ||
      monedasMenu.includes(moneda),
  );

  function abrirProducto(item: PlaceMenu) {
    const original =
      menuLista.find((candidato) => candidato.id && candidato.id === item.id) ??
      menuLista.find((candidato) => candidato.name === item.name);
    setProductoAbierto(original ?? item);
  }

  const titulo = tituloCatalogo(place.catalogoTitulo, place.tipoNegocio);
  const ofertas = place.ofertas ?? [];

  /* Cocina: solo relevante si el negocio tiene pedidos activos. */
  const estadoCocinaActual = place.pedidosHabilitado
    ? estadoCocina(place.entrega, place.horario)
    : null;

  /* Carrito: lo monta `FichaView` solo si el negocio recibe pedidos (módulo
     domicilio, plan e interruptor del dueño, y WhatsApp). */
  const carritoActivo = pedido !== null;

  /* La plantilla: la decide el tipo (`RECETAS` en `tipos.ts`). */
  const arquetipo = arquetipoDe(place.tipoNegocio);
  const receta = RECETAS[arquetipo];
  const nocturna = arquetipo === "plan";
  /* Por dónde se escribe: WhatsApp o, sin él, el teléfono. La reserva va al
     número del módulo de reservas si lo tiene. Sin canal, lo que haya que
     mandar no se pinta. */
  const canal = canalDe({
    whatsapp: place.contact.whatsapp,
    telefono: place.phone,
  });
  const canalReserva =
    (place.reserva && canalDe({ whatsapp: place.reserva.whatsapp })) || canal;

  /* Una barbería, peluquería o salón no «pide» servicios: reserva turnos. La
     reserva de tipo cita basta para saberlo aunque el tipo de negocio no esté
     clasificado como servicios; en la familia servicios también vale el módulo
     de servicios con WhatsApp, que es el que ya pinta «Reservar» en la lista. */
  const familiaNegocio = place.tipoNegocio
    ? familiaDe(place.tipoNegocio)
    : null;
  const esFamiliaServicios = familiaNegocio === "servicios";
  const whatsappContacto =
    place.contact.whatsapp || place.reserva?.whatsapp || "";
  const usaReserva =
    (Boolean(place.reserva) &&
      (esFamiliaServicios || place.reserva?.tipo === "cita")) ||
    (esFamiliaServicios && Boolean(whatsappContacto));
  const whatsappCita = usaReserva ? whatsappContacto : undefined;

  /* El respaldo de las fotos que faltan es el mismo icono que el negocio eligió
     para el mapa. Así una barbería no cae en cubiertos y cualquier variante de
     servicio conserva su símbolo, sin listas de tipos que se queden cortas. */
  const iconoNegocio = resolveCategoryIcon(
    placeIcon(place.icon, place.category),
  );

  function agregarAlCarrito(id: string) {
    const item = place.menu.find((m) => m.id === id);
    if (!item || !pedido) return;
    /* El precio de la oferta viva, igual que el botón de la carta: es el que
       viaja al mensaje y el que el servidor comprueba. */
    /* `elegir`: con agregos abre el modal; sin ellos, lo añade directo. */
    pedido.elegir({
      id,
      name: item.name,
      price: item.oferta?.por ?? item.price,
      currency: item.currency,
      admiteAgregos: conAgregos && item.admiteAgregos,
      description: item.description,
      image: item.image,
    });
  }

  function quitarDelCarrito(id: string) {
    pedido?.sumar(id, -1);
  }

  async function handleSave() {
    const next = toggleSaved(place.id, userId);
    setSaved(next);
    /* Quitar no es guardar: el contador y el evento solo suben al guardar. */
    if (next) trackPlaceMetric(place.id, "save");
    trackPlaceSaveToggled(place.id, place.name, next);
    if (!userId) return;
    /* Con sesión, a la cuenta, como el corazón del mapa. Si falla se deshace. */
    if (await (next ? guardarLugar(place.id) : quitarLugar(place.id))) return;
    setSaved(toggleSaved(place.id, userId));
    toast.error("No pudimos guardar el lugar. Inténtalo otra vez.");
  }

  function handleNavigate() {
    trackEvento({ tipo: "click_como_llegar", negocioId: place.id });
    onNavigate?.();
  }

  /* WhatsApp es por donde le llegan los pedidos al dueño: el clic alimenta sus
     estadísticas además de la analítica interna. */
  function clicWhatsapp() {
    trackClientEvent("business_whatsapp_clicked", { businessId: place.id });
    trackEvento({ tipo: "click_whatsapp", negocioId: place.id });
  }

  /* Cierra la hoja y, cuando el atrás que la cierra ya pasó, hace lo
     siguiente. Navegar antes de que vuelva ese atrás lo deshacía. */
  function trasCerrar(siguiente: () => void) {
    setHoja(null);
    if (window.history.state?.lvHojaFicha) {
      window.addEventListener("popstate", () => siguiente(), { once: true });
    } else {
      siguiente();
    }
  }

  function handlePublished() {
    setReviewsKey((key) => key + 1);
    /* Las cifras del resumen vienen del servidor; sin refrescar, la persona que
       acaba de opinar seguiría viendo el total de antes. */
    router.refresh();
  }

  /* Cambiar de pestaña desde un enlace del contenido («Ver todo») sube a las
     pestañas si quedaron por encima: si no, el contenido nuevo se pinta con
     la página a mitad y se empieza a leer por el medio. */
  /* La pestaña abierta va en la URL (`?pestana=menu`) para poder compartirla
     y volver a ella al recargar. `replaceState` y no el router: cambiar de
     pestaña no tiene que pedir nada al servidor. */
  function cambiarPestana(destino: Pestana) {
    setPestana(destino);
    const url = new URL(window.location.href);
    if (destino === "todo") url.searchParams.delete("pestana");
    else url.searchParams.set("pestana", destino);
    window.history.replaceState(window.history.state, "", url);
  }

  function irA(destino: Pestana) {
    cambiarPestana(destino);
    setHoja(null);
    const ancla = anclaRef.current;
    if (ancla && ancla.getBoundingClientRect().top < 0) {
      ancla.scrollIntoView({ block: "start" });
    }
  }

  /* Todas las fotos, portada incluida, como la demo. */
  const fotos: PlacePhoto[] = place.slides
    .filter((slide) => slide.url)
    .map((slide) => ({
      ...slide,
      seccion: (slide as Partial<PlacePhoto>).seccion ?? "local",
    }));
  const fotosLocal = fotos.filter((f) => f.seccion !== "trabajos");
  const fotosTrabajos = fotos.filter((f) => f.seccion === "trabajos");
  const pares = antesDespuesDe(place.datosTipo);

  const tabCatalogo = pestanaCatalogo(arquetipo);
  const hayCatalogo = menuLista.length > 0 && tabCatalogo !== null;
  const pestanas = pestanasDe(arquetipo, {
    catalogo: menuLista.length > 0,
    fotos: (nocturna ? fotosLocal : fotos).length > 0,
    trabajos: fotosTrabajos.length > 0 || pares !== null,
  }).map((p) =>
    /* El nombre que el dueño le puso a su catálogo manda sobre el genérico. */
    p.clave === tabCatalogo && place.catalogoTitulo?.trim()
      ? { ...p, label: place.catalogoTitulo.trim() }
      : p,
  );

  /* La pestaña de la URL se lee al montar: la página se sirve de caché, sin
     `searchParams`, así que el HTML sale con «Todo» y aquí se corrige. */
  useEffect(() => {
    const desdeUrl = pestanaDeUrl(
      new URLSearchParams(window.location.search).get("pestana"),
      pestanas,
    );
    if (desdeUrl !== "todo") setPestana(desdeUrl);
    // Solo al montar: después la pestaña la cambia quien toca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* El «hoy» de Cuba con el «ahora» del servidor, para que el HTML y el
     navegador digan lo mismo. */
  const ahora = nowIso ? new Date(nowIso) : null;
  const hoyFecha = ahora ? relojEn(ahora, "America/Havana").fecha : null;
  const especial = hoyFecha ? especialDeHoy(place.especialDia, hoyFecha) : null;
  const datosTipo = place.datosTipo;
  const cap = place.capacidades;

  /* Presentación: el resumen corto del dueño, o el arranque de la descripción
     larga; «Ver más» abre la descripción entera. */
  const corto = place.shortDescription?.trim() ?? "";
  const largo = place.description?.trim() || corto;
  const introCorta =
    corto || (largo.length > 96 ? `${largo.slice(0, 96).trim()}…` : largo);
  const hayMasIntro = largo !== introCorta;

  const direccion = unirPartes([place.address, place.barrio], ", ");
  const hayHorario = Boolean(place.horario || place.schedule?.trim());
  const reparto =
    place.modulosActivos.includes("domicilio") &&
    place.entrega &&
    place.entrega.domicilio !== false
      ? place.entrega
      : null;
  const energia = etiquetaEnergia(place.energiaRespaldo);
  /* El rango escrito a mano manda; si no hay, se calcula de la carta. */
  const presupuesto =
    place.priceLabel?.trim() || rangoPresupuesto(menuLista, base);
  const pagos = place.payments.map(etiquetaPago);
  const servicios = [
    reparto && "A domicilio",
    place.entrega?.recogida && COPY.recoger,
    carritoActivo && !usaReserva && "Pedidos por WhatsApp",
    usaReserva && "Reservas por WhatsApp",
    configPedido?.fidelidad && "Tarjeta de fidelidad",
  ].filter((s): s is string => Boolean(s));
  const redes = (["website", "instagram", "facebook"] as const)
    .map((red) => ({ red, href: place.contact[red] }))
    .filter((r): r is { red: typeof r.red; href: string } => Boolean(r.href));
  const textoRed = (href: string) =>
    href.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/+$/, "");

  /* Los tres botones: la acción principal y la secundaria de la receta, y
     «⋯». Si una no funciona para este negocio (sin catálogo, sin canal, sin
     ubicación), entra la siguiente que sí; nunca un botón muerto. */
  const telHref = place.phone ? `tel:${place.phone.replace(/\s+/g, "")}` : "";
  function descBoton(accion: Accion): DescBoton | null {
    const verCatalogo = (label: string, Icono: LucideIcon): DescBoton | null =>
      hayCatalogo
        ? { clave: "catalogo", label, Icono, onClick: () => irA(tabCatalogo!) }
        : null;
    switch (accion) {
      case "pedir":
        /* Sin carrito no hay nada que «pedir» en la ficha: se pide por el
           canal del negocio y la carta queda en su pestaña. */
        return carritoActivo
          ? verCatalogo(COPY.pedir, ShoppingBag)
          : descBoton(canal?.tipo === "whatsapp" ? "whatsapp" : "llamar") ??
              verCatalogo(titulo, ShoppingBag);
      case "productos":
        return verCatalogo("Productos", ShoppingBag);
      case "pedir_cita":
        return verCatalogo("Pedir cita", CalendarCheck);
      case "reservar":
        return canalReserva
          ? {
              clave: "reservar",
              label: "Reservar",
              Icono: CalendarCheck,
              onClick: () => setHoja("reservar"),
            }
          : null;
      case "presupuesto":
        return canal
          ? {
              clave: "presupuesto",
              label: "Presupuesto",
              Icono: FileText,
              onClick: () => setHoja("presupuesto"),
            }
          : null;
      case "whatsapp":
        return canal?.tipo === "whatsapp"
          ? {
              clave: "whatsapp",
              label: COPY.whatsapp,
              Icono: MessageCircle,
              href: hrefCanal(canal),
              externo: true,
              onClick: clicWhatsapp,
            }
          : null;
      case "llamar":
        return telHref
          ? { clave: "llamar", label: COPY.llamar, Icono: Phone, href: telHref }
          : null;
      case "como_llegar":
        return onNavigate
          ? {
              clave: "como_llegar",
              label: COPY.comoLlegar,
              Icono: MapPin,
              onClick: handleNavigate,
            }
          : null;
    }
  }
  const botones = (
    [
      receta.accionPrincipal,
      receta.accionSecundaria,
      "whatsapp",
      "llamar",
      "como_llegar",
    ] as const
  )
    .map(descBoton)
    .filter((b): b is DescBoton => b !== null)
    .filter((b, i, todos) => todos.findIndex((x) => x.clave === b.clave) === i)
    .slice(0, 2);
  const enCabecera = new Set(botones.map((b) => b.clave));

  function pintarBoton(b: DescBoton, primario: boolean) {
    const clase = cn(primario ? BTN_PRI : BTN_SEC, "h-12 text-[15px]");
    const contenido = (
      <>
        <b.Icono size={18} strokeWidth={1.8} />
        {b.label}
      </>
    );
    return b.href ? (
      <a
        key={b.clave}
        href={b.href}
        target={b.externo ? "_blank" : undefined}
        rel={b.externo ? "noopener noreferrer" : undefined}
        onClick={b.onClick}
        className={clase}
      >
        {contenido}
      </a>
    ) : (
      <button key={b.clave} type="button" onClick={b.onClick} className={clase}>
        {contenido}
      </button>
    );
  }

  /* La reserva por formulario (fecha y hora exactas) sigue en Información
     para los tipos que no reservan mesa con la hoja: citas y apartados. */
  const hojaReserva = receta.accionPrincipal === "reservar" && Boolean(canalReserva);
  const reservaEnInfo =
    place.reserva && !(hojaReserva && place.reserva.tipo === "mesa")
      ? place.reserva
      : null;

  /* ── Barra de acción flotante ── */
  /* Apartar y elegir servicios solo existen si hay a quién mandarlo. */
  const seleccionable =
    (arquetipo === "comprar" || arquetipo === "cita") && canal !== null;
  const itemsElegidos = menuLista.filter(
    (i) => i.id && elegidos.has(i.id) && !estaAgotado(i),
  );
  const alternar = (id: string) =>
    setElegidos((prev) => {
      const sig = new Set(prev);
      if (!sig.delete(id)) sig.add(id);
      return sig;
    });
  const seleccion = seleccionable ? { ids: elegidos, alternar } : undefined;
  const estadoTexto = ahora
    ? textoEstado(
        estadoApertura({
          horario: place.horario,
          status: place.status,
          mensajeCierre: place.cerradoMensaje,
          now: ahora,
        }),
      )
    : null;
  const barra = barraDe({
    arquetipo,
    canal: (hojaReserva ? canalReserva : canal)?.tipo ?? null,
    ubicacion: Boolean(onNavigate),
    catalogo: hayCatalogo,
    pedidos: carritoActivo,
    estado: estadoTexto,
    tiempoEntrega: place.entrega?.tiempo ?? null,
    aDomicilio: Boolean(cap?.aDomicilio ?? reparto),
    recoger: Boolean(cap?.recogerEnTienda),
    conCita: Boolean(cap?.conCita),
    sinCita: Boolean(cap?.sinCita),
    respondeEn: datosTipo?.respondeEn ?? null,
    especial: especial ? { titulo: especial.titulo } : null,
    entrada: datosTipo?.entrada ?? null,
    diasQueAbre: diasQueAbre(place.horario),
    /* El pedido con productos lo resume la pastilla de `PedidoProvider`;
       apartar y cita, esta barra. */
    seleccion: {
      cuenta: seleccionable ? itemsElegidos.length : 0,
      nombres: itemsElegidos.map((i) => i.name),
      minutos: itemsElegidos.reduce((t, i) => t + (i.duracionMin ?? 0), 0),
      cuando: cuandoCita(diaCita, franjaCita),
    },
  });
  /* Con productos en el pedido manda la pastilla del carrito: dos barras
     flotantes se taparían. */
  const barraVisible = barra !== null && (pedido?.lineas.length ?? 0) === 0;

  function accionBarra(accion: AccionBarraFicha) {
    switch (accion.tipo) {
      case "pestana":
        irA(accion.pestana);
        return;
      case "hoja":
        setHoja(accion.hoja);
        return;
      case "contactar": {
        if (!canal) return;
        if (canal.tipo === "whatsapp") clicWhatsapp();
        const url = `${window.location.origin}${window.location.pathname}`;
        window.open(
          hrefCanal(canal, mensajeConsulta(place.name, url)),
          canal.tipo === "whatsapp" ? "_blank" : "_self",
          "noopener",
        );
        return;
      }
      case "como_llegar":
        handleNavigate();
        return;
      case "enviar": {
        if (!canal) return;
        const url = `${window.location.origin}${window.location.pathname}`;
        let texto: string;
        if (arquetipo === "cita") {
          if (!diaCita || !franjaCita) {
            toast("Elige el día y la hora más o menos.");
            irA(tabCatalogo ?? "todo");
            return;
          }
          texto = mensajeCita({
            negocio: place.name,
            servicios: itemsElegidos.map((i) => ({
              nombre: i.name,
              duracionMin: i.duracionMin,
            })),
            dia: diaCita,
            franja: franjaCita,
            url,
          });
        } else {
          texto = mensajeApartar({
            negocio: place.name,
            productos: itemsElegidos.map((i) => i.name),
            url,
          });
        }
        if (canal.tipo === "whatsapp") clicWhatsapp();
        window.open(
          hrefCanal(canal, texto),
          canal.tipo === "whatsapp" ? "_blank" : "_self",
          "noopener",
        );
        return;
      }
      default:
        /* `ver_pedido` lo resuelve la pastilla del carrito. */
        return;
    }
  }

  /* ── Bloques de «Todo», en el orden de la receta ── */
  function bloque(b: Bloque): ReactNode {
    switch (b) {
      case "TiraClave": {
        const datos = tiraClave(arquetipo, {
          entrega: reparto,
          capacidades: cap,
          datosTipo,
        });
        return datos && <TiraClave datos={datos} />;
      }
      case "Novedades": {
        const nuevos = hayCatalogo
          ? novedadesDe(menuVista.filter((i) => !estaAgotado(i)))
          : [];
        return (
          nuevos.length > 0 && (
            <Seccion
              titulo="Novedades"
              enlace={{ texto: "Ver productos", onClick: () => irA(tabCatalogo!) }}
            >
              <div className="grid grid-cols-2 gap-[10px]">
                {nuevos.map((item) => (
                  <TarjetaCuadricula
                    key={item.id ?? item.name}
                    item={item}
                    existenciasModo={place.existenciasModo}
                    agotado={false}
                    configTasa={tasaCatalogo}
                    generico={iconoNegocio}
                    umbralPocas={datosTipo?.umbralPocas}
                    elegido={Boolean(item.id && elegidos.has(item.id))}
                    onElegir={
                      seleccion && item.id ? () => alternar(item.id!) : undefined
                    }
                  />
                ))}
              </div>
            </Seccion>
          )
        );
      }
      case "ServiciosDestacados": {
        const primeros = hayCatalogo
          ? menuVista.filter((i) => !estaAgotado(i)).slice(0, 3)
          : [];
        return (
          primeros.length > 0 && (
            <Seccion
              titulo="Servicios"
              enlace={{ texto: "Ver todos", onClick: () => irA(tabCatalogo!) }}
            >
              <div className="rounded-2xl border border-ink/5 bg-white px-gap-md">
                {primeros.map((item) => (
                  <FilaServicio
                    key={item.id ?? item.name}
                    item={item}
                    whatsappCita={whatsappCita}
                    agotado={false}
                    configTasa={tasaCatalogo}
                    generico={iconoNegocio}
                    elegido={Boolean(item.id && elegidos.has(item.id))}
                    onElegir={
                      seleccion && item.id ? () => alternar(item.id!) : undefined
                    }
                  />
                ))}
              </div>
            </Seccion>
          )
        );
      }
      case "Destacados":
        return (
          hayCatalogo && (
            <DelMenu
              items={menuVista}
              titulo={titulo}
              carrito={!usaReserva && carritoActivo ? carrito : undefined}
              onAgregar={
                !usaReserva && carritoActivo ? agregarAlCarrito : undefined
              }
              onVerTodo={() => irA(tabCatalogo!)}
              onVerProducto={abrirProducto}
              whatsappCita={usaReserva ? whatsappCita : undefined}
              generico={iconoNegocio}
            />
          )
        );
      case "EspecialDeHoy":
        return especial && <EspecialDeHoy especial={especial} />;
      case "EstaNoche":
        return (
          especial && (
            <EstaNoche especial={especial} entrada={datosTipo?.entrada} />
          )
        );
      case "Atributos": {
        const items = atributosDe(place.atributos, Boolean(cap?.tienePlanta));
        return items && <Atributos titulo="En el local" items={items} />;
      }
      case "AntesDeIr": {
        const datos = antesDeIr(datosTipo, place.payments);
        return datos && <AntesDeIr datos={datos} />;
      }
      case "ComoComprar": {
        const opciones = comoComprarDe({
          capacidades: cap,
          entrega: reparto,
          apartar: Boolean(place.comoComprar?.apartar),
        });
        return opciones && <ComoComprar opciones={opciones} />;
      }
      case "QueReparamos": {
        const equipos = queReparamos(datosTipo);
        return equipos && <QueReparamos equipos={equipos} />;
      }
      case "PreciosOrientativos":
        return (
          hayCatalogo && (
            <PreciosOrientativos
              filas={menuLista.slice(0, 2).map((item) => ({
                nombre: item.name,
                precio: precioOrientativo(item),
              }))}
              enlace={{ texto: "Ver precios", onClick: () => irA(tabCatalogo!) }}
            />
          )
        );
      case "AntesDespues":
        return (
          pares && (
            <AntesDespues
              pares={pares.slice(0, 1)}
              enlace={{ texto: "Ver trabajos", onClick: () => irA("trabajos") }}
            />
          )
        );
      case "TrabajosRealizados": {
        const m = mosaicoDe(fotosTrabajos);
        return (
          m && (
            <MosaicoFotos
              titulo="Trabajos realizados"
              fotos={m.fotos}
              total={m.total}
              onVer={() => irA("trabajos")}
            />
          )
        );
      }
      case "CartaTexto": {
        const grupos = hayCatalogo ? cartaPorCategorias(menuLista, 4) : null;
        return (
          grupos && (
            <CartaTexto
              titulo="De la carta"
              grupos={grupos}
              enlace={{ texto: "Ver la carta", onClick: () => irA(tabCatalogo!) }}
            />
          )
        );
      }
      case "LoQueOfrecemos":
        return (
          menuLista.length > 0 && (
            <LoQueOfrecemos items={menuLista.slice(0, 6)} generico={iconoNegocio} />
          )
        );
      case "TarjetaSellos":
        return (
          configPedido?.fidelidad && (
            <TarjetaSellos
              nombre={configPedido.fidelidad.nombre}
              metaSellos={configPedido.fidelidad.metaSellos}
              premio={configPedido.fidelidad.premio}
            />
          )
        );
      case "Resumen":
        return resumen;
      case "MosaicoFotos": {
        const m = mosaicoDe(nocturna ? fotosLocal : fotos);
        return (
          m && (
            <MosaicoFotos
              titulo={TITULO_MOSAICO[arquetipo] ?? COPY.galeria}
              fotos={m.fotos}
              total={m.total}
              onVer={() => irA(nocturna ? "ambiente" : "fotos")}
            />
          )
        );
      }
      case "Resenas":
        return resenas;
    }
  }

  const cerrado = isClosed && place.closedMessage && (
    <div className="flex items-center gap-gap-sm rounded-2xl border border-destructive/15 bg-destructive/5 p-gap-md">
      <div className="grid size-9 shrink-0 place-items-center rounded-2xl bg-destructive/10">
        <Clock size={18} strokeWidth={1.8} className="text-destructive" />
      </div>
      <div className="text-small leading-snug text-ink">
        {place.closedMessage}
      </div>
    </div>
  );

  const resumen = (
    <div className={cn(CARD, "gap-[14px]")}>
      <div className="flex items-center justify-between">
        <h2 className={H2}>Resumen</h2>
        <button
          type="button"
          onClick={() => irA("info")}
          className={LINK}
        >
          Ver todo
        </button>
      </div>
      {/* Sin fila de horario: el estado ya está bajo el nombre y el
          horario completo en Información. */}
      {direccion && <Fila Icono={MapPin}>{direccion}</Fila>}
      {presupuesto && (
        <Fila Icono={Wallet}>
          Presupuesto estimado: {presupuesto}
        </Fila>
      )}
      {reparto && (
        <Fila Icono={Truck}>
          A domicilio
          {reparto.costo.modo !== "consultar" && (
            <>
              {" "}
              en {reparto.tiempo.min}–{reparto.tiempo.max} min
            </>
          )}
          {" · "}
          {textoEnvio(reparto.costo)}
        </Fila>
      )}
      {pagos.length > 0 && (
        <Fila Icono={CreditCard}>Aceptan {pagos.join(", ")}</Fila>
      )}
      {energia && <Fila Icono={Zap}>{energia}</Fila>}
      {(servicios.length > 0 ||
        place.atributos.length > 0 ||
        place.selloVerificado ||
        place.topDelMes) && (
        <div className="flex flex-wrap gap-[6px] pt-[2px]">
          {servicios.map((s) => (
            <span key={s} className={CHIP}>
              {s}
            </span>
          ))}
          <Distintivos
            atributos={place.atributos}
            selloVerificado={place.selloVerificado}
            topDelMes={place.topDelMes}
            className="contents"
          />
        </div>
      )}
      {redes.length > 0 && (
        <div className="flex items-center gap-gap-xs border-t border-ink/5 pt-[10px]">
          <span className="flex-1 text-small text-ink-soft/75">
            Síguelos
          </span>
          {redes.map(({ red, href }) => {
            const { label, Icono } = RED[red];
            return (
              <a
                key={red}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                onClick={() =>
                  trackClientEvent(
                    red === "website"
                      ? "business_website_clicked"
                      : "business_social_clicked",
                    { businessId: place.id },
                  )
                }
                className={cn(BTN_SEC, "size-11")}
              >
                <Icono size={20} strokeWidth={1.8} />
              </a>
            );
          })}
        </div>
      )}
    </div>
  );

  const resenas = (
    <ResenasResumen
      className={CARD}
      placeId={place.id}
      rating={place.reviewsStats}
      destacada={place.resenaDestacada}
      reloadKey={reviewsKey}
      onOpinion={() => setReviewOpen(true)}
    />
  );

  const filaHoja =
    "flex min-h-[52px] w-full items-center rounded-xl px-gap-xs text-left text-[15px] font-semibold text-ink transition-colors hover:bg-sand-deep";

  return (
    <div className={cn("min-h-dvh bg-sand-warm font-lv text-ink", className)}>
      <div className="relative mx-auto w-full max-w-[440px]">
        {/* ─── Portada, con los botones flotando encima ─── */}
        <div className="relative">
          <PortadaMarca
            name={place.name}
            category={place.category}
            icon={place.icon}
            slides={place.slides}
            colorMarca={place.colorMarca}
            portadaEncuadre={place.portadaEncuadre}
            onVerFotos={
              fotos.length > 1 && pestanas.some((p) => p.clave === "fotos" || p.clave === "ambiente")
                ? () => irA(nocturna ? "ambiente" : "fotos")
                : undefined
            }
          />
          <div className="safe-top pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between p-[14px]">
            <button
              type="button"
              onClick={onBack}
              aria-label="Volver"
              className={BTN_PORTADA}
            >
              <ArrowLeft size={20} strokeWidth={1.8} />
            </button>
            <div className="flex gap-gap-xs">
              <ThemeToggle className={BTN_PORTADA} />
              {onShare && (
                <button
                  type="button"
                  onClick={onShare}
                  aria-label={COPY.compartir}
                  className={BTN_PORTADA}
                >
                  <Share2 size={18} strokeWidth={1.8} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setHoja("mas")}
                aria-label="Más acciones"
                className={BTN_PORTADA}
              >
                <MoreHorizontal size={20} strokeWidth={1.8} />
              </button>
            </div>
          </div>
        </div>

        {/* ─── Cabecera ─── */}
        <section className="flex flex-col items-center px-gutter text-center">
          <CabeceraFicha place={place} />
          <div className="mt-[10px] flex flex-wrap items-center justify-center gap-x-gap-xs gap-y-[2px]">
            <EstadoApertura
              horario={place.horario}
              status={place.status}
              cerradoMensaje={place.cerradoMensaje}
              schedule={place.schedule}
              nowIso={nowIso}
            />
            {/* Una sola cifra, y solo si es real. Los seguidores no tienen
                recuento público todavía, así que hoy solo sale el tiempo de
                respuesta del servicio técnico. */}
            {arquetipo === "presupuesto" && datosTipo?.respondeEn && (
              <span className="font-lv-display text-small font-semibold text-ink-soft/75">
                · Responde en {datosTipo.respondeEn}
              </span>
            )}
          </div>
          {estadoCocinaActual && !estadoCocinaActual.abierta && (
            <span className="mt-gap-xs inline-flex items-center gap-[7px] font-lv-display text-small font-semibold text-amber-700">
              <span
                aria-hidden
                className="size-[7px] rounded-full bg-amber-500"
              />
              {estadoCocinaActual.texto}
            </span>
          )}
          {introCorta && (
            <>
              <p className="mt-gap-sm max-w-[330px] whitespace-pre-line text-[15px] leading-normal text-ink">
                {introAbierta ? largo : introCorta}
              </p>
              {hayMasIntro && (
                <button
                  type="button"
                  onClick={() => setIntroAbierta((v) => !v)}
                  aria-expanded={introAbierta}
                  className="mt-[2px] min-h-9 px-gap-xs font-lv-display text-small font-semibold text-ink-soft/75"
                >
                  {introAbierta ? COPY.verMenos : COPY.verMas}
                </button>
              )}
            </>
          )}
        </section>

        {/* ─── Acciones ─── */}
        <div
          className={cn(
            "grid gap-gap-xs px-gutter pt-[10px]",
            botones.length === 2
              ? "grid-cols-[minmax(0,1fr)_minmax(0,1fr)_48px]"
              : botones.length === 1
                ? "grid-cols-[minmax(0,1fr)_48px]"
                : "grid-cols-[48px] justify-center",
          )}
        >
          {botones.map((b, i) => pintarBoton(b, i === 0))}
          <button
            type="button"
            onClick={() => setHoja("mas")}
            aria-label="Más acciones"
            className={cn(BTN_SEC, "h-12")}
          >
            <MoreHorizontal size={20} strokeWidth={1.8} />
          </button>
        </div>

        {/* ─── Pestañas: se quedan pegadas arriba al bajar ─── */}
        <div ref={anclaRef} className="mt-gap-md" />
        <div className="safe-top sticky top-0 z-30 border-b border-ink/5 bg-sand-warm">
          <div
            role="tablist"
            aria-label="Secciones de la ficha"
            className="flex gap-[6px] overflow-x-auto px-gutter py-[10px] [scrollbar-width:none]"
          >
            {pestanas.map(({ clave, label: etiqueta }) => {
              const activa = pestana === clave;
              return (
                <button
                  key={clave}
                  type="button"
                  role="tab"
                  id={`tab-${clave}`}
                  aria-selected={activa}
                  aria-controls="ficha-panel"
                  onClick={() => cambiarPestana(clave)}
                  className={cn(
                    "h-10 shrink-0 rounded-full px-gap-md font-lv-display text-[15px] font-semibold transition-colors duration-500 ease-outquint",
                    activa
                      ? "bg-verde-50 text-verde-700"
                      : "text-ink-soft/75 hover:text-verde-600",
                  )}
                >
                  {etiqueta}
                </button>
              );
            })}
          </div>
        </div>

        <div
          id="ficha-panel"
          role="tabpanel"
          aria-labelledby={`tab-${pestana}`}
          className="flex flex-col gap-gap-md p-gutter"
        >
          {/* ═════ TODO ═════ */}
          {pestana === "todo" && (
            <>
              {cerrado}
              {ofertas.map((oferta) => (
                <OfferBanner
                  key={oferta.id}
                  label={COPY.oferta}
                  text={oferta.titulo}
                  description={oferta.descripcion}
                  precio={oferta.precio}
                  expiry={oferta.termina}
                  visible
                  className="!mx-0 !mb-0"
                />
              ))}

              {receta.bloques.map((b) => (
                <Fragment key={b}>{bloque(b)}</Fragment>
              ))}
            </>
          )}

          {/* ═════ MENÚ ═════ */}
          {pestana === tabCatalogo && menuLista.length > 0 && (
            <Catalogo
              items={menuVista}
              categorias={place.menuCategorias}
              titulo={arquetipo === "cita" && seleccion ? "Elige tus servicios" : titulo}
              subtitulo={
                arquetipo === "cita" && seleccion
                  ? `Puedes marcar varios. Te confirman la hora por ${canal?.tipo === "whatsapp" ? "WhatsApp" : "teléfono"}.`
                  : arquetipo === "comer_local" && !carritoActivo
                    ? "Se pide en el local"
                    : arquetipo === "plan"
                      ? "Se pide en la barra"
                      : undefined
              }
              pie={
                arquetipo === "presupuesto" && canal ? (
                  <button
                    type="button"
                    onClick={() => setHoja("presupuesto")}
                    className={cn(LINK, "mt-gap-sm")}
                  >
                    ¿No está tu caso? Pide presupuesto
                  </button>
                ) : undefined
              }
              existenciasModo={place.existenciasModo}
              catalogoActualizadoEn={place.catalogoActualizadoEn}
              tipoNegocio={place.tipoNegocio}
              modulosActivos={place.modulosActivos}
              especialDia={place.especialDia}
              carrito={carritoActivo ? carrito : undefined}
              onAgregar={carritoActivo ? agregarAlCarrito : undefined}
              onQuitar={carritoActivo ? quitarDelCarrito : undefined}
              whatsappCita={whatsappCita}
              configTasa={tasaCatalogo}
              onVerProducto={abrirProducto}
              genericoNegocio={iconoNegocio}
              seleccion={seleccion}
              umbralPocas={datosTipo?.umbralPocas}
              sinResultados={
                canal?.tipo === "whatsapp" ? (
                  <button
                    type="button"
                    onClick={() => accionBarra({ tipo: "contactar" })}
                    className="font-semibold text-verde-700 underline"
                  >
                    Pregúntale a la tienda por WhatsApp.
                  </button>
                ) : undefined
              }
              monedas={
                convertibles.length > 0 ? (
                  <div className="mb-gap-sm flex items-center gap-gap-xs">
                    <span className="shrink-0 text-meta text-ink-soft/75">
                      Precios en
                    </span>
                    <div className="flex min-w-0 gap-[2px] overflow-x-auto rounded-full border border-ink/5 bg-sand-deep p-[3px] [scrollbar-width:none]">
                      {[null, ...convertibles].map((m) => {
                        const activa = monedaVista === m;
                        return (
                          <button
                            key={m ?? "base"}
                            type="button"
                            onClick={() => setMonedaVista(m)}
                            aria-pressed={activa}
                            className={cn(
                              "h-7 shrink-0 rounded-full px-gap-sm font-lv-display text-meta font-semibold",
                              activa
                                ? "bg-verde-50 text-verde-700"
                                : "text-ink-soft/75",
                            )}
                          >
                            {m ? etiquetaPago(m) : etiquetaPago(base)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : undefined
              }
            />
          )}
          {pestana === tabCatalogo && arquetipo === "cita" && seleccion && (
            <CuandoCita
              dia={diaCita}
              franja={franjaCita}
              onDia={setDiaCita}
              onFranja={setFranjaCita}
            />
          )}
          {/* Al pie del menú, sin competir con él: la carta online es la misma
              lista a pantalla completa, para quien prefiere pedir desde ahí.
              Con sesión lleva el aviso de vuelta (ver `MarcaCarta`). */}
          {pestana === tabCatalogo && menuLista.length > 0 && (
            <Link
              href={
                userId ? `/m/${place.slug}?volver=home` : `/m/${place.slug}`
              }
              className="mx-auto inline-flex min-h-11 items-center gap-[6px] px-gap-sm font-lv-display text-small font-semibold text-ink-soft/75 underline-offset-4 transition-colors duration-500 ease-outquint hover:text-verde-700 hover:underline"
            >
              Ver carta online
              <ArrowUpRight size={15} strokeWidth={1.8} />
            </Link>
          )}

          {/* ═════ FOTOS ═════ */}
          {pestana === "fotos" && (
            <Galeria local={fotosLocal} trabajos={fotosTrabajos} />
          )}
          {pestana === "ambiente" && (
            <Galeria local={fotosLocal} trabajos={[]} />
          )}

          {/* ═════ TRABAJOS ═════ */}
          {pestana === "trabajos" && (
            <>
              {pares && <AntesDespues pares={pares} />}
              {fotosTrabajos.length > 0 && (
                <Galeria local={[]} trabajos={fotosTrabajos} />
              )}
            </>
          )}

          {/* ═════ RESEÑAS ═════ */}
          {pestana === "resenas" && resenas}

          {/* ═════ INFORMACIÓN ═════ */}
          {pestana === "info" && (
            <>
              {cerrado}
              {direccion && (
                <div className={CARD}>
                  <h3 className={H3}>Ubicación</h3>
                  <button
                    type="button"
                    onClick={handleNavigate}
                    className="flex h-[120px] items-center justify-center gap-gap-xs rounded-xl border border-ink/5 bg-sand-deep font-lv-display text-[13px] font-semibold text-ink-soft/75"
                  >
                    <MapPin size={16} strokeWidth={1.8} />
                    {COPY.verEnMapa}
                  </button>
                  <p className="text-[15px] leading-snug">{direccion}</p>
                  <button
                    type="button"
                    onClick={handleNavigate}
                    className={cn(BTN_SEC, "h-11 text-small")}
                  >
                    {COPY.comoLlegar}
                  </button>
                </div>
              )}

              {hayHorario && (
                <div className={cn(CARD, "gap-gap-xs")}>
                  <h3 className={H3}>Horario</h3>
                  <EstadoApertura
                    horario={place.horario}
                    status={place.status}
                    cerradoMensaje={place.cerradoMensaje}
                    schedule={place.schedule}
                    nowIso={nowIso}
                  />
                  {place.schedule?.trim() && (
                    <p className="text-[15px] text-ink-soft/75">
                      {place.schedule}
                    </p>
                  )}
                </div>
              )}

              <TarjetaClave
                modulosActivos={place.modulosActivos}
                entrega={place.entrega}
                comoComprar={place.comoComprar}
                comoAtiende={place.comoAtiende}
                especialDia={place.especialDia}
                className="shadow-none"
              />

              {configPedido?.fidelidad && (
                <div className={CARD}>
                  <div className="flex items-center gap-[10px]">
                    <Stamp
                      size={20}
                      strokeWidth={1.8}
                      className="text-verde-600"
                    />
                    <h3 className={H3}>{configPedido.fidelidad.nombre}</h3>
                  </div>
                  <div className="flex justify-between gap-[10px] text-small">
                    <span className="text-ink-soft/75">
                      {configPedido.fidelidad.metaSellos} sellos
                    </span>
                    <span className="font-semibold">
                      {configPedido.fidelidad.premio}
                    </span>
                  </div>
                </div>
              )}

              {(place.contact.whatsapp ||
                place.phone ||
                reservaEnInfo) && (
                <div className={CARD}>
                  <h3 className={H3}>{COPY.contacto}</h3>
                  <div className="flex gap-gap-xs">
                    {place.contact.whatsapp && (
                      <a
                        href={place.contact.whatsapp}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={clicWhatsapp}
                        className={cn(BTN_SEC, "h-11 flex-1 text-small")}
                      >
                        {COPY.whatsapp}
                      </a>
                    )}
                    {place.phone && (
                      <a
                        href={`tel:${place.phone.replace(/\s+/g, "")}`}
                        className={cn(BTN_SEC, "h-11 flex-1 text-small")}
                      >
                        {COPY.llamar}
                      </a>
                    )}
                  </div>
                  {reservaEnInfo && (
                    <ReservaWhatsApp
                      reserva={reservaEnInfo}
                      negocioId={place.id}
                      className="w-full"
                    />
                  )}
                </div>
              )}

              {redes.length > 0 && (
                <div className={cn(CARD, "gap-0 pb-[6px]")}>
                  <h3 className={cn(H3, "pb-[4px]")}>Redes y sitio web</h3>
                  {redes.map(({ red, href }, i) => {
                    const { label, Icono } = RED[red];
                    return (
                      <a
                        key={red}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          trackClientEvent(
                            red === "website"
                              ? "business_website_clicked"
                              : "business_social_clicked",
                            { businessId: place.id },
                          )
                        }
                        className={cn(
                          "flex min-h-14 items-center gap-gap-sm",
                          i > 0 && "border-t border-ink/5",
                        )}
                      >
                        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-verde-50 text-verde-600">
                          <Icono size={20} strokeWidth={1.8} />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="text-[15px] font-semibold text-ink">
                            {label}
                          </span>
                          <span className="truncate text-[13px] text-ink-soft/75">
                            {textoRed(href)}
                          </span>
                        </span>
                        <ChevronRight
                          size={18}
                          strokeWidth={1.8}
                          className="shrink-0 text-ink-soft/75"
                        />
                      </a>
                    );
                  })}
                </div>
              )}

              {(pagos.length > 0 || servicios.length > 0) && (
                <div className={CARD}>
                  <h3 className={H3}>Pagos y servicios</h3>
                  {pagos.length > 0 && (
                    <div className="flex flex-wrap gap-[6px]">
                      {pagos.map((p, i) => (
                        <span key={p} className={i === 0 ? CHIP_FUERTE : CHIP}>
                          {p}
                        </span>
                      ))}
                    </div>
                  )}
                  {servicios.length > 0 && (
                    <div className="flex flex-wrap gap-[6px]">
                      {servicios.map((s) => (
                        <span key={s} className={CHIP}>
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {footerSlot}
        </div>
      </div>

      <div className="bg-sand pb-safe-bottom" />

      {/* Hueco para la barra flotante: nunca tapa el último bloque. */}
      {barraVisible && <div aria-hidden className="h-[96px]" />}

      {/* ─── Barra de acción flotante ─── */}
      {barraVisible && barra && (
        <div
          data-barra-ficha=""
          className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-[12px]"
          style={{ paddingBottom: "calc(14px + env(safe-area-inset-bottom, 0px))" }}
        >
          <div className="pointer-events-auto mx-auto flex h-16 w-full max-w-[416px] items-center gap-gap-sm rounded-full border border-ink/5 bg-white pl-gap-md pr-[8px] shadow-card">
            <div role="status" className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-meta text-ink-soft/75">
                {barra.dato}
              </span>
              <span className="truncate font-lv-display text-small font-semibold text-ink">
                {barra.linea}
              </span>
            </div>
            <button
              type="button"
              onClick={() => accionBarra(barra.accion)}
              className={cn(BTN_PRI, "h-12 shrink-0 px-gap-md text-[15px]")}
            >
              {barra.boton === "Enviar" && canal?.tipo === "telefono"
                ? "Llamar"
                : barra.boton}
            </button>
          </div>
        </div>
      )}

      {/* ─── Hoja «Más acciones»: solo lo que funciona y no está arriba ─── */}
      <HojaFicha
        abierta={hoja === "mas"}
        onCerrar={() => setHoja(null)}
        titulo="Más acciones"
        tituloOculto
      >
        <div className="-mt-gap-sm flex flex-col gap-[4px]">
          {onNavigate && !enCabecera.has("como_llegar") && (
            <button
              type="button"
              onClick={() => trasCerrar(handleNavigate)}
              className={filaHoja}
            >
              {COPY.comoLlegar}
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            aria-pressed={saved}
            className={filaHoja}
          >
            {saved ? "Guardado en tus lugares" : "Guardar en mis lugares"}
          </button>
          {place.seguidores && (
            <SeguidorBoton
              seguidores={place.seguidores}
              negocioId={place.id}
              variant="fila"
              etiqueta={AVISAME[arquetipo]}
              className={filaHoja}
            />
          )}
          {canal?.tipo === "whatsapp" && !enCabecera.has("whatsapp") && (
            <a
              href={hrefCanal(canal)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={clicWhatsapp}
              className={filaHoja}
            >
              Escribir por WhatsApp
            </a>
          )}
          {telHref && !enCabecera.has("llamar") && (
            <a href={telHref} className={filaHoja}>
              {COPY.llamar}
            </a>
          )}
          {onShare && (
            <button
              type="button"
              onClick={() => trasCerrar(onShare)}
              className={filaHoja}
            >
              {COPY.compartir}
            </button>
          )}
        </div>
      </HojaFicha>

      {hojaReserva && (
        <HojaReserva
          abierta={hoja === "reservar"}
          onCerrar={() => setHoja(null)}
          negocio={place.name}
          negocioId={place.id}
          canal={canalReserva}
          nocturna={nocturna}
          horario={place.horario}
          reserva={place.reserva?.tipo === "mesa" ? place.reserva : null}
        />
      )}
      {receta.accionPrincipal === "presupuesto" && canal && (
        <HojaPresupuesto
          abierta={hoja === "presupuesto"}
          onCerrar={() => setHoja(null)}
          negocio={place.name}
          negocioId={place.id}
          canal={canal}
          equipos={queReparamos(datosTipo) ?? []}
        />
      )}

      <ProductoModal
        item={productoAbierto}
        monedas={monedasModal}
        configTasa={configTasa}
        onClose={() => setProductoAbierto(null)}
      />

      <ReviewDialog
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        placeId={place.id}
        placeName={place.name}
        onPublished={handlePublished}
      />
    </div>
  );
}

/**
 * La ficha, con el carrito de la carta online cuando el negocio recibe pedidos.
 *
 * Antes la ficha llevaba su propio carrito, que mandaba el WhatsApp directo: sin
 * entrega, dirección, hora programada ni tarjeta de sellos, y sin dejar el
 * pedido en el panel del negocio. Ahora monta el mismo `PedidoProvider` que
 * `/m/[slug]` —mismas preguntas al confirmar, mismo registro— y el carrito se
 * comparte con la carta, porque los dos lo guardan con la misma clave. Aquí la
 * barra recogida es la pastilla flotante de la demo.
 */
export function FichaView(props: PlaceDetailProps) {
  const { place, configPedido, configTasa } = props;
  const recibePedidos =
    place.modulosActivos.includes("domicilio") &&
    place.pedidosHabilitado &&
    Boolean(place.pedidoWhatsapp) &&
    Boolean(configPedido);

  if (!recibePedidos || !configPedido || !place.pedidoWhatsapp) {
    return <FichaContenido {...props} />;
  }

  const productos = place.menu
    .filter((item) => item.id)
    .map((item) => ({
      id: item.id!,
      name: item.name,
      price: item.oferta?.por ?? item.price,
      currency: item.currency,
      admiteAgregos: item.admiteAgregos,
    }));

  return (
    <PedidoProvider
      placeId={place.id}
      negocio={place.name}
      whatsapp={place.pedidoWhatsapp}
      productos={productos}
      configTasa={configTasa ?? undefined}
      configEntrega={configPedido.configEntrega}
      tieneProgramados={configPedido.tieneProgramados}
      fidelidad={configPedido.fidelidad}
      pastilla
      agregos={opcionesDeAgregos(place.menu)}
    >
      <FichaContenido {...props} />
    </PedidoProvider>
  );
}
