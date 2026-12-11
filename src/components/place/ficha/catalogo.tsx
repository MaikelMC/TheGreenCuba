"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Scissors,
  ShoppingCart,
  Search,
  Sparkles,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import {
  cn,
  formatMenuPrice,
  menuTagFallback,
  menuTagStyles,
} from "@/lib/utils";
import { estaAgotado, separarAgotados } from "@/lib/disponibilidad";
import { preciosDeItem, type ConfigTasa } from "@/lib/precios";
import { hrefCitaServicio } from "@/lib/reserva";
import { etiquetaExistencias } from "@/lib/ficha/bloques";
import { iconoDeProducto } from "@/lib/ficha/iconos-producto";
import { MarcaAgregos } from "@/components/menu/marca-agregos";
import type { PlaceMenu, PlacePhoto } from "@/lib/ficha/place-data";
import {
  AbrirProductoProvider,
  useAbrirProducto,
  type AbrirProducto,
} from "./producto-modal";
import {
  familiaDe,
  type EspecialDelDia,
  type ExistenciasModo,
  type MenuCategoria,
  type ModuloFicha,
  type TipoNegocio,
} from "@/lib/ficha/tipos";
import { ordenarCategorias, COPY } from "@/config/ficha";

/* ── Tokens de estilo compartidos ─────────────────────────────────────── */

const CHIP =
  "h-10 shrink-0 whitespace-nowrap px-gap-md rounded-full border font-lv-display text-small font-semibold cursor-pointer transition duration-300";
const CHIP_ON = "bg-verde-50 border-verde-200 text-verde-700";
const CHIP_OFF =
  "bg-white border-ink/15 text-ink hover:border-verde-300 hover:text-verde-600";

const AGOTADO_LABEL = "text-[12px] font-bold text-[#8A2F1F]";

/* Cuántos ítems por página en la lista de cafetería. El mismo número que la
   vista de domicilio: son la misma clase de lista y se leen igual. */
const PAGE_TEXTO = 5;
/* Servicios y precios: diez por página, como una lista de precios legible. */
const PAGE_SERVICIO = 10;

const PAGE_BTN =
  "grid size-9 place-items-center rounded-full border border-ink/10 bg-white text-ink transition-colors duration-300 hover:border-verde-300 hover:bg-verde-50 hover:text-verde-600 disabled:opacity-35 disabled:pointer-events-none cursor-pointer";

/* ── Helpers ───────────────────────────────────────────────────────────── */

/* El hueco de un producto sin foto: un icono sugerente en el color de marca, en
   vez de un cuadro vacío que se lee como algo roto. */
export function SinFoto({
  nombre,
  generico = Utensils,
  className,
  size = 28,
}: {
  nombre: string;
  generico?: LucideIcon;
  className?: string;
  size?: number;
}) {
  const Icono = iconoDeProducto(nombre, generico);
  return (
    <div
      aria-hidden
      className={cn(
        "grid size-full place-items-center bg-verde-50 text-verde-600/70",
        className,
      )}
    >
      <Icono size={size} strokeWidth={1.5} />
    </div>
  );
}

/**
 * La foto de un producto como disparador del modal.
 *
 * Si no hay modal disponible (por ejemplo una vista previa sin ficha), se pinta
 * el mismo bloque sin botón: la foto nunca deja de verse.
 */
function FotoProducto({
  item,
  className,
  children,
}: {
  item: PlaceMenu;
  className?: string;
  children: ReactNode;
}) {
  const abrir = useAbrirProducto();
  if (!abrir) return <div className={className}>{children}</div>;

  return (
    <button
      type="button"
      onClick={() => abrir(item)}
      aria-label={`Ver ${item.name}`}
      className={cn("block cursor-zoom-in text-left", className)}
    >
      {children}
    </button>
  );
}

type Vista = "lista_foto" | "lista_texto" | "cuadricula" | "servicios";

function determinarVista(
  tipoNegocio: TipoNegocio | null | undefined,
  modulosActivos: ModuloFicha[],
): Vista {
  /* El tipo del negocio manda: si está puesto, determina la vista. Los módulos
     solo entran como fallback cuando no hay tipo declarado, para no machacar
     un cambio que el admin acaba de hacer. */
  if (tipoNegocio) {
    const familia = familiaDe(tipoNegocio);
    if (familia === "servicios") return "servicios";
    if (familia === "tienda_mipyme") return "cuadricula";
    if (familia === "cafeteria_restaurante") return "lista_texto";
    if (familia === "comida_domicilio") return "lista_foto";
  }
  if (modulosActivos.includes("servicios")) return "servicios";
  if (modulosActivos.includes("tienda")) return "cuadricula";
  if (modulosActivos.includes("local")) return "lista_texto";
  if (modulosActivos.includes("domicilio")) return "lista_foto";
  return "lista_texto"; // fallback limpio sin placeholders
}

export function formatPrecioItem(item: PlaceMenu): string {
  if (item.tipoPrecio === "consultar") return "A consultar";
  const raw = formatMenuPrice(item.price, item.currency);
  if (!raw) return "";
  return item.tipoPrecio === "desde" ? `Desde ${raw}` : raw;
}

function stockTexto(
  item: PlaceMenu,
  modo: ExistenciasModo,
): string | undefined {
  if (modo === "ninguna") return undefined;
  if (estaAgotado(item)) return undefined;
  if (
    modo === "pocas" &&
    item.stock !== undefined &&
    item.stock > 0 &&
    item.stock < 5
  )
    return COPY.pocas;
  if (modo === "exacta" && item.stock !== undefined && item.stock > 0)
    return COPY.quedan(item.stock);
  return undefined;
}

function agotadoFecha(item: PlaceMenu): string | null {
  if (!item.agotadoHasta) return null;
  const diff = item.agotadoHasta - Date.now();
  if (diff <= 0) return null;
  const dias = Math.ceil(diff / 86_400_000);
  if (dias <= 1) return "Vuelve mañana";
  const nombres = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  const d = new Date(item.agotadoHasta).getDay();
  return `Vuelve el ${nombres[d]}`;
}

/* ── Botón +/− de carrito ─────────────────────────────────────────────── */

export function BtnCarrito({
  item,
  carrito,
  onAgregar,
  onQuitar,
  size = "md",
}: {
  item: PlaceMenu;
  carrito: Record<string, number>;
  onAgregar: (id: string) => void;
  onQuitar: (id: string) => void;
  size?: "sm" | "md";
}) {
  if (!item.id) return null;
  const qty = carrito[item.id] ?? 0;
  /* Un producto con agregos no lleva contador: tocarlo abre el modal para
     elegirlos, y cada elección es una línea distinta del pedido. El número
     dice cuántas unidades lleva ya, de todas las variantes. */
  if (item.admiteAgregos) {
    return (
      <button
        type="button"
        onClick={() => onAgregar(item.id!)}
        aria-label={`Elegir agregos y añadir ${item.name} al pedido${qty > 0 ? `: llevas ${qty}` : ""}`}
        className={cn(
          "inline-flex shrink-0 items-center justify-center gap-[6px] rounded-full font-lv-display font-semibold transition-colors duration-300 active:scale-95",
          qty > 0
            ? "border border-verde-400 bg-verde-400 text-verde-950 hover:bg-verde-300"
            : "bg-verde-400 text-verde-950 hover:bg-verde-300",
          size === "sm"
            ? "h-8 px-[10px] text-meta"
            : "h-11 px-[14px] text-small",
        )}
      >
        <ShoppingCart
          size={size === "sm" ? 14 : 17}
          strokeWidth={2}
          className="shrink-0"
        />
        {qty > 0 ? `En tu pedido · ${qty}` : "Añadir"}
      </button>
    );
  }
  /* Carrito y la palabra «Añadir», no un «+» suelto: el «+» no decía a dónde
     iba el producto, y aquí el gesto es meterlo en el pedido. */
  if (qty === 0) {
    return (
      <button
        type="button"
        onClick={() => onAgregar(item.id!)}
        aria-label={`Añadir ${item.name} al pedido`}
        className={cn(
          "inline-flex shrink-0 items-center justify-center gap-[6px] rounded-full bg-verde-400 font-lv-display font-semibold text-verde-950 transition-colors duration-300 hover:bg-verde-300 active:scale-95",
          size === "sm"
            ? "h-8 px-[10px] text-meta"
            : "h-11 px-[14px] text-small",
        )}
      >
        <ShoppingCart
          size={size === "sm" ? 14 : 17}
          strokeWidth={2}
          className="shrink-0"
        />
        Añadir
      </button>
    );
  }
  /* El contador de la demo de Yoyi: pastilla verde suave, «quitar» en disco de
     superficie y «añadir» en el verde de acción, los dos de 40 px. */
  if (size === "md") {
    return (
      <div className="flex shrink-0 items-center gap-[4px] rounded-full bg-verde-50 p-[2px]">
        <button
          type="button"
          onClick={() => onQuitar(item.id!)}
          aria-label={`Quitar uno de ${item.name}`}
          className="grid size-10 place-items-center rounded-full bg-white text-ink active:scale-95"
        >
          <Minus size={18} strokeWidth={1.8} />
        </button>
        <span className="min-w-[18px] text-center font-lv-display text-small font-bold text-ink">
          {qty}
        </span>
        <button
          type="button"
          onClick={() => onAgregar(item.id!)}
          aria-label={`Añadir otro ${item.name}`}
          className="grid size-10 place-items-center rounded-full bg-verde-400 text-verde-950 active:scale-95"
        >
          <Plus size={18} strokeWidth={1.8} />
        </button>
      </div>
    );
  }
  return (
    <div className="flex shrink-0 items-center gap-gap-xs rounded-full bg-[#E3F1E5] px-gap-sm py-[6px]">
      <button
        type="button"
        onClick={() => onQuitar(item.id!)}
        aria-label={`Quitar una unidad de ${item.name}`}
        className="grid size-6 place-items-center text-verde-700 active:scale-95"
      >
        <Minus size={13} strokeWidth={2} />
      </button>
      <span className="min-w-[16px] text-center font-lv-display text-small font-bold text-verde-800">
        {qty}
      </span>
      <button
        type="button"
        onClick={() => onAgregar(item.id!)}
        aria-label={`Añadir otra unidad de ${item.name}`}
        className="grid size-6 place-items-center text-verde-700 active:scale-95"
      >
        <Plus size={13} strokeWidth={2} />
      </button>
    </div>
  );
}

/* ── Vista lista con foto (domicilio) ────────────────────────────────── */

function FilaConFoto({
  item,
  carrito,
  onAgregar,
  onQuitar,
  agotado,
  configTasa = null,
  generico = Utensils,
}: {
  item: PlaceMenu;
  carrito?: Record<string, number>;
  onAgregar?: (id: string) => void;
  onQuitar?: (id: string) => void;
  agotado: boolean;
  configTasa?: ConfigTasa | null;
  generico?: LucideIcon;
}) {
  const precio = formatPrecioItem(item);
  const fechaVuelta = agotado ? agotadoFecha(item) : null;
  const tieneFoto = Boolean(item.image);

  return (
    <div
      className={cn(
        "flex items-center gap-gap-sm border-b border-[#EEEBE3] py-gap-sm last:border-b-0",
        agotado && "opacity-60",
      )}
    >
      {/* Miniatura — siempre presente; sin foto, un icono según el producto */}
      <FotoProducto
        item={item}
        className={cn(
          "relative size-14 shrink-0 overflow-hidden rounded-[12px] bg-sand-deep",
        )}
      >
        {tieneFoto ? (
          <Image
            src={item.image!}
            alt={item.name}
            fill
            sizes="76px"
            className={cn("object-cover", agotado && "grayscale")}
            loading="lazy"
          />
        ) : (
          <SinFoto
            nombre={item.name}
            generico={generico}
            className={cn(agotado && "grayscale")}
          />
        )}
      </FotoProducto>

      {/* Texto */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-[5px]">
          <span className="min-w-0 font-lv-display text-[15px] font-semibold text-[#1C2620] [overflow-wrap:anywhere]">
            {item.name}
          </span>
          {item.tag && (
            <span
              className={cn(
                "shrink-0 rounded-full px-[7px] py-[2px] font-lv-display text-[10px] font-semibold uppercase tracking-[0.12em]",
                menuTagStyles[item.tag] ?? menuTagFallback,
              )}
            >
              {item.tag}
            </span>
          )}
        </div>
        {item.description && (
          <p className="mt-[2px] truncate text-[13px] text-[#5B6660]">
            {item.description}
          </p>
        )}
        {item.admiteAgregos && !agotado && (
          <MarcaAgregos className="mt-[2px]" />
        )}
        {precio && !agotado && (
          <>
            <p className="mt-[2px] font-lv-display text-small font-semibold text-ink">
              {item.oferta ? (
                <span className="flex items-baseline gap-gap-xs">
                  <span className="text-[13px] font-normal text-ink-soft/60 line-through">
                    {formatMenuPrice(item.oferta.de, item.currency)}
                  </span>
                  <span className="text-verde-700">
                    {formatMenuPrice(item.oferta.por, item.currency)}
                  </span>
                </span>
              ) : (
                precio
              )}
            </p>
            {(() => {
              const src = item.oferta
                ? { price: item.oferta.por, currency: item.currency }
                : item;
              const { secundario } = preciosDeItem(src, configTasa);
              return secundario ? (
                <span className="mt-[2px] block tabular-nums text-[13px] leading-none text-ink-soft/60">
                  {secundario}
                </span>
              ) : null;
            })()}
          </>
        )}
      </div>

      {/* Acción */}
      <div className="shrink-0">
        {agotado ? (
          <span className={AGOTADO_LABEL}>{fechaVuelta ?? "Agotado"}</span>
        ) : carrito && onAgregar && onQuitar ? (
          <BtnCarrito
            item={item}
            carrito={carrito}
            onAgregar={onAgregar}
            onQuitar={onQuitar}
          />
        ) : null}
      </div>
    </div>
  );
}

/* ── Vista lista de texto (cafetería) ────────────────────────────────── */

function FilaTexto({
  item,
  carrito,
  onAgregar,
  onQuitar,
  agotado,
  configTasa = null,
  generico = Utensils,
}: {
  item: PlaceMenu;
  carrito?: Record<string, number>;
  onAgregar?: (id: string) => void;
  onQuitar?: (id: string) => void;
  agotado: boolean;
  configTasa?: ConfigTasa | null;
  generico?: LucideIcon;
}) {
  const precio = formatPrecioItem(item);

  return (
    <div
      className={cn(
        "flex items-center gap-gap-sm border-b border-[#EEEBE3] py-[10px] last:border-b-0",
        agotado && "opacity-60",
      )}
    >
      {/* La foto del producto abre la fila, a la izquierda de la información,
          igual que en la vista de domicilio. Sin foto va un icono según el
          producto: muchos platos no la tienen y un cuadro vacío se leería como
          algo roto. `sizes` en 56 px: no crece. */}
      <FotoProducto
        item={item}
        className="relative size-14 shrink-0 overflow-hidden rounded-[12px] bg-sand-deep"
      >
        {item.image ? (
          <Image
            src={item.image}
            alt={item.name}
            fill
            sizes="56px"
            className={cn("object-cover", agotado && "grayscale")}
            loading="lazy"
          />
        ) : (
          <SinFoto
            nombre={item.name}
            generico={generico}
            size={24}
            className={cn(agotado && "grayscale")}
          />
        )}
      </FotoProducto>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-[5px]">
          <span className="min-w-0 font-lv-display text-[15px] font-bold text-[#1C2620] [overflow-wrap:anywhere]">
            {item.name}
          </span>
          {item.tag && (
            <span
              className={cn(
                "shrink-0 rounded-full px-[7px] py-[2px] font-lv-display text-[10px] font-semibold uppercase tracking-[0.12em]",
                menuTagStyles[item.tag] ?? menuTagFallback,
              )}
            >
              {item.tag}
            </span>
          )}
        </div>
        {item.description && (
          <p className="truncate text-[13px] text-[#5B6660]">
            {item.description}
          </p>
        )}
        {item.admiteAgregos && !agotado && (
          <MarcaAgregos className="mt-[2px]" />
        )}
      </div>

      <div className="flex shrink-0 items-center gap-gap-sm">
        {agotado ? (
          <span className={AGOTADO_LABEL}>Agotado</span>
        ) : (
          <>
            {precio && (
              <span className="flex flex-col items-end">
                <span className="font-lv-display text-[15px] font-[800] whitespace-nowrap text-ink">
                  {precio}
                </span>
                {(() => {
                  const { secundario } = preciosDeItem(item, configTasa);
                  return secundario ? (
                    <span className="tabular-nums text-[12px] leading-none text-ink-soft/60">
                      {secundario}
                    </span>
                  ) : null;
                })()}
              </span>
            )}
            {carrito && onAgregar && onQuitar && (
              <BtnCarrito
                item={item}
                carrito={carrito}
                onAgregar={onAgregar}
                onQuitar={onQuitar}
                size="sm"
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Las flechas y el «1 / 3» del paginado. */
function Paginador({
  pagina,
  total,
  onChange,
  etiqueta,
}: {
  pagina: number;
  total: number;
  onChange: (siguiente: number) => void;
  etiqueta: string;
}) {
  if (total <= 1) return null;

  return (
    <div className="mt-gap-xs flex items-center justify-center gap-[10px]">
      <button
        type="button"
        onClick={() => onChange(pagina - 1)}
        disabled={pagina === 0}
        aria-label={`Página anterior de ${etiqueta}`}
        className={PAGE_BTN}
      >
        <ChevronLeft size={16} strokeWidth={2} />
      </button>

      {/* Los puntos de la demo: el de la página actual se estira. */}
      <span
        className="flex items-center gap-[6px]"
        aria-label={`Página ${pagina + 1} de ${total}`}
      >
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className={cn(
              "h-[7px] rounded-full transition-[width] duration-200 ease-out",
              i === pagina ? "w-5 bg-verde-500" : "w-[7px] bg-ink/15",
            )}
          />
        ))}
      </span>

      <button
        type="button"
        onClick={() => onChange(pagina + 1)}
        disabled={pagina === total - 1}
        aria-label={`Página siguiente de ${etiqueta}`}
        className={PAGE_BTN}
      >
        <ChevronRight size={16} strokeWidth={2} />
      </button>
    </div>
  );
}

/**
 * Un grupo de la carta de cafetería: el título de la categoría y sus platos,
 * paginados igual que la lista de domicilio —cinco por página, con flechas y
 * arrastre—.
 *
 * La paginación va por grupo y no sobre la carta entera porque las categorías
 * son la forma de navegarla: con veinte desayunos y treinta bebidas, una sola
 * página escondía media carta detrás de flechas sin decir de qué era cada una.
 */
function GrupoTexto({
  cat,
  items,
  carrito,
  onAgregar,
  onQuitar,
  configTasa = null,
  generico,
}: {
  cat: string | null;
  items: PlaceMenu[];
  carrito?: Record<string, number>;
  onAgregar?: (id: string) => void;
  onQuitar?: (id: string) => void;
  configTasa?: ConfigTasa | null;
  generico?: LucideIcon;
}) {
  const [pagina, setPagina] = useState(0);
  const total = Math.max(1, Math.ceil(items.length / PAGE_TEXTO));
  const actual = Math.min(pagina, total - 1);
  const visibles = items.slice(actual * PAGE_TEXTO, (actual + 1) * PAGE_TEXTO);

  const irA = (siguiente: number) =>
    setPagina(Math.max(0, Math.min(total - 1, siguiente)));

  return (
    <div>
      <div className="overflow-hidden rounded-2xl border border-[#E4E1D8] bg-white">
        {cat && (
          <p className="border-b border-[#EEEBE3] px-gap-md py-[8px] font-lv-display text-[13px] font-semibold text-ink-soft/70">
            {cat}
          </p>
        )}
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={actual}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            drag={total > 1 ? "x" : false}
            dragDirectionLock
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.1}
            onDragEnd={(_, info) => {
              if (info.offset.x < -50 || info.velocity.x < -400)
                irA(actual + 1);
              else if (info.offset.x > 50 || info.velocity.x > 400)
                irA(actual - 1);
            }}
            className="px-gap-md"
          >
            {visibles.map((item) => (
              <FilaTexto
                key={item.id ?? item.name}
                item={item}
                carrito={carrito}
                onAgregar={onAgregar}
                onQuitar={onQuitar}
                agotado={false}
                configTasa={configTasa}
                generico={generico}
              />
            ))}
          </motion.div>
        </AnimatePresence>
      </div>

      <Paginador
        pagina={actual}
        total={total}
        onChange={irA}
        etiqueta={cat ?? "la carta"}
      />
    </div>
  );
}

function DestacadosScroll({ items }: { items: PlaceMenu[] }) {
  const destacados = items.filter(
    (i) => i.destacado && i.image && !estaAgotado(i),
  );
  if (destacados.length === 0) return null;

  return (
    <div className="mb-gap-md">
      <p className="mb-gap-xs font-lv-display text-meta font-semibold uppercase tracking-[0.08em] text-ink-soft/60">
        Destacados
      </p>
      <div className="flex gap-gap-sm overflow-x-auto pb-1 scrollbar-hide">
        {destacados.map((item) => (
          <div
            key={item.id ?? item.name}
            className="w-[140px] shrink-0 overflow-hidden rounded-[16px] border border-[#E4E1D8] bg-white"
          >
            <FotoProducto item={item} className="relative h-[100px] w-full">
              <Image
                src={item.image!}
                alt={item.name}
                fill
                sizes="140px"
                className="object-cover"
                loading="lazy"
              />
            </FotoProducto>
            <div className="p-[8px]">
              <p className="font-lv-display text-[13px] font-bold text-[#1C2620] [overflow-wrap:anywhere]">
                {item.name}
              </p>
              <p className="font-lv-display text-[13px] font-bold text-verde-700">
                {formatPrecioItem(item)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Vista cuadrícula (tienda) ───────────────────────────────────────── */

export function TarjetaCuadricula({
  item,
  existenciasModo,
  agotado,
  configTasa = null,
  generico = Package,
  elegido = false,
  onElegir,
  umbralPocas,
}: {
  item: PlaceMenu;
  existenciasModo: ExistenciasModo;
  agotado: boolean;
  configTasa?: ConfigTasa | null;
  generico?: LucideIcon;
  /** Apartado: marcado para preguntar por él. */
  elegido?: boolean;
  /** Con esto la tarjeta ofrece «Apartar»; sin ello, solo se mira. */
  onElegir?: () => void;
  /** Desde cuántas unidades se avisa «Quedan N» (el dueño lo elige; por defecto 3). */
  umbralPocas?: number;
}) {
  const precio = formatPrecioItem(item);
  const dato = existenciasModo === "ninguna" ? null : etiquetaExistencias(item, umbralPocas);
  const existencias = agotado
    ? { texto: "Agotado", tono: "agotado" as const }
    : dato && { texto: dato.texto, tono: dato.aviso ? ("pocas" as const) : ("ok" as const) };
  const tieneFoto = Boolean(item.image);

  const stockColor =
    existencias?.tono === "agotado"
      ? "text-[#8A2F1F]"
      : existencias?.tono === "pocas"
        ? "text-[#8A4B00]"
        : "text-[#1F5C2C]";

  return (
    <div
      className={cn(
        "overflow-hidden rounded-[16px] border border-[#E4E1D8] bg-white p-[8px]",
        agotado && "opacity-60",
      )}
    >
      <FotoProducto
        item={item}
        className="relative mb-[6px] aspect-square w-full overflow-hidden rounded-[10px]"
      >
        {tieneFoto ? (
          <Image
            src={item.image!}
            alt={item.name}
            fill
            sizes="(min-width: 640px) 200px, 45vw"
            className="object-cover"
            loading="lazy"
          />
        ) : (
          <SinFoto
            nombre={item.name}
            generico={generico}
            size={36}
            className={cn(agotado && "grayscale")}
          />
        )}
      </FotoProducto>
      <p className="font-lv-display text-[13px] font-bold leading-snug text-[#1C2620] [overflow-wrap:anywhere]">
        {item.name}
      </p>
      <div className="mt-[4px] flex items-center justify-between gap-[4px]">
        {precio && (
          <span className="flex flex-col">
            <span className="font-lv-display text-[13px] font-[800] text-ink">
              {precio}
            </span>
            {(() => {
              const { secundario } = preciosDeItem(item, configTasa);
              return secundario ? (
                <span className="tabular-nums text-[11px] leading-none text-ink-soft/60">
                  {secundario}
                </span>
              ) : null;
            })()}
          </span>
        )}
        {existencias && (
          <span className={cn("text-[11px] font-bold", stockColor)}>
            {existencias.texto}
          </span>
        )}
      </div>
      {onElegir && !agotado && item.id && (
        <button
          type="button"
          onClick={onElegir}
          aria-pressed={elegido}
          className={cn(
            "mt-[8px] inline-flex h-10 w-full items-center justify-center gap-[5px] rounded-full border font-lv-display text-meta font-semibold transition-colors active:scale-95",
            elegido
              ? "border-verde-400 bg-verde-400 text-verde-950"
              : "border-verde-500 text-verde-700 hover:bg-verde-50",
          )}
        >
          {elegido && <Check size={14} strokeWidth={2.2} />}
          {elegido ? "Apartado" : "Apartar"}
        </button>
      )}
    </div>
  );
}

/* ── Vista servicios ─────────────────────────────────────────────────── */

export function FilaServicio({
  item,
  whatsappCita,
  agotado,
  configTasa = null,
  generico = Sparkles,
  elegido = false,
  onElegir,
}: {
  item: PlaceMenu;
  whatsappCita?: string;
  agotado: boolean;
  configTasa?: ConfigTasa | null;
  /** Icono de respaldo según el tipo de negocio (tijeras en barbería). */
  generico?: LucideIcon;
  /** Elegido para la cita. Se pueden marcar varios. */
  elegido?: boolean;
  /** Con esto la fila se elige; sin ello, el «Reservar» de siempre. */
  onElegir?: () => void;
}) {
  const precio = formatPrecioItem(item);
  const detalle = [
    item.duracionMin ? `${item.duracionMin} min` : null,
    precio || null,
  ]
    .filter(Boolean)
    .join(" · ");

  const href =
    whatsappCita && !agotado ? hrefCitaServicio(whatsappCita, item) : null;

  return (
    <div
      className={cn(
        "flex items-center gap-gap-sm border-b border-[#EEEBE3] py-[10px] last:border-b-0",
        agotado && "opacity-60",
      )}
    >
      {/* La foto del servicio le da atractivo a la ficha igual que la carta.
          Sin foto va el cuadro con un icono sugerente, como el resto de vistas.
          Genérico `Sparkles`: un servicio no tiene icono de plato que le pegue. */}
      <FotoProducto
        item={item}
        className="relative size-14 shrink-0 overflow-hidden rounded-[12px] bg-sand-deep"
      >
        {item.image ? (
          <Image
            src={item.image}
            alt={item.name}
            fill
            sizes="56px"
            className={cn("object-cover", agotado && "grayscale")}
            loading="lazy"
          />
        ) : (
          <SinFoto
            nombre={item.name}
            generico={generico}
            size={24}
            className={cn(agotado && "grayscale")}
          />
        )}
      </FotoProducto>
      <div className="min-w-0 flex-1">
        <p className="min-w-0 font-lv-display text-[15px] font-bold text-[#1C2620] [overflow-wrap:anywhere]">
          {item.name}
        </p>
        {detalle && <p className="text-[13px] text-[#5B6660]">{detalle}</p>}
        {(() => {
          const { secundario } = preciosDeItem(item, configTasa);
          return secundario ? (
            <span className="tabular-nums text-[12px] leading-none text-ink-soft/60">
              {secundario}
            </span>
          ) : null;
        })()}
      </div>
      {agotado ? (
        <span className={cn(AGOTADO_LABEL, "shrink-0")}>Agotado</span>
      ) : onElegir && item.id ? (
        <button
          type="button"
          onClick={onElegir}
          aria-pressed={elegido}
          aria-label={`${elegido ? "Quitar" : "Elegir"} ${item.name}`}
          className={cn(
            "inline-flex h-10 shrink-0 items-center gap-[5px] rounded-full border px-gap-sm font-lv-display text-meta font-semibold transition-colors active:scale-95",
            elegido
              ? "border-verde-400 bg-verde-400 text-verde-950"
              : "border-verde-500 text-verde-700 hover:bg-verde-50",
          )}
        >
          {elegido && <Check size={14} strokeWidth={2.2} />}
          {elegido ? "Elegido" : "Elegir"}
        </button>
      ) : href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 shrink-0 items-center gap-[5px] rounded-full border border-verde-500 px-gap-sm font-lv-display text-meta font-semibold text-verde-700 transition-colors hover:bg-verde-50 active:scale-95"
          aria-label={`Reservar ${item.name}`}
        >
          <MessageCircle size={14} strokeWidth={1.8} />
          Reservar
        </a>
      ) : null}
    </div>
  );
}

/* ── Especial del día (cafetería) ────────────────────────────────────── */

function EspecialBanner({ especial }: { especial: EspecialDelDia }) {
  const hoy = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Havana",
  }).format(new Date());
  if (especial.hasta < hoy) return null;

  return (
    <div className="mb-gap-md rounded-2xl bg-verde-600 px-gap-md py-gap-sm text-white">
      <p className="font-lv-display text-[10px] font-semibold uppercase tracking-[0.14em] text-verde-200">
        {COPY.especialDelDia}
      </p>
      <p className="font-lv-display text-[17px] font-bold">{especial.titulo}</p>
      {especial.descripcion && (
        <p className="text-[13px] text-verde-100">{especial.descripcion}</p>
      )}
      <p className="mt-[4px] font-lv-display text-[15px] font-bold">
        {especial.precio}
      </p>
    </div>
  );
}

/* ── Grupo de agotados (todos los tipos) ─────────────────────────────── */

const MAX_AGOTADOS_VISIBLE = 3;

function GrupoAgotados({
  items,
  vista,
  existenciasModo,
  whatsappCita,
  configTasa = null,
  genericoServicio = Sparkles,
  genericoProducto,
}: {
  items: PlaceMenu[];
  vista: Vista;
  existenciasModo: ExistenciasModo;
  whatsappCita?: string;
  configTasa?: ConfigTasa | null;
  genericoServicio?: LucideIcon;
  genericoProducto?: LucideIcon;
}) {
  const [pagina, setPagina] = useState(0);
  const [abierto, setAbierto] = useState(false);
  if (items.length === 0) return null;

  /* Misma constante que el bloque de disponibles para ser coherente. */
  const PAGE_SIZE_AGOT =
    vista === "cuadricula" ? 4 : vista === "servicios" ? PAGE_SERVICIO : 5;
  const totalPaginas = Math.max(1, Math.ceil(items.length / PAGE_SIZE_AGOT));
  const paginaActual = Math.min(pagina, totalPaginas - 1);
  const visibles = items.slice(
    paginaActual * PAGE_SIZE_AGOT,
    (paginaActual + 1) * PAGE_SIZE_AGOT,
  );

  const irA = (sig: number) =>
    setPagina(Math.max(0, Math.min(totalPaginas - 1, sig)));

  function renderItems() {
    if (vista === "cuadricula") {
      return (
        <div className="grid grid-cols-2 gap-gap-sm">
          {visibles.map((item) => (
            <TarjetaCuadricula
              key={item.id ?? item.name}
              item={item}
              existenciasModo={existenciasModo}
              agotado
              configTasa={configTasa}
              generico={genericoProducto}
            />
          ))}
        </div>
      );
    }

    const contenido = visibles.map((item) =>
      vista === "servicios" ? (
        <FilaServicio
          key={item.id ?? item.name}
          item={item}
          whatsappCita={whatsappCita}
          agotado
          configTasa={configTasa}
          generico={genericoServicio}
        />
      ) : vista === "lista_foto" ? (
        <FilaConFoto
          key={item.id ?? item.name}
          item={item}
          agotado
          configTasa={configTasa}
          generico={genericoProducto}
        />
      ) : (
        <FilaTexto
          key={item.id ?? item.name}
          item={item}
          agotado
          configTasa={configTasa}
          generico={genericoProducto}
        />
      ),
    );

    return (
      <div className="relative overflow-hidden rounded-2xl border border-[#E4E1D8] bg-white">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={paginaActual}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            drag={totalPaginas > 1 ? "x" : false}
            dragDirectionLock
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.1}
            onDragEnd={(_, info) => {
              if (info.offset.x < -50 || info.velocity.x < -400)
                irA(paginaActual + 1);
              else if (info.offset.x > 50 || info.velocity.x > 400)
                irA(paginaActual - 1);
            }}
            className="px-gap-md"
          >
            {contenido}
          </motion.div>
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="mt-gap-sm flex flex-col gap-gap-sm">
      {/* Plegado, como la demo: los agotados no compiten con lo que sí hay. */}
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="flex min-h-12 items-center justify-between rounded-2xl border border-ink/5 bg-white px-[14px] font-lv-display text-small font-semibold text-ink"
      >
        <span>Agotado por hoy · {items.length}</span>
        <span className="text-ink-soft/75">{abierto ? "Ocultar" : "Ver"}</span>
      </button>

      {abierto && (
        <div>
          {renderItems()}
          <Paginador
            pagina={paginaActual}
            total={totalPaginas}
            onChange={irA}
            etiqueta="agotados"
          />
        </div>
      )}
    </div>
  );
}

/* ── Chips de categoría ──────────────────────────────────────────────── */

function ChipsCategorias({
  categorias,
  filtro,
  onChange,
}: {
  categorias: string[];
  filtro: string | null;
  onChange: (v: string | null) => void;
}) {
  if (categorias.length <= 1) return null;
  return (
    <div className="-mx-gutter mb-gap-sm flex gap-[6px] overflow-x-auto px-gutter pb-1 scrollbar-hide">
      <button
        type="button"
        onClick={() => onChange(null)}
        aria-pressed={filtro === null}
        className={cn(CHIP, filtro === null ? CHIP_ON : CHIP_OFF)}
      >
        Todas
      </button>
      {categorias.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          aria-pressed={filtro === c}
          className={cn(CHIP, filtro === c ? CHIP_ON : CHIP_OFF)}
        >
          {c}
        </button>
      ))}
    </div>
  );
}

/* ── Componente principal ────────────────────────────────────────────── */

export function Catalogo({
  items,
  categorias: categoriasProp,
  titulo,
  existenciasModo,
  catalogoActualizadoEn,
  monedas,
  tipoNegocio,
  modulosActivos,
  especialDia,
  carrito,
  onAgregar,
  onQuitar,
  whatsappCita,
  configTasa = null,
  onVerProducto,
  genericoNegocio,
  seleccion,
  umbralPocas,
  sinResultados,
  subtitulo,
  pie,
  className,
}: {
  items: PlaceMenu[];
  categorias?: MenuCategoria[] | null;
  titulo: string;
  existenciasModo: ExistenciasModo;
  catalogoActualizadoEn?: number | null;
  /** Selector de moneda, bajo la cabecera (lo pinta la ficha). */
  monedas?: ReactNode;
  tipoNegocio?: TipoNegocio | null;
  modulosActivos: ModuloFicha[];
  especialDia?: EspecialDelDia | null;
  carrito?: Record<string, number>;
  onAgregar?: (id: string) => void;
  onQuitar?: (id: string) => void;
  whatsappCita?: string;
  configTasa?: ConfigTasa | null;
  /** Abre la ficha del producto en el modal de la ficha. */
  onVerProducto?: AbrirProducto;
  /** Icono que el negocio eligió para el mapa, como respaldo sin foto. */
  genericoNegocio?: LucideIcon;
  /**
   * Apartar (tienda) o elegir servicios (cita): los ids marcados y cómo
   * marcarlos. Sin esto el catálogo solo se mira.
   */
  seleccion?: { ids: ReadonlySet<string>; alternar: (id: string) => void };
  umbralPocas?: number;
  /** Lo que sigue a «No hay nada con ese nombre.» cuando la búsqueda no da nada. */
  sinResultados?: ReactNode;
  /** Una línea bajo el título («Se pide en el local»). */
  subtitulo?: ReactNode;
  /** Lo que cierra la lista («¿No está tu caso? Pide presupuesto»). */
  pie?: ReactNode;
  className?: string;
}) {
  const [filtro, setFiltro] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [paginaFoto, setPaginaFoto] = useState(0);
  const [paginaServicio, setPaginaServicio] = useState(0);
  const PAGE_FOTO = 8;

  const vista = determinarVista(tipoNegocio, modulosActivos);
  /* El icono del negocio manda como respaldo; si la ficha no lo trae, quedan
     las tijeras para belleza y el destello para el resto de servicios. */
  const genericoServicio =
    genericoNegocio ?? (tipoNegocio === "belleza" ? Scissors : Sparkles);

  /* Categorías ordenadas */
  const estructuradas = ordenarCategorias(categoriasProp ?? []).map(
    (c) => c.nombre,
  );
  const autodetectadas: string[] = [];
  for (const item of items) {
    const c = item.category?.trim();
    if (c && !autodetectadas.includes(c)) autodetectadas.push(c);
  }
  const todasLasCategorias = [
    ...estructuradas,
    ...autodetectadas.filter((c) => !estructuradas.includes(c)),
  ].filter((nombre) => items.some((i) => i.category?.trim() === nombre));

  /* Separar disponibles y agotados con `estaAgotado`, la misma regla que el
     panel y la carta pública: un «agotado hasta mañana» vuelve solo a
     disponibles cuando pasa `agotadoHasta`, sin que nadie escriba nada. */
  const { disponibles, agotados } = separarAgotados(items);

  /* Filtrar disponibles por categoría y búsqueda */
  const filtradosDisp = disponibles.filter((i) => {
    if (filtro && i.category?.trim() !== filtro) return false;
    if (busqueda) {
      const q = busqueda.toLowerCase();
      return (
        i.name.toLowerCase().includes(q) ||
        i.description?.toLowerCase().includes(q) ||
        false
      );
    }
    return true;
  });

  /* "Todo agotado" */
  const todoAgotado = disponibles.length === 0 && agotados.length > 0;

  /* Actualizado hace */
  const actualizadoHace = (() => {
    if (!catalogoActualizadoEn) return null;
    const mins = Math.floor((Date.now() - catalogoActualizadoEn) / 60_000);
    if (mins < 60) return `hace ${mins} min`;
    const hs = Math.floor(mins / 60);
    if (hs < 24) return `hace ${hs} h`;
    return `hace ${Math.floor(hs / 24)} d`;
  })();

  const conCarrito = Boolean(carrito && onAgregar && onQuitar);

  return (
    <AbrirProductoProvider abrir={onVerProducto}>
      <section className={cn("min-w-0", className)}>
        {/* Cabecera, como la demo: título y cuántos productos hay hoy. Los
          agotados van plegados al final, con su número. */}
        <div className="mb-gap-sm flex items-baseline justify-between gap-gap-xs">
          <h2 className="font-lv-display text-[20px] font-semibold text-ink">
            {titulo}
          </h2>
          <span className="text-meta text-ink-soft/75">
            {disponibles.length} disponibles
          </span>
        </div>

        {subtitulo && (
          <p className="-mt-gap-xs mb-gap-sm text-small text-ink-soft/75">
            {subtitulo}
          </p>
        )}

        {monedas}

        {/* "Actualizado hace X" — tienda */}
        {vista === "cuadricula" && actualizadoHace && (
          <p className="mb-gap-sm text-[12px] text-[#5B6660]">
            Precios y existencias actualizados {actualizadoHace}
          </p>
        )}

        {/* Especial del día — cafetería */}
        {vista === "lista_texto" && especialDia && (
          <EspecialBanner especial={especialDia} />
        )}

        {/* Destacados — cafetería */}
        {vista === "lista_texto" && <DestacadosScroll items={items} />}

        {/* Buscador — tienda */}
        {vista === "cuadricula" && (
          <div className="relative mb-gap-md">
            <Search
              size={16}
              strokeWidth={1.8}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft/50 pointer-events-none"
            />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar productos…"
              className="h-11 w-full rounded-xl border border-ink/10 bg-white pl-10 pr-4 font-lv text-small text-ink outline-none transition-colors focus:border-verde-400"
            />
          </div>
        )}

        {/* Chips de categoría */}
        <ChipsCategorias
          categorias={todasLasCategorias}
          filtro={filtro}
          onChange={(v) => {
            setFiltro(v);
            setPaginaFoto(0);
            setPaginaServicio(0);
          }}
        />

        {/* Todo agotado */}
        {todoAgotado && (
          <div className="mb-gap-md rounded-xl border border-ink/5 bg-sand-warm px-gap-md py-gap-sm">
            <p className="text-[13px] text-[#5B6660]">
              Hoy no queda nada disponible. Vuelve a consultar más tarde.
            </p>
          </div>
        )}

        {/* ─── Contenido por vista ───────────────────────────────────────── */}

        {vista === "lista_foto" &&
          (() => {
            const totalPaginas = Math.max(
              1,
              Math.ceil(filtradosDisp.length / PAGE_FOTO),
            );
            const paginaActual = Math.min(paginaFoto, totalPaginas - 1);
            const visiblesFoto = filtradosDisp.slice(
              paginaActual * PAGE_FOTO,
              (paginaActual + 1) * PAGE_FOTO,
            );
            const irA = (siguiente: number) =>
              setPaginaFoto(Math.max(0, Math.min(totalPaginas - 1, siguiente)));

            return (
              <>
                <div className="relative overflow-hidden rounded-2xl border border-[#E4E1D8] bg-white">
                  <AnimatePresence
                    initial={false}
                    mode="popLayout"
                    custom={paginaActual}
                  >
                    <motion.div
                      key={paginaActual}
                      initial={{ opacity: 0, x: 40 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -40 }}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                      drag={totalPaginas > 1 ? "x" : false}
                      dragDirectionLock
                      dragConstraints={{ left: 0, right: 0 }}
                      dragElastic={0.1}
                      onDragEnd={(_, info) => {
                        if (info.offset.x < -50 || info.velocity.x < -400)
                          irA(paginaActual + 1);
                        else if (info.offset.x > 50 || info.velocity.x > 400)
                          irA(paginaActual - 1);
                      }}
                      className="px-gap-md"
                    >
                      {filtradosDisp.length === 0 && !todoAgotado && (
                        <p className="py-gap-md text-[13px] text-ink-soft/60">
                          No hay productos en esta categoría.
                        </p>
                      )}
                      {visiblesFoto.map((item) => (
                        <FilaConFoto
                          key={item.id ?? item.name}
                          item={item}
                          carrito={conCarrito ? carrito : undefined}
                          onAgregar={conCarrito ? onAgregar : undefined}
                          onQuitar={conCarrito ? onQuitar : undefined}
                          agotado={false}
                          configTasa={configTasa}
                          generico={genericoNegocio}
                        />
                      ))}
                    </motion.div>
                  </AnimatePresence>
                </div>

                <Paginador
                  pagina={paginaActual}
                  total={totalPaginas}
                  onChange={irA}
                  etiqueta="la carta"
                />
              </>
            );
          })()}

        {vista === "lista_texto" &&
          (() => {
            /* Agrupa por categoría manteniendo el orden de todasLasCategorias.
           Los sin categoría van en un grupo al final. */
            const sinFiltroDeCategoria = filtradosDisp;
            const gruposOrdenados: Array<{
              cat: string | null;
              items: PlaceMenu[];
            }> =
              todasLasCategorias.length > 1
                ? todasLasCategorias
                    .map((cat) => ({
                      cat: cat as string | null,
                      items: sinFiltroDeCategoria.filter(
                        (i) => i.category?.trim() === cat,
                      ),
                    }))
                    .filter((g) => g.items.length > 0)
                : [{ cat: null, items: sinFiltroDeCategoria }];

            const sinCat = sinFiltroDeCategoria.filter(
              (i) => !i.category?.trim(),
            );
            if (sinCat.length > 0 && todasLasCategorias.length > 1) {
              gruposOrdenados.push({ cat: null, items: sinCat });
            }

            return (
              <div className="flex flex-col gap-gap-md">
                {gruposOrdenados.map((grupo) => (
                  <GrupoTexto
                    key={grupo.cat ?? "__sin__"}
                    cat={grupo.cat}
                    items={grupo.items}
                    carrito={conCarrito ? carrito : undefined}
                    onAgregar={conCarrito ? onAgregar : undefined}
                    onQuitar={conCarrito ? onQuitar : undefined}
                    configTasa={configTasa}
                    generico={genericoNegocio}
                  />
                ))}
              </div>
            );
          })()}

        {vista === "cuadricula" && (
          <div className="grid grid-cols-2 gap-[10px]">
            {filtradosDisp.map((item) => (
              <TarjetaCuadricula
                key={item.id ?? item.name}
                item={item}
                existenciasModo={existenciasModo}
                agotado={false}
                configTasa={configTasa}
                generico={genericoNegocio}
                umbralPocas={umbralPocas}
                elegido={Boolean(item.id && seleccion?.ids.has(item.id))}
                onElegir={
                  seleccion && item.id
                    ? () => seleccion.alternar(item.id!)
                    : undefined
                }
              />
            ))}
            {filtradosDisp.length === 0 && !todoAgotado && (
              <p className="col-span-2 py-gap-md text-[13px] text-ink-soft/60">
                {busqueda
                  ? <>No hay nada con ese nombre. {sinResultados}</>
                  : "No hay productos en esta categoría."}
              </p>
            )}
          </div>
        )}

        {vista === "servicios" &&
          (() => {
            const totalPaginas = Math.max(
              1,
              Math.ceil(filtradosDisp.length / PAGE_SERVICIO),
            );
            const paginaActual = Math.min(paginaServicio, totalPaginas - 1);
            const visiblesServicio = filtradosDisp.slice(
              paginaActual * PAGE_SERVICIO,
              (paginaActual + 1) * PAGE_SERVICIO,
            );

            return (
              <>
                <div className="overflow-hidden rounded-2xl border border-[#E4E1D8] bg-white px-gap-md">
                  {visiblesServicio.map((item) => (
                    <FilaServicio
                      key={item.id ?? item.name}
                      item={item}
                      whatsappCita={whatsappCita}
                      agotado={false}
                      configTasa={configTasa}
                      generico={genericoServicio}
                      elegido={Boolean(item.id && seleccion?.ids.has(item.id))}
                      onElegir={
                        seleccion && item.id
                          ? () => seleccion.alternar(item.id!)
                          : undefined
                      }
                    />
                  ))}
                </div>
                <Paginador
                  pagina={paginaActual}
                  total={totalPaginas}
                  onChange={setPaginaServicio}
                  etiqueta="los servicios"
                />
              </>
            );
          })()}

        {/* Grupo de agotados — siempre al final */}
        <GrupoAgotados
          items={agotados}
          vista={vista}
          existenciasModo={existenciasModo}
          whatsappCita={whatsappCita}
          configTasa={configTasa}
          genericoServicio={genericoServicio}
          genericoProducto={genericoNegocio}
        />

        {pie}

        {/* "Actualizado hace X" — no tienda (tienda lo muestra arriba) */}
        {vista !== "cuadricula" && actualizadoHace && (
          <p className="mt-gap-sm text-right font-lv-display text-meta text-ink-soft/50">
            {COPY.actualizadoHace} {actualizadoHace}
          </p>
        )}
      </section>
    </AbrirProductoProvider>
  );
}
