/**
 * Las guías locales: «Dónde desayunar en Santiago pagando en CUP» y similares.
 *
 * Son archivos de contenido, no filas de la base: se escriben a mano, se
 * revisan en el diff y se publican con un despliegue. Para añadir una, copia
 * la forma de `Guia` en `GUIAS` y pon `publicada: true` cuando esté lista.
 *
 * **No hay guías de ejemplo.** Mientras la lista esté vacía (o sin ninguna
 * publicada) no existe `/guias`, la portada no enseña la sección, el pie no
 * enlaza y el sitemap no las nombra.
 *
 * Temas propuestos en el diseño, por si sirven de punto de partida:
 * - Dónde desayunar en Santiago pagando en CUP.
 * - Negocios con planta: abiertos aunque se vaya la corriente.
 * - Comida a domicilio en Santiago esta noche.
 */
export interface Guia {
  /** La URL: `/guias/<slug>`. Minúsculas, sin tildes, con guiones. No se cambia. */
  slug: string;
  titulo: string;
  /** Provincia de la guía, con tildes, tal como se guarda en las fichas
      («Santiago de Cuba»). La portada enseña las de su ciudad. */
  ciudad: string;
  /** Una o dos frases: van en la tarjeta, en la descripción y en las vistas previas. */
  resumen: string;
  /** El texto, un párrafo por elemento. */
  cuerpo: string[];
  /** Slugs de los negocios que la guía recomienda, en su orden. Los que no
      existan o no estén publicados no se pintan. */
  negocios: string[];
  /** Fecha de publicación, `AAAA-MM-DD`. */
  fecha: string;
  /** Última revisión, `AAAA-MM-DD`, si se actualizó después. */
  actualizada?: string;
  publicada: boolean;
}

export const GUIAS: Guia[] = [];

/** Las publicadas, de la más reciente a la más antigua. */
export const GUIAS_PUBLICADAS: readonly Guia[] = GUIAS.filter(
  (guia) => guia.publicada,
).sort((a, b) => b.fecha.localeCompare(a.fecha));

export function guiaPath(slug: string): string {
  return `/guias/${slug}`;
}

export function getGuia(slug: string): Guia | null {
  return GUIAS_PUBLICADAS.find((guia) => guia.slug === slug) ?? null;
}

/** Sin tildes ni mayúsculas, para comparar ciudades escritas a mano. */
function normalizar(valor: string): string {
  return valor
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

export function guiasDeCiudad(ciudad: string): Guia[] {
  return GUIAS_PUBLICADAS.filter(
    (guia) => normalizar(guia.ciudad) === normalizar(ciudad),
  );
}
