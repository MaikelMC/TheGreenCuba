"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock3,
  Home,
  MessageCircle,
  type LucideIcon,
} from "lucide-react";
import { whatsappHref } from "@/lib/contact-links";
import { SUPPORT_WHATSAPP } from "@/lib/legal";

type Paso = 0 | 1 | 2;

const PASOS: readonly Paso[] = [0, 1, 2];

/** Cada cuánto pasa solo al siguiente aviso. */
const CADA_MS = 6500;

interface FichaEnCaminoProps {
  /** Nombre del negocio de la factura, si la ficha ya existe en la base. */
  nombre: string | null;
}

interface Aviso {
  icono: LucideIcon;
  titulo: string;
  texto: string;
}

/**
 * Lo que ve quien acaba de pagar y todavía no puede abrir su panel.
 *
 * Pasa casi siempre en el mismo momento: el pago aparece confirmado en la
 * factura, la persona entra o crea su cuenta y la ficha del negocio aún no está
 * publicada ni vinculada a esa cuenta. Antes esto caía en el alta de negocio o
 * en el perfil, sin explicar nada; ahora avisa de que su ficha se está creando.
 *
 * Es un carrusel que avanza solo y también se puede recorrer con los puntos.
 * Se detiene al pasar el ratón o al enfocar un punto, para que quien está
 * leyendo no pierda el texto a mitad de frase.
 */
export function FichaEnCamino({ nombre }: FichaEnCaminoProps) {
  const [paso, setPaso] = useState<Paso>(0);
  const [pausado, setPausado] = useState(false);

  useEffect(() => {
    if (pausado) return;
    const id = window.setInterval(() => {
      setPaso((actual) => (actual === 2 ? 0 : ((actual + 1) as Paso)));
    }, CADA_MS);
    return () => window.clearInterval(id);
  }, [pausado]);

  const avisos: Record<Paso, Aviso> = {
    0: {
      icono: CheckCircle2,
      titulo: "Pago recibido",
      texto:
        "Registramos el pago de tu factura. Gracias por confiar en La Verde.",
    },
    1: {
      icono: Clock3,
      titulo: "Estamos preparando tu ficha",
      texto: nombre
        ? `La ficha de «${nombre}» se está creando. Un administrador la revisa y la publica.`
        : "La ficha de tu negocio se está creando. Un administrador la revisa y la publica.",
    },
    2: {
      icono: MessageCircle,
      titulo: "Mientras esperas",
      texto:
        "Cuando esté lista, vuelve a abrir este enlace y entrarás directo a tu panel. Si necesitas algo antes, escríbenos.",
    },
  };

  const actual = avisos[paso];
  const Icono = actual.icono;
  const textoWhatsapp = `Hola, pagué la factura ${
    nombre ? `de ${nombre} ` : ""
  }y todavía no puedo entrar a mi panel.`;

  return (
    <section className="mx-auto flex w-full max-w-[720px] flex-col gap-gap-md py-gap-lg">
      <div className="flex flex-col gap-gap-xs">
        <p className="font-lv-display text-meta font-semibold uppercase tracking-[0.12em] text-verde-600">
          Tu pago está hecho
        </p>
        <h1 className="font-lv-display text-[clamp(26px,4.5vw,40px)] font-bold leading-[1.02] tracking-[-0.03em] text-ink">
          Estamos preparando tu ficha
        </h1>
        {nombre && (
          <p className="text-body leading-relaxed text-ink-soft/80">{nombre}</p>
        )}
      </div>

      <div
        className="rounded-[26px] border border-ink/10 bg-white p-gap-lg shadow-[0_18px_50px_-32px_rgba(20,42,30,0.55)]"
        onMouseEnter={() => setPausado(true)}
        onMouseLeave={() => setPausado(false)}
        onFocusCapture={() => setPausado(true)}
        onBlurCapture={() => setPausado(false)}
        aria-roledescription="carrusel"
        aria-label="Avisos sobre tu ficha"
      >
        <div
          key={paso}
          className="flex animate-fade-up flex-col gap-gap-sm"
          aria-live="polite"
        >
          <span className="grid size-12 place-items-center rounded-2xl bg-verde-50 text-verde-700">
            <Icono size={24} strokeWidth={1.8} />
          </span>
          <h2 className="font-lv-display text-[23px] font-bold tracking-[-0.02em] text-ink">
            {actual.titulo}
          </h2>
          <p className="max-w-[480px] text-small leading-relaxed text-ink-soft/80">
            {actual.texto}
          </p>
        </div>

        <div className="mt-gap-md flex items-center gap-gap-xs">
          {PASOS.map((indice) => (
            <button
              key={indice}
              type="button"
              onClick={() => setPaso(indice)}
              aria-label={`Aviso ${indice + 1} de 3`}
              aria-current={indice === paso}
              className={`h-2 rounded-full transition-all duration-500 ease-outquint ${
                indice === paso
                  ? "w-7 bg-verde-500"
                  : "w-2 bg-ink/15 hover:bg-ink/25"
              }`}
            />
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-gap-xs">
        <Link
          href="/home"
          className="inline-flex h-11 items-center gap-gap-xs rounded-full border border-ink/10 bg-white px-gap-md font-lv-display text-small font-semibold text-ink transition hover:border-ink/20"
        >
          <Home size={16} strokeWidth={1.8} />
          Ir al inicio
        </Link>
        <a
          href={`${whatsappHref(SUPPORT_WHATSAPP)}?text=${encodeURIComponent(
            textoWhatsapp,
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center gap-gap-xs rounded-full bg-verde-400 px-gap-md font-lv-display text-small font-semibold text-verde-950 shadow-primary-halo transition hover:bg-verde-300"
        >
          <MessageCircle size={16} strokeWidth={1.8} />
          Escribir por WhatsApp
        </a>
      </div>
    </section>
  );
}
