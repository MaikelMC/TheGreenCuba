"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { Palette } from "lucide-react";
import { toast } from "sonner";
import { clsx } from "clsx";
import { estadoTarjeta, fraseTarjeta, type FidelidadConfig } from "@/lib/fidelidad";
import {
  coloresDeMarca,
  normalizarHex,
  PAGINA_CLARA,
  PAGINA_OSCURA,
  textoLegible,
} from "@/lib/marca/color";
import { SELLO_LABEL, unidadSello, type SelloTarjeta } from "@/lib/tarjeta-tipos";
import type { AparienciaPanel } from "@/lib/tarjeta-apariencia-server";
import { SelectorColor } from "@/components/marca/selector-color";
import { CaraTarjeta } from "@/components/tarjeta/cara-tarjeta";
import { ICONO_SELLO } from "@/components/tarjeta/icono-sello";
import { BotonPrimario, BotonTexto } from "@/components/business/ui/botones";
import { Chapita } from "@/components/business/ui/tarjeta";
import { LoadingState } from "@/components/ui/loading";

/** Sellos de ejemplo en la vista previa: se ven llenas, vacías y de premio. */
const SELLOS_EJEMPLO = 3;

async function textoError(res: Response, porDefecto: string): Promise<string> {
  const data = (await res.json().catch(() => null)) as { error?: string } | null;
  if (data?.error) return data.error;
  return res.status === 403 ? "No tienes permiso para esto" : porDefecto;
}

/**
 * «Cómo se ve tu tarjeta»: el color y el sello de la tarjeta de sellos, con
 * vista previa en claro y en oscuro.
 *
 * Solo cambia la tarjeta: la portada y los estados siguen con su color de
 * marca. El selector (`SelectorColor`) y la cara (`CaraTarjeta`) son piezas
 * aparte para que la app del negocio las use sin copiarlas.
 */
export function AparienciaTarjeta({
  placeId,
  config,
}: {
  placeId: string;
  /** La tarjeta guardada, o la de por defecto si aún no hay. */
  config: FidelidadConfig;
}) {
  const [panel, setPanel] = useState<AparienciaPanel | null>(null);
  const [error, setError] = useState(false);
  const [color, setColor] = useState("");
  const [sello, setSello] = useState<SelloTarjeta | null>(null);
  const [modo, setModo] = useState<"claro" | "oscuro">("claro");
  const [guardando, setGuardando] = useState(false);

  function aplicar(datos: AparienciaPanel) {
    setPanel(datos);
    setColor(datos.color ?? datos.efectiva.base);
    setSello(datos.efectiva.sello);
  }

  useEffect(() => {
    let vivo = true;
    fetch(`/api/places/${placeId}/fidelidad/apariencia`)
      .then(async (res) => {
        if (!res.ok) throw new Error(await textoError(res, "No se pudo cargar la tarjeta."));
        return (await res.json()) as AparienciaPanel;
      })
      .then((datos) => vivo && aplicar(datos))
      .catch(() => vivo && setError(true));
    return () => {
      vivo = false;
    };
  }, [placeId]);

  const colores = useMemo(() => coloresDeMarca(color), [color]);
  const preview = useMemo(
    () => estadoTarjeta(config, Math.min(SELLOS_EJEMPLO, config.metas[0]!.sellos - 1), 1),
    [config],
  );

  if (error) {
    return (
      <section className="rounded-2xl border border-ink/5 bg-white p-gap-md shadow-soft">
        <p className="text-small text-ink-soft/75">No se pudo cargar cómo se ve tu tarjeta. Revisa la conexión.</p>
      </section>
    );
  }
  if (!panel || !sello) {
    return (
      <section className="rounded-2xl border border-ink/5 bg-white p-gap-md shadow-soft">
        <LoadingState label="Cargando tu tarjeta…" />
      </section>
    );
  }
  if (!panel.ofreceTarjeta) return null;

  const colorValido = normalizarHex(color);
  const cambioColor = colorValido !== null && colorValido !== panel.color;
  const cambioSello = sello !== panel.efectiva.sello;
  const puedeGuardar =
    !guardando && colores !== null && !colores.ajustado && (cambioColor || cambioSello);
  const variante = colores ? colores[modo] : panel.efectiva[modo];
  const pagina = modo === "claro" ? PAGINA_CLARA : PAGINA_OSCURA;
  const tintaPagina = textoLegible(pagina);

  async function enviar(cuerpo: Record<string, unknown>, exito: string) {
    setGuardando(true);
    try {
      const res = await fetch(`/api/places/${placeId}/fidelidad/apariencia`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      if (!res.ok) {
        toast.error(await textoError(res, "No se pudo guardar el color."));
        return;
      }
      aplicar((await res.json()) as AparienciaPanel);
      toast.success(exito);
    } catch {
      toast.error("No se pudo guardar. Revisa la conexión.");
    } finally {
      setGuardando(false);
    }
  }

  function guardar() {
    if (!puedeGuardar) return;
    void enviar(
      { ...(cambioColor && { color: colorValido }), ...(cambioSello && { sello }) },
      cambioColor
        ? "Listo. Tus clientes ya ven tu tarjeta con este color."
        : "Listo. Tus clientes ya ven tu tarjeta con este sello.",
    );
  }

  return (
    <section
      aria-labelledby="apariencia-tarjeta-titulo"
      className="flex flex-col gap-gap-md rounded-2xl border border-ink/5 bg-white p-gap-md shadow-soft"
    >
      <div className="flex items-center gap-gap-xs">
        <Palette size={18} strokeWidth={1.8} className="text-verde-600" aria-hidden="true" />
        <h2 id="apariencia-tarjeta-titulo" className="font-lv-display text-body font-semibold text-ink">
          Cómo se ve tu tarjeta
        </h2>
      </div>

      {panel.color === null && (
        <p className="flex flex-wrap items-center gap-gap-xs text-meta text-ink-soft/75">
          <Chapita tono="ambar">Sin color</Chapita>
          Elige el color de tu tarjeta para que se parezca a tu marca.
        </p>
      )}

      {/* Vista previa */}
      <div className="flex flex-col gap-gap-xs">
        <div role="radiogroup" aria-label="Vista previa" className="flex self-start rounded-full bg-ink/5 p-[3px]">
          {(["claro", "oscuro"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={modo === m}
              onClick={() => setModo(m)}
              className={clsx(
                "h-11 rounded-full px-gap-md font-lv-display text-meta font-semibold transition-colors duration-300 ease-outquint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/50 focus-visible:ring-offset-2",
                modo === m ? "bg-white text-ink shadow-sm" : "text-ink-soft/75 hover:text-ink",
              )}
            >
              {m === "claro" ? "Modo claro" : "Modo oscuro"}
            </button>
          ))}
        </div>

        {/* El fondo imita la página del cliente en cada modo, no el tema del panel. */}
        <div className="flex flex-col gap-gap-sm rounded-2xl p-gap-sm" style={{ backgroundColor: pagina, color: tintaPagina }}>
          <div className="flex items-center gap-gap-sm">
            <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-white font-lv-display text-small font-bold text-ink">
              {panel.logoUrl ? (
                <Image src={panel.logoUrl} alt="" fill sizes="44px" className="object-cover" />
              ) : (
                panel.nombre.charAt(0)
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate font-lv-display text-body font-semibold">{panel.nombre}</p>
              <p className="text-meta opacity-75">Tu tarjeta de cliente frecuente</p>
            </div>
          </div>
          <CaraTarjeta
            nombreNegocio={panel.nombre}
            colores={variante}
            sello={sello}
            metas={config.metas}
            sellos={preview.sellos}
            frase={fraseTarjeta(preview, unidadSello(panel.tipo))}
          />
        </div>
      </div>

      <SelectorColor valor={color} onCambio={setColor} coloresLogo={panel.coloresLogo} />

      {/* Sello */}
      {panel.sellos.length > 1 && (
        <div className="flex flex-col gap-gap-xs">
          <p id="sello-tarjeta-titulo" className="font-lv-display text-meta font-semibold text-ink-soft/75">
            Sello
          </p>
          <div role="radiogroup" aria-labelledby="sello-tarjeta-titulo" className="flex flex-wrap gap-gap-xs">
            {panel.sellos.map((s) => {
              const Icono = ICONO_SELLO[s];
              const elegido = s === sello;
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={elegido}
                  aria-label={SELLO_LABEL[s]}
                  onClick={() => setSello(s)}
                  className={clsx(
                    "grid size-11 cursor-pointer place-items-center rounded-full border transition-colors duration-300 ease-outquint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/60 focus-visible:ring-offset-2",
                    elegido
                      ? "border-verde-500 bg-verde-50 text-verde-700"
                      : "border-ink/10 bg-white text-ink-soft/75 hover:border-verde-300",
                  )}
                >
                  <Icono size={20} strokeWidth={1.9} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-gap-sm">
        <BotonPrimario onClick={guardar} disabled={!puedeGuardar}>
          {guardando ? "Guardando…" : "Guardar"}
        </BotonPrimario>
        {panel.puedeDeshacer && (
          <BotonTexto
            onClick={() => void enviar({ deshacer: true }, "Volvimos a tu color anterior.")}
            disabled={guardando}
          >
            Volver al color anterior
          </BotonTexto>
        )}
      </div>
    </section>
  );
}
