import { CombinedRequests } from "@/components/admin/combined-requests";
import { SolicitudesLanding } from "@/components/admin/solicitudes-landing";
import { listarSolicitudesLanding } from "@/lib/solicitudes-landing-server";

/**
 * La bandeja de solicitudes: los packs a medida de negocios ya registrados
 * («Solicitudes») y, encima, los diagnósticos que llegan desde la landing.
 *
 * Los del landing no tienen cuenta todavía, así que viven en su propia tabla y
 * no en `packs_medida`: se atienden por WhatsApp y, cuando el negocio entra, se
 * convierten en un pack de verdad.
 */
export const dynamic = "force-dynamic";

export default async function SolicitudesPage() {
  const desdeLanding = await listarSolicitudesLanding();

  return (
    <div className="flex flex-col gap-gap-xl">
      <section className="flex flex-col gap-gap-md">
        <div className="flex flex-col gap-gap-2xs">
          <h2 className="font-lv-display text-h3 font-bold tracking-[-0.01em] text-ink">
            Diagnósticos del landing
          </h2>
          <p className="max-w-[65ch] text-small text-ink-soft/75">
            Dueños que pidieron su pack desde la web. Se responden por WhatsApp y
            aquí se marcan como atendidas.
          </p>
        </div>
        <SolicitudesLanding iniciales={desdeLanding} />
      </section>

      <section className="flex flex-col gap-gap-md">
        <div className="flex flex-col gap-gap-2xs">
          <h2 className="font-lv-display text-h3 font-bold tracking-[-0.01em] text-ink">
            Packs a medida
          </h2>
          <p className="max-w-[65ch] text-small text-ink-soft/75">
            Solicitudes de negocios que ya están en La Verde.
          </p>
        </div>
        <CombinedRequests />
      </section>
    </div>
  );
}
