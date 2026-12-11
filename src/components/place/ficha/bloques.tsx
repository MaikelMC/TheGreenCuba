import type { ReactNode } from "react";
import Image from "next/image";
import { Stamp, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { DIAS_CITA, FRANJAS_CITA, type DatoTira, type GrupoCarta } from "@/lib/ficha/bloques";
import type { PlaceMenu, PlacePhoto } from "@/lib/ficha/place-data";
import type { EspecialDelDia } from "@/lib/ficha/tipos";
import { formatPrecioItem, SinFoto } from "./catalogo";
import { iconoDeAtributo } from "./iconos-atributos";

/*
 * La biblioteca de bloques de la ficha (fase 3).
 *
 * Cada bloque recibe sus datos ya calculados (`src/lib/ficha/bloques.ts`) y la
 * ficha solo lo monta cuando hay algo que enseñar: aquí no se decide si sale,
 * solo cómo se ve. Mismas piezas que el resto de la ficha: tarjeta
 * `rounded-2xl border-ink/5 bg-white`, títulos de 20 px y tokens con su
 * versión oscura en `globals.css`.
 */

export const CARD =
  "flex flex-col gap-[10px] rounded-2xl border border-ink/5 bg-white p-gap-md";
export const H2 = "font-lv-display text-[20px] font-semibold text-ink";
export const LINK =
  "inline-flex min-h-11 items-center px-[4px] font-lv-display text-small font-semibold text-verde-700 transition-colors duration-500 ease-outquint hover:text-verde-600";
const ETIQUETA =
  "font-lv-display text-meta font-semibold uppercase tracking-[0.06em] text-verde-700";

function Icono({
  nombre,
  size = 20,
  className,
}: {
  nombre: string;
  size?: number;
  className?: string;
}) {
  const Componente: LucideIcon | null = iconoDeAtributo(nombre);
  if (!Componente) return null;
  return (
    <Componente
      aria-hidden
      size={size}
      strokeWidth={1.8}
      className={cn("shrink-0", className)}
    />
  );
}

/** Encabezado de sección: título a la izquierda y, si hay, el enlace a su pestaña. */
export function Seccion({
  titulo,
  enlace,
  children,
  className,
}: {
  titulo: string;
  enlace?: { texto: string; onClick: () => void };
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-[10px]", className)}>
      <div className="flex items-center justify-between gap-gap-sm">
        <h2 className={H2}>{titulo}</h2>
        {enlace && (
          <button type="button" onClick={enlace.onClick} className={LINK}>
            {enlace.texto}
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

/** Tres datos en columnas: icono, etiqueta y valor. */
export function TiraClave({ datos }: { datos: readonly DatoTira[] }) {
  return (
    <div
      className="grid divide-x divide-ink/5 rounded-2xl border border-ink/5 bg-white py-gap-sm"
      style={{ gridTemplateColumns: `repeat(${datos.length}, minmax(0, 1fr))` }}
    >
      {datos.map((d) => (
        <div
          key={d.etiqueta}
          className="flex flex-col items-center gap-[4px] px-gap-xs text-center"
        >
          <Icono nombre={d.icono} className="text-verde-600" />
          <span className="text-meta text-ink-soft/75">{d.etiqueta}</span>
          <span className="font-lv-display text-small font-semibold text-ink">
            {d.valor}
          </span>
        </div>
      ))}
    </div>
  );
}

/** El especial del día publicado, para comer en el local. */
export function EspecialDeHoy({ especial }: { especial: EspecialDelDia }) {
  return (
    <div className={cn(CARD, "border-verde-200 bg-verde-50")}>
      <span className={ETIQUETA}>Especial de hoy</span>
      <div className="flex items-baseline justify-between gap-gap-sm">
        <h3 className="font-lv-display text-h3 font-semibold text-ink">
          {especial.titulo}
        </h3>
        {especial.precio.trim() && (
          <span className="shrink-0 font-lv-display text-body font-semibold text-verde-700">
            {especial.precio} {especial.moneda}
          </span>
        )}
      </div>
      {especial.descripcion?.trim() && (
        <p className="text-[15px] leading-snug text-ink-soft/75">
          {especial.descripcion}
        </p>
      )}
    </div>
  );
}

/**
 * «Esta noche»: el especial del día de un local de noche. No hay cartelera
 * semanal en producción, así que es lo único que se anuncia.
 */
export function EstaNoche({
  especial,
  entrada,
}: {
  especial: EspecialDelDia;
  entrada?: string | null;
}) {
  const precio = especial.precio.trim()
    ? `${especial.precio} ${especial.moneda}`
    : null;
  return (
    <div className="flex flex-col gap-[10px] rounded-2xl border border-verde-300/20 bg-ink p-gap-md text-white">
      <span className="font-lv-display text-meta font-semibold uppercase tracking-[0.06em] text-verde-300">
        Esta noche
      </span>
      <h3 className="font-lv-display text-h3 font-semibold text-white">
        {especial.titulo}
      </h3>
      {especial.descripcion?.trim() && (
        <p className="text-[15px] leading-snug text-white/75">
          {especial.descripcion}
        </p>
      )}
      {(entrada || precio) && (
        <span className="font-lv-display text-small font-semibold text-white">
          Entrada {entrada || precio}
        </span>
      )}
    </div>
  );
}

/** Cuadrícula de dos columnas con icono y texto («Terraza», «Tiene planta»…). */
export function Atributos({
  titulo,
  items,
}: {
  titulo: string;
  items: readonly { label: string; icono: string }[];
}) {
  return (
    <Seccion titulo={titulo}>
      <ul className="grid grid-cols-2 gap-gap-xs">
        {items.map((a) => (
          <li
            key={a.label}
            className="flex min-h-12 items-center gap-[10px] rounded-xl border border-ink/5 bg-white px-gap-sm text-small font-semibold text-ink"
          >
            <Icono nombre={a.icono} size={18} className="text-verde-600" />
            {a.label}
          </li>
        ))}
      </ul>
    </Seccion>
  );
}

/** Entrada, vestimenta, edad mínima y pagos, de dos en dos. */
export function AntesDeIr({ datos }: { datos: readonly DatoTira[] }) {
  return (
    <Seccion titulo="Antes de ir">
      <ul className="grid grid-cols-2 gap-gap-xs">
        {datos.map((d) => (
          <li
            key={d.etiqueta}
            className="flex flex-col gap-[4px] rounded-xl border border-ink/5 bg-white p-gap-sm"
          >
            <Icono nombre={d.icono} size={18} className="text-verde-600" />
            <span className="text-meta text-ink-soft/75">{d.etiqueta}</span>
            <span className="font-lv-display text-small font-semibold text-ink">
              {d.valor}
            </span>
          </li>
        ))}
      </ul>
    </Seccion>
  );
}

/** Recoger en tienda y a domicilio, con su detalle. */
export function ComoComprar({
  opciones,
}: {
  opciones: readonly { icono: string; titulo: string; detalle: string }[];
}) {
  return (
    <Seccion titulo="Cómo comprar">
      <div className="grid grid-cols-2 gap-gap-xs">
        {opciones.map((o) => (
          <div
            key={o.titulo}
            className="flex flex-col gap-[4px] rounded-2xl border border-ink/5 bg-white p-gap-sm"
          >
            <Icono nombre={o.icono} className="text-verde-600" />
            <span className="font-lv-display text-small font-semibold text-ink">
              {o.titulo}
            </span>
            <span className="text-meta leading-snug text-ink-soft/75">
              {o.detalle}
            </span>
          </div>
        ))}
      </div>
    </Seccion>
  );
}

/** Los equipos que el taller repara. */
export function QueReparamos({
  equipos,
}: {
  equipos: readonly { clave: string; label: string; icono: string }[];
}) {
  return (
    <Seccion titulo="Qué reparamos">
      <ul className="grid grid-cols-3 gap-gap-xs">
        {equipos.map((e) => (
          <li
            key={e.clave}
            className="flex flex-col items-center gap-[6px] rounded-xl border border-ink/5 bg-white px-[6px] py-gap-sm text-center text-meta font-semibold text-ink"
          >
            <Icono nombre={e.icono} size={22} className="text-verde-600" />
            {e.label}
          </li>
        ))}
      </ul>
    </Seccion>
  );
}

/** Filas «servicio ····· desde precio», con la nota de que no es el precio final. */
export function PreciosOrientativos({
  filas,
  enlace,
}: {
  filas: readonly { nombre: string; precio: string }[];
  enlace?: { texto: string; onClick: () => void };
}) {
  return (
    <Seccion titulo="Precios orientativos" enlace={enlace}>
      <div className={CARD}>
        <ul className="flex flex-col gap-[10px]">
          {filas.map((f) => (
            <li key={f.nombre} className="flex items-baseline gap-gap-xs">
              <span className="text-[15px] text-ink">{f.nombre}</span>
              <span
                aria-hidden
                className="min-w-gap-sm flex-1 translate-y-[-4px] border-b border-dotted border-ink/15"
              />
              <span className="shrink-0 font-lv-display text-small font-semibold text-ink">
                {f.precio}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-meta text-ink-soft/75">
          El precio final se da después de revisar el equipo.
        </p>
      </div>
    </Seccion>
  );
}

/** Pares de fotos antes y después, con su línea. */
export function AntesDespues({
  pares,
  titulo = "Antes y después",
  enlace,
}: {
  pares: readonly { antes: string; despues: string; texto: string }[];
  titulo?: string;
  enlace?: { texto: string; onClick: () => void };
}) {
  return (
    <Seccion titulo={titulo} enlace={enlace}>
      {pares.map((p, i) => (
        <figure key={`${p.antes}-${i}`} className={CARD}>
          <div className="grid grid-cols-2 gap-1 overflow-hidden rounded-xl">
            {(
              [
                ["Antes", p.antes],
                ["Después", p.despues],
              ] as const
            ).map(([etiqueta, url]) => (
              <div key={etiqueta} className="relative aspect-square bg-sand-deep">
                <Image
                  src={url}
                  alt={`${etiqueta}: ${p.texto}`}
                  fill
                  sizes="200px"
                  className="object-cover"
                  loading="lazy"
                />
                <span className="absolute left-[6px] top-[6px] rounded-full bg-ink/55 px-[8px] py-[2px] font-lv-display text-meta font-semibold text-white">
                  {etiqueta}
                </span>
              </div>
            ))}
          </div>
          {p.texto.trim() && (
            <figcaption className="text-small text-ink">{p.texto}</figcaption>
          )}
        </figure>
      ))}
    </Seccion>
  );
}

/** La carta en texto: «nombre ····· precio», con descripción y por categorías. */
export function CartaTexto({
  grupos,
  titulo,
  subtitulo,
  enlace,
}: {
  grupos: readonly GrupoCarta[];
  titulo: string;
  subtitulo?: string;
  enlace?: { texto: string; onClick: () => void };
}) {
  return (
    <Seccion titulo={titulo} enlace={enlace}>
      {subtitulo && (
        <p className="-mt-[6px] text-small text-ink-soft/75">{subtitulo}</p>
      )}
      <div className={cn(CARD, "gap-gap-sm")}>
        {grupos.map((g) => (
          <div key={g.categoria ?? "-"} className="flex flex-col gap-[10px]">
            {g.categoria && grupos.length > 1 && (
              <h3 className="font-lv-display text-meta font-semibold uppercase tracking-[0.06em] text-ink-soft/75">
                {g.categoria}
              </h3>
            )}
            <ul className="flex flex-col gap-[10px]">
              {g.items.map((item, i) => (
                <li key={item.id ?? `${item.name}-${i}`}>
                  <div className="flex items-baseline gap-gap-xs">
                    <span className="text-[15px] font-semibold text-ink">
                      {item.name}
                    </span>
                    <span
                      aria-hidden
                      className="min-w-gap-sm flex-1 translate-y-[-4px] border-b border-dotted border-ink/15"
                    />
                    <span className="shrink-0 font-lv-display text-small font-semibold text-ink">
                      {formatPrecioItem(item)}
                    </span>
                  </div>
                  {item.description?.trim() && (
                    <p className="text-meta leading-snug text-ink-soft/75">
                      {item.description}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Seccion>
  );
}

/** Lista simple de la ficha básica: foto o icono, nombre, línea y precio. */
export function LoQueOfrecemos({
  items,
  generico,
}: {
  items: readonly PlaceMenu[];
  generico: LucideIcon;
}) {
  return (
    <Seccion titulo="Lo que ofrecemos">
      <ul className={cn(CARD, "gap-0 py-[6px]")}>
        {items.map((item, i) => {
          const precio = formatPrecioItem(item);
          return (
            <li
              key={item.id ?? `${item.name}-${i}`}
              className={cn(
                "flex min-h-14 items-center gap-gap-sm py-[8px]",
                i > 0 && "border-t border-ink/5",
              )}
            >
              <span className="relative size-11 shrink-0 overflow-hidden rounded-xl bg-sand-deep">
                {item.image ? (
                  <Image
                    src={item.image}
                    alt=""
                    fill
                    sizes="44px"
                    className="object-cover"
                    loading="lazy"
                  />
                ) : (
                  <SinFoto nombre={item.name} generico={generico} size={20} className="size-full" />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-semibold text-ink">
                  {item.name}
                </span>
                {item.description?.trim() && (
                  <span className="truncate text-meta text-ink-soft/75">
                    {item.description}
                  </span>
                )}
              </span>
              {precio && (
                <span className="shrink-0 font-lv-display text-small font-semibold text-ink">
                  {precio}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Seccion>
  );
}

/**
 * La tarjeta de sellos del negocio. Se activa al hacer el pedido con el
 * teléfono (es lo que ya hace el carrito), así que aquí no hay botón aparte.
 */
export function TarjetaSellos({
  nombre,
  metaSellos,
  premio,
}: {
  nombre: string;
  metaSellos: number;
  premio: string;
}) {
  const sellos = Math.min(metaSellos, 10);
  return (
    <div className={CARD}>
      <div className="flex items-center gap-[10px]">
        <Stamp size={20} strokeWidth={1.8} className="text-verde-600" />
        <h3 className="font-lv-display text-body font-semibold text-ink">
          {nombre}
        </h3>
      </div>
      <div aria-hidden className="flex flex-wrap gap-[6px]">
        {Array.from({ length: sellos }, (_, i) => (
          <span
            key={i}
            className="size-6 rounded-full border border-dashed border-verde-300 bg-verde-50"
          />
        ))}
      </div>
      <p className="text-small text-ink">
        {metaSellos} sellos: <span className="font-semibold">{premio}</span>
      </p>
      <p className="text-meta text-ink-soft/75">
        Se activa con tu teléfono al hacer el pedido.
      </p>
    </div>
  );
}

/** Una foto grande y dos pequeñas, con «Ver las N». */
export function MosaicoFotos({
  titulo,
  fotos,
  total,
  onVer,
}: {
  titulo: string;
  fotos: readonly PlacePhoto[];
  total: number;
  onVer: () => void;
}) {
  return (
    <Seccion titulo={titulo} enlace={{ texto: `Ver las ${total}`, onClick: onVer }}>
      <div
        className={cn(
          "grid h-[220px] gap-1 overflow-hidden rounded-2xl",
          fotos.length > 1 ? "grid-cols-[2fr_1fr] grid-rows-2" : "grid-cols-1",
        )}
      >
        {fotos.map((foto, i) => (
          <button
            key={`${foto.url}-${i}`}
            type="button"
            onClick={onVer}
            aria-label={`Ver foto ${i + 1} de ${total}`}
            className={cn(
              "relative bg-sand-deep",
              i === 0 && fotos.length > 1 && "row-span-2",
              i === 1 && fotos.length === 2 && "row-span-2",
            )}
          >
            <Image
              src={foto.url!}
              alt={foto.alt || ""}
              fill
              sizes={i === 0 ? "300px" : "150px"}
              className="object-cover"
              loading="lazy"
            />
          </button>
        ))}
      </div>
    </Seccion>
  );
}

/** «¿Qué día te viene bien?» y «¿A qué hora más o menos?» de la cita. */
export function CuandoCita({
  dia,
  franja,
  onDia,
  onFranja,
}: {
  dia: string | null;
  franja: string | null;
  onDia: (v: string) => void;
  onFranja: (v: string) => void;
}) {
  const grupo = (
    titulo: string,
    opciones: readonly string[],
    valor: string | null,
    onElegir: (v: string) => void,
  ) => (
    <div role="group" aria-label={titulo} className="flex flex-col gap-[8px]">
      <h3 className="font-lv-display text-body font-semibold text-ink">{titulo}</h3>
      <div className="flex flex-wrap gap-[8px]">
        {opciones.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={valor === o}
            onClick={() => onElegir(o)}
            className={cn(
              "h-10 rounded-full border px-gap-md font-lv-display text-small font-semibold transition-colors",
              valor === o
                ? "border-verde-200 bg-verde-50 text-verde-700"
                : "border-ink/15 bg-white text-ink hover:border-verde-300",
            )}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <div className={cn(CARD, "mt-gap-md")}>
      {grupo("¿Qué día te viene bien?", DIAS_CITA, dia, onDia)}
      {grupo("¿A qué hora más o menos?", FRANJAS_CITA, franja, onFranja)}
    </div>
  );
}
