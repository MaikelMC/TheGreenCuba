import type { LugarPortada, LugarTop } from "@/lib/portada-server";

/* El orden del «Top del mes» y de «A domicilio», aparte de la carga para poder
   probarlo sin base. */

/** De más a menos interacciones; a igualdad, por nombre. */
export function ordenarPorInteracciones(
  lugares: LugarPortada[],
  interacciones: Map<string, number>,
): LugarTop[] {
  return lugares
    .map((lugar) => ({ ...lugar, interacciones: interacciones.get(lugar.id) ?? 0 }))
    .sort(
      (a, b) =>
        b.interacciones - a.interacciones || a.name.localeCompare(b.name, "es"),
    )
    .map((lugar, index) => ({ ...lugar, posicion: index + 1 }));
}

/**
 * La sección «A domicilio»: los que reparten, de más a menos interacciones, con
 * el destacado editorial delante si reparte. `primeroEsTop` dice si ese primero
 * es además el que más interacciones tiene, para que la etiqueta no mienta.
 */
export function ordenarDomicilio(
  top: LugarTop[],
  destacadoSlug: string,
): { lista: LugarTop[]; primeroEsTop: boolean } {
  const reparten = top
    .filter((lugar) => lugar.aDomicilio)
    .map((lugar, index) => ({ ...lugar, posicion: index + 1 }));
  const destacado = destacadoSlug
    ? reparten.find((lugar) => lugar.slug === destacadoSlug)
    : undefined;
  if (!destacado) {
    return {
      lista: reparten,
      primeroEsTop: (reparten[0]?.interacciones ?? 0) > 0,
    };
  }
  const maximo = reparten[0]?.interacciones ?? 0;
  return {
    lista: [destacado, ...reparten.filter((lugar) => lugar !== destacado)],
    primeroEsTop: maximo > 0 && destacado.interacciones >= maximo,
  };
}
