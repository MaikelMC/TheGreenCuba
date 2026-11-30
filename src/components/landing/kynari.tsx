import Image from "next/image";

import {
  ArrowUpRight,
  Facebook,
  Github,
  Instagram,
  Linkedin,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";

import { KYNARI } from "@/content/landing-negocios";
import { SUPPORT_EMAIL, SUPPORT_WHATSAPP } from "@/lib/legal";
import { whatsappHref } from "@/lib/contact-links";

/**
 * «Quién está detrás»: Kynari, en sus dos versiones.
 *
 * `usuarios` es la de la portada —qué es la empresa y qué construyó—;
 * `negocios` habla a un dueño que va a confiarle su carta y sus clientes. Los
 * datos viven en `src/content/landing-negocios.ts` para cambiarlos sin tocar
 * componentes.
 *
 * El dorado (#D4AF37) es el acento de Kynari y va solo en el antetítulo, los
 * bordes y las chapitas de productos. Sobre fondo claro se usa un tono más
 * oscuro para que el texto siga cumpliendo contraste.
 */
const DORADO_BORDE = "border-kynari-oro/50";

function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte.charAt(0).toUpperCase())
    .join("");
}

function BotonesKynari({ pagina }: { pagina: "portada" | "negocios" }) {
  const whatsapp = `${whatsappHref(SUPPORT_WHATSAPP)}?text=${encodeURIComponent(
    "Hola, quiero hablar con Kynari sobre un proyecto.",
  )}`;
  return (
    <div className="mt-6 flex flex-wrap gap-3">
      <a
        href={KYNARI.url} data-evento="kynari_click" data-meta-pagina={pagina}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-5 font-lv-display text-sm font-semibold text-white transition hover:bg-ink-soft"
      >
        kynari.dev
        <ArrowUpRight size={15} aria-hidden />
      </a>
      <a
        href={whatsapp} data-evento="negocios_whatsapp_click" data-meta-seccion={`kynari_${pagina}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/15 bg-white px-5 font-lv-display text-sm font-semibold text-ink transition hover:border-ink/30"
      >
        <MessageCircle size={15} aria-hidden />
        WhatsApp
      </a>
      <a
        href={`mailto:${SUPPORT_EMAIL}`}
        className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-verde-700 underline-offset-2 hover:underline"
      >
        {SUPPORT_EMAIL}
      </a>
    </div>
  );
}

/* El orden en que se pintan las redes de cada fundador. Solo salen las que
   tienen URL en `KYNARI.fundadores[].redes`. */
const REDES = [
  { clave: "instagram", etiqueta: "Instagram", Icono: Instagram },
  { clave: "facebook", etiqueta: "Facebook", Icono: Facebook },
  { clave: "linkedin", etiqueta: "LinkedIn", Icono: Linkedin },
  { clave: "github", etiqueta: "GitHub", Icono: Github },
] as const;

function Fundadores() {
  return (
    /* Una fila por persona: la foto a la izquierda y, a su derecha, nombre,
       cargo y debajo sus redes. Una sola columna también en escritorio: con
       dos, las cuatro redes no cabían junto a la foto. */
    <ul className="grid gap-4">
      {KYNARI.fundadores.map((persona) => {
        const redes = REDES.filter((red) => persona.redes[red.clave]);
        return (
          <li
            key={persona.nombre}
            className="flex items-center gap-4 rounded-2xl border border-ink/10 bg-white p-4 sm:gap-5 sm:p-5"
          >
            {persona.foto ? (
              <Image
                src={persona.foto}
                alt={`Foto de ${persona.nombre}`}
                width={112}
                height={112}
                sizes="(min-width: 640px) 112px, 96px"
                className="size-24 shrink-0 rounded-full object-cover ring-4 ring-white/70 shadow-card sm:size-28"
              />
            ) : (
              <span
                aria-hidden
                className="grid size-24 shrink-0 place-items-center rounded-full bg-verde-600 font-lv-display text-2xl font-bold text-white ring-4 ring-white/70 shadow-card sm:size-28 sm:text-3xl"
              >
                {iniciales(persona.nombre)}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="font-lv-display text-base font-semibold text-ink">
                {persona.nombre}
              </p>
              <p className="mt-1 text-sm leading-snug text-ink-soft/75">
                {persona.rol}
              </p>
              {redes.length > 0 && (
                <ul className="-ml-2.5 mt-1 flex flex-wrap" aria-label={`Redes de ${persona.nombre}`}>
                  {redes.map(({ clave, etiqueta, Icono }) => (
                    <li key={clave}>
                      <a
                        href={persona.redes[clave]}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${etiqueta} de ${persona.nombre}`}
                        className="grid size-11 place-items-center rounded-full text-ink-soft/75 transition-colors hover:bg-verde-50 hover:text-verde-700"
                      >
                        <Icono size={18} strokeWidth={1.8} aria-hidden />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Productos() {
  return (
    <div className="flex flex-wrap gap-2">
      {KYNARI.productos.map((producto) =>
        producto.url ? (
          <a
            key={producto.nombre}
            href={producto.url}
            target="_blank"
            rel="noopener noreferrer"
            data-evento="kynari_click"
            data-meta-producto={producto.nombre}
            className={`inline-flex min-h-11 items-center gap-1 rounded-full border ${DORADO_BORDE} bg-white px-4 text-xs font-semibold text-ink-soft/80 transition-colors hover:text-verde-700`}
          >
            {producto.nombre}
            <ArrowUpRight size={12} aria-hidden />
          </a>
        ) : (
          <span
            key={producto.nombre}
            className={`inline-flex min-h-11 items-center rounded-full border ${DORADO_BORDE} bg-white px-4 text-xs font-semibold text-ink-soft/80`}
          >
            {producto.nombre}
          </span>
        ),
      )}
    </div>
  );
}

export function Kynari({
  variante = "usuarios",
}: {
  variante?: "usuarios" | "negocios";
}) {
  const negocios = variante === "negocios";

  return (
    <section id="kynari" className="scroll-mt-24 py-16 sm:py-24">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="grid gap-8 lg:grid-cols-[1fr_1fr] lg:items-start lg:gap-12">
          <div>
            {/* El logo es dorado sobre fondo transparente: en un círculo de
                tinta casi negra (`bg-ink`) resalta en los dos temas. En oscuro
                el mismo token sube un escalón (`globals.css`) para no fundirse
                con la página. */}
            <div className="flex items-center gap-3">
              <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-ink p-2">
                <Image
                  src="/kynari-logo.png"
                  alt="Kynari"
                  width={64}
                  height={64}
                  className="size-full object-contain"
                />
              </span>
              {/* El dorado cambia de tono con el tema: `#7A5F14` sobre claro y
                  `#D4AF37` sobre oscuro, que es la regla del antetítulo. Va en
                  CSS y no en `dark:` porque el tema del proyecto se activa con
                  `data-theme`, no con la clase `.dark`. */}
              <p className="kynari-eyebrow lv-mono text-xs uppercase tracking-[0.2em]">
                Quién está detrás
              </p>
            </div>
            <h2 className="mt-3 font-lv-display text-[clamp(28px,4.5vw,48px)] font-bold leading-[1.05] tracking-[-0.03em] text-ink text-balance">
              {negocios ? "Ingenieros de software, no una agencia." : "Hecho por Kynari."}
            </h2>
            <p className="mt-4 max-w-[56ch] text-base leading-relaxed text-ink-soft/75 text-pretty">
              {negocios ? (
                <>
                  La Verde es un producto de Kynari, una empresa internacional de
                  ciberseguridad y desarrollo de software que trabaja con clientes
                  de todo el mundo. Tus datos y los de tus clientes los cuida un
                  equipo que se dedica a la seguridad.
                </>
              ) : (
                <>
                  {KYNARI.descripcion} Construimos La Verde para que encontrar un
                  sitio en Cuba sea tan fácil como preguntarle a un vecino, y para
                  que los negocios de aquí tengan herramientas a su medida.
                </>
              )}
            </p>

            {negocios && (
              <ul className="mt-6 flex flex-col gap-2.5">
                {KYNARI.garantias.map((garantia) => (
                  <li key={garantia} className="flex items-start gap-2 text-sm text-ink-soft/80">
                    <ShieldCheck
                      size={16}
                      strokeWidth={1.9}
                      className="mt-0.5 shrink-0 text-verde-600"
                      aria-hidden
                    />
                    {garantia}
                  </li>
                ))}
              </ul>
            )}

            <BotonesKynari pagina={negocios ? "negocios" : "portada"} />
            <p className="mt-4 text-xs leading-relaxed text-ink-soft/75">
              {KYNARI.ubicacion} · {KYNARI.respuesta} · {KYNARI.datos}
            </p>
          </div>

          <div className={`rounded-2xl border ${DORADO_BORDE} bg-sand p-5 sm:p-6`}>
            <Fundadores />
            <p className="mt-5 text-xs font-semibold uppercase tracking-[0.12em] text-ink-soft/75">
              También hacemos
            </p>
            <div className="mt-2">
              <Productos />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
