import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import { CategoryIcon } from "@/components/admin/category-icon";
import type { UserPlace } from "@/lib/places-store";
import { estadoAhora } from "@/lib/ficha/horario";
import { placeIcon } from "@/lib/places";

/**
 * Listado de fichas para los hubs de categoría y ciudad.
 *
 * Texto y enlace, sin foto: estas páginas existen para que el HTML lleve el
 * nombre, la categoría y la ubicación de cada negocio a un buscador, y para que
 * alguien con datos móviles llegue a la ficha sin descargar una rejilla de
 * portadas. La ficha es la que enseña las fotos.
 */
export function PlaceLinkList({
  places,
}: {
  places: { place: UserPlace; href: string }[];
}) {
  /* El estado se calcula aquí, en el servidor, con la hora de Cuba: este
     componente no se hidrata, así que no hay desajuste posible con el cliente.
     La página se revalida cada 15 minutos. */
  const now = new Date();
  return (
    <ul className="mt-gap-lg grid gap-gap-sm sm:grid-cols-2">
      {places.map(({ place, href }) => {
        const location = [place.city, place.province]
          .filter(Boolean)
          .filter((value, index, list) => list.indexOf(value) === index)
          .join(" · ");
        const estado = estadoAhora({
          horario: place.horario ?? null,
          schedule: place.schedule ?? "",
          status: place.status,
          now,
        });

        return (
          <li key={place.id}>
            <Link
              href={href}
              className="group flex h-full gap-gap-sm rounded-2xl border border-ink/10 bg-white p-gap-md shadow-soft transition duration-300 ease-outquint hover:-translate-y-[2px] hover:border-verde-300 hover:shadow-card"
            >
              <span
                aria-hidden
                className="grid size-10 shrink-0 place-items-center rounded-full bg-verde-50"
              >
                <CategoryIcon
                  icon={placeIcon(place.icon, place.category)}
                  size={20}
                  strokeWidth={1.6}
                  className="text-verde-700/60"
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-start justify-between gap-gap-xs">
                  <span className="font-lv-display text-body font-bold leading-snug text-ink group-hover:text-verde-700">
                    {place.name}
                  </span>
                  <ArrowUpRight
                    size={14}
                    strokeWidth={2}
                    aria-hidden
                    className="mt-1 shrink-0 text-verde-700"
                  />
                </span>
                <span className="mt-1 block text-small text-ink-soft/75">
                  {[place.category, place.barrio].filter(Boolean).join(" · ")}
                </span>
                {estado !== "desconocido" && (
                  <span
                    className={`mt-1 inline-flex items-center gap-[6px] text-meta font-semibold ${
                      estado === "abierto" ? "text-verde-700" : "text-ink-soft/75"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`size-2 rounded-full ${
                        estado === "abierto" ? "bg-verde-500" : "bg-ink-soft/40"
                      }`}
                    />
                    {estado === "abierto" ? "Abierto ahora" : "Cerrado ahora"}
                  </span>
                )}
                {location && (
                  <span className="mt-1 flex items-center gap-[4px] text-meta text-ink-soft/75">
                    <MapPin size={12} strokeWidth={1.8} aria-hidden />
                    {location}
                  </span>
                )}
                {place.description && (
                  <span className="mt-gap-xs line-clamp-2 block text-small leading-relaxed text-ink-soft/75">
                    {place.description}
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
