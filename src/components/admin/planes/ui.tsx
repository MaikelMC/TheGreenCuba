"use client";

import { useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, Check, Info, Search } from "lucide-react";

import type { UsoNegocio } from "@/lib/catalogo-cambios";
import type { AlertaCatalogo } from "@/lib/catalogo-reglas";
import { textoCup, type Catalogo, type Funcion } from "@/lib/plans";
import { cn } from "@/lib/utils";

/**
 * Lo compartido por las pestañas de `/admin/planes`: campos, chapitas, tarjetas
 * y la vista previa. Están aquí y no repetidos en cada sección porque el mismo
 * precio tiene que verse igual en las cuatro.
 */

export const INPUT =
  "h-11 w-full rounded-xl border border-ink/10 bg-white px-4 text-body text-ink placeholder:text-ink-soft/75 outline-none transition-colors duration-500 ease-outquint focus:border-verde-400 focus:ring-2 focus:ring-verde-400/20 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-destructive/20";
export const LABEL = "font-lv-display text-meta font-semibold text-ink-soft/75";

/** Lo que cada pestaña recibe: el borrador y las herramientas para editarlo. */
export interface EditorApi {
  /** El catálogo guardado, para comparar. */
  cat: Catalogo;
  borrador: Catalogo;
  set: (fn: (d: Catalogo) => Catalogo) => void;
  /** El texto en edición de un número, o su valor actual. */
  numero: (id: string, valor: number) => string;
  escribirNumero: (
    id: string,
    texto: string,
    aplicar: (n: number) => void,
  ) => void;
  /** Vuelve a mostrar el valor del borrador (tras escribir el precio por código). */
  limpiarNumero: (id: string) => void;
  /** El campo tiene un texto que no es un precio válido. */
  malo: (id: string) => boolean;
  errorDe: (id: string) => ReactNode;
  uso: UsoNegocio[];
  alertas: AlertaCatalogo[];
}

/** Las alertas de una pieza concreta. */
export function alertasDe(
  alertas: readonly AlertaCatalogo[],
  tipo: AlertaCatalogo["pieza"]["tipo"],
  clave: string,
): AlertaCatalogo[] {
  return alertas.filter(
    (a) => a.pieza.tipo === tipo && a.pieza.clave === clave,
  );
}

export function Chapita({
  tono = "neutra",
  children,
}: {
  tono?: "ok" | "aviso" | "error" | "neutra";
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-meta font-semibold",
        tono === "ok" && "bg-verde-100 text-verde-950",
        tono === "aviso" && "bg-amber-50 text-amber-800",
        tono === "error" && "bg-destructive/10 text-destructive-ink",
        tono === "neutra" && "bg-sand text-ink-soft/75",
      )}
    >
      {children}
    </span>
  );
}

export function Tarjeta({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        "flex flex-col gap-gap-sm rounded-2xl border border-ink/5 bg-white p-gap-md",
        className,
      )}
    >
      {children}
    </section>
  );
}

/** Las alertas de una pieza, en ámbar o rojo y con lo que hay que hacer. */
export function Avisos({ alertas }: { alertas: readonly AlertaCatalogo[] }) {
  if (alertas.length === 0) return null;
  return (
    <ul className="flex flex-col gap-gap-xs">
      {alertas.map((a) => (
        <li
          key={a.id}
          className={cn(
            "flex items-start gap-gap-xs rounded-xl px-3 py-2 text-meta",
            a.gravedad === "error"
              ? "bg-destructive/5 text-destructive-ink"
              : "bg-amber-50/70 text-amber-900",
          )}
        >
          {a.gravedad === "error" ? (
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          ) : (
            <Info size={14} className="mt-0.5 shrink-0" />
          )}
          <span>
            {a.mensaje} <span className="opacity-80">{a.accion}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * El precio como lo lee el dueño: «3,5 USD/mes» con el CUP debajo.
 *
 * El CUP sale de la misma utilidad que el resto del sitio (`textoCup`), así que
 * la cifra de esta pantalla y la de la landing no pueden separarse.
 */
export function Precio({
  usd,
  cat,
  grande = false,
}: {
  usd: number;
  cat: Catalogo;
  grande?: boolean;
}) {
  return (
    <p className="flex flex-col">
      <span
        className={cn(
          "font-lv-display font-bold tabular-nums text-ink",
          grande ? "text-title" : "text-small",
        )}
      >
        {usd.toLocaleString("es-CU", { maximumFractionDigits: 2 })} USD
        <span className="text-meta font-normal text-ink-soft/60">/mes</span>
      </span>
      <span className="text-meta tabular-nums text-ink-soft/75">
        {textoCup(usd, cat)}
      </span>
    </p>
  );
}

/**
 * La tarjeta tal como la ve el dueño. No es un `iframe`: es la misma jerarquía
 * —nombre, precio, lema y lo que incluye— que la del landing y la de servicios.
 */
export function VistaPrevia({
  nombre,
  lema,
  usd,
  cat,
  incluye,
  extra,
}: {
  nombre: string;
  lema: string;
  usd: number;
  cat: Catalogo;
  incluye: readonly string[];
  extra?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-ink/10 bg-sand/30 p-gap-md">
      <p className="text-meta font-semibold uppercase tracking-wide text-verde-700">
        Así lo ve el dueño
      </p>
      <h4 className="mt-gap-xs font-lv-display text-body font-bold text-ink">
        {nombre || "Sin nombre"}
      </h4>
      <Precio usd={usd} cat={cat} />
      <p className="mt-gap-xs text-meta text-ink-soft/75">{lema}</p>
      {incluye.length > 0 && (
        <ul className="mt-gap-sm flex flex-col gap-1">
          {incluye.slice(0, 6).map((linea) => (
            <li
              key={linea}
              className="flex items-start gap-1.5 text-meta text-ink"
            >
              <Check size={13} className="mt-0.5 shrink-0 text-verde-600" />
              {linea}
            </li>
          ))}
          {incluye.length > 6 && (
            <li className="text-meta text-ink-soft/60">
              y {incluye.length - 6} más
            </li>
          )}
        </ul>
      )}
      {extra}
    </div>
  );
}

/** Un campo de precio con su CUP debajo y el error enlazado. */
export function CampoPrecio({
  id,
  etiqueta,
  api,
  usd,
  onCambio,
  maxAncho = true,
  nota,
}: {
  id: string;
  etiqueta: string;
  api: EditorApi;
  usd: number;
  onCambio: (n: number) => void;
  maxAncho?: boolean;
  /** Lo que va debajo, en vez de «X CUP al mes». */
  nota?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-gap-xs">
      <label htmlFor={id} className={LABEL}>
        {etiqueta}
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={0}
        step={0.5}
        value={api.numero(id, usd)}
        aria-invalid={api.malo(id)}
        aria-describedby={api.malo(id) ? `${id}-error` : undefined}
        onChange={(e) => api.escribirNumero(id, e.target.value, onCambio)}
        className={cn(
          INPUT,
          "cursor-text tabular-nums",
          maxAncho && "sm:max-w-[200px]",
        )}
      />
      {api.errorDe(id)}
      <p className="text-meta tabular-nums text-ink-soft/75">
        {nota ?? `${textoCup(usd, api.borrador)} al mes`}
      </p>
    </div>
  );
}

/**
 * Las funciones de una pieza: casillas con buscador, separadas en lo que ya
 * existe y lo que aún no. Las de «Próximamente» se pueden marcar, pero se ven
 * aparte y nunca cuentan como incluidas: es la regla del catálogo.
 */
export function SelectorFunciones({
  api,
  lista,
  onCambio,
  incluirGratis = false,
}: {
  api: EditorApi;
  lista: readonly Funcion[];
  onCambio: (siguiente: Funcion[]) => void;
  incluirGratis?: boolean;
}) {
  const [busca, setBusca] = useState("");
  const claves = useMemo(() => {
    const todas = (Object.keys(api.borrador.funciones) as Funcion[]).filter(
      (f) => incluirGratis || !api.borrador.gratis.includes(f),
    );
    const q = busca.trim().toLowerCase();
    if (!q) return todas;
    return todas.filter((f) =>
      api.borrador.funciones[f].texto.toLowerCase().includes(q),
    );
  }, [api.borrador.funciones, api.borrador.gratis, busca, incluirGratis]);

  const disponibles = claves.filter(
    (f) => api.borrador.funciones[f].disponible,
  );
  const proximas = claves.filter((f) => !api.borrador.funciones[f].disponible);

  const casilla = (clave: Funcion) => (
    <label
      key={clave}
      className="flex min-h-11 cursor-pointer items-start gap-gap-xs text-small text-ink"
    >
      <input
        type="checkbox"
        checked={lista.includes(clave)}
        onChange={(e) => {
          const dentro = e.target.checked;
          onCambio(
            dentro
              ? lista.includes(clave)
                ? [...lista]
                : [...lista, clave]
              : lista.filter((x) => x !== clave),
          );
        }}
        className="mt-[3px] size-4 shrink-0 accent-verde-500"
      />
      <span className="text-pretty">
        {api.borrador.funciones[clave].texto}
        {api.borrador.funciones[clave].beneficio ? (
          <span className="block text-meta text-ink-soft/60">
            {api.borrador.funciones[clave].beneficio}
          </span>
        ) : null}
      </span>
    </label>
  );

  return (
    <div className="flex flex-col gap-gap-sm">
      <label className="relative block">
        <span className="sr-only">Buscar función</span>
        <Search
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft/60"
        />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar una función…"
          className={cn(INPUT, "cursor-text pl-9")}
        />
      </label>

      {disponibles.length > 0 && (
        <div className="grid grid-cols-1 gap-gap-xs sm:grid-cols-2">
          {disponibles.map(casilla)}
        </div>
      )}

      {proximas.length > 0 && (
        <div className="flex flex-col gap-gap-xs rounded-xl bg-sand/60 p-gap-sm">
          <p className="text-meta font-semibold text-ink-soft/75">
            Próximamente · aún no se vende, se anuncia sin coste extra
          </p>
          <div className="grid grid-cols-1 gap-gap-xs sm:grid-cols-2">
            {proximas.map(casilla)}
          </div>
        </div>
      )}

      {claves.length === 0 && (
        <p className="text-meta text-ink-soft/75">Ninguna función coincide.</p>
      )}
    </div>
  );
}

/** Un campo de texto corto con su etiqueta. */
export function CampoTexto({
  id,
  etiqueta,
  valor,
  onCambio,
  placeholder,
}: {
  id: string;
  etiqueta: string;
  valor: string;
  onCambio: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="flex flex-col gap-gap-xs">
      <label htmlFor={id} className={LABEL}>
        {etiqueta}
      </label>
      <input
        id={id}
        value={valor}
        placeholder={placeholder}
        onChange={(e) => onCambio(e.target.value)}
        className={cn(INPUT, "cursor-text")}
      />
    </div>
  );
}
