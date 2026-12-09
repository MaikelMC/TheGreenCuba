"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";

import { FormSection } from "@/components/business/form-section";
import { Skeleton } from "@/components/ui/loading";
import { usePlaces } from "@/providers/places-provider";
import { cn } from "@/lib/utils";

/**
 * El interruptor del piloto de Estados, en la ficha del negocio del admin.
 *
 * Enciende `places.estados_whatsapp_activo` para **este** negocio: con él
 * aparece la tarjeta «Estados de WhatsApp» en su panel y se abre `/estados`.
 * Guarda al instante y no espera al botón de la ficha, porque es una decisión
 * de despliegue y no un campo del formulario.
 *
 * Mientras el catálogo no anuncie la función, encender esto concede el piloto
 * con las reglas de Gratis (3 por semana y marca de agua). El texto lo dice
 * para que nadie espere el tope ilimitado del complemento.
 */
export function EstadosNegocioEditor({ placeId }: { placeId: string }) {
  const { refreshPlaces } = usePlaces();
  const [activo, setActivo] = useState<boolean | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/admin/negocios/${encodeURIComponent(placeId)}/estados`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((fila: { activo: boolean }) => {
        if (vivo) setActivo(fila.activo);
      })
      .catch(() => {
        if (vivo) setFallo(true);
      });
    return () => {
      vivo = false;
    };
  }, [placeId]);

  async function cambiar() {
    if (activo === null || guardando) return;
    const siguiente = !activo;
    setGuardando(true);
    try {
      const res = await fetch(
        `/api/admin/negocios/${encodeURIComponent(placeId)}/estados`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ activo: siguiente }),
        },
      );
      const cuerpo = (await res.json().catch(() => null)) as {
        activo?: boolean;
        error?: string;
      } | null;

      if (!res.ok || typeof cuerpo?.activo !== "boolean") {
        toast.error(cuerpo?.error ?? "No se pudo cambiar el interruptor.");
        return;
      }

      setActivo(cuerpo.activo);
      toast.success(
        cuerpo.activo
          ? "Estados activados para este negocio"
          : "Estados desactivados para este negocio",
      );
      /* La lista de negocios y el resto del panel leen la ficha cacheada: que
         el cambio se vea sin recargar. */
      void refreshPlaces();
    } catch {
      toast.error("No hubo respuesta del servidor. No se cambió nada.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <FormSection
      title="Estados de WhatsApp (piloto)"
      icon={<MessageCircle size={18} strokeWidth={1.8} />}
    >
      <p className="max-w-[65ch] text-meta text-ink-soft/75">
        Enciende el servicio para este negocio. Con el interruptor encendido le
        aparece la tarjeta «Estados de WhatsApp» en su panel y puede abrir{" "}
        <code className="rounded bg-sand px-1 py-0.5 text-[11px]">/estados</code>
        . Mientras el catálogo no anuncie la función, el piloto usa las reglas de
        Gratis: 3 estados por semana y marca de agua.
      </p>

      {activo === null ? (
        fallo ? (
          <p role="alert" className="text-meta font-semibold text-destructive-ink">
            No se pudo leer el interruptor. Recarga la página antes de tocarlo.
          </p>
        ) : (
          <Skeleton className="h-[72px] rounded-xl" />
        )
      ) : (
        <div className="flex items-center justify-between gap-gap-sm rounded-xl border border-ink/10 bg-white p-gap-sm">
          <div className="min-w-0">
            <p className="font-lv-display text-small font-semibold text-ink">
              Servicio activo para este negocio
            </p>
            <p className="text-meta text-ink-soft/75">
              {activo
                ? "El negocio ya ve la sección y puede crear estados."
                : "Apagado: la sección no existe para este negocio."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={activo}
            aria-label="Estados de WhatsApp activos"
            disabled={guardando}
            onClick={() => void cambiar()}
            className={cn(
              "relative h-7 w-12 shrink-0 cursor-pointer rounded-full border-none p-0 transition-colors duration-500 ease-outquint after:absolute after:inset-x-0 after:-inset-y-2 after:content-[''] disabled:cursor-wait disabled:opacity-60",
              activo ? "bg-verde-400" : "bg-ink/10",
            )}
          >
            <span
              className={cn(
                "absolute top-1 size-5 rounded-full bg-white shadow-soft transition-transform duration-300",
                activo ? "translate-x-6" : "translate-x-1",
              )}
            />
          </button>
        </div>
      )}
    </FormSection>
  );
}
