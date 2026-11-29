import type { ReactNode } from "react";
import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { ArrowUpRight } from "lucide-react";
import { Footer } from "@/components/layout/footer";
import { Logo } from "@/components/layout/logo";
import type { UserPlace } from "@/lib/places-store";
import {
  absoluteUrl,
  breadcrumbJsonLd,
  fichaPath,
  itemListJsonLd,
} from "@/lib/structured-data";
import { slugsDeCategorias } from "@/lib/ficha-url-server";
import { PlaceLinkList } from "./place-link-list";

/** Los mismos filtros que los chips de la portada, que el mapa lee de `?filtro=`. */
const FILTROS_MAPA = [
  { label: "Ver en el mapa", href: "/home" },
  { label: "Abierto ahora", href: "/home?filtro=abierto" },
  { label: "Acepta CUP", href: "/home?filtro=cup" },
  { label: "Tiene planta", href: "/home?filtro=planta" },
  { label: "A domicilio", href: "/home?filtro=domicilio" },
] as const;

type Crumb = { name: string; href: string };
type HubLink = { name: string; href: string };

/**
 * La carcasa común de los hubs de categoría y ciudad.
 *
 * Todo se pinta en el servidor: el titular, la introducción, los enlaces a otros
 * hubs y la lista de fichas viajan en el HTML crudo. No hay `useEffect` ni
 * catálogo en el navegador, que es lo que hace que estas páginas sean rastreables
 * y ligeras a la vez.
 */
export async function HubPage({
  title,
  intro,
  eyebrow,
  crumbs,
  links,
  linksLabel,
  places,
  children,
  extraJsonLd,
}: {
  title: string;
  intro: string;
  eyebrow: string;
  crumbs: Crumb[];
  links?: HubLink[];
  linksLabel?: string;
  places: UserPlace[];
  /** Contenido propio entre la introducción y las fichas (el cuerpo de una guía). */
  children?: ReactNode;
  /** Marcado estructurado de la página que no es `ItemList` ni migas. */
  extraJsonLd?: Record<string, unknown>;
}) {
  const breadcrumbs = breadcrumbJsonLd(
    crumbs.map((crumb) => ({
      name: crumb.name,
      url: absoluteUrl(crumb.href),
    })),
  );
  /* Las fichas enlazan a su URL legible; los slugs de categoría dicen cuáles
     tienen que quedarse en `/place/<id>` (ver `fichaPath`). */
  const categorias = await slugsDeCategorias();
  const enlaces = places.map((place) => ({
    place,
    href: fichaPath(place, categorias),
  }));
  const itemList = itemListJsonLd(
    title,
    enlaces.map(({ place, href }) => ({ name: place.name, url: absoluteUrl(href) })),
  );

  return (
    <div className="lv-dot-grid flex min-h-screen min-h-dvh flex-col font-lv-display text-ink">
      <JsonLd
        data={[
          breadcrumbs,
          ...(places.length > 0 ? [itemList] : []),
          ...(extraJsonLd ? [extraJsonLd] : []),
        ]}
      />

      <header className="border-b border-ink/10">
        <div className="mx-auto flex h-[68px] max-w-container items-center justify-between gap-gap-sm px-gutter md:px-gutter-lg">
          <Link
            href="/"
            className="flex items-center gap-2 font-lv-display text-[20px] font-bold tracking-[-0.02em] text-ink"
          >
            <Logo className="h-[26px] w-auto shrink-0" />
            <span translate="no">La Verde</span>
          </Link>
          <Link
            href="/lugares"
            className="inline-flex h-10 items-center justify-center rounded-full border border-ink/15 px-[16px] font-lv-display text-small font-semibold text-ink transition-colors duration-300 hover:border-ink/30 hover:bg-white"
          >
            Todo el directorio
          </Link>
        </div>
      </header>

      <main id="content" className="flex-1">
        <div className="mx-auto max-w-container px-gutter pb-gap-2xl pt-10 md:px-gutter-lg sm:pt-14">
          <nav
            aria-label="Miga de pan"
            className="flex flex-wrap items-center gap-2 text-meta text-ink-soft/70"
          >
            {crumbs.map((crumb, index) => (
              <span key={crumb.href} className="inline-flex items-center gap-2">
                {index > 0 && <span aria-hidden>/</span>}
                {index === crumbs.length - 1 ? (
                  <span aria-current="page">{crumb.name}</span>
                ) : (
                  <Link
                    href={crumb.href}
                    className="transition-colors hover:text-verde-700"
                  >
                    {crumb.name}
                  </Link>
                )}
              </span>
            ))}
          </nav>

          <p className="lv-mono mt-gap-lg text-[11px] uppercase tracking-[0.2em] text-verde-700">
            {eyebrow}
          </p>
          <h1 className="mt-3 max-w-[20ch] font-lv-display text-[clamp(32px,5vw,54px)] font-bold leading-[1.04] tracking-[-0.03em] text-ink text-balance">
            {title}
          </h1>
          <p className="mt-4 max-w-[62ch] text-lead leading-relaxed text-ink-soft/75 text-pretty">
            {intro}
          </p>

          {links && links.length > 0 && (
            <nav
              aria-label={linksLabel ?? "Explorar"}
              className="mt-gap-lg flex flex-wrap items-center gap-gap-xs"
            >
              {linksLabel && (
                <span className="font-lv-display text-meta font-semibold uppercase tracking-[0.12em] text-ink-soft/60">
                  {linksLabel}
                </span>
              )}
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-ink/10 bg-white px-4 font-lv-display text-small font-semibold text-ink transition-colors hover:border-verde-300 hover:bg-verde-50"
                >
                  {link.name}
                  <ArrowUpRight size={12} strokeWidth={2} aria-hidden />
                </Link>
              ))}
            </nav>
          )}

          {children}

          {places.length > 0 && (
            <>
          {/* Filtros y mapa: los filtros viven en el mapa, que ya los sabe
              aplicar desde la URL; aquí son enlaces que funcionan sin JS. */}
          <nav
            aria-label="Filtrar en el mapa"
            className="mt-gap-lg flex flex-wrap items-center gap-gap-xs"
          >
            {FILTROS_MAPA.map((filtro) => (
              <Link
                key={filtro.href}
                href={filtro.href}
                className="inline-flex min-h-11 items-center rounded-full border border-ink/10 bg-white px-4 font-lv-display text-small font-semibold text-ink transition-colors hover:border-verde-300 hover:bg-verde-50"
              >
                {filtro.label}
              </Link>
            ))}
          </nav>

          <PlaceLinkList places={enlaces} />
            </>
          )}

          <p className="mt-gap-xl text-small text-ink-soft/75">
            ¿Tienes un negocio en Cuba?{" "}
            <Link
              href="/register"
              className="font-semibold text-verde-700 underline-offset-4 hover:underline"
            >
              Publícalo en La Verde
            </Link>
            .
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}
