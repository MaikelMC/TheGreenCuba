"use client";

import { createContext, useContext, type ReactNode } from "react";
import Image from "next/image";
import { Image as ImageIcon, X } from "lucide-react";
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
import { etiquetaPago } from "@/lib/ficha/pagos";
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
        className="max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-[680px] overflow-hidden rounded-3xl border border-ink/10 bg-white p-0 shadow-card sm:max-h-[min(84dvh,600px)]"
      >
        {item && (
          <>
            <DialogClose className="absolute right-3 top-3 z-20 grid size-11 place-items-center rounded-full border border-ink/10 bg-white/95 text-ink shadow-soft backdrop-blur transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400/40">
              <X size={18} strokeWidth={1.8} />
              <span className="sr-only">Cerrar</span>
            </DialogClose>
            <div className="relative grid max-h-[calc(100dvh_-_2rem)] overflow-y-auto sm:max-h-[min(84dvh,600px)] sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] sm:overflow-hidden">
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-sand-deep sm:aspect-auto sm:min-h-[320px]">
                {item.image ? (
                  <Image
                    src={item.image}
                    alt={`Foto de ${item.name}`}
                    fill
                    sizes="(min-width: 640px) 320px, 100vw"
                    quality={75}
                    className={cn("object-cover", agotado && "grayscale")}
                  />
                ) : (
                  <div className="grid size-full min-h-[180px] place-items-center text-verde-600/60 sm:min-h-[320px]">
                    <ImageIcon size={48} strokeWidth={1.4} />
                  </div>
                )}

                {!agotado && item.oferta && (
                  <span className="absolute bottom-3 left-3 rounded-full bg-verde-400 px-gap-sm py-[3px] font-lv-display text-meta font-semibold uppercase tracking-[0.12em] text-verde-950">
                    Oferta
                  </span>
                )}
                {agotado && (
                  <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-gap-sm py-[3px] font-lv-display text-meta font-semibold uppercase tracking-[0.12em] text-destructive">
                    Agotado
                  </span>
                )}
              </div>

              <div className="flex min-w-0 flex-col gap-gap-md bg-white p-gap-md sm:overflow-y-auto sm:p-gap-lg">
                <div>
                  {item.category?.trim() && (
                    <p className="mb-gap-xs font-lv-display text-meta font-semibold uppercase tracking-[0.12em] text-verde-700">
                      {item.category.trim()}
                    </p>
                  )}
                  <DialogTitle className="text-balance leading-snug">
                    {item.name}
                  </DialogTitle>
                  <DialogDescription className="mt-gap-xs text-small leading-relaxed text-ink-soft/75">
                    {item.description?.trim() ||
                      "Este producto no tiene descripción."}
                  </DialogDescription>
                </div>

                <div className="flex flex-wrap items-center gap-gap-xs">
                  {item.tag && (
                    <span
                      className={cn(
                        "rounded-full px-gap-sm py-[3px] font-lv-display text-meta font-semibold uppercase tracking-[0.1em]",
                        menuTagStyles[item.tag] ?? menuTagFallback,
                      )}
                    >
                      {item.tag}
                    </span>
                  )}
                  {item.duracionMin ? (
                    <span className="rounded-full border border-ink/10 bg-sand-deep px-gap-sm py-[3px] font-lv-display text-meta font-semibold text-ink-soft/75">
                      {item.duracionMin} min
                    </span>
                  ) : null}
                  <span
                    className={cn(
                      "rounded-full border px-gap-sm py-[3px] font-lv-display text-meta font-semibold",
                      agotado
                        ? "border-destructive/15 bg-destructive/10 text-destructive"
                        : "border-verde-200 bg-verde-50 text-verde-700",
                    )}
                  >
                    {agotado ? "Agotado" : "Disponible"}
                  </span>
                </div>

                <div className="rounded-2xl border border-ink/10 bg-sand-warm p-gap-md">
                  <p className="font-lv-display text-meta font-semibold uppercase tracking-[0.12em] text-ink-soft/60">
                    Precio
                  </p>
                  {item.oferta && (
                    <p className="mt-gap-xs text-small text-ink-soft/60 line-through">
                      {formatMenuPrice(item.oferta.de, item.currency)}
                    </p>
                  )}
                  <p className="mt-gap-xs font-lv-display text-h3 font-bold leading-none text-ink">
                    {principal || "Precio no disponible"}
                  </p>

                  {conversiones.length > 0 && (
                    <div className="mt-gap-sm border-t border-ink/10 pt-gap-sm">
                      <p className="font-lv-display text-meta font-semibold uppercase tracking-[0.1em] text-ink-soft/60">
                        También en
                      </p>
                      <ul className="mt-gap-xs divide-y divide-ink/5">
                        {conversiones.map(({ moneda, valor }) => (
                          <li
                            key={moneda}
                            className="flex items-center justify-between gap-gap-sm py-gap-xs"
                          >
                            <span className="font-lv-display text-meta font-semibold text-ink-soft/75">
                              {etiquetaPago(moneda)}
                            </span>
                            <span className="font-lv-display text-small font-semibold tabular-nums text-ink">
                              {formatMenuPrice(valor, moneda)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <p className="mt-gap-sm text-meta leading-snug text-ink-soft/60">
                    Precio orientativo. Confirma el importe final con el
                    negocio.
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
