import { PlusCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * La marca sutil de «este producto puede llevar agregos»: un «+» en círculo y
 * la palabra, en tinta suave. Va junto al nombre o al precio en la carta y la
 * ficha; no es un botón —tocar el producto es lo que abre el modal— y por eso
 * no lleva borde ni relleno que se confundan con uno.
 */
export function MarcaAgregos({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-[3px] font-lv-display text-meta font-medium text-ink-soft/75",
        className,
      )}
      title="Puede llevar agregos"
    >
      <PlusCircle size={12} strokeWidth={1.8} aria-hidden className="shrink-0 text-verde-600" />
      con agregos
    </span>
  );
}
