import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Quote } from "lucide-react";
import type { PruebaSocial as Datos } from "@/lib/landing-social";
import { Reveal } from "./reveal";

/**
 * «Ya están en La Verde»: nombres reales, una cita con permiso y cifras.
 *
 * Solo se pinta lo que existe. Si no hay ningún negocio con permiso registrado,
 * la sección no aparece —una fila de huecos o de negocios inventados es peor que
 * no tener prueba social—. Las cifras que no llegan al umbral tampoco se
 * enseñan: «12 negocios» suena a app vacía.
 *
 * Los logos caen a las iniciales sobre el color de marca del negocio, que es lo
 * que ya guarda su ficha; nunca se inventa un logo.
 */
function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte.charAt(0).toUpperCase())
    .join("");
}

function numero(valor: number): string {
  return valor.toLocaleString("es-CU");
}

export function PruebaSocial({ datos }: { datos: Datos }) {
  const { negocios, testimonio, cifras } = datos;
  if (negocios.length === 0 && !testimonio) return null;

  const cifrasVisibles = [
    cifras.negocios !== null
      ? { valor: cifras.negocios, etiqueta: "negocios en el mapa" }
      : null,
    cifras.visitasMes !== null
      ? { valor: cifras.visitasMes, etiqueta: "visitas a fichas este mes" }
      : null,
    cifras.pedidosMes !== null
      ? { valor: cifras.pedidosMes, etiqueta: "pedidos este mes" }
      : null,
  ].filter((c): c is { valor: number; etiqueta: string } => c !== null);

  return (
    <section id="ya-estan" className="scroll-mt-24 py-16 sm:py-24">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="max-w-2xl">
          <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
            Ya están en La Verde
          </p>
          <Reveal
            as="h2"
            text="Negocios de verdad, con su permiso."
            accent="su permiso"
            className="mt-3 font-lv-display text-[clamp(28px,4.5vw,48px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
          />
        </div>

        {negocios.length > 0 && (
          <ul className="mt-8 flex flex-wrap gap-3">
            {negocios.map((negocio) => (
              <li key={negocio.id}>
                <Link
                  href={`/m/${negocio.slug}`}
                  className="flex min-h-11 items-center gap-2.5 rounded-full border border-ink/10 bg-white px-3 py-2 shadow-lv-xs transition hover:border-ink/25"
                >
                  {negocio.logoUrl ? (
                    <Image
                      src={negocio.logoUrl}
                      alt={`Logo de ${negocio.name}`}
                      width={28}
                      height={28}
                      className="size-7 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white"
                      style={{ backgroundColor: negocio.colorMarca ?? "#0F7A41" }}
                    >
                      {iniciales(negocio.name)}
                    </span>
                  )}
                  <span className="text-sm font-medium text-ink">{negocio.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-10 grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:items-start lg:gap-10">
          {testimonio && (
            <figure className="rounded-3xl border border-ink/10 bg-white p-6 shadow-soft sm:p-8">
              <Quote size={22} className="text-verde-500" aria-hidden />
              <blockquote className="mt-4 font-lv-display text-lg leading-snug text-ink text-pretty sm:text-xl">
                «{testimonio.texto}»
              </blockquote>
              <figcaption className="mt-4 text-sm text-ink-soft/70">
                <span className="font-semibold text-ink">{testimonio.autor}</span>
                <br />
                {testimonio.negocioNombre} · {testimonio.ciudad}
                <br />
                <Link
                  href={`/m/${testimonio.negocioSlug}`}
                  className="mt-2 inline-flex min-h-11 items-center gap-1 font-medium text-verde-700 underline-offset-2 hover:underline"
                >
                  Ver su carta en La Verde
                  <ArrowRight size={12} aria-hidden />
                </Link>
              </figcaption>
            </figure>
          )}

          {cifrasVisibles.length > 0 && (
            <dl className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
              {cifrasVisibles.map((cifra) => (
                <div
                  key={cifra.etiqueta}
                  className="rounded-2xl border border-ink/10 bg-sand px-5 py-4"
                >
                  <dt className="text-xs font-medium uppercase tracking-[0.08em] text-ink-soft/75">
                    {cifra.etiqueta}
                  </dt>
                  <dd className="mt-1 font-lv-display text-2xl font-bold tabular-nums text-ink">
                    {numero(cifra.valor)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </section>
  );
}
