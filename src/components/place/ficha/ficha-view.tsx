"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PlaceDetailProps } from "@/lib/ficha/place-data";
import {
  MAX_ACCIONES_BARRA,
  resolverAcciones,
  type AccionBarra,
  type DatosAcciones,
} from "@/lib/ficha/acciones";
import { ACCIONES_SIN_TIPO, COPY, tituloCatalogo } from "@/config/ficha";
import {
  isSaved as isPlaceSaved,
  recordVisit,
  toggleSaved,
} from "@/lib/activity-store";
import { trackPlaceSaveToggled, trackPlaceViewed } from "@/lib/analytics";
import { trackPlaceMetric } from "@/lib/place-metrics";
import { trackEvento } from "@/lib/eventos-client";
import { fetchMe } from "@/lib/session-client";
import { guardarLugar, quitarLugar } from "@/lib/saved-places-client";
import { toast } from "sonner";
import { PedidoProvider, useCarritoPedido } from "@/components/menu/pedido-whatsapp";
import { convertirPrecio, monedasVista, type MonedaVista } from "@/lib/precios";
import { OfferBanner } from "../offer-banner";
import { PaymentsSection } from "../payments-section";
import { ReviewDialog } from "../review-dialog";
import { CabeceraFicha } from "./cabecera-ficha";
import { Catalogo } from "./catalogo";
import { DireccionContacto } from "./direccion-contacto";
import { Distintivos } from "./distintivos";
import { EstadoApertura } from "./estado-apertura";
import { estadoCocina } from "@/lib/ficha/cocina";
import { FilaAcciones } from "./fila-acciones";
import { Galeria } from "./galeria";
import { PortadaMarca } from "./portada-marca";
import { ResenasResumen } from "./resenas-resumen";
import { SobreElLugar } from "./sobre-el-lugar";
import { TarjetaClave } from "./tarjeta-clave";
import { BarraFija } from "./barra-fija";

const CARD = "bg-white rounded-2xl border border-ink/5 shadow-soft p-gap-lg";

/**
 * La ficha pública de un negocio.
 *
 * El esqueleto común: portada → cabecera → estado y distintivos → acciones →
 * dirección/contacto → sobre el lugar → catálogo → galería → reseñas → barra
 * fija. Las secciones nuevas viven en `./*` y cada una decide esconderse cuando
 * no tiene nada que decir; aquí solo se colocan y se comparten los gestos
 * (guardar, compartir, llegar, opinar).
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
}: PlaceDetailProps) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [sesionResuelta, setSesionResuelta] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewsKey, setReviewsKey] = useState(0);
  /* El carrito es el de la carta online (`PedidoProvider`): mismas preguntas
     al confirmar —entrega, dirección, hora, tarjeta— y el pedido queda en el
     panel. `null` cuando el negocio no recibe pedidos. */
  const pedido = useCarritoPedido();
  const carrito: Record<string, number> = Object.fromEntries(
    (pedido?.lineas ?? []).map((linea) => [linea.id, linea.qty]),
  );
  const [monedaVista, setMonedaVista] = useState<MonedaVista | null>(null);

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
  }, [place.id, place.name, place.category, place.barrio, userId, sesionResuelta]);

  useEffect(() => {
    setSaved(isPlaceSaved(place.id, userId));
  }, [place.id, userId]);

  const cartaHref = userId
    ? `/m/${place.slug}?volver=home`
    : `/m/${place.slug}`;

  const isClosed = state === "closed" || (!place.isOpen && state !== "oferta");

  const datos: DatosAcciones = {
    telefono: place.phone,
    whatsapp: place.contact.whatsapp,
    enlaceSeguidores: place.seguidores?.enlace,
    pedidosHabilitado: place.pedidosHabilitado,
    reservaHabilitada: place.reservaHabilitada,
    tipoReserva: place.reserva?.tipo,
  };
  const acciones = resolverAcciones(
    {
      fila: place.acciones?.fila ?? ACCIONES_SIN_TIPO.fila,
      barra: place.acciones?.barra ?? [],
    },
    datos,
  );

  const esReserva = (accion: string) =>
    accion === "reservar" || accion === "apartar" || accion === "cita";
  const mostrarReservaEnContacto =
    Boolean(place.reserva) && !acciones.barra.some(esReserva);
  /* Seguidores ya viven en FilaAcciones, no en DireccionContacto. */
  const mostrarSeguidoresEnContacto = false;

  /* Moneda elegida en las chapitas de pago: la carta se pinta convertida con
     la tasa del dueño. Solo afecta a lo que se ve; el carrito y el pedido por
     WhatsApp siguen con los precios originales, que son los que cobra. */
  const convertibles = monedasVista(place.payments, configTasa);
  const menuVista =
    monedaVista && configTasa
      ? place.menu.map((item) => {
          const conv = (p: string) =>
            convertirPrecio(p, item.currency, monedaVista, configTasa);
          const price = conv(item.price);
          const oferta = item.oferta && {
            de: conv(item.oferta.de),
            por: conv(item.oferta.por),
          };
          if (price === null || (oferta && (!oferta.de || !oferta.por))) return item;
          return {
            ...item,
            price,
            currency: monedaVista,
            oferta: oferta ? { de: oferta.de!, por: oferta.por! } : undefined,
          };
        })
      : place.menu;
  /* Con la carta convertida, la línea secundaria (USD↔CUP) sobraría. */
  const tasaCatalogo = monedaVista ? null : configTasa;

  const titulo = tituloCatalogo(place.catalogoTitulo, place.tipoNegocio);
  const ofertas = place.ofertas ?? [];

  /* Cocina: solo relevante si el negocio tiene pedidos activos. */
  const estadoCocinaActual = place.pedidosHabilitado
    ? estadoCocina(place.entrega, place.horario)
    : null;

  /* Carrito: lo monta `FichaView` solo si el negocio recibe pedidos (módulo
     domicilio, plan e interruptor del dueño, y WhatsApp). */
  const carritoActivo = pedido !== null;

  /* «Pedir cita» por ítem: solo cuando el módulo servicios está activo y el
     negocio tiene WhatsApp. El URL lo construye Catalogo por ítem. */
  const whatsappCita =
    place.modulosActivos.includes("servicios") && place.contact.whatsapp
      ? place.contact.whatsapp
      : undefined;

  function agregarAlCarrito(id: string) {
    const item = place.menu.find((m) => m.id === id);
    if (!item || !pedido) return;
    /* El precio de la oferta viva, igual que el botón de la carta: es el que
       viaja al mensaje y el que el servidor comprueba. */
    pedido.agregar({
      id,
      name: item.name,
      price: item.oferta?.por ?? item.price,
      currency: item.currency,
    });
  }

  function quitarDelCarrito(id: string) {
    pedido?.sumar(id, -1);
  }

  /* Con algo en el pedido, la barra del carrito (la de `PedidoProvider`, la
     misma de la carta) ocupa el pie de la pantalla: la barra fija de la ficha
     se aparta para no taparla. */
  const accionesBarra: AccionBarra[] =
    pedido && pedido.lineas.length > 0 ? [] : acciones.barra;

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

  function handlePublished() {
    setReviewsKey((key) => key + 1);
    /* Las cifras del resumen vienen del servidor; sin refrescar, la persona que
       acaba de opinar seguiría viendo el total de antes. */
    router.refresh();
  }

  return (
    <div className={cn("min-h-dvh bg-sand-warm font-lv text-ink", className)}>
      <h1 className="sr-only">{place.name}</h1>

      <header className="safe-top sticky top-0 z-50 flex h-header items-center gap-gap-sm border-b border-ink/5 bg-sand-warm/90 px-gutter backdrop-blur-[16px]">
        <button
          type="button"
          onClick={onBack}
          className="grid size-10 place-items-center rounded-full text-ink-soft/75 transition-colors duration-500 ease-outquint hover:bg-verde-50 hover:text-verde-600"
          aria-label="Volver al mapa"
        >
          <ArrowLeft size={20} strokeWidth={1.8} />
        </button>
        <span className="flex-1 truncate font-lv-display text-small font-semibold text-ink">
          {place.name}
        </span>
      </header>

      {/* ─────────────── Escritorio ─────────────── */}
      <div className="hidden lg:block lg:mx-auto lg:max-w-container lg:px-gutter-lg lg:py-gap-xl">
        <PortadaMarca
          name={place.name}
          category={place.category}
          icon={place.icon}
          slides={place.slides}
          colorMarca={place.colorMarca}
          portadaEncuadre={place.portadaEncuadre}
          className="rounded-4xl"
        />

        <section className="mt-gap-lg">
          <CabeceraFicha place={place} />
          <div className="mt-gap-md flex flex-col gap-gap-sm">
            <EstadoApertura
              horario={place.horario}
              status={place.status}
              cerradoMensaje={place.cerradoMensaje}
              schedule={place.schedule}
              nowIso={nowIso}
            />
            {estadoCocinaActual && !estadoCocinaActual.abierta && (
              <span className="inline-flex items-center gap-[7px] font-lv-display text-small font-semibold text-amber-700">
                <span
                  aria-hidden
                  className="size-[7px] rounded-full bg-amber-500"
                />
                {estadoCocinaActual.texto}
              </span>
            )}
            <Distintivos
              atributos={place.atributos}
              energiaRespaldo={place.energiaRespaldo}
              notaApagon={place.notaApagon}
              selloVerificado={place.selloVerificado}
              topDelMes={place.topDelMes}
            />
          </div>
          <FilaAcciones
            acciones={acciones.fila}
            phone={place.phone}
            whatsapp={place.contact.whatsapp}
            enlaceOfertas={place.seguidores?.enlace ?? undefined}
            seguidores={place.seguidores ?? undefined}
            negocioId={place.id}
            isSaved={saved}
            onSave={handleSave}
            onShare={onShare}
            onNavigate={handleNavigate}
            className="mt-gap-md"
          />
          <TarjetaClave
            modulosActivos={place.modulosActivos}
            entrega={place.entrega}
            comoComprar={place.comoComprar}
            comoAtiende={place.comoAtiende}
            especialDia={place.especialDia}
            className="mt-gap-md"
          />
        </section>

        <div className="mt-gap-lg grid grid-cols-[minmax(0,350px)_minmax(0,1fr)] items-start gap-gap-lg">
          <div className="sticky top-[calc(var(--header-h)+var(--gap-lg))] flex flex-col gap-gap-md">
            <DireccionContacto
              place={place}
              mostrarReserva={mostrarReservaEnContacto}
              mostrarSeguidores={mostrarSeguidoresEnContacto}
              onNavigate={handleNavigate}
            />

            {place.payments.length > 0 && (
              <div className={cn(CARD, "p-gap-md")}>
                <PaymentsSection
                  payments={place.payments}
                  className="mb-0 px-0"
                  convertibles={convertibles}
                  seleccionada={monedaVista}
                  onSeleccionar={setMonedaVista}
                />
              </div>
            )}

            {ofertas.map((oferta) => (
              <OfferBanner
                key={oferta.id}
                label={COPY.oferta}
                text={oferta.titulo}
                description={oferta.descripcion}
                precio={oferta.precio}
                expiry={oferta.termina}
                visible
                className="mb-0"
              />
            ))}
          </div>

          <div className="flex min-w-0 flex-col gap-gap-lg">
            <SobreElLugar
              className={CARD}
              shortDescription={place.shortDescription}
              description={place.description}
            />

            {place.menu.length > 0 && (
              <Catalogo
                className={CARD}
                items={menuVista}
                categorias={place.menuCategorias}
                titulo={titulo}
                existenciasModo={place.existenciasModo}
                catalogoActualizadoEn={place.catalogoActualizadoEn}
                cartaHref={cartaHref}
                tipoNegocio={place.tipoNegocio}
                modulosActivos={place.modulosActivos}
                especialDia={place.especialDia}
                carrito={carritoActivo ? carrito : undefined}
                onAgregar={carritoActivo ? agregarAlCarrito : undefined}
                onQuitar={carritoActivo ? quitarDelCarrito : undefined}
                whatsappCita={whatsappCita}
                configTasa={tasaCatalogo}
              />
            )}

            <Galeria
              className={CARD}
              local={place.galeria.local}
              trabajos={place.galeria.trabajos}
            />

            <ResenasResumen
              className={CARD}
              placeId={place.id}
              rating={place.reviewsStats}
              destacada={place.resenaDestacada}
              reloadKey={reviewsKey}
              onOpinion={() => setReviewOpen(true)}
            />

            {footerSlot}
          </div>
        </div>
      </div>

      {/* ─────────────── Móvil ─────────────── */}
      <div className="lg:hidden">
        <PortadaMarca
          name={place.name}
          category={place.category}
          icon={place.icon}
          slides={place.slides}
          colorMarca={place.colorMarca}
          portadaEncuadre={place.portadaEncuadre}
        />

        <section className="bg-sand-warm px-gutter py-gap-lg">
          <CabeceraFicha place={place} />
          <div className="mt-gap-md flex flex-col gap-gap-sm">
            <EstadoApertura
              horario={place.horario}
              status={place.status}
              cerradoMensaje={place.cerradoMensaje}
              schedule={place.schedule}
              nowIso={nowIso}
            />
            {estadoCocinaActual && !estadoCocinaActual.abierta && (
              <span className="inline-flex items-center gap-[7px] font-lv-display text-small font-semibold text-amber-700">
                <span
                  aria-hidden
                  className="size-[7px] rounded-full bg-amber-500"
                />
                {estadoCocinaActual.texto}
              </span>
            )}
            <Distintivos
              atributos={place.atributos}
              energiaRespaldo={place.energiaRespaldo}
              notaApagon={place.notaApagon}
              selloVerificado={place.selloVerificado}
              topDelMes={place.topDelMes}
            />
          </div>
          <FilaAcciones
            acciones={acciones.fila}
            phone={place.phone}
            whatsapp={place.contact.whatsapp}
            enlaceOfertas={place.seguidores?.enlace ?? undefined}
            seguidores={place.seguidores ?? undefined}
            negocioId={place.id}
            isSaved={saved}
            onSave={handleSave}
            onShare={onShare}
            onNavigate={handleNavigate}
            className="mt-gap-md"
          />
        </section>

        <TarjetaClave
          modulosActivos={place.modulosActivos}
          entrega={place.entrega}
          comoComprar={place.comoComprar}
          comoAtiende={place.comoAtiende}
          especialDia={place.especialDia}
          className="mx-gutter mt-gap-lg"
        />

        {isClosed && place.closedMessage && (
          <div className="mx-gutter mb-gap-md mt-gap-md flex items-center gap-gap-sm rounded-2xl border border-destructive/15 bg-destructive/5 p-gap-md">
            <div className="grid size-9 shrink-0 place-items-center rounded-2xl bg-destructive/10">
              <Clock size={18} strokeWidth={1.8} className="text-destructive" />
            </div>
            <div className="text-small leading-snug text-ink">
              {place.closedMessage}
            </div>
          </div>
        )}

        <SobreElLugar
          className="bg-sand-warm px-gutter py-gap-lg"
          shortDescription={place.shortDescription}
          description={place.description}
        />

        <DireccionContacto
          className="mx-gutter my-gap-lg"
          place={place}
          mostrarReserva={mostrarReservaEnContacto}
          mostrarSeguidores={mostrarSeguidoresEnContacto}
          onNavigate={handleNavigate}
        />

        {place.payments.length > 0 && (
          <div className="bg-sand-warm px-gutter pb-gap-lg">
            <PaymentsSection
              payments={place.payments}
              className="mb-0 px-0"
              convertibles={convertibles}
              seleccionada={monedaVista}
              onSeleccionar={setMonedaVista}
            />
          </div>
        )}

        {ofertas.length > 0 && (
          <div className="bg-sand-warm pt-gap-md">
            {ofertas.map((oferta) => (
              <OfferBanner
                key={oferta.id}
                label={COPY.oferta}
                text={oferta.titulo}
                description={oferta.descripcion}
                precio={oferta.precio}
                expiry={oferta.termina}
                visible
              />
            ))}
          </div>
        )}

        {place.menu.length > 0 && (
          <Catalogo
            className="bg-sand-warm px-gutter py-gap-lg"
            items={menuVista}
            categorias={place.menuCategorias}
            titulo={titulo}
            existenciasModo={place.existenciasModo}
            catalogoActualizadoEn={place.catalogoActualizadoEn}
            cartaHref={cartaHref}
            tipoNegocio={place.tipoNegocio}
            modulosActivos={place.modulosActivos}
            especialDia={place.especialDia}
            carrito={carritoActivo ? carrito : undefined}
            onAgregar={carritoActivo ? agregarAlCarrito : undefined}
            onQuitar={carritoActivo ? quitarDelCarrito : undefined}
            whatsappCita={whatsappCita}
            configTasa={tasaCatalogo}
          />
        )}

        <Galeria
          className="bg-sand-warm px-gutter pb-gap-lg"
          local={place.galeria.local}
          trabajos={place.galeria.trabajos}
        />

        <ResenasResumen
          className="bg-sand-warm px-gutter py-gap-lg"
          placeId={place.id}
          rating={place.reviewsStats}
          destacada={place.resenaDestacada}
          reloadKey={reviewsKey}
          onOpinion={() => setReviewOpen(true)}
        />

        {footerSlot}

        {/* Hueco para que la barra fija no tape el final de la ficha. */}
        {accionesBarra.length > 0 && <div className="h-24" />}
      </div>

      <div className="bg-sand pb-safe-bottom" />

      <BarraFija
        acciones={accionesBarra}
        place={place}
        onNavigate={handleNavigate}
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
 * comparte con la carta, porque los dos lo guardan con la misma clave.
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
    >
      <FichaContenido {...props} />
    </PedidoProvider>
  );
}
