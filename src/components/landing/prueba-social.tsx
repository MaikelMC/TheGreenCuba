import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Quote } from "lucide-react";
import type { PruebaSocial as Datos } from "@/lib/landing-social";
import { Titulo } from "./titulo";

/**
 * «Negocios verificados»: todos los negocios con permiso registrado, en un
 * carrusel de tres filas, una cita con permiso y cifras.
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

/* Segundos que tarda cada fila en dar la vuelta: distintos para que las tres
   no se muevan en bloque. */
const DURACIONES = [70, 85, 78];

/** Con menos negocios que esto, la fila se repite hasta llenar la pantalla. */
const MIN_POR_FILA = 6;

/**
 * Reparte los negocios en tres filas (o menos, si hay pocos) y repite cada
 * fila hasta que tenga al menos `MIN_POR_FILA`: una pista más corta que la
 * pantalla dejaría un hueco al dar la vuelta.
 */
function filasDelCarrusel(
  negocios: Datos["negocios"],
): Datos["negocios"][] {
  const total = Math.min(3, negocios.length);
  const filas = Array.from({ length: total }, (_, n) =>
    negocios.filter((_, i) => i % total === n),
  );
  return filas.map((fila) => {
    const llena = [...fila];
    while (llena.length < MIN_POR_FILA) llena.push(...fila);
    return llena;
  });
}

function TarjetaNegocio({
  negocio,
  copia,
}: {
  negocio: Datos["negocios"][number];
  copia: boolean;
}) {
  return (
    <Link
      href={`/m/${negocio.slug}`}
      tabIndex={copia ? -1 : undefined}
      className="flex min-h-16 w-[260px] items-center gap-3.5 rounded-2xl border border-ink/10 bg-white px-4 py-3 transition-colors hover:border-verde-300 sm:w-[300px]"
    >
      {negocio.logoUrl ? (
        <Image
          src={negocio.logoUrl}
          alt={copia ? "" : `Logo de ${negocio.name}`}
          width={48}
          height={48}
          sizes="48px"
          className="size-12 shrink-0 rounded-xl object-cover"
        />
      ) : (
        <span
          aria-hidden
          className="grid size-12 shrink-0 place-items-center rounded-xl text-sm font-bold text-white"
          style={{ backgroundColor: negocio.colorMarca ?? "#0F7A41" }}
        >
          {iniciales(negocio.name)}
        </span>
      )}
      <span className="min-w-0">
        <span className="block truncate font-lv-display text-base font-semibold text-ink">
          {negocio.name}
        </span>
        <span className="mt-0.5 block truncate text-sm text-ink-soft/75">
          {[negocio.category, negocio.city || negocio.province]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
    </Link>
  );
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
          <Titulo
            as="h2"
            text="Negocios verificados."
            accent="verificados"
            className="font-lv-display text-[clamp(28px,4.5vw,48px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance"
          />
        </div>
      </div>

      {/* Todos los negocios con permiso, repartidos en tres filas que corren
          a la izquierda (CSS en `globals.css`, `.lv-carrusel`). Cada fila
          lleva su lista dos veces para que el bucle no se note; la copia no
          la anuncia el lector de pantalla ni entra en el tabulador. Va a todo
          el ancho de la página para que el movimiento tenga recorrido. */}
      {negocios.length > 0 && (
        <div className="mt-8 flex flex-col gap-3" aria-label="Negocios que ya están en La Verde">
          {filasDelCarrusel(negocios).map((fila, n) => (
            <div
              key={n}
              className="lv-carrusel"
              style={
                {
                  "--lv-carrusel-duracion": `${DURACIONES[n] ?? 60}s`,
                  "--lv-carrusel-retraso": `-${n * 7}s`,
                } as CSSProperties
              }
            >
              <ul className="lv-carrusel-pista">
                {[...fila, ...fila].map((negocio, i) => {
                  const copia = i >= fila.length;
                  return (
                    <li
                      key={`${negocio.id}-${i}`}
                      className="pr-3"
                      {...(copia ? { "data-copia": "", "aria-hidden": true } : {})}
                    >
                      <TarjetaNegocio negocio={negocio} copia={copia} />
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}

      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">

        <div className="mt-10 grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:items-start lg:gap-10">
          {testimonio && (
            <figure className="rounded-2xl border border-ink/10 bg-white p-6 sm:p-8">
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
