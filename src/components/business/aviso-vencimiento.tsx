"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDate } from "@/lib/utils";

interface ItemGracia {
  concepto: "prueba" | "plan" | "modulo";
  nombre: string;
  vencio: string;
  hasta: string;
}

interface AvisoNegocio {
  negocioId: string;
  negocio: string;
  items: ItemGracia[];
}

/** Hoy en Cuba, para que la ventana salga una vez por día de calendario cubano. */
function hoyEnCuba(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Havana" }).format(new Date());
}

const clave = (negocioId: string) => `lv:aviso-vencimiento:${negocioId}`;

/**
 * La ventana que sale al abrir la app (el inicio o el panel) cuando algo del
 * negocio ya venció pero **sigue funcionando** por la gracia de 7 días.
 *
 * Dice qué venció, que no se ha apagado nada y hasta cuándo sigue así, con un
 * botón a los planes. Sale **una vez al día** por negocio: si el dueño la cierra,
 * no vuelve hasta mañana (se recuerda en este dispositivo). Los demás avisos
 * —bandeja, correo y push— los manda el cron de recordatorios.
 *
 * Sin sesión, sin negocios o sin nada vencido no hace nada: la ruta devuelve una
 * lista vacía y no se pinta.
 */
export function AvisoVencimiento() {
  const [aviso, setAviso] = useState<AvisoNegocio | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch("/api/business/aviso-vencimiento", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { avisos: [] }))
      .then((data: { avisos?: AvisoNegocio[] }) => {
        if (!vivo) return;
        const hoy = hoyEnCuba();
        const pendiente = (data.avisos ?? []).find((a) => {
          try {
            return localStorage.getItem(clave(a.negocioId)) !== hoy;
          } catch {
            return true;
          }
        });
        if (pendiente) setAviso(pendiente);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  function cerrar() {
    if (aviso) {
      try {
        localStorage.setItem(clave(aviso.negocioId), hoyEnCuba());
      } catch {
        /* Sin almacenamiento volverá a salir la próxima vez: es preferible a no avisar. */
      }
    }
    setAviso(null);
  }

  if (!aviso) return null;
  const primero = aviso.items[0]!;
  const hasta = new Date(primero.hasta);
  const dias = Math.max(1, Math.ceil((hasta.getTime() - Date.now()) / 86_400_000));

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && cerrar()}>
      <DialogContent className="max-w-md">
        <span className="grid size-12 place-items-center rounded-2xl bg-verde-50 text-verde-700">
          <ShieldCheck size={22} strokeWidth={1.9} aria-hidden />
        </span>
        <DialogTitle className="mt-gap-sm font-lv-display text-h3 font-bold tracking-[-0.02em] text-ink">
          Venció tu plan, pero todo sigue funcionando
        </DialogTitle>
        <DialogDescription className="mt-gap-xs text-small leading-relaxed text-ink-soft/75">
          En «{aviso.negocio}» no se ha apagado nada. Tienes{" "}
          <span className="font-semibold text-ink">
            {dias} {dias === 1 ? "día" : "días"}
          </span>{" "}
          para renovar sin perder ninguna función.
        </DialogDescription>

        <ul className="mt-gap-md space-y-gap-xs">
          {aviso.items.map((item) => (
            <li
              key={`${item.concepto}-${item.nombre}`}
              className="flex items-center justify-between gap-gap-sm rounded-2xl border border-ink/10 bg-white px-gap-md py-gap-sm"
            >
              <span className="min-w-0">
                <span className="block truncate font-lv-display text-small font-semibold text-ink">
                  {item.nombre}
                </span>
                <span className="block text-meta text-ink-soft/75">
                  Venció el {formatDate(new Date(item.vencio))}
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-[6px] rounded-full bg-verde-50 px-gap-sm py-[4px] text-meta font-semibold text-verde-700">
                <Clock size={12} aria-hidden />
                Hasta el {formatDate(new Date(item.hasta))}
              </span>
            </li>
          ))}
        </ul>

        <p className="mt-gap-sm text-meta leading-relaxed text-ink-soft/75">
          Pasada esa fecha, el negocio vuelve al plan Gratis. Lo que escribiste no
          se pierde: vuelve a aparecer en cuanto reactivas el plan.
        </p>

        <div className="mt-gap-md flex flex-col gap-gap-xs sm:flex-row">
          <Link
            href="/business?seccion=planes"
            onClick={cerrar}
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-verde-400 px-gap-lg font-lv-display text-small font-semibold text-verde-950 transition-colors duration-500 ease-outquint hover:bg-verde-300"
          >
            Renovar ahora
          </Link>
          <button
            type="button"
            onClick={cerrar}
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full border border-ink/15 px-gap-lg font-lv-display text-small font-semibold text-ink transition-colors duration-500 ease-outquint hover:bg-sand"
          >
            Recordármelo mañana
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
