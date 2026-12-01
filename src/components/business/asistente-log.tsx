"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { History, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { ACCIONES_LOG, labelDeAccion } from "@/lib/asistente-log";
import { BotonSecundario, BotonTexto } from "@/components/business/ui/botones";
import { Chapita, TarjetaAjuste } from "@/components/business/ui/tarjeta";
import { INPUT_NATIVO_ANILLO } from "@/components/business/ui/clases";

/**
 * El historial del asistente: qué cambió, desde qué chat y si se deshizo.
 *
 * Existe por el sello: `asistente_log` guardaba cada cambio pero no había dónde
 * leerlo, así que un sello regalado por error no se podía ni ver. La tarjeta no
 * decide nada —pide a `/api/places/[id]/asistente-log` y pinta—; el permiso y
 * los filtros los resuelve la ruta.
 *
 * `antes` y `despues` son estados guardados, no frases: se enseñan como
 * `clave: valor` para que se lea qué había y qué quedó sin inventar un relato
 * que la fila no dice.
 *
 * Los filtros son de un solo valor a propósito: el dueño entra a mirar «qué
 * sellos di» o «qué pasó el martes», no a cruzar condiciones. Cada cambio de
 * filtro vuelve a la primera página, porque quedarse en la 4 de una lista nueva
 * enseña una pantalla vacía que parece un fallo.
 */
interface Registro {
  id: string;
  accion: string;
  via: string;
  chatId: string;
  mensaje: string | null;
  antes: unknown;
  despues: unknown;
  pendiente: boolean;
  deshechoEn: string | null;
  ts: string;
}

interface Respuesta {
  registros: Registro[];
  total: number;
  pagina: number;
  porPagina: number;
}

/** Hora de Cuba, sin importar dónde esté el servidor ni quien mira. */
const FECHA = new Intl.DateTimeFormat("es-CU", {
  timeZone: "America/Havana",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const MAX_CAMPOS = 6;

/**
 * Un valor del log como texto corto.
 *
 * Los estados son objetos con algún producto dentro (`antes.item`), así que la
 * profundidad se corta a dos: más abajo solo saldrían campos que nadie lee en
 * una lista. Lo vacío se descarta en vez de pintarse como `null`.
 */
function textoDe(valor: unknown, profundidad = 0): string {
  if (valor === null || valor === undefined || valor === "") return "";
  if (typeof valor === "string") return valor;
  if (typeof valor === "number" || typeof valor === "boolean") return String(valor);

  if (Array.isArray(valor)) {
    const dentro = valor
      .slice(0, 3)
      .map((v) => textoDe(v, profundidad + 1))
      .filter(Boolean);
    const resto = valor.length > 3 ? ` y ${valor.length - 3} más` : "";
    return dentro.length > 0 ? `${dentro.join(", ")}${resto}` : "";
  }

  if (typeof valor === "object") {
    if (profundidad >= 2) return "";
    return Object.entries(valor as Record<string, unknown>)
      .map(([clave, v]) => {
        const texto = textoDe(v, profundidad + 1);
        return texto ? `${clave}: ${texto}` : "";
      })
      .filter(Boolean)
      .slice(0, MAX_CAMPOS)
      .join(" · ");
  }

  return "";
}

/** Un filtro de la fila: se toca para elegir, se vuelve a tocar para ver todo. */
function FiltroChip({
  activo,
  onClick,
  children,
}: {
  activo: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={cn(
        "inline-flex cursor-pointer items-center rounded-full border px-[10px] py-[5px] font-lv-display text-meta font-semibold transition-colors duration-500 ease-outquint",
        activo
          ? "border-verde-200 bg-verde-50 text-verde-700"
          : "border-ink/10 bg-white text-ink-soft/75 hover:bg-sand",
      )}
    >
      {children}
    </button>
  );
}

export function AsistenteLog({ placeId }: { placeId: string }) {
  const [accion, setAccion] = useState<string | null>(null);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [pagina, setPagina] = useState(0);

  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);

    const params = new URLSearchParams();
    if (accion) params.set("accion", accion);
    if (desde) params.set("desde", desde);
    if (hasta) params.set("hasta", hasta);
    if (pagina > 0) params.set("pagina", String(pagina));
    const consulta = params.toString();

    try {
      const res = await fetch(
        `/api/places/${encodeURIComponent(placeId)}/asistente-log${
          consulta ? `?${consulta}` : ""
        }`,
      );
      if (!res.ok) {
        setError("No pude leer el historial. Prueba otra vez.");
        return;
      }
      setDatos((await res.json()) as Respuesta);
    } catch {
      setError("No pude leer el historial. Prueba otra vez.");
    } finally {
      setCargando(false);
    }
  }, [placeId, accion, desde, hasta, pagina]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const hayFiltros = Boolean(accion || desde || hasta);
  const total = datos?.total ?? 0;
  const porPagina = datos?.porPagina ?? 25;
  const mostrados = datos?.registros.length ?? 0;
  const primero = mostrados > 0 ? pagina * porPagina + 1 : 0;
  const ultimo = pagina * porPagina + mostrados;
  const haySiguiente = ultimo < total;

  const limpiar = useCallback(() => {
    setAccion(null);
    setDesde("");
    setHasta("");
    setPagina(0);
  }, []);

  return (
    <TarjetaAjuste
      icono={History}
      titulo="Lo que hizo el asistente"
      estado={
        datos ? (
          <Chapita tono="neutra">
            {total} {total === 1 ? "registro" : "registros"}
          </Chapita>
        ) : undefined
      }
      apoyo="Cada cambio del bot queda aquí: qué se cambió, desde qué chat y si se deshizo."
    >
      <div className="mt-gap-md flex flex-col gap-gap-sm">
        {/* Filtros: la acción primero, que es lo que se busca el 90 % de las
            veces, y el rango de días detrás. */}
        <div className="flex flex-wrap items-center gap-gap-xs">
          <FiltroChip
            activo={accion === null}
            onClick={() => {
              setAccion(null);
              setPagina(0);
            }}
          >
            Todas
          </FiltroChip>
          {ACCIONES_LOG.map((opcion) => (
            <FiltroChip
              key={opcion.clave}
              activo={accion === opcion.clave}
              onClick={() => {
                setAccion(accion === opcion.clave ? null : opcion.clave);
                setPagina(0);
              }}
            >
              {opcion.label}
            </FiltroChip>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-gap-sm">
          <label className="flex flex-col gap-[3px] text-meta font-medium text-ink-soft/75">
            Desde
            <span className="block w-[10rem]">
              <input
                type="date"
                value={desde}
                max={hasta || undefined}
                onChange={(evento) => {
                  setDesde(evento.target.value);
                  setPagina(0);
                }}
                className={INPUT_NATIVO_ANILLO}
              />
            </span>
          </label>
          <label className="flex flex-col gap-[3px] text-meta font-medium text-ink-soft/75">
            Hasta
            <span className="block w-[10rem]">
              <input
                type="date"
                value={hasta}
                min={desde || undefined}
                onChange={(evento) => {
                  setHasta(evento.target.value);
                  setPagina(0);
                }}
                className={INPUT_NATIVO_ANILLO}
              />
            </span>
          </label>
          {hayFiltros && (
            <BotonTexto onClick={limpiar} className="h-11 px-gap-xs">
              Quitar filtros
            </BotonTexto>
          )}
        </div>

        {error && (
          <p className="rounded-xl border border-lv-amber/40 bg-lv-amber/10 px-3 py-[7px] text-meta font-medium text-ink">
            {error}
          </p>
        )}

        {datos === null && !error && (
          <p className="text-small text-ink-soft/75">Leyendo el historial…</p>
        )}

        {datos !== null && mostrados === 0 && (
          <p className="text-small text-ink-soft/75">
            {hayFiltros
              ? "No hay nada con esos filtros. Prueba con otro rango o quítalos."
              : "Todavía no hay nada. En cuanto uses el bot, lo que cambie aparecerá aquí."}
          </p>
        )}

        {datos !== null && mostrados > 0 && (
          <ul className="flex flex-col">
            {datos.registros.map((registro) => {
              const antes = textoDe(registro.antes);
              const despues = textoDe(registro.despues);
              return (
                <li
                  key={registro.id}
                  className="border-t border-ink/5 py-gap-sm first:border-t-0 first:pt-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-gap-xs">
                    <span className="flex flex-wrap items-center gap-gap-xs text-small font-medium text-ink">
                      {labelDeAccion(registro.accion)}
                      {registro.pendiente && (
                        <Chapita tono="ambar">Sin aplicar</Chapita>
                      )}
                      {registro.deshechoEn && (
                        <Chapita tono="neutra">Deshecho</Chapita>
                      )}
                    </span>
                    <time
                      dateTime={registro.ts}
                      className="font-lv-display text-meta text-ink-soft/60"
                    >
                      {FECHA.format(new Date(registro.ts))}
                    </time>
                  </div>

                  <p className="mt-[3px] text-meta text-ink-soft/75">
                    Chat {registro.chatId} · {registro.via}
                    {registro.mensaje ? ` · «${registro.mensaje}»` : ""}
                  </p>

                  {antes && (
                    <p className="mt-[3px] text-meta text-ink-soft/75">
                      Antes: {antes}
                    </p>
                  )}
                  {despues && (
                    <p className="mt-[3px] text-meta text-ink">
                      Después: {despues}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-between gap-gap-sm border-t border-ink/5 pt-gap-sm">
          <p className="text-meta text-ink-soft/75">
            {mostrados > 0
              ? `${primero}–${ultimo} de ${total}`
              : hayFiltros
                ? "Sin resultados"
                : "Sin registros"}
          </p>
          <div className="flex items-center gap-gap-xs">
            <BotonSecundario
              onClick={() => void cargar()}
              disabled={cargando}
              alto="md"
            >
              <RefreshCw
                size={15}
                strokeWidth={1.8}
                className={cn(cargando && "animate-spin")}
              />
              {cargando ? "Actualizando…" : "Actualizar"}
            </BotonSecundario>
            <BotonSecundario
              onClick={() => setPagina((p) => Math.max(0, p - 1))}
              disabled={cargando || pagina === 0}
              alto="md"
            >
              Anterior
            </BotonSecundario>
            <BotonSecundario
              onClick={() => setPagina((p) => p + 1)}
              disabled={cargando || !haySiguiente}
              alto="md"
            >
              Siguiente
            </BotonSecundario>
          </div>
        </div>
      </div>
    </TarjetaAjuste>
  );
}
