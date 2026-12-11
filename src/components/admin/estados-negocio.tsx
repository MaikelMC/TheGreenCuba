"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";

import { FormSection } from "@/components/business/form-section";
import { Switch } from "@/components/business/ui/switch";
import { Skeleton } from "@/components/ui/loading";
import { usePlaces } from "@/providers/places-provider";

/**
 * Los interruptores del piloto de Estados, en la ficha del negocio del admin.
 *
 * - `activo` enciende `places.estados_whatsapp_activo` para **este** negocio:
 *   con él aparece la tarjeta «Estados de WhatsApp» en su panel y se abre
 *   `/estados`.
 * - `v2` enciende `places.estados_plantillas_v2`: las plantillas nuevas.
 * - `fase2` enciende `places.estados_fase2`: el menú del día, el producto
 *   destacado, las ofertas y las dinámicas. Requiere el servicio activo.
 *
 * Guardan al instante y no esperan al botón de la ficha, porque son decisiones
 * de despliegue y no campos del formulario.
 *
 * Mientras el catálogo no anuncie la función, encender el servicio concede el
 * piloto con las reglas de Gratis (3 por semana y marca de agua). El texto lo
 * dice para que nadie espere el tope ilimitado del complemento.
 */
type Interruptores = { activo: boolean; v2: boolean; fase2: boolean };

export function EstadosNegocioEditor({ placeId }: { placeId: string }) {
  const { refreshPlaces } = usePlaces();
  const [estado, setEstado] = useState<Interruptores | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/admin/negocios/${encodeURIComponent(placeId)}/estados`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((fila: Interruptores) => {
        if (vivo) setEstado(fila);
      })
      .catch(() => {
        if (vivo) setFallo(true);
      });
    return () => {
      vivo = false;
    };
  }, [placeId]);

  async function cambiar(campo: keyof Interruptores) {
    if (estado === null || guardando) return;
    setGuardando(true);
    try {
      const res = await fetch(
        `/api/admin/negocios/${encodeURIComponent(placeId)}/estados`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ [campo]: !estado[campo] }),
        },
      );
      const cuerpo = (await res.json().catch(() => null)) as
        | (Partial<Interruptores> & { error?: string })
        | null;

      if (
        !res.ok ||
        typeof cuerpo?.activo !== "boolean" ||
        typeof cuerpo?.v2 !== "boolean" ||
        typeof cuerpo?.fase2 !== "boolean"
      ) {
        toast.error(cuerpo?.error ?? "No se pudo cambiar el interruptor.");
        return;
      }

      setEstado({
        activo: cuerpo.activo,
        v2: cuerpo.v2,
        fase2: cuerpo.fase2,
      });
      const nombre =
        campo === "v2"
          ? "Plantillas v2"
          : campo === "fase2"
            ? "Fase 2 (menú, ofertas y dinámicas)"
            : "Estados";
      toast.success(
        `${nombre} ${cuerpo[campo] ? "activada" : "desactivada"} para este negocio`,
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

      {estado === null ? (
        fallo ? (
          <p role="alert" className="text-meta font-semibold text-destructive-ink">
            No se pudo leer el interruptor. Recarga la página antes de tocarlo.
          </p>
        ) : (
          <Skeleton className="h-[72px] rounded-xl" />
        )
      ) : (
        <>
          <Fila
            titulo="Servicio activo para este negocio"
            detalle={
              estado.activo
                ? "El negocio ya ve la sección y puede crear estados."
                : "Apagado: la sección no existe para este negocio."
            }
            checked={estado.activo}
            label="Estados de WhatsApp activos"
            disabled={guardando}
            onToggle={() => void cambiar("activo")}
          />
          <Fila
            titulo="Fase 2: menú, ofertas y dinámicas"
            detalle={
              estado.fase2
                ? "El negocio ve el menú de hoy, el destacado, las ofertas y las dinámicas."
                : "Apagado: la pestaña Menú sigue en «Pronto»."
            }
            checked={estado.fase2}
            label="Fase 2 de Estados activa"
            disabled={guardando || !estado.activo}
            onToggle={() => void cambiar("fase2")}
          />
          <Fila
            titulo="Plantillas v2"
            detalle={
              estado.v2
                ? "El negocio ve las plantillas nuevas (Bosque, Remesas…)."
                : "Apagado: el negocio sigue con las plantillas actuales."
            }
            checked={estado.v2}
            label="Plantillas v2 de Estados activas"
            disabled={guardando}
            onToggle={() => void cambiar("v2")}
          />
        </>
      )}
    </FormSection>
  );
}

function Fila({
  titulo,
  detalle,
  checked,
  label,
  disabled,
  onToggle,
}: {
  titulo: string;
  detalle: string;
  checked: boolean;
  label: string;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-gap-sm rounded-xl border border-ink/10 bg-white p-gap-sm">
      <div className="min-w-0">
        <p className="font-lv-display text-small font-semibold text-ink">
          {titulo}
        </p>
        <p className="text-meta text-ink-soft/75">{detalle}</p>
      </div>
      <Switch
        checked={checked}
        onToggle={onToggle}
        label={label}
        disabled={disabled}
      />
    </div>
  );
}
