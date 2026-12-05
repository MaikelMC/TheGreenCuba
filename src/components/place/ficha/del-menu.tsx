"use client";

import Image from "next/image";
import { MessageCircle, ShoppingCart, type LucideIcon } from "lucide-react";
import { estaAgotado } from "@/lib/disponibilidad";
import type { PlaceMenu } from "@/lib/ficha/place-data";
import { hrefCitaServicio } from "@/lib/reserva";
import { cn } from "@/lib/utils";
import { MarcaAgregos } from "@/components/menu/marca-agregos";
import { SinFoto, formatPrecioItem } from "./catalogo";

const BTN_LINK =
  "inline-flex min-h-11 items-center px-[4px] font-lv-display text-small font-semibold text-verde-700 transition-colors duration-500 ease-outquint hover:text-verde-600";

/**
 * «Del menú» en la pestaña Todo, como la demo de Yoyi: los primeros productos
 * disponibles en una tira que se desliza a los lados.
 *
 * Con carrito, cada tarjeta suma uno al mismo pedido que la lista completa y
 * dice cuántos lleva. Sin carrito, la tarjeta lleva a la pestaña del catálogo.
 */
export function DelMenu({
  items,
  titulo,
  carrito,
  onAgregar,
  onVerTodo,
  onVerProducto,
  whatsappCita,
  generico,
  className,
}: {
  items: PlaceMenu[];
  titulo: string;
  carrito?: Record<string, number>;
  onAgregar?: (id: string) => void;
  onVerTodo: () => void;
  onVerProducto?: (item: PlaceMenu) => void;
  /** Si llega, cada servicio reserva por WhatsApp en vez de añadirse al pedido. */
  whatsappCita?: string;
  /** Icono de respaldo para productos sin foto (tijeras en barbería). */
  generico?: LucideIcon;
  className?: string;
}) {
  const ahora = Date.now();
  const visibles = items
    .filter((item) => !estaAgotado(item, ahora))
    .slice(0, 8);
  if (visibles.length === 0) return null;

  return (
    <section className={cn("flex min-w-0 flex-col gap-[10px]", className)}>
      <div className="flex items-center justify-between gap-gap-sm">
        <h2 className="font-lv-display text-[20px] font-semibold text-ink">
          {/^men[uú]$/i.test(titulo) ? "Del menú" : titulo}
        </h2>
        <button type="button" onClick={onVerTodo} className={BTN_LINK}>
          Ver {titulo.toLowerCase()}
        </button>
      </div>
      <div className="-mx-gutter flex gap-[10px] overflow-x-auto px-gutter [scrollbar-width:none]">
        {visibles.map((item, i) => {
          const precio = formatPrecioItem(item);
          const qty = item.id ? (carrito?.[item.id] ?? 0) : 0;
          const puedeAnadir = Boolean(carrito && onAgregar && item.id);
          const foto = (
            <div className="relative h-[104px] w-full overflow-hidden bg-sand-deep">
              {item.image ? (
                <Image
                  src={item.image}
                  alt={item.name}
                  fill
                  sizes="150px"
                  className="object-cover"
                  loading="lazy"
                />
              ) : (
                <SinFoto nombre={item.name} generico={generico} size={38} />
              )}
            </div>
          );
          return (
            <div
              key={item.id ?? `${item.name}-${i}`}
              className="flex w-[150px] shrink-0 flex-col overflow-hidden rounded-2xl border border-ink/5 bg-white"
            >
              {onVerProducto ? (
                <button
                  type="button"
                  onClick={() => onVerProducto(item)}
                  aria-label={`Ver ${item.name}`}
                  className="block cursor-zoom-in text-left"
                >
                  {foto}
                </button>
              ) : puedeAnadir ? (
                foto
              ) : (
                <button
                  type="button"
                  onClick={onVerTodo}
                  aria-label={`Ver ${item.name}`}
                  className="block"
                >
                  {foto}
                </button>
              )}
              <div className="flex flex-col gap-[4px] p-[10px]">
                <p className="text-small font-semibold text-ink [overflow-wrap:anywhere]">
                  {item.name}
                </p>
                {precio && (
                  <p className="text-[13px] text-ink-soft/75">{precio}</p>
                )}
                {item.admiteAgregos && <MarcaAgregos />}
                {whatsappCita ? (
                  <a
                    href={hrefCitaServicio(whatsappCita, item)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Reservar ${item.name}`}
                    className="mt-[4px] inline-flex h-10 items-center justify-center gap-[5px] rounded-full border border-verde-500 px-gap-sm font-lv-display text-meta font-semibold text-verde-700 transition-colors duration-300 hover:bg-verde-50 active:scale-95"
                  >
                    <MessageCircle size={14} strokeWidth={1.8} />
                    Reservar
                  </a>
                ) : puedeAnadir ? (
                  <button
                    type="button"
                    onClick={() => onAgregar!(item.id!)}
                    className="mt-[4px] inline-flex h-9 items-center justify-center gap-[5px] rounded-full border border-verde-200 bg-verde-50 font-lv-display text-[13px] font-semibold text-verde-700"
                  >
                    <ShoppingCart size={14} strokeWidth={2} />
                    {qty > 0 ? `En tu pedido · ${qty}` : "Añadir"}
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
