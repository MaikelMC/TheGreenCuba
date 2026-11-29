/**
 * El `<script type="application/ld+json">` que leen los buscadores.
 *
 * Existe para no repetir en cada página el escapado de `<`: dentro de un script
 * un `<` literal puede cerrar la etiqueta, y un dato de la base con esa forma
 * rompería la página. El resto del JSON viaja tal cual.
 */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}
