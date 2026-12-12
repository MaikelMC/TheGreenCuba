import { Gift } from "lucide-react";
import type { MetaSello } from "@/lib/fidelidad";
import { conAlfa, type VarianteColor } from "@/lib/marca/color";
import type { SelloTarjeta } from "@/lib/tarjeta-tipos";
import { ICONO_SELLO } from "./icono-sello";

/**
 * La cara de la tarjeta de sellos, con el color del negocio.
 *
 * Es la pieza que comparten la vista previa del panel y la tarjeta del
 * cliente. Los colores llegan ya resueltos (`VarianteColor`, texto a 4,5:1
 * sobre el fondo) y van en `style` porque salen de la base, no de los tokens.
 *
 * Casillas: **llenas** con el sello del tipo, **vacías** con borde discontinuo
 * y **de premio** con un regalo y borde sólido. Cinco por fila: con 20 casillas
 * son cuatro filas y cada casilla sigue midiendo 44 px o más en 360 px.
 */
export function CaraTarjeta({
  nombreNegocio,
  colores,
  sello,
  metas,
  sellos,
  frase,
  nombreCliente,
}: {
  nombreNegocio: string;
  colores: VarianteColor;
  sello: SelloTarjeta;
  metas: MetaSello[];
  /** Sellos del ciclo actual. */
  sellos: number;
  /** La única frase de progreso (`fraseTarjeta`). */
  frase: string;
  nombreCliente?: string | null;
}) {
  const { fondo, texto } = colores;
  const total = metas[metas.length - 1]?.sellos ?? 0;
  const llenos = Math.min(Math.max(0, sellos), total);
  const premios = new Map(metas.map((m) => [m.sellos, m.premio]));
  const Icono = ICONO_SELLO[sello];

  return (
    <div
      className="relative flex flex-col gap-gap-md overflow-hidden rounded-3xl p-gutter shadow-card"
      style={{ backgroundColor: fondo, color: texto }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 size-[170px] rounded-full border-[22px]"
        style={{ borderColor: conAlfa(texto, 0.07) }}
      />

      <div className="relative flex items-start justify-between gap-gap-sm">
        <div className="flex min-w-0 flex-col gap-[2px]">
          <span className="font-lv-display text-meta font-semibold uppercase tracking-[0.06em] opacity-85">
            Cliente frecuente
          </span>
          <span className="truncate font-lv-display text-[22px] font-bold leading-tight">
            {nombreNegocio}
          </span>
        </div>
        <p className="shrink-0 text-right font-lv-display leading-none" aria-label={`${llenos} de ${total} sellos`}>
          <span className="text-[34px] font-bold tabular-nums">{llenos}</span>
          <span className="text-body opacity-75">/{total}</span>
        </p>
      </div>

      <div className="relative grid grid-cols-[repeat(5,minmax(44px,1fr))] gap-[10px]">
        {Array.from({ length: total }, (_, i) => {
          const numero = i + 1;
          const lleno = numero <= llenos;
          const premio = premios.get(numero);
          /* «Sello 3 puesto», «Sello 4 vacío», «Sello 5: premio, una bambina gratis». */
          const estado = lleno ? " puesto" : premio ? "" : " vacío";
          const detallePremio = premio ? `: premio, ${premio.charAt(0).toLowerCase()}${premio.slice(1)}` : "";
          return (
            <div
              key={numero}
              role="img"
              aria-label={`Sello ${numero}${estado}${detallePremio}`}
              className="grid aspect-square w-full place-items-center rounded-full border-2"
              style={
                lleno
                  ? { backgroundColor: texto, borderColor: texto, color: fondo }
                  : premio
                    ? { backgroundColor: conAlfa(texto, 0.12), borderColor: conAlfa(texto, 0.85), color: texto }
                    : { borderColor: conAlfa(texto, 0.7), borderStyle: "dashed" }
              }
            >
              {lleno ? (
                <Icono size={24} strokeWidth={2} aria-hidden="true" />
              ) : premio ? (
                <Gift size={22} strokeWidth={2} aria-hidden="true" />
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="relative flex items-center justify-between gap-gap-xs text-small">
        <span className="font-semibold">{frase}</span>
        {nombreCliente && <span className="shrink-0 text-meta opacity-80">{nombreCliente}</span>}
      </div>
    </div>
  );
}
