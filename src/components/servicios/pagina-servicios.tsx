import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Bike,
  Check,
  Coffee,
  MessageCircle,
  Music,
  Scissors,
  Shirt,
  ShoppingBasket,
  Store,
  UtensilsCrossed,
  Wine,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  CATEGORIAS,
  SLUG_GENERAL,
  type CategoriaServicios,
} from "@/content/servicios-categorias";
import { SERVICIOS } from "@/content/servicios";
import { TasaCambioNota } from "@/components/pricing/tasa-cambio-nota";
import { PrecioServicio } from "@/components/servicios/precio-servicio";
import { ConstructorServicios } from "@/components/servicios/constructor-servicios";
import { EnlaceRastreado } from "@/components/servicios/enlace-rastreado";
import {
  GRUPOS_CONSTRUCTOR,
  pctAhorro,
  hrefContratar,
  hrefServicios,
  precioPackCategoria,
  textoUsd,
  type Sesion,
} from "@/lib/constructor-modulos";
import { METODO_PAGO } from "@/lib/facturas";
import { SUPPORT_WHATSAPP } from "@/lib/legal";
import { metodosDisponibles } from "@/lib/pagos-config";
import {
  PACKS_ORDER,
  incluyeDePack,
  lineasIncluye,
  ofertaVigente,
  textoCup,
  type Catalogo,
  type ClaveModulo,
} from "@/lib/plans";
import {
  contarDisponibles,
  fichaDeModulo,
  funcionesDeCategoria,
  packDeCategoria,
  incluyeDeModulos,
  serviciosJsonLd,
  teConvieneSi,
} from "@/lib/servicios-catalogo";
import { JsonLd } from "@/components/seo/json-ld";

/** Un icono por rubro, para reconocer la categoría sin leer. */
const ICONOS: Record<string, LucideIcon> = {
  [SLUG_GENERAL]: Store,
  tienda: ShoppingBasket,
  cafeteria: Coffee,
  restaurante: UtensilsCrossed,
  "comida-a-domicilio": Bike,
  bar: Wine,
  "vida-nocturna": Music,
  belleza: Scissors,
  reparaciones: Wrench,
  ropa: Shirt,
};

/* La general va la última: es la salida para quien no se ve en ninguna. */
const ORDEN_BOTONES = [
  ...CATEGORIAS.filter((c) => c.slug !== SLUG_GENERAL),
  ...CATEGORIAS.filter((c) => c.slug === SLUG_GENERAL),
];

const MODULOS_CONSTRUCTOR: readonly ClaveModulo[] = GRUPOS_CONSTRUCTOR.flatMap(
  (g) => g.modulos,
);

const BOTON_PRIMARIO =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-verde-400 px-5 font-lv-display text-small font-semibold text-verde-950 transition duration-300 ease-outquint hover:bg-verde-300 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/60";
const BOTON_SECUNDARIO =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-ink/15 px-5 font-lv-display text-small font-semibold text-ink transition duration-300 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/60";

function Antetitulo({ children }: { children: React.ReactNode }) {
  return (
    <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
      {children}
    </p>
  );
}

function TituloSeccion({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  return (
    <h2
      id={id}
      className="scroll-mt-24 font-lv-display text-h3 font-bold tracking-[-0.02em] text-ink"
    >
      {children}
    </h2>
  );
}

interface Props {
  catalogo: Catalogo;
  categoria: CategoriaServicios;
  /** El `tipo` de la URL; `null` = sin elegir (se enseña la general). */
  tipo: string | null;
  /** La selección del constructor, ya normalizada. */
  seleccion: readonly ClaveModulo[];
  sesion: Sesion;
}

/**
 * `/servicios` para una categoría: rejilla de rubros, pack recomendado,
 * constructor, lo gratis, los planes completos, ayuda y cómo se contrata.
 *
 * Todo se calcula en el servidor con el catálogo vivo; el navegador solo
 * recibe el constructor. Lo que está en «Próximamente» no llega.
 */
export function PaginaServicios({
  catalogo,
  categoria,
  tipo,
  seleccion,
  sesion,
}: Props) {
  const filas = funcionesDeCategoria(categoria, catalogo);
  const gratis = filas.filter((f) => f.gratis);
  const conFicha = new Set(filas.map((f) => f.ficha));
  const fichasCategoria = SERVICIOS.filter((s) => conFicha.has(s.slug));
  const disponibles = contarDisponibles(categoria, catalogo);
  const precio = precioPackCategoria(categoria.slug, catalogo);
  const packCat = packDeCategoria(categoria, catalogo);
  const incluye = incluyeDeModulos(MODULOS_CONSTRUCTOR, filas, catalogo);
  const fichas: Partial<Record<ClaveModulo, string>> = {};
  for (const m of MODULOS_CONSTRUCTOR) {
    const ficha = fichaDeModulo(m);
    if (ficha) fichas[m] = ficha;
  }
  /* A un visitante no se le promete efectivo: depende de la provincia. */
  const metodos = metodosDisponibles(null).map((m) => METODO_PAGO[m].etiqueta);
  const esGeneral = categoria.slug === SLUG_GENERAL;
  const textoWa = `Hola, quiero que me ayuden a elegir servicios para mi negocio${esGeneral ? "" : ` (${categoria.nombre.toLowerCase()})`}.`;
  const waHref = `https://wa.me/${SUPPORT_WHATSAPP.replace(/\D/g, "")}?text=${encodeURIComponent(textoWa)}`;

  return (
    <div className="mx-auto w-full max-w-container px-gutter py-10 md:px-gutter-lg md:py-16">
      <JsonLd
        data={serviciosJsonLd(categoria, MODULOS_CONSTRUCTOR, catalogo)}
      />
      {/* 1. Cabecera */}
      <header className="max-w-3xl lv-view-in">
        <Antetitulo>Servicios para negocios</Antetitulo>
        <h1 className="mt-3 font-lv-display text-h1 font-bold tracking-[-0.04em] text-ink text-balance">
          Herramientas para tu negocio. Pagas solo lo que usas.
        </h1>
        <p className="mt-4 max-w-2xl text-lead text-ink-soft/75 text-pretty">
          Elige tu tipo de negocio y te enseñamos lo que te sirve. Se paga al
          mes y se cambia cuando quieras.
        </p>
        <div className="mt-5">
          <TasaCambioNota catalogo={catalogo} />
        </div>
      </header>

      {/* 2. Tipo de negocio */}
      <section aria-labelledby="tipo" className="mt-12">
        <TituloSeccion id="tipo">¿Qué tipo de negocio tienes?</TituloSeccion>
        <ul className="mt-gap-sm grid grid-cols-2 gap-2 lg:grid-cols-4">
          {ORDEN_BOTONES.map((c) => {
            const Icono = ICONOS[c.slug] ?? Store;
            const activa = c.slug === categoria.slug;
            return (
              <li key={c.slug}>
                <EnlaceRastreado
                  evento="servicios_categoria"
                  datos={{ categoria: c.slug }}
                  href={`${hrefServicios(c.slug === SLUG_GENERAL ? null : c.slug)}#pack`}
                  scroll={false}
                  aria-current={activa ? "true" : undefined}
                  className={
                    activa
                      ? "flex min-h-12 items-center gap-2 rounded-2xl border border-verde-500 bg-verde-50 px-3 font-lv-display text-small font-semibold text-verde-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/60"
                      : "flex min-h-12 items-center gap-2 rounded-2xl border border-ink/10 bg-white px-3 font-lv-display text-small font-semibold text-ink-soft/85 transition duration-300 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/60"
                  }
                >
                  <Icono
                    size={18}
                    strokeWidth={2}
                    className="shrink-0"
                    aria-hidden
                  />
                  <span className="min-w-0 leading-tight">{c.corto}</span>
                </EnlaceRastreado>
              </li>
            );
          })}
        </ul>
        <Link
          href="/negocios#diagnostico"
          className="mt-3 inline-flex min-h-11 items-center gap-1 text-small font-semibold text-verde-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/60"
        >
          ¿No ves tu negocio? Cuéntanos
          <ArrowRight size={16} strokeWidth={2} aria-hidden />
        </Link>
      </section>

      {/* 3. Pack recomendado */}
      <section aria-labelledby="pack" className="mt-12">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <TituloSeccion id="pack">
            {esGeneral
              ? "Pack recomendado"
              : `Pack recomendado para ${categoria.corto.toLowerCase()}`}
          </TituloSeccion>
          <span className="text-meta text-ink-soft/75">
            {disponibles} funciones disponibles para{" "}
            {esGeneral ? "cualquier negocio" : categoria.nombre.toLowerCase()}
          </span>
        </div>
        <p className="mt-1 max-w-2xl text-small text-ink-soft/75">
          {categoria.descripcion}
        </p>

        <article className="mt-gap-sm grid gap-gap-md rounded-2xl border border-verde-300 bg-verde-50 p-gap-md md:grid-cols-[1.4fr_1fr]">
          <div>
            <h3 className="font-lv-display text-h3 font-bold tracking-[-0.02em] text-ink">
              {packCat.nombre}
            </h3>
            <p className="mt-1 text-small text-ink-soft/80">{packCat.lema}</p>
            <ul className="mt-gap-sm space-y-2">
              {packCat.completa.map((punto) => (
                <li
                  key={punto}
                  className="flex gap-2 text-small leading-snug text-ink"
                >
                  <Check
                    size={15}
                    strokeWidth={2.4}
                    className="mt-0.5 shrink-0 text-verde-600"
                    aria-hidden
                  />
                  {punto}
                </li>
              ))}
            </ul>
            <p className="mt-gap-sm text-meta text-ink-soft/75">
              Lleva{" "}
              {packCat.modulos
                .map((m) => catalogo.modulos[m].nombre)
                .join(" + ")}
              .
            </p>
          </div>

          <div className="flex flex-col justify-between gap-gap-sm">
            <div>
              <p className="font-lv-display text-h2 font-bold leading-none text-ink">
                {textoUsd(precio.pack)} USD
                <span className="text-small font-medium text-ink-soft/75">
                  /mes
                </span>
              </p>
              <p className="mt-1 text-small text-ink-soft/75">
                ≈ {textoCup(precio.pack, catalogo)}
              </p>
              {precio.ahorro > 0 && (
                <p className="mt-gap-xs text-small text-ink-soft/80">
                  Por separado: <s>{textoUsd(precio.suelto)} USD</s> · ahorras{" "}
                  {pctAhorro(precio.suelto, precio.pack)} %
                </p>
              )}
              {ofertaVigente(catalogo.ofertas.dosPorUno) && (
                <p className="mt-gap-xs inline-flex h-[22px] items-center rounded-full bg-verde-100 px-2 font-lv-display text-[12px] font-medium text-verde-700">
                  2×1 en el primer pago
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <EnlaceRastreado
                evento="servicios_lo_quiero"
                datos={{ categoria: categoria.slug, usd: precio.pack }}
                /* Se pide como propuesta: el descuento lo confirma el equipo
                   y el cobro sale de esa propuesta, no de los módulos sueltos. */
                href={hrefContratar(sesion, { pack: categoria.slug })}
                className={BOTON_PRIMARIO}
              >
                Lo quiero
                <ArrowUpRight size={15} strokeWidth={2.2} aria-hidden />
              </EnlaceRastreado>
              <EnlaceRastreado
                evento="servicios_personalizar"
                datos={{ categoria: categoria.slug }}
                href={`${hrefServicios(tipo, packCat.modulos)}#arma`}
                scroll={false}
                className={BOTON_SECUNDARIO}
              >
                Personalizar
              </EnlaceRastreado>
            </div>
          </div>
        </article>
      </section>

      {/* 4–5. Constructor y barra fija */}
      <section aria-labelledby="arma" className="mt-12">
        <TituloSeccion id="arma">O arma el tuyo</TituloSeccion>
        <p className="mt-1 max-w-2xl text-small text-ink-soft/75">
          Cada servicio se paga por su cuenta, al mes. Si uno necesita otro, se
          añade solo y te lo decimos.
        </p>
        <ConstructorServicios
          key={seleccion.join(",")}
          catalogo={catalogo}
          tipo={tipo}
          inicial={seleccion}
          incluye={incluye}
          fichas={fichas}
          sesion={sesion}
          oferta2x1={ofertaVigente(catalogo.ofertas.dosPorUno)}
        />
      </section>

      {/* Fichas «Cómo funciona» de lo que usa este rubro. */}
      {fichasCategoria.length > 0 && (
        <section aria-labelledby="fichas" className="mt-12">
          <TituloSeccion id="fichas">Cómo funciona, paso a paso</TituloSeccion>
          <ul className="mt-gap-sm grid grid-cols-1 gap-gap-sm sm:grid-cols-2">
            {fichasCategoria.map((servicio) => (
              <li key={servicio.slug}>
                <Link
                  href={`/servicios/${servicio.slug}${tipo ? `?tipo=${tipo}` : ""}`}
                  className="group flex h-full flex-col gap-2 rounded-2xl border border-ink/10 bg-white p-gap-md transition duration-300 ease-outquint hover:-translate-y-[2px] hover:border-verde-300 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/60"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-lv-display text-body font-bold leading-snug text-ink">
                      {servicio.titulo}
                    </span>
                    <ArrowRight
                      size={15}
                      className="mt-1 shrink-0 text-ink-soft/60 transition-colors group-hover:text-verde-600"
                      aria-hidden
                    />
                  </span>
                  <span className="text-small leading-relaxed text-ink-soft/75">
                    {servicio.descripcionCorta}
                  </span>
                  <span className="mt-auto border-t border-ink/10 pt-2">
                    <PrecioServicio
                      precio={servicio.precio}
                      catalogo={catalogo}
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {categoria.consejo && (
            <p className="mt-gap-sm max-w-2xl text-small leading-relaxed text-ink-soft/80">
              {categoria.consejo.texto}{" "}
              <Link
                href={`/servicios/${categoria.consejo.ficha}${tipo ? `?tipo=${tipo}` : ""}`}
                className="font-semibold text-verde-700 underline decoration-verde-300 underline-offset-2 hover:text-verde-800"
              >
                Ver cómo funciona
              </Link>
            </p>
          )}
        </section>
      )}

      {/* 6. Gratis */}
      <section aria-labelledby="gratis" className="mt-12">
        <TituloSeccion id="gratis">Gratis con tu ficha</TituloSeccion>
        <ul className="mt-gap-sm grid grid-cols-1 gap-x-gap-md gap-y-2 sm:grid-cols-2">
          {gratis.map((f) => (
            <li
              key={f.id}
              className="flex gap-2 text-small leading-snug text-ink"
            >
              <Check
                size={15}
                strokeWidth={2.4}
                className="mt-0.5 shrink-0 text-verde-600"
                aria-hidden
              />
              {f.nombre}
            </li>
          ))}
        </ul>
        <Link
          href={sesion.tieneNegocio ? "/business" : hrefContratar(sesion)}
          className={`${BOTON_SECUNDARIO} mt-gap-sm`}
        >
          {sesion.tieneNegocio ? "Ir a tu panel" : "Empezar gratis"}
        </Link>
      </section>

      {/* 7. Planes completos */}
      <section aria-labelledby="planes" className="mt-12">
        <TituloSeccion id="planes">O un plan completo</TituloSeccion>
        <ul className="mt-gap-sm grid grid-cols-1 gap-gap-sm md:grid-cols-3">
          {PACKS_ORDER.map((clave) => {
            const pack = catalogo.packs[clave];
            return (
              <li
                key={clave}
                className="flex flex-col rounded-2xl border border-ink/10 bg-white p-gap-md"
              >
                <h3 className="font-lv-display text-body font-bold text-ink">
                  {pack.nombre}
                </h3>
                <p className="text-small text-ink-soft/75">{pack.lema}</p>
                <p className="mt-gap-sm font-lv-display text-h3 font-bold text-ink">
                  {textoUsd(pack.usd)} USD
                  <span className="text-meta font-medium text-ink-soft/70">
                    /mes
                  </span>
                </p>
                <p className="text-meta text-ink-soft/70">
                  ≈ {textoCup(pack.usd, catalogo)}
                </p>
                <ul className="mt-gap-sm space-y-1">
                  {lineasIncluye(incluyeDePack(clave, catalogo)).map(
                    (linea) => (
                      <li
                        key={linea}
                        className="flex gap-2 text-small leading-snug text-ink-soft/85"
                      >
                        <Check
                          size={14}
                          strokeWidth={2.4}
                          className="mt-0.5 shrink-0 text-verde-600"
                          aria-hidden
                        />
                        {linea}
                      </li>
                    ),
                  )}
                </ul>
                <p className="mb-gap-sm mt-gap-sm text-small text-ink-soft/80">
                  <span className="font-semibold text-ink">Te conviene si</span>{" "}
                  {teConvieneSi(clave, catalogo)}
                </p>
                <EnlaceRastreado
                  evento="servicios_plan_estandar"
                  datos={{ plan: clave, categoria: categoria.slug }}
                  href={hrefContratar(sesion, { plan: clave })}
                  className={`${BOTON_SECUNDARIO} mt-auto self-start`}
                >
                  Elegir {pack.nombre}
                </EnlaceRastreado>
              </li>
            );
          })}
        </ul>
      </section>

      {/* 9. Indecisos */}
      <section
        aria-labelledby="ayuda"
        className="mt-12 rounded-2xl border border-ink/10 bg-white p-gap-md"
      >
        <TituloSeccion id="ayuda">¿No sabes qué elegir?</TituloSeccion>
        <p className="mt-1 text-small text-ink-soft/75">
          Cuéntanos de tu negocio y te armamos el pack.
        </p>
        <div className="mt-gap-sm flex flex-wrap gap-2">
          <EnlaceRastreado
            href="/negocios#diagnostico"
            evento="servicios_diagnostico"
            datos={{ categoria: categoria.slug }}
            className={BOTON_PRIMARIO}
          >
            Hacer el diagnóstico
          </EnlaceRastreado>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className={BOTON_SECUNDARIO}
          >
            <MessageCircle size={15} strokeWidth={2.2} aria-hidden />
            Hablar por WhatsApp
          </a>
        </div>
      </section>

      {/* 10. Cómo se contrata */}
      <section aria-labelledby="pasos" className="mt-12">
        <TituloSeccion id="pasos">Cómo se contrata</TituloSeccion>
        <ol className="mt-gap-sm grid grid-cols-1 gap-2 text-small text-ink-soft/80 sm:grid-cols-3">
          <li className="rounded-2xl border border-ink/10 bg-white px-4 py-3">
            <span className="font-semibold text-ink">1.</span> Elige tu pack o
            tus servicios.
          </li>
          <li className="rounded-2xl border border-ink/10 bg-white px-4 py-3">
            <span className="font-semibold text-ink">2.</span> Crea tu negocio
            si aún no lo tienes; tu elección se queda guardada.
          </li>
          <li className="rounded-2xl border border-ink/10 bg-white px-4 py-3">
            <span className="font-semibold text-ink">3.</span> Paga el mes con{" "}
            {metodos.join(" o ")}; se activa al confirmarse el pago.
          </li>
        </ol>
      </section>
    </div>
  );
}
