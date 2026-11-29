"use client";

import { useRef, useState } from "react";
import { trackClientEvent } from "@/lib/analytics/client";
import Link from "next/link";
import { ArrowRight, Sparkles, Loader2, AlertCircle, Check, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { SUPPORT_WHATSAPP } from "@/lib/legal";
import { whatsappHref } from "@/lib/contact-links";
import {
  CATEGORIAS_DIAGNOSTICO,
  MOTIVOS,
  type CategoriaDiagnostico,
  type ClaveMotivo,
} from "@/content/diagnostico-landing";
import type {
  RespuestaRecomendacion,
  ServicioRecomendadoYa,
  ServicioRecomendadoProximo,
} from "@/app/api/recomendar-servicios/route";

type Estado = "idle" | "cargando" | "resultado" | "error";

/** «3,5» con coma, como el resto del sitio. */
function precioStr(usd: number) {
  return usd % 1 === 0 ? String(usd) : usd.toFixed(1).replace(".", ",");
}

/**
 * El diagnóstico gratis: tres respuestas y el pack recomendado por WhatsApp.
 *
 * Lo que se pide es lo que de verdad necesita la recomendación —tipo de
 * negocio, qué quiere resolver y un móvil cubano— y nada más. El negocio y el
 * detalle son opcionales: hay dueños que prefieren contar poco y está bien.
 *
 * El campo trampa (`trampa`) va oculto para las personas y lo rellenan los bots.
 * La ruta lo ignora sin guardar nada. El consentimiento es explícito y sin él no
 * se guarda la solicitud.
 */
export function Recomendador({ id = "diagnostico" }: { id?: string }) {
  const [estado, setEstado] = useState<Estado>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [resultado, setResultado] = useState<RespuestaRecomendacion | null>(null);

  const [categoriaSlug, setCategoriaSlug] = useState<CategoriaDiagnostico | "">("");
  const [motivos, setMotivos] = useState<ClaveMotivo[]>([]);
  const [negocio, setNegocio] = useState("");
  const [detalle, setDetalle] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [consentimiento, setConsentimiento] = useState(false);
  const [trampa, setTrampa] = useState("");
  /* «Diagnóstico empezado» una sola vez por visita: al primer foco en el
     formulario, que es cuando alguien de verdad empieza a contestarlo. */
  const empezado = useRef(false);
  function marcarEmpezado() {
    if (empezado.current) return;
    empezado.current = true;
    trackClientEvent("diagnostico_started");
  }

  function alternarMotivo(clave: ClaveMotivo) {
    setMotivos((prev) =>
      prev.includes(clave) ? prev.filter((m) => m !== clave) : [...prev, clave],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (motivos.length === 0) {
      setErrorMsg("Marca al menos una cosa que quieras resolver.");
      setEstado("error");
      return;
    }
    setEstado("cargando");
    setErrorMsg("");

    try {
      const res = await fetch("/api/recomendar-servicios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoriaSlug,
          motivos,
          negocio,
          detalle,
          whatsapp,
          consentimiento,
          trampa,
        }),
      });
      const data = (await res.json()) as RespuestaRecomendacion & { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? `Error ${res.status}`);
      }
      setResultado(data);
      setEstado("resultado");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Error inesperado. Inténtalo de nuevo.",
      );
      setEstado("error");
    }
  }

  function resetear() {
    setEstado("idle");
    setResultado(null);
  }

  return (
    <section id={id} className="scroll-mt-24 py-20 sm:py-28">
      <div className="mx-auto w-full max-w-container px-gutter md:px-gutter-lg">
        <div className="mb-10 max-w-2xl">
          <p className="lv-mono text-[11px] uppercase tracking-[0.2em] text-verde-700">
            Diagnóstico gratuito
          </p>
          <h2 className="mt-3 font-lv-display text-[clamp(28px,4.5vw,48px)] font-bold leading-[1.08] tracking-[-0.03em] text-ink text-balance">
            ¿Qué necesita exactamente tu negocio?
          </h2>
          <p className="mt-4 text-base leading-relaxed text-ink-soft/75 text-pretty">
            Tres respuestas y te mandamos por WhatsApp el pack recomendado, con
            su precio.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_1fr] lg:gap-12">
          {/* Formulario */}
          <div
            className={cn(
              "rounded-3xl border border-ink/10 bg-white p-6 shadow-soft sm:p-8",
              estado === "resultado" && "lg:self-start",
            )}
          >
            {estado !== "resultado" ? (
              <form
                onSubmit={handleSubmit}
                onFocusCapture={marcarEmpezado}
                className="flex flex-col gap-5"
                noValidate
              >
                {/* Tipo de negocio */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="recom-categoria" className="text-sm font-medium text-ink">
                    Tu tipo de negocio
                  </label>
                  <select
                    id="recom-categoria"
                    required
                    value={categoriaSlug}
                    onChange={(e) => setCategoriaSlug(e.target.value as CategoriaDiagnostico)}
                    className="min-h-11 rounded-xl border border-ink/10 bg-white px-4 py-2.5 text-sm text-ink transition focus:border-verde-400 focus:outline-none focus:ring-2 focus:ring-verde-400/20 dark:border-white/10"
                  >
                    <option value="" disabled>
                      Elige una opción…
                    </option>
                    {CATEGORIAS_DIAGNOSTICO.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Motivos */}
                <fieldset className="flex flex-col gap-2">
                  <legend className="text-sm font-medium text-ink">
                    ¿Qué quieres resolver?
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {MOTIVOS.map((motivo) => {
                      const activo = motivos.includes(motivo.clave);
                      return (
                        <button
                          key={motivo.clave}
                          type="button"
                          aria-pressed={activo}
                          onClick={() => alternarMotivo(motivo.clave)}
                          className={cn(
                            "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition",
                            activo
                              ? "border-verde-400 bg-verde-50 text-verde-800"
                              : "border-ink/15 bg-white text-ink-soft/80 hover:border-ink/30",
                          )}
                        >
                          {activo && <Check size={14} aria-hidden />}
                          {motivo.label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {/* Negocio (opcional) */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="recom-negocio" className="text-sm font-medium text-ink">
                    Nombre de tu negocio{" "}
                    <span className="font-normal text-ink-soft/75">(opcional)</span>
                  </label>
                  <input
                    id="recom-negocio"
                    type="text"
                    maxLength={120}
                    autoComplete="organization"
                    value={negocio}
                    onChange={(e) => setNegocio(e.target.value)}
                    placeholder="Cómo se llama tu negocio"
                    className="min-h-11 rounded-xl border border-ink/10 bg-white px-4 py-2.5 text-sm text-ink placeholder:text-ink-soft/75 transition focus:border-verde-400 focus:outline-none focus:ring-2 focus:ring-verde-400/20 dark:border-white/10 dark:placeholder:text-white/60"
                  />
                </div>

                {/* Detalle (opcional) */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="recom-detalle" className="text-sm font-medium text-ink">
                    ¿Algo más que debamos saber?{" "}
                    <span className="font-normal text-ink-soft/75">(opcional)</span>
                  </label>
                  <textarea
                    id="recom-detalle"
                    rows={2}
                    maxLength={500}
                    value={detalle}
                    onChange={(e) => setDetalle(e.target.value)}
                    placeholder="Ej: Atendemos a domicilio y en el local…"
                    className="resize-none rounded-xl border border-ink/10 bg-white px-4 py-2.5 text-sm text-ink placeholder:text-ink-soft/75 transition focus:border-verde-400 focus:outline-none focus:ring-2 focus:ring-verde-400/20 dark:border-white/10 dark:placeholder:text-white/60"
                  />
                </div>

                {/* WhatsApp */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="recom-whatsapp" className="text-sm font-medium text-ink">
                    Tu WhatsApp
                  </label>
                  <input
                    id="recom-whatsapp"
                    type="tel"
                    required
                    inputMode="tel"
                    autoComplete="tel-national"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="5 123 4567"
                    aria-describedby="recom-whatsapp-ayuda"
                    className="min-h-11 rounded-xl border border-ink/10 bg-white px-4 py-2.5 text-sm text-ink placeholder:text-ink-soft/75 transition focus:border-verde-400 focus:outline-none focus:ring-2 focus:ring-verde-400/20 dark:border-white/10 dark:placeholder:text-white/60"
                  />
                  <p id="recom-whatsapp-ayuda" className="text-xs text-ink-soft/75">
                    Un móvil cubano. Solo lo usamos para mandarte la propuesta.
                  </p>
                </div>

                {/* Consentimiento */}
                <label className="flex items-start gap-2.5 text-sm text-ink-soft/80">
                  <input
                    type="checkbox"
                    required
                    checked={consentimiento}
                    onChange={(e) => setConsentimiento(e.target.checked)}
                    className="mt-0.5 size-4 shrink-0 rounded border-ink/25 text-verde-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400"
                  />
                  Acepto que me escriban por WhatsApp con la propuesta.
                </label>

                {/* Trampa para bots: oculta para las personas. */}
                <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
                  <label htmlFor="recom-web">No rellenes este campo</label>
                  <input
                    id="recom-web"
                    name="web"
                    tabIndex={-1}
                    autoComplete="off"
                    value={trampa}
                    onChange={(e) => setTrampa(e.target.value)}
                  />
                </div>

                {estado === "error" && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400"
                  >
                    <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden />
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={estado === "cargando"}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-6 py-3 text-sm font-semibold text-white transition duration-300 ease-outquint hover:bg-ink-soft active:scale-[0.98] disabled:opacity-50"
                >
                  {estado === "cargando" ? (
                    <>
                      <Loader2 size={15} className="animate-spin" aria-hidden />
                      Armando tu pack…
                    </>
                  ) : (
                    <>
                      <Sparkles size={15} aria-hidden />
                      Recibir mi pack recomendado
                    </>
                  )}
                </button>
                <p className="text-xs text-ink-soft/75">
                  Sin compromiso. Te escribimos por WhatsApp y decides después.
                </p>
              </form>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-verde-100 text-verde-700">
                    <Check size={16} aria-hidden />
                  </span>
                  <div>
                    <p className="font-lv-display text-base font-semibold text-ink">
                      Listo. Te escribimos por WhatsApp en breve con tu pack.
                    </p>
                    <p className="mt-1 text-sm text-ink-soft/75">
                      Nos quedamos con tu número para mandarte la propuesta. Nada
                      más.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetear}
                  className="inline-flex min-h-11 items-center self-start text-left text-xs font-medium text-verde-700 underline-offset-2 hover:underline"
                >
                  Enviar otro diagnóstico
                </button>
              </div>
            )}
          </div>

          {/* Resultados */}
          <div>
            {estado === "idle" && (
              <div className="flex h-full items-center justify-center rounded-3xl border border-dashed border-ink/15 p-10">
                <p className="max-w-[36ch] text-center text-sm text-ink-soft/75">
                  Con lo que nos cuentes, la IA arma el pack que te sirve y te
                  decimos cuánto cuesta.
                </p>
              </div>
            )}

            {estado === "cargando" && (
              <div className="flex h-full items-center justify-center rounded-3xl border border-dashed border-ink/15 p-10">
                <div className="flex flex-col items-center gap-3">
                  <Loader2 size={24} className="animate-spin text-verde-600" aria-hidden />
                  <p className="text-sm text-ink-soft/70">Analizando tu negocio…</p>
                </div>
              </div>
            )}

            {estado === "error" && (
              <div className="flex h-full items-center justify-center rounded-3xl border border-dashed border-red-200 p-10 dark:border-red-900/50">
                <p className="text-center text-sm text-ink-soft/70">
                  No se pudo enviar. Revisa los datos e inténtalo otra vez.
                </p>
              </div>
            )}

            {estado === "resultado" && resultado && (
              <ResultadoRecomendacion resultado={resultado} />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function ResultadoRecomendacion({ resultado }: { resultado: RespuestaRecomendacion }) {
  if (resultado.servicios.length === 0) {
    return (
      <div className="rounded-3xl border border-ink/10 bg-sand/40 p-6 sm:p-8">
        <p className="font-lv-display text-base font-semibold text-ink">
          Recibimos tu solicitud.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft/75">
          El pack lo termina de armar una persona del equipo para no recomendarte
          cosas que no uses. Te llega por WhatsApp con su precio.
        </p>
        <a
          href={`${whatsappHref(SUPPORT_WHATSAPP)}?text=${encodeURIComponent(
            "Hola, acabo de enviar el diagnóstico en la web y quiero hablar del pack.",
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/15 px-5 text-sm font-semibold text-ink transition hover:border-ink/30 hover:bg-white"
        >
          <MessageCircle size={15} aria-hidden />
          Hablar por WhatsApp ahora
        </a>
      </div>
    );
  }

  const hayProximos = resultado.servicios.some((s) => s.esProximo);
  const serviciosYa = resultado.servicios.filter(
    (s): s is ServicioRecomendadoYa => !s.esProximo,
  );

  /* Los módulos del pack recomendado viajan a onboarding en la URL, igual que
     el selector de servicios y las tarjetas de plan. Sin esto, el diagnóstico
     se perdía al registrarse y el usuario llegaba a onboarding en blanco. */
  const modulos = [...new Set(serviciosYa.map((s) => s.claveModulo))];
  const registerHref =
    modulos.length > 0
      ? `/register?next=${encodeURIComponent(`/onboarding?modulos=${modulos.join(",")}`)}`
      : "/register";

  return (
    <div className="flex flex-col gap-4">
      {resultado.servicios.map((s, i) =>
        s.esProximo ? (
          <TarjetaProximo key={i} servicio={s} />
        ) : (
          <TarjetaYa key={s.slug} servicio={s} />
        ),
      )}

      <div className="mt-2 rounded-2xl border border-verde-200 bg-verde-50 px-6 py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-verde-700">
              Pack recomendado
            </p>
            {serviciosYa.length > 0 ? (
              <>
                <p className="mt-1 font-lv-display text-2xl font-bold text-ink">
                  ${precioStr(resultado.totalUsd)}
                  <span className="ml-1 text-sm font-normal text-ink-soft/75">/ mes</span>
                </p>
                <p className="mt-0.5 text-xs text-ink-soft/75">
                  {serviciosYa.length} servicio{serviciosYa.length !== 1 ? "s" : ""} activos
                  {hayProximos && " · más al hablar con el equipo"}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-ink-soft/75">
                Lo que te sirve lo terminamos de armar contigo.
              </p>
            )}
          </div>
          <Link
            href={registerHref}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-verde-400 px-6 py-3 text-sm font-semibold text-verde-950 transition duration-300 ease-outquint hover:bg-verde-300 active:scale-[0.98]"
          >
            Empezar ahora
            <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border border-ink/10 bg-sand/40 px-5 py-4">
        <p className="text-sm text-ink-soft/75">
          <span className="font-medium text-ink">Plan gratis incluido:</span> pin en
          el mapa, ficha completa, búsqueda con IA y catálogo hasta 15 productos.
        </p>
      </div>
    </div>
  );
}

function TarjetaYa({ servicio }: { servicio: ServicioRecomendadoYa }) {
  return (
    <div className="rounded-2xl border border-ink/10 bg-white p-5 shadow-soft">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-lv-display text-sm font-semibold text-ink">
          {servicio.nombre}
        </span>
        {servicio.esIncluido ? (
          <span className="rounded-full bg-sand-deep px-2 py-0.5 text-[11px] font-medium text-ink-soft/70">
            Incluido en {servicio.nombreModulo}
          </span>
        ) : (
          <span className="rounded-full bg-verde-100 px-2 py-0.5 text-[11px] font-medium text-verde-700">
            ${precioStr(servicio.precioUsd)}/mes
          </span>
        )}
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-soft/75">
        {servicio.explicacion}
      </p>
      {servicio.ficha && (
        <Link
          href={`/servicios/${servicio.ficha}`}
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-verde-700 underline-offset-2 hover:underline"
        >
          Ver cómo funciona
          <ArrowRight size={11} aria-hidden />
        </Link>
      )}
    </div>
  );
}

function TarjetaProximo({ servicio }: { servicio: ServicioRecomendadoProximo }) {
  const texto = `Hola, me interesa implementar "${servicio.nombre}" en mi negocio a través de La Verde. ¿Podemos hablar?`;
  const whatsappUrl = `${whatsappHref(SUPPORT_WHATSAPP)}?text=${encodeURIComponent(texto)}`;

  return (
    <div className="rounded-2xl border border-dashed border-ink/15 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <span className="font-lv-display text-sm font-semibold text-ink">
            {servicio.nombre}
          </span>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft/75">
            {servicio.explicacion}
          </p>
        </div>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-ink/10 px-3 py-1.5 text-[11px] font-semibold text-verde-700 transition hover:bg-verde-50"
        >
          <MessageCircle size={12} aria-hidden />
          Contactar al equipo
        </a>
      </div>
    </div>
  );
}
