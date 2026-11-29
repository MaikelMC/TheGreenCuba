"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Quote, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * El permiso de prueba social de un negocio y su testimonio.
 *
 * Solo aparece en el panel de administración. El interruptor registra la fecha y
 * quién dio el permiso; sin él, el negocio no sale en «Ya están en La Verde» ni
 * en los ejemplos de la landing. El testimonio tiene su propio permiso: se puede
 * guardar la cita sin publicarla hasta que el dueño la apruebe.
 */

interface Datos {
  negocio: string;
  mostrarEnLanding: boolean;
  permisoEn: string | null;
  permisoPor: string | null;
  testimonio: {
    id: string;
    texto: string;
    autor: string;
    permiso: boolean;
  } | null;
}

function fecha(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? null
    : d.toLocaleDateString("es-CU", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
}

export function PruebaSocialEditor({ placeId }: { placeId: string }) {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [texto, setTexto] = useState("");
  const [autor, setAutor] = useState("");
  const [permisoCita, setPermisoCita] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/admin/negocios/${placeId}/prueba-social`)
      .then((r) => r.json())
      .then((d: Datos & { error?: string }) => {
        if (!vivo) return;
        if (d.error) {
          setError(d.error);
          return;
        }
        setDatos(d);
        setTexto(d.testimonio?.texto ?? "");
        setAutor(d.testimonio?.autor ?? "");
        setPermisoCita(d.testimonio?.permiso ?? false);
      })
      .catch(() => vivo && setError("No se pudo cargar la prueba social."));
    return () => {
      vivo = false;
    };
  }, [placeId]);

  async function guardar(cuerpo: Record<string, unknown>, mensaje: string) {
    setGuardando(true);
    try {
      const res = await fetch(`/api/admin/negocios/${placeId}/prueba-social`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Error al guardar");
      toast.success(mensaje);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setGuardando(false);
    }
  }

  async function recargar() {
    const res = await fetch(`/api/admin/negocios/${placeId}/prueba-social`);
    const d = (await res.json()) as Datos;
    setDatos(d);
  }

  async function alternarPermiso(encender: boolean) {
    await guardar(
      { mostrarEnLanding: encender },
      encender ? "Permiso registrado" : "Permiso retirado",
    );
    await recargar();
  }

  async function guardarTestimonio() {
    if (!texto.trim() || !autor.trim()) {
      toast.error("Escribe la cita y quién la dijo.");
      return;
    }
    await guardar(
      { testimonio: { texto, autor, permiso: permisoCita } },
      "Testimonio guardado",
    );
    await recargar();
  }

  async function borrarTestimonio() {
    await guardar({ testimonio: null }, "Testimonio borrado");
    setTexto("");
    setAutor("");
    setPermisoCita(false);
    await recargar();
  }

  if (error) {
    return (
      <section className="rounded-2xl border border-ink/10 bg-white p-gap-md">
        <p className="text-small text-ink-soft/75">{error}</p>
      </section>
    );
  }

  if (!datos) {
    return (
      <section className="flex items-center gap-gap-sm rounded-2xl border border-ink/10 bg-white p-gap-md text-small text-ink-soft/70">
        <Loader2 size={16} className="animate-spin" aria-hidden />
        Cargando prueba social…
      </section>
    );
  }

  const desde = fecha(datos.permisoEn);

  return (
    <section className="flex flex-col gap-gap-lg rounded-2xl border border-ink/10 bg-white p-gap-md sm:p-gap-lg">
      <div className="flex flex-col gap-gap-2xs">
        <h3 className="font-lv-display text-h3 font-bold tracking-[-0.01em] text-ink">
          Prueba social
        </h3>
        <p className="max-w-[65ch] text-small text-ink-soft/75">
          Lo que este negocio autorice a enseñar en la landing. Sin permiso
          registrado no aparece en «Ya están en La Verde» ni en los ejemplos.
        </p>
      </div>

      <label className="flex items-start gap-gap-sm rounded-xl border border-ink/10 p-gap-sm">
        <input
          type="checkbox"
          checked={datos.mostrarEnLanding}
          disabled={guardando}
          onChange={(e) => alternarPermiso(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 rounded border-ink/25 text-verde-600"
        />
        <span className="flex flex-col gap-[2px]">
          <span className="text-small font-semibold text-ink">
            Mostrar «{datos.negocio}» en la landing
          </span>
          <span className="text-meta text-ink-soft/65">
            {datos.mostrarEnLanding
              ? `Permiso registrado${desde ? ` el ${desde}` : ""}${
                  datos.permisoPor ? ` por ${datos.permisoPor}` : ""
                }.`
              : "Sin permiso: no se enseña su nombre, logo ni cita."}
          </span>
        </span>
      </label>

      <div className="flex flex-col gap-gap-sm border-t border-ink/5 pt-gap-md">
        <div className="flex items-center gap-gap-xs">
          <Quote size={14} strokeWidth={1.8} className="text-verde-600" aria-hidden />
          <span className="text-small font-semibold text-ink">Testimonio</span>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`testimonio-texto-${placeId}`} className="text-meta font-medium text-ink-soft/80">
            La cita, tal como la dijo
          </label>
          <textarea
            id={`testimonio-texto-${placeId}`}
            rows={3}
            maxLength={600}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Ej: Desde que tengo la carta en La Verde me llegan más pedidos por WhatsApp."
            className="resize-none rounded-xl border border-ink/10 bg-white px-3 py-2 text-small text-ink placeholder:text-ink-soft/50 focus:border-verde-400 focus:outline-none focus:ring-2 focus:ring-verde-400/20"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`testimonio-autor-${placeId}`} className="text-meta font-medium text-ink-soft/80">
            Quién la dijo
          </label>
          <input
            id={`testimonio-autor-${placeId}`}
            type="text"
            maxLength={120}
            value={autor}
            onChange={(e) => setAutor(e.target.value)}
            placeholder="Nombre y apellidos"
            className="min-h-11 rounded-xl border border-ink/10 bg-white px-3 py-2 text-small text-ink placeholder:text-ink-soft/50 focus:border-verde-400 focus:outline-none focus:ring-2 focus:ring-verde-400/20"
          />
        </div>
        <label className="flex items-center gap-gap-xs text-small text-ink-soft/80">
          <input
            type="checkbox"
            checked={permisoCita}
            onChange={(e) => setPermisoCita(e.target.checked)}
            className="size-4 shrink-0 rounded border-ink/25 text-verde-600"
          />
          El negocio dio permiso para publicar esta cita
        </label>

        <div className="flex flex-wrap items-center gap-gap-sm">
          <button
            type="button"
            disabled={guardando}
            onClick={guardarTestimonio}
            className={cn(
              "inline-flex min-h-11 items-center gap-2 rounded-full bg-verde-400 px-5 font-lv-display text-small font-semibold text-verde-950 transition hover:bg-verde-300 disabled:opacity-50",
            )}
          >
            {guardando && <Loader2 size={14} className="animate-spin" aria-hidden />}
            Guardar testimonio
          </button>
          {datos.testimonio && (
            <button
              type="button"
              disabled={guardando}
              onClick={borrarTestimonio}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/10 px-5 font-lv-display text-small font-semibold text-ink-soft/75 transition hover:border-red-300 hover:text-red-700 disabled:opacity-50"
            >
              <Trash2 size={14} aria-hidden />
              Borrar
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
