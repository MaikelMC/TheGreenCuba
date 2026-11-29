import Link from "next/link";
import { Check, Gift } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  PACKS_ORDER,
  textoCup,
  type Catalogo,
  type Pack,
} from "@/lib/plans";
import { TasaCambioNota } from "@/components/pricing/tasa-cambio-nota";
import { Reveal } from "./reveal";
import { ServicesPicker } from "./services-picker";

interface Plan {
  key: "gratis" | Pack;
  nombre: string;
  lema: string;
  usd: number;
  items: readonly string[];
  destacado: boolean;
}

/** «3,5» en vez de «3.5»: el catálogo manda precios en dólares con coma. */
function precio(usd: number) {
  return usd % 1 === 0 ? String(usd) : usd.toFixed(1).replace(".", ",");
}

export function Pricing({
  catalogo,
  mostrarPromo = true,
  id = "planes",
}: {
  catalogo: Catalogo;
  /** En `/negocios` el 2×1 ya lo anuncia la tarjeta del pack a medida. */
  mostrarPromo?: boolean;
  id?: string;
}) {
  const planes: Plan[] = [
    {
      key: "gratis",
      nombre: catalogo.gratisNombre,
      lema: catalogo.gratisLema,
      usd: 0,
      items: catalogo.gratis.map((funcion) => catalogo.funciones[funcion].texto),
      destacado: false,
    },
    ...PACKS_ORDER.map((key) => ({
      key,
      nombre: catalogo.packs[key].nombre,
      lema: catalogo.packs[key].lema,
      usd: catalogo.packs[key].usd,
      items: catalogo.packs[key].texto.split("\n"),
      destacado: key === "esencial",
    })),
  ];

  return (
    <section id={id} className="scroll-mt-24 py-20 sm:py-28">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="mx-auto max-w-2xl text-center">
          <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
            {mostrarPromo ? "Planes" : "O elige un plan"}
          </p>
          <Reveal
            as="h2"
            text="Precios claros, sin sorpresas."
            accent="sorpresas"
            className="mt-4 font-lv-display text-[clamp(32px,5vw,52px)] font-bold leading-[1.02] tracking-[-0.04em] text-ink text-balance"
          />

          {/* El 2×1 es la promoción vigente: el primer pago de un pack o de un
              módulo cubre dos meses. Va aquí, antes de las tarjetas, porque es
              lo que decide la compra; escondido en una nota al pie no lo lee
              nadie. */}
          <div className={cn("mt-6 flex justify-center", !mostrarPromo && "hidden")}>
            <div className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-orange-200/80 bg-gradient-to-br from-orange-50 via-amber-50 to-rose-50 px-5 py-4 text-center shadow-soft ring-1 ring-inset ring-white/60 sm:w-auto sm:max-w-none sm:py-3 sm:text-left">
              {/* Los brillos van dentro de su propia capa recortada: un `blur` sobre
                  un hijo de un contenedor con `overflow-hidden` y esquinas redondas
                  se escapa del recorte en Chrome y Safari, y asomaban las puntas del
                  naranja en dos esquinas. Con `isolate` y `transform-gpu` el recorte
                  respeta el radio. */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 isolate transform-gpu overflow-hidden rounded-[inherit]"
              >
                {/* Dos brillos cálidos, muy difuminados, dan la sensación de caja
                    de regalo sin convertir la tarjeta en un anuncio de feria. */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute -right-10 -top-12 size-32 rounded-full bg-orange-300/35 blur-2xl"
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute -bottom-14 -left-10 size-32 rounded-full bg-red-400/20 blur-2xl"
                />
                {/* El filete superior imita el lazo de la caja. */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-orange-400/60 to-transparent"
                />
              </div>

              <div className="relative flex flex-col items-center gap-2.5 sm:flex-row sm:items-center sm:gap-3.5">
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-orange-700 to-red-600 px-2.5 py-1 font-lv-display text-[11px] font-bold uppercase tracking-[0.12em] text-white shadow-sm">
                  <Gift size={12} strokeWidth={2.4} aria-hidden />
                  2×1
                </span>
                <div className="min-w-0">
                  <p className="font-lv-display text-base leading-snug font-semibold text-orange-950 sm:text-sm">
                    Paga un mes y llévate otro gratis
                  </p>
                  <p className="mt-1 text-small leading-snug text-balance text-orange-900/75 sm:mt-0.5 sm:text-meta">
                    El primer pago de un pack o módulo cubre 60 días.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-center">
          <TasaCambioNota catalogo={catalogo} variante="destacada" />
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {planes.map((plan) => (
            <article
              key={plan.key}
              className={cn(
                "relative flex flex-col rounded-3xl border p-6 shadow-soft sm:p-7",
                plan.destacado
                  ? "border-ink bg-ink text-white shadow-card"
                  : "border-ink/10 bg-white",
              )}
            >
              {plan.destacado ? (
                <span className="absolute right-5 top-5 rounded-full bg-verde-400 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-verde-950">
                  Más popular
                </span>
              ) : null}

              <h3
                className={cn(
                  "font-lv-display text-lg font-bold tracking-[-0.02em]",
                  plan.destacado ? "text-white" : "text-ink",
                )}
              >
                {plan.nombre}
              </h3>
              <p
                className={cn(
                  "mt-1 text-sm",
                  plan.destacado ? "text-white/65" : "text-ink-soft/70",
                )}
              >
                {plan.lema}
              </p>

              <div className="mt-6 flex items-baseline gap-1.5">
                <span
                  className={cn(
                    "font-lv-display text-4xl font-bold tracking-[-0.04em]",
                    plan.destacado ? "text-white" : "text-ink",
                  )}
                >
                  {precio(plan.usd)}
                </span>
                <span
                  className={cn(
                    "text-xs font-medium",
                    plan.destacado ? "text-white/60" : "text-ink-soft/75",
                  )}
                >
                  USD / mes
                </span>
              </div>
              {plan.usd > 0 && (
                <p
                  className={cn(
                    "mt-1 text-[11px] leading-snug",
                    plan.destacado ? "text-white/55" : "text-ink-soft/75",
                  )}
                >
                  {textoCup(plan.usd, catalogo)} / mes al cambio de hoy
                </p>
              )}

              <ul className="mt-6 flex-1 space-y-2.5">
                {plan.items.map((item) => (
                  <li
                    key={item}
                    className={cn(
                      "flex gap-2 text-[13px] leading-snug",
                      plan.destacado ? "text-white/75" : "text-ink-soft/75",
                    )}
                  >
                    <Check
                      size={14}
                      strokeWidth={2.4}
                      className={cn(
                        "mt-0.5 shrink-0",
                        plan.destacado ? "text-verde-300" : "text-verde-600",
                      )}
                      aria-hidden
                    />
                    {item}
                  </li>
                ))}
              </ul>

              <Link
                href={`/register?next=${encodeURIComponent(`/onboarding?plan=${plan.key}`)}`} data-evento="negocios_plan_click" data-meta-plan={plan.key}
                className={cn(
                  "mt-7 inline-flex min-h-11 items-center justify-center rounded-full px-5 py-3 text-sm font-semibold transition duration-300 ease-outquint active:scale-[0.98]",
                  plan.destacado
                    ? "bg-verde-400 text-verde-950 hover:bg-verde-300"
                    : "border border-ink/15 text-ink hover:border-ink/30 hover:bg-sand",
                )}
              >
                {plan.key === "gratis" ? "Empezar gratis" : `Elegir ${plan.nombre}`}
              </Link>
            </article>
          ))}
        </div>

        <ServicesPicker catalogo={catalogo} />
      </div>
    </section>
  );
}
