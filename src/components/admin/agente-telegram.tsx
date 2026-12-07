"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BellRing,
  Bot,
  Check,
  Clipboard,
  ExternalLink,
  HelpCircle,
  Link2,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Target,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { clsx } from "clsx";
import { toast } from "sonner";

import type { EstadoAgenteAdmin } from "@/lib/telegram-admin-server";
import {
  BOTON_ADMIN_BASE,
  BOTON_ADMIN_VARIANTE,
  TAMANO_BOTON_ADMIN,
} from "@/components/admin/ui/clases";
import { ChapitaEstado } from "@/components/admin/ui/chapita";
import { TarjetaAdmin, TarjetaKpi } from "@/components/admin/ui/tarjeta";

interface CodigoGenerado {
  codigo: string;
  enlace: string;
  expiraEn: string;
}

const GRUPOS: Array<{
  titulo: string;
  icono: typeof Activity;
  items: Array<{ comando: string; texto: string }>;
}> = [
  {
    titulo: "Hoy",
    icono: BellRing,
    items: [
      { comando: "/panel", texto: "Pendientes, dinero y fallos de un vistazo." },
      { comando: "/pendientes", texto: "La bandeja ordenada por urgencia." },
      { comando: "/solicitudes", texto: "Altas de negocios y proyectos." },
      { comando: "/soporte", texto: "Conversaciones abiertas y sin asignar." },
    ],
  },
  {
    titulo: "Negocio",
    icono: Wallet,
    items: [
      { comando: "/negocios", texto: "Fichas, planes y estado de pago." },
      { comando: "/ingresos", texto: "Facturado, recurrente y cobros." },
      { comando: "/facturas", texto: "Propuestas emitidas y su estado." },
      { comando: "/afiliados", texto: "Referidos y comisiones." },
      { comando: "/planes", texto: "Catálogo y precios vigentes." },
    ],
  },
  {
    titulo: "Crecimiento",
    icono: Target,
    items: [
      { comando: "/prospectos", texto: "Embudo y ficha completa de cada uno." },
      { comando: "/usuarios", texto: "Busca cuentas por nombre, correo o teléfono." },
      { comando: "/analytics", texto: "Visitas y búsquedas de la semana." },
      { comando: "/publicaciones", texto: "La cola de la semana." },
      { comando: "/actividad", texto: "Los últimos cambios del equipo." },
    ],
  },
  {
    titulo: "Sistema",
    icono: Activity,
    items: [
      {
        comando: "/diagnostico",
        texto: "Fallos de las últimas 24 h, agrupados y con la pila.",
      },
      { comando: "/secciones", texto: "Todas las secciones del panel, con enlace." },
      { comando: "/ayuda", texto: "La lista completa de comandos." },
    ],
  },
];

function horaDe(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-CU", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Havana",
  });
}

function fechaDe(iso: string): string {
  return new Date(iso).toLocaleDateString("es-CU", {
    day: "numeric",
    month: "short",
    timeZone: "America/Havana",
  });
}

function chatCorto(chatId: string): string {
  return `…${chatId.slice(-4)}`;
}

export function AgenteTelegram({ inicial }: { inicial: EstadoAgenteAdmin }) {
  const router = useRouter();
  const [estado, setEstado] = useState(inicial);
  const [codigo, setCodigo] = useState<CodigoGenerado | null>(null);
  const [generando, setGenerando] = useState(false);
  const [revocando, setRevocando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /* `router.refresh()` trae un estado nuevo del servidor, pero `useState` no lo
     adopta solo: sin esto, «Actualizar» no enseñaría un chat recién vinculado. */
  useEffect(() => {
    setEstado(inicial);
  }, [inicial]);

  async function generarCodigo() {
    setGenerando(true);
    setError(null);
    try {
      const respuesta = await fetch("/api/admin/telegram", { method: "POST" });
      const datos = (await respuesta.json()) as CodigoGenerado & {
        error?: string;
      };
      if (!respuesta.ok) {
        throw new Error(datos.error ?? "No se pudo generar el código.");
      }
      setCodigo(datos);
    } catch (fallo) {
      setError(
        fallo instanceof Error
          ? fallo.message
          : "No se pudo generar el código.",
      );
    } finally {
      setGenerando(false);
    }
  }

  async function copiar(texto: string, aviso: string) {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success(aviso);
    } catch {
      toast.error("No se pudo copiar. Selecciona el enlace a mano.");
    }
  }

  async function revocar(id: string) {
    setRevocando(id);
    setError(null);
    try {
      const respuesta = await fetch(
        `/api/admin/telegram?id=${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
      if (!respuesta.ok) {
        const datos = (await respuesta.json()) as { error?: string };
        throw new Error(datos.error ?? "No se pudo revocar el chat.");
      }
      setEstado((actual) => ({
        ...actual,
        vinculos: actual.vinculos.filter((vinculo) => vinculo.id !== id),
      }));
      toast.success("Chat revocado. Dejará de recibir alertas.");
      router.refresh();
    } catch (fallo) {
      setError(
        fallo instanceof Error
          ? fallo.message
          : "No se pudo revocar el chat.",
      );
    } finally {
      setRevocando(null);
    }
  }

  const conectado = estado.vinculos.length > 0;

  return (
    <div className="flex flex-col gap-gap-md">
      <header className="flex flex-wrap items-end justify-between gap-gap-sm">
        <div>
          <p className="font-lv-display text-[10px] font-semibold uppercase tracking-[0.22em] text-verde-600">
            Administración
          </p>
          <h1 className="font-lv-display text-h2 font-bold tracking-[-0.02em] text-ink">
            Agente de Telegram
          </h1>
          <p className="mt-1 max-w-[62ch] text-small text-ink-soft/75">
            El mismo bot que usan los negocios, con el panel entero detrás.
            Recibe alertas y consulta cada sección sin abrir el navegador.
          </p>
        </div>
        <ChapitaEstado tono={conectado ? "ok" : "aviso"}>
          {conectado
            ? `${estado.vinculos.length} ${estado.vinculos.length === 1 ? "chat vinculado" : "chats vinculados"}`
            : "Sin conectar"}
        </ChapitaEstado>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/25 bg-destructive/10 px-gap-md py-gap-sm text-small text-destructive-ink"
        >
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-gap-sm xl:grid-cols-4">
        <TarjetaKpi
          etiqueta="Bot"
          valor={estado.configurado ? "Listo" : "Sin configurar"}
          detalle={
            estado.botUsuario
              ? `@${estado.botUsuario}`
              : "Falta TELEGRAM_BOT_TOKEN o el usuario público"
          }
          icono={Bot}
        />
        <TarjetaKpi
          etiqueta="Chats"
          valor={estado.vinculos.length}
          detalle={`${estado.admins} ${estado.admins === 1 ? "cuenta admin" : "cuentas admin"}`}
          icono={Smartphone}
        />
        <TarjetaKpi
          etiqueta="Fallos 24 h"
          valor={estado.fallos24h}
          detalle={
            estado.fallos24h > 0
              ? "Llegan al chat con su detalle"
              : "Sin fallos registrados"
          }
          icono={Activity}
        />
        <TarjetaKpi
          etiqueta="Alertas"
          valor={conectado ? "Activas" : "En pausa"}
          detalle="Fallos y solicitudes nuevas"
          icono={BellRing}
        />
      </div>

      <div className="grid grid-cols-1 gap-gap-md lg:grid-cols-3">
        <TarjetaAdmin className="lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-gap-sm">
            <div>
              <h2 className="font-lv-display text-body font-semibold text-ink">
                Conectar un chat
              </h2>
              <p className="mt-1 text-small text-ink-soft/75">
                El código caduca en diez minutos y solo vale una vez. El chat
                queda atado a tu cuenta; si pierdes el rol de admin, se corta
                solo.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void generarCodigo()}
              disabled={generando || !estado.configurado}
              className={clsx(
                BOTON_ADMIN_BASE,
                BOTON_ADMIN_VARIANTE.primario,
                TAMANO_BOTON_ADMIN.md,
              )}
            >
              {generando ? (
                <RefreshCw size={16} strokeWidth={1.8} className="animate-spin" />
              ) : (
                <Link2 size={16} strokeWidth={1.8} />
              )}
              Generar código
            </button>
          </div>

          {!estado.configurado && (
            <p className="mt-gap-sm rounded-xl border border-lv-amber/40 bg-lv-amber/10 px-gap-sm py-gap-xs text-small text-ink">
              El bot no está configurado en el servidor. Hacen falta
              <code className="mx-1 break-all rounded bg-white px-1 py-[1px] font-mono text-meta">
                TELEGRAM_BOT_TOKEN
              </code>
              y
              <code className="mx-1 break-all rounded bg-white px-1 py-[1px] font-mono text-meta">
                NEXT_PUBLIC_TELEGRAM_BOT_USERNAME
              </code>
              .
            </p>
          )}

          {codigo ? (
            <div className="mt-gap-md rounded-2xl border border-verde-200 bg-verde-50 p-gap-md">
              <div className="flex flex-wrap items-center justify-between gap-gap-sm">
                <div>
                  <p className="font-lv-display text-meta font-semibold uppercase tracking-[0.08em] text-verde-700">
                    Código de vinculación
                  </p>
                  <p className="mt-1 font-mono text-h3 font-bold tracking-[0.18em] text-ink">
                    {codigo.codigo}
                  </p>
                  <p className="mt-1 text-meta text-ink-soft/75">
                    Vence a las {horaDe(codigo.expiraEn)}. Ábrelo desde el móvil
                    donde tengas Telegram.
                  </p>
                </div>
                <div className="flex flex-wrap gap-gap-xs">
                  <button
                    type="button"
                    onClick={() =>
                      void copiar(codigo.enlace, "Enlace copiado")
                    }
                    className={clsx(
                      BOTON_ADMIN_BASE,
                      BOTON_ADMIN_VARIANTE.secundario,
                      TAMANO_BOTON_ADMIN.pequeno,
                    )}
                  >
                    <Clipboard size={15} strokeWidth={1.8} />
                    Copiar enlace
                  </button>
                  <a
                    href={codigo.enlace}
                    target="_blank"
                    rel="noreferrer"
                    className={clsx(
                      BOTON_ADMIN_BASE,
                      BOTON_ADMIN_VARIANTE.primario,
                      TAMANO_BOTON_ADMIN.pequeno,
                    )}
                  >
                    <ExternalLink size={15} strokeWidth={1.8} />
                    Abrir Telegram
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <ol className="mt-gap-md grid grid-cols-1 gap-gap-sm sm:grid-cols-3">
              {[
                "Genera el código aquí.",
                "Ábrelo en Telegram; el bot te saluda.",
                "Vuelve y actualiza: el chat aparece abajo.",
              ].map((paso, i) => (
                <li
                  key={paso}
                  className="flex gap-gap-sm rounded-xl border border-ink/5 bg-sand/40 p-gap-sm"
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-verde-400 font-lv-display text-meta font-bold text-verde-950">
                    {i + 1}
                  </span>
                  <span className="text-small text-ink-soft/85">{paso}</span>
                </li>
              ))}
            </ol>
          )}

          <p className="mt-gap-sm flex items-start gap-2 text-meta text-ink-soft/70">
            <ShieldCheck size={15} strokeWidth={1.8} className="mt-[1px] shrink-0" />
            El código se genera con tu sesión, no con la clave de API. Ni el
            token del bot ni los datos de los chats se enseñan en esta pantalla.
          </p>
        </TarjetaAdmin>

        <TarjetaAdmin>
          <h2 className="font-lv-display text-body font-semibold text-ink">
            Alertas que llegan solas
          </h2>
          <ul className="mt-gap-sm flex flex-col gap-gap-sm">
            {[
              {
                icono: Activity,
                titulo: "Fallos con detalle",
                texto:
                  "Servidor, peticiones y cliente: ruta, mensaje, plataforma y pila. Un mismo fallo se agrupa cinco minutos para no inundar el chat.",
              },
              {
                icono: BellRing,
                titulo: "Solicitudes nuevas",
                texto:
                  "Altas de negocios, proyectos, tickets de soporte y pagos por confirmar.",
              },
              {
                icono: HelpCircle,
                titulo: "El panel, por chat",
                texto:
                  "Todo lo que se consulta se puede pedir escribiendo o tocando un botón.",
              },
            ].map((item) => (
              <li key={item.titulo} className="flex gap-gap-sm">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-verde-50 text-verde-700">
                  <item.icono size={17} strokeWidth={1.8} />
                </span>
                <span>
                  <span className="block font-lv-display text-small font-semibold text-ink">
                    {item.titulo}
                  </span>
                  <span className="block text-meta text-ink-soft/75">
                    {item.texto}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </TarjetaAdmin>
      </div>

      <TarjetaAdmin>
        <div className="flex flex-wrap items-baseline justify-between gap-gap-sm">
          <div>
            <h2 className="font-lv-display text-body font-semibold text-ink">
              Chats vinculados
            </h2>
            <p className="mt-1 text-small text-ink-soft/75">
              Cada chat recibe las alertas y puede consultar el panel. Revocar
              corta ambas cosas en el acto.
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.refresh()}
            className={clsx(
              BOTON_ADMIN_BASE,
              BOTON_ADMIN_VARIANTE.secundario,
              TAMANO_BOTON_ADMIN.pequeno,
            )}
          >
            <RefreshCw size={15} strokeWidth={1.8} />
            Actualizar
          </button>
        </div>

        {estado.vinculos.length === 0 ? (
          <p className="mt-gap-md rounded-xl border border-dashed border-ink/15 bg-sand/40 px-gap-md py-gap-lg text-center text-small text-ink-soft/75">
            Todavía no hay ningún chat de administración. Genera un código y
            ábrelo desde el móvil.
          </p>
        ) : (
          <div className="mt-gap-sm flex flex-col divide-y divide-ink/5">
            {estado.vinculos.map((vinculo) => (
              <div
                key={vinculo.id}
                className="flex flex-wrap items-center gap-gap-sm py-gap-sm"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-verde-50 text-verde-700">
                  <Smartphone size={18} strokeWidth={1.8} />
                </span>
                <div className="min-w-0 flex-1 basis-[180px]">
                  <p className="font-lv-display text-small font-semibold text-ink">
                    {vinculo.nombre}
                    <span className="ml-2 font-mono text-meta font-normal text-ink-soft/60">
                      {chatCorto(vinculo.chatId)}
                    </span>
                  </p>
                  <p className="break-all text-meta text-ink-soft/75">
                    {vinculo.email} · vinculado el {fechaDe(vinculo.creadoEn)} ·
                    último uso {fechaDe(vinculo.ultimoUsoEn)}
                  </p>
                </div>
                <ChapitaEstado tono="ok" punto={false}>
                  Activo
                </ChapitaEstado>
                <button
                  type="button"
                  onClick={() => void revocar(vinculo.id)}
                  disabled={revocando === vinculo.id}
                  className={clsx(
                    BOTON_ADMIN_BASE,
                    BOTON_ADMIN_VARIANTE.peligro,
                    TAMANO_BOTON_ADMIN.pequeno,
                  )}
                >
                  <Trash2 size={15} strokeWidth={1.8} />
                  {revocando === vinculo.id ? "Revocando…" : "Revocar"}
                </button>
              </div>
            ))}
          </div>
        )}
      </TarjetaAdmin>

      <section aria-labelledby="capacidades-agente">
        <div className="mb-gap-sm flex items-baseline justify-between gap-gap-sm">
          <div>
            <h2
              id="capacidades-agente"
              className="font-lv-display text-body font-semibold text-ink"
            >
              Lo que puedes consultar
            </h2>
            <p className="mt-1 text-small text-ink-soft/75">
              Escribe el comando o toca un botón. También entiende frases como
              «pendientes» o «cómo va el dinero».
            </p>
          </div>
          <span className="hidden items-center gap-2 text-meta text-ink-soft/60 sm:inline-flex">
            <Check size={14} strokeWidth={2} />
            Mismo bot, otro modo
          </span>
        </div>

        <div className="grid grid-cols-1 gap-gap-sm md:grid-cols-2 xl:grid-cols-4">
          {GRUPOS.map((grupo) => (
            <TarjetaAdmin key={grupo.titulo} className="flex flex-col gap-gap-sm">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-full bg-verde-50 text-verde-700">
                  <grupo.icono size={16} strokeWidth={1.8} />
                </span>
                <h3 className="font-lv-display text-small font-semibold text-ink">
                  {grupo.titulo}
                </h3>
              </div>
              <ul className="flex flex-col gap-gap-xs">
                {grupo.items.map((item) => (
                  <li key={item.comando} className="text-meta text-ink-soft/80">
                    <code className="mr-1 rounded bg-sand px-[5px] py-[1px] font-mono text-[11px] font-semibold text-ink">
                      {item.comando}
                    </code>
                    {item.texto}
                  </li>
                ))}
              </ul>
            </TarjetaAdmin>
          ))}
        </div>
      </section>

      <TarjetaAdmin className="flex flex-wrap items-center justify-between gap-gap-sm">
        <div className="flex items-start gap-gap-sm">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-verde-50 text-verde-700">
            <Users size={17} strokeWidth={1.8} />
          </span>
          <div>
            <p className="font-lv-display text-small font-semibold text-ink">
              Un vínculo por persona, un chat por vínculo
            </p>
            <p className="text-meta text-ink-soft/75">
              Si otra persona necesita el agente, vincula su propio chat. Así
              cada alerta y cada consulta quedan atribuidas a una cuenta.
            </p>
          </div>
        </div>
        <a
          href="/admin/diagnostico"
          className={clsx(
            BOTON_ADMIN_BASE,
            BOTON_ADMIN_VARIANTE.secundario,
            TAMANO_BOTON_ADMIN.pequeno,
          )}
        >
          <Receipt size={15} strokeWidth={1.8} />
          Ver Diagnóstico
          <ArrowRight size={15} strokeWidth={1.8} />
        </a>
      </TarjetaAdmin>
    </div>
  );
}
