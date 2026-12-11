"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MessageCircle, Minus, Phone, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { trackEvento } from "@/lib/eventos-client";
import {
  diasParaReservar,
  horasParaReservar,
} from "@/lib/ficha/estructura";
import { relojEn, type Horario } from "@/lib/ficha/horario";
import {
  hrefCanal,
  mensajePresupuesto,
  mensajeReservaMesa,
  textoEnviar,
  type Canal,
} from "@/lib/ficha/whatsapp";

/* Las hojas compartidas de la ficha (fase 3.3): Reservar mesa y Pedir
   presupuesto. Las dos son un `Sheet` de Radix —role="dialog", foco atrapado y
   Escape— y además se cierran con el atrás del sistema. */

const CHIP =
  "inline-flex min-h-11 items-center rounded-full border px-gap-md font-lv-display text-small font-semibold transition-colors duration-500 ease-outquint";
const CHIP_OFF = "border-ink/15 bg-white text-ink hover:border-verde-300";
const CHIP_ON = "border-verde-400 bg-verde-50 text-verde-700";
const ETIQUETA = "font-lv-display text-small font-semibold text-ink";
const BTN_PRI =
  "inline-flex h-12 w-full items-center justify-center gap-gap-xs rounded-full bg-verde-400 font-lv-display text-[15px] font-semibold text-verde-950 shadow-primary-halo transition-colors duration-500 ease-outquint hover:bg-verde-300 disabled:cursor-not-allowed disabled:opacity-60";

/**
 * El atrás del sistema cierra la hoja en vez de salir de la ficha. Se apila
 * una entrada con la misma URL (Next la acepta: su `pushState` copia el estado
 * del router) y, si la hoja se cierra por otro lado, se quita esa entrada.
 */
function useAtrasCierra(abierta: boolean, cerrar: () => void) {
  const cerrarRef = useRef(cerrar);
  cerrarRef.current = cerrar;
  useEffect(() => {
    if (!abierta) return;
    window.history.pushState({ ...window.history.state, lvHojaFicha: true }, "");
    const alVolver = () => cerrarRef.current();
    window.addEventListener("popstate", alVolver);
    return () => {
      window.removeEventListener("popstate", alVolver);
      if (window.history.state?.lvHojaFicha) window.history.back();
    };
  }, [abierta]);
}

/** La hoja de abajo de la ficha, con asa, título y subtítulo. */
export function HojaFicha({
  abierta,
  onCerrar,
  titulo,
  subtitulo,
  tituloOculto = false,
  children,
}: {
  abierta: boolean;
  onCerrar: () => void;
  titulo: string;
  subtitulo?: string;
  tituloOculto?: boolean;
  children: ReactNode;
}) {
  useAtrasCierra(abierta, onCerrar);
  return (
    <Sheet open={abierta} onOpenChange={(v) => !v && onCerrar()}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[90dvh] max-w-[440px] overflow-y-auto rounded-t-3xl px-gutter pb-safe-bottom pt-gap-sm"
      >
        <div
          aria-hidden
          className="mx-auto mb-gap-xs h-[5px] w-10 rounded-full bg-ink/15"
        />
        <SheetTitle className={cn("text-[22px]", tituloOculto && "sr-only")}>
          {titulo}
        </SheetTitle>
        {subtitulo ? (
          <SheetDescription className="mt-[2px]">{subtitulo}</SheetDescription>
        ) : (
          <SheetDescription className="sr-only">{titulo}</SheetDescription>
        )}
        <div className="mt-gap-md flex flex-col gap-gap-md pb-gap-lg">
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Chips({
  etiqueta,
  opciones,
  valor,
  onCambiar,
}: {
  etiqueta: string;
  opciones: readonly string[];
  valor: string | null;
  onCambiar: (v: string) => void;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-gap-xs">
      <span id={id} className={ETIQUETA}>
        {etiqueta}
      </span>
      <div className="flex flex-wrap gap-gap-xs">
        {opciones.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={valor === o}
            onClick={() => onCambiar(o)}
            className={cn(CHIP, valor === o ? CHIP_ON : CHIP_OFF)}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

const urlFicha = () => `${window.location.origin}${window.location.pathname}`;

function IconoCanal({ canal }: { canal: Canal }) {
  const Icono = canal?.tipo === "telefono" ? Phone : MessageCircle;
  return <Icono size={18} strokeWidth={1.8} />;
}

/* ── Reservar mesa ──────────────────────────────────────────────────────── */

/**
 * Reservar mesa. Personas, día y hora como preferencia; sale por WhatsApp.
 *
 * Con el módulo de reservas activo (`reserva`), el número es el de reservas,
 * las personas no pasan del aforo y, si el negocio tiene cupo diario, la plaza
 * se toma en `/api/reservas` antes de abrir WhatsApp, como hace el formulario
 * de la carta. Misma hoja en los dos casos.
 */
export function HojaReserva({
  abierta,
  onCerrar,
  negocio,
  negocioId,
  canal,
  nocturna,
  horario,
  reserva,
}: {
  abierta: boolean;
  onCerrar: () => void;
  negocio: string;
  negocioId: string;
  canal: Canal;
  nocturna: boolean;
  horario: Horario | null;
  reserva?: { aforoMaxPersonas?: number | null; capacidadDiaria?: number | null } | null;
}) {
  const tope = Math.min(
    nocturna ? 30 : 20,
    reserva?.aforoMaxPersonas && reserva.aforoMaxPersonas > 0
      ? reserva.aforoMaxPersonas
      : Infinity,
  );
  const [personas, setPersonas] = useState(2);
  const [dia, setDia] = useState<string | null>(null);
  const [otraFecha, setOtraFecha] = useState("");
  const [hora, setHora] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  /* El «hoy» de Cuba, calculado al abrir: la hoja se monta con la página, que
     puede llevar horas abierta. */
  const [hoy, setHoy] = useState<{ dia: number; fecha: string } | null>(null);
  useEffect(() => {
    if (abierta) setHoy(relojEn(new Date(), "America/Havana"));
  }, [abierta]);

  const dias = hoy ? diasParaReservar(horario, hoy, nocturna) : [];
  const horas = horasParaReservar(nocturna);
  const elegido = dias.find((d) => d.label === dia);
  const fecha = elegido ? (elegido.fecha ?? otraFecha) : "";
  const listo = Boolean(canal && dia && hora && fecha);

  async function enviar() {
    if (!canal || !dia || !hora || !fecha) return;
    const diaTexto =
      elegido?.fecha === null
        ? `el ${new Date(`${fecha}T12:00:00`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}`
        : dia;
    const href = hrefCanal(
      canal,
      mensajeReservaMesa({ negocio, personas, dia: diaTexto, hora, url: urlFicha() }),
    );

    /* Con cupo diario se toma la plaza antes. La pestaña se abre en el mismo
       toque (si no, Safari la bloquea tras el `await`) y se lleva a WhatsApp
       al responder. Sin red se deja pasar: confirma el negocio. */
    if (canal.tipo === "whatsapp" && reserva?.capacidadDiaria) {
      const ventana = window.open("", "_blank");
      if (ventana) ventana.opener = null;
      setEnviando(true);
      try {
        const res = await fetch("/api/reservas", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ negocioId, fecha, personas }),
        });
        if (res.status === 409) {
          ventana?.close();
          toast.error("Ese día ya no queda sitio para tantas personas. Prueba otro día.");
          return;
        }
      } catch {
        /* Sin red: sale igual. */
      } finally {
        setEnviando(false);
      }
      trackEvento({ tipo: "click_reserva", negocioId });
      if (ventana && !ventana.closed) ventana.location.href = href;
      else window.location.href = href;
      onCerrar();
      return;
    }

    trackEvento({ tipo: reserva ? "click_reserva" : "click_whatsapp", negocioId });
    window.open(href, canal.tipo === "telefono" ? "_self" : "_blank", "noopener");
    onCerrar();
  }

  return (
    <HojaFicha
      abierta={abierta}
      onCerrar={onCerrar}
      titulo="Reservar mesa"
      subtitulo={
        nocturna
          ? "Te confirman por WhatsApp. La entrada se paga en la puerta."
          : "Te confirman por WhatsApp. No se cobra nada por reservar."
      }
    >
      <div className="flex items-center justify-between gap-gap-sm">
        <span className={ETIQUETA} id="reserva-personas">
          Personas
        </span>
        <div className="flex items-center gap-gap-sm" aria-labelledby="reserva-personas" role="group">
          <button
            type="button"
            aria-label="Una persona menos"
            disabled={personas <= 1}
            onClick={() => setPersonas((p) => Math.max(1, p - 1))}
            className={cn(CHIP, CHIP_OFF, "size-11 justify-center px-0 disabled:opacity-40")}
          >
            <Minus size={18} strokeWidth={2} />
          </button>
          <output
            aria-live="polite"
            className="w-8 text-center font-lv-display text-h3 font-semibold text-ink"
          >
            {personas}
          </output>
          <button
            type="button"
            aria-label="Una persona más"
            disabled={personas >= tope}
            onClick={() => setPersonas((p) => Math.min(tope, p + 1))}
            className={cn(CHIP, CHIP_OFF, "size-11 justify-center px-0 disabled:opacity-40")}
          >
            <Plus size={18} strokeWidth={2} />
          </button>
        </div>
      </div>

      <Chips
        etiqueta="Día"
        opciones={dias.map((d) => d.label)}
        valor={dia}
        onCambiar={setDia}
      />
      {elegido && elegido.fecha === null && hoy && (
        <label className="flex flex-col gap-gap-xs">
          <span className={ETIQUETA}>¿Qué día?</span>
          <input
            type="date"
            min={hoy.fecha}
            value={otraFecha}
            onChange={(e) => setOtraFecha(e.target.value)}
            className="h-12 rounded-xl border border-ink/10 bg-white px-gap-sm text-body text-ink focus:border-verde-400 focus:outline-none focus:ring-2 focus:ring-verde-400/40"
          />
        </label>
      )}

      <Chips
        etiqueta="Hora"
        opciones={horas}
        valor={hora}
        onCambiar={setHora}
      />

      <button
        type="button"
        disabled={!listo || enviando}
        onClick={enviar}
        className={BTN_PRI}
      >
        <IconoCanal canal={canal} />
        {enviando ? "Comprobando el cupo…" : textoEnviar(canal)}
      </button>
    </HojaFicha>
  );
}

/* ── Pedir presupuesto ──────────────────────────────────────────────────── */

/**
 * Pedir presupuesto: equipo, qué le pasa y WhatsApp. Sin «Añadir una foto»:
 * no hay subida para visitantes y un botón que no sube nada no se pinta.
 */
export function HojaPresupuesto({
  abierta,
  onCerrar,
  negocio,
  negocioId,
  canal,
  equipos,
}: {
  abierta: boolean;
  onCerrar: () => void;
  negocio: string;
  negocioId: string;
  canal: Canal;
  equipos: readonly { clave: string; label: string; uno: string }[];
}) {
  const [equipo, setEquipo] = useState<string | null>(null);
  const [problema, setProblema] = useState("");
  const opciones = [...equipos.map((e) => e.label), "Otro"];
  const uno = equipos.find((e) => e.label === equipo)?.uno ?? equipo;

  function enviar() {
    if (!canal) return;
    trackEvento({ tipo: "click_whatsapp", negocioId });
    const href = hrefCanal(
      canal,
      mensajePresupuesto({ negocio, equipo: uno, problema, url: urlFicha() }),
    );
    window.open(href, canal.tipo === "telefono" ? "_self" : "_blank", "noopener");
    onCerrar();
  }

  return (
    <HojaFicha
      abierta={abierta}
      onCerrar={onCerrar}
      titulo="Pedir presupuesto"
      subtitulo="Sin compromiso. Te responden por WhatsApp."
    >
      {equipos.length > 0 && (
        <Chips
          etiqueta="Equipo"
          opciones={opciones}
          valor={equipo}
          onCambiar={setEquipo}
        />
      )}
      <label className="flex flex-col gap-gap-xs">
        <span className={ETIQUETA}>¿Qué le pasa?</span>
        <textarea
          value={problema}
          onChange={(e) => setProblema(e.target.value)}
          rows={4}
          maxLength={600}
          placeholder="No carga, se apaga solo, la pantalla está rota…"
          className="rounded-xl border border-ink/10 bg-white p-gap-sm text-body text-ink placeholder:text-ink-soft/75 focus:border-verde-400 focus:outline-none focus:ring-2 focus:ring-verde-400/40"
        />
      </label>
      <button
        type="button"
        disabled={!canal || !problema.trim()}
        onClick={enviar}
        className={BTN_PRI}
      >
        <IconoCanal canal={canal} />
        {textoEnviar(canal)}
      </button>
    </HojaFicha>
  );
}
