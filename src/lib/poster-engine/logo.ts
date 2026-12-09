/**
 * La carga del logo para el canvas.
 *
 * La URL no es la del bucket: es un endpoint del propio dominio que devuelve el
 * logo en PNG cuadrado (ver `/api/business/estados/logo`). Dibujar una imagen
 * de otro origen sin CORS contamina el canvas y `toBlob` lanza `SecurityError`
 * justo al final, cuando el dueño ya cree que tiene su estado.
 *
 * Cualquier fallo —404, red, formato— devuelve `null`: el póster cae a las
 * iniciales del negocio, que es mejor que un hueco.
 */
export function cargarLogo(
  url: string | null | undefined,
): Promise<HTMLImageElement | null> {
  if (!url || typeof Image === "undefined") return Promise.resolve(null);

  return new Promise((resolve) => {
    const imagen = new Image();
    imagen.crossOrigin = "anonymous";
    imagen.decoding = "async";
    imagen.onload = () => resolve(imagen);
    imagen.onerror = () => resolve(null);
    imagen.src = url;
  });
}
