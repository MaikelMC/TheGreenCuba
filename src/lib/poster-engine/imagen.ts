/**
 * Cargar una imagen para el canvas.
 *
 * Los stickers se piden por el proxy del mismo origen (`/api/estados/stickers/
 * {id}/imagen`), así el canvas no queda manchado y el PNG se puede exportar. La
 * foto propia ya vive como `blob:` en el móvil del dueño.
 *
 * Nunca lanza: sin red o con un archivo roto devuelve `null` y la pantalla
 * decide qué enseñar. Un estado sin imagen sigue generándose.
 */
export function cargarImagen(url: string): Promise<HTMLImageElement | null> {
  if (typeof document === "undefined" || !url) return Promise.resolve(null);

  return new Promise((resolver) => {
    const imagen = new Image();
    imagen.decoding = "async";
    imagen.onload = () => resolver(imagen);
    imagen.onerror = () => resolver(null);
    imagen.src = url;
  });
}
