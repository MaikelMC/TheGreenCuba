"use client";

import { createContext, useContext, type ReactNode } from "react";
import Image from "next/image";
import { Clock, Image as ImageIcon, Tag, X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  convertirPrecio,
  type ConfigTasa,
  type MonedaVista,
} from "@/lib/precios";
import { estaAgotado } from "@/lib/disponibilidad";
import type { PlaceMenu } from "@/lib/ficha/place-data";
import {
  cn,
  formatMenuPrice,
  menuTagFallback,
  menuTagStyles,
} from "@/lib/utils";

export type AbrirProducto = (item: PlaceMenu) => void;

const AbrirProductoContext = createContext<AbrirProducto | null>(null);

/** Deja que cualquier foto del catálogo abra el modal sin pasar callbacks por
 *  cada fila, tarjeta y vista. */
export function AbrirProductoProvider({
  abrir,
  children,
}: {
  abrir?: AbrirProducto;
  children: ReactNode;
}) {
  return (
    <AbrirProductoContext.Provider value={abrir ?? null}>
      {children}
    </AbrirProductoContext.Provider>
  );
}

export function useAbrirProducto(): AbrirProducto | null {
  return useContext(AbrirProductoContext);
}

function precioDe(item: PlaceMenu): string {
  if (item.tipoPrecio === "consultar") return "A consultar";
  const valor = formatMenuPrice(item.oferta?.por ?? item.price, item.currency);
  if (!valor) return "";
  return item.tipoPrecio === "desde" ? `Desde ${valor}` : valor;
}

/**
 * La ficha del producto que se abre desde una foto del catálogo.
 *
 * No sustituye a `/producto/[slug]` —esa página sigue siendo la que se indexa
 * y la que se comparte por internet—. Esta es la versión de bolsillo para
 * decidir dentro de la ficha: foto grande, descripción y el precio en todas
 * las monedas que el negocio acepta, sin salir de la página.
 */
export function ProductoModal({
  item,
  monedas = [],
  configTasa = null,
  onClose,
}: {
  item: PlaceMenu | null;
  monedas?: MonedaVista[];
  configTasa?: ConfigTasa | null;
  onClose: () => void;
}) {
  const abierto = Boolean(item);
  const agotado = item ? estaAgotado(item) : false;
  const principal = item ? precioDe(item) : "";
  const precioActual = item?.oferta?.por ?? item?.price ?? "";

  const conversiones =
    item && configTasa
      ? monedas.flatMap((moneda) => {
          if (moneda === item.currency) return [];
          const valor = convertirPrecio(
            precioActual,
            item.currency,
            moneda,
            configTasa,
          );
          return valor ? [{ moneda, valor }] : [];
        })
      : [];

  return (
    <Dialog
      open={abierto}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        hideClose
        className="max-h-[calc(100dvh_-_1rem)] w-[calc(100%_-_1rem)] max-w-[900px] overflow-hidden rounded-[28px] border-0 bg-sand p-0"
      >
        {item && (
          <div className="relative grid max-h-[calc(100dvh_-_1rem)] overflow-y-auto md:grid-cols-[1.05fr_1fr] md:overflow-hidden">
            <DialogClose className="absolute right-4 top-4 z-20 grid size-11 place-items-center rounded-full bg-white/95 text-ink shadow-soft backdrop-blur transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/40">
              <X size={19} strokeWidth={1.8} />
              <span className="sr-only">Cerrar</span>
            </DialogClose>

            <div className="relative aspect-square w-full overflow-hidden bg-sand-deep md:aspect-auto md:min-h-[520px]">
              {item.image ? (
                <Image
                  src={item.image}
                  alt={`Foto de ${item.name}`}
                  fill
                  sizes="(min-width: 768px) 460px, 100vw"
                  quality={75}
                  className={cn("object-cover", agotado && "grayscale")}
                />
              ) : (
                <div className="grid size-full min-h-[260px] place-items-center text-verde-600/60 md:min-h-[520px]">
                  <ImageIcon size={64} strokeWidth={1.2} />
                </div>
              )}

              {!agotado && item.oferta && (
                <span className="absolute bottom-4 left-4 rounded-full bg-verde-400 px-3 py-1 font-lv-display text-[11px] font-semibold uppercase tracking-[0.14em] text-verde-950">
                  Oferta
                </span>
              )}
              {agotado && (
                <span className="absolute bottom-4 left-4 rounded-full bg-white/95 px-3 py-1 font-lv-display text-[11px] font-semibold uppercase tracking-[0.14em] text-destructive">
                  Agotado
                </span>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-5 bg-white p-6 sm:p-8 md:overflow-y-auto">
              <div>
                {item.category?.trim() && (
                  <p className="mb-2 font-lv-display text-[11px] font-semibold uppercase tracking-[0.14em] text-verde-700">
                    {item.category.trim()}
                  </p>
                )}
                <DialogTitle className="text-[28px] leading-tight sm:text-[32px]">
                  {item.name}
                </DialogTitle>
                <DialogDescription className="mt-3 text-[15px] leading-relaxed text-ink-soft/80">
                  {item.description?.trim() ||
                    "Este producto no tiene descripción."}
                </DialogDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {item.tag && (
                  <span
                    className={cn(
                      "rounded-full px-[9px] py-[3px] font-lv-display text-[11px] font-semibold uppercase tracking-[0.12em]",
                      menuTagStyles[item.tag] ?? menuTagFallback,
                    )}
                  >
                    <Tag size={11} strokeWidth={2} className="mr-1 inline" />
                    {item.tag}
                  </span>
                )}
                {item.duracionMin ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-ink/10 px-3 py-[3px] text-[12px] text-ink-soft/75">
                    <Clock size={12} strokeWidth={1.8} />
                    {item.duracionMin} min
                  </span>
                ) : null}
                <span
                  className={cn(
                    "rounded-full px-3 py-[3px] text-[12px] font-semibold",
                    agotado
                      ? "bg-destructive/10 text-destructive"
                      : "bg-verde-50 text-verde-700",
                  )}
                >
                  {agotado ? "Agotado" : "Disponible"}
                </span>
              </div>

              <div className="mt-auto rounded-2xl border border-ink/10 bg-sand-warm/60 p-4">
                <p className="font-lv-display text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft/60">
                  Precio
                </p>
                {item.oferta && (
                  <p className="mt-1 text-[13px] text-ink-soft/60 line-through">
                    {formatMenuPrice(item.oferta.de, item.currency)}
                  </p>
                )}
                <p className="mt-1 font-lv-display text-[26px] font-bold leading-none text-ink">
                  {principal || "Precio no disponible"}
                </p>

                {conversiones.length > 0 && (
                  <div className="mt-4 border-t border-ink/10 pt-3">
                    <p className="text-[12px] text-ink-soft/60">
                      También puedes verlo en:
                    </p>
                    <ul className="mt-2 grid grid-cols-2 gap-2">
                      {conversiones.map(({ moneda, valor }) => (
                        <li
                          key={moneda}
                          className="rounded-xl border border-ink/10 bg-white px-3 py-2"
                        >
                          <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-soft/60">
                            {moneda === "MLC"
                              ? "USD Clásica"
                              : moneda === "transfer"
                                ? "Transferencia"
                                : moneda}
                          </span>
                          <span className="mt-1 block font-lv-display text-[15px] font-semibold text-ink">
                            {formatMenuPrice(valor, moneda)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="mt-3 text-[11px] leading-snug text-ink-soft/60">
                  Precio orientativo. Confirma el importe final con el negocio.
                </p>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
