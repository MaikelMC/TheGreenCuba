/**
 * Qué plaza de la semana ocupa un estado nuevo.
 *
 * Es el índice que viaja en `estados_publicados.orden` y lo que el `unique`
 * `(negocio_id, semana, orden)` vigila. Se pregunta por el **primer hueco**, no
 * por «cuántas hay»: si el dueño borró un estado de en medio, esa plaza vuelve a
 * estar libre, y un recuento diría que la siguiente es la que ya está ocupada.
 *
 * Sin tope (`null`) tampoco vale «tantas como hay» por el mismo motivo: con las
 * plazas 0 y 2 ocupadas, «hay 2» señalaría la 2 otra vez. Se busca el primer
 * número libre y se para en el primero que aparezca después del último usado.
 *
 * Devuelve `-1` cuando no cabe. El módulo es puro para poder probarlo sin base:
 * la carrera entre dos altas no se resuelve aquí, la corta el índice único.
 */
export function plazaLibre(usados: ReadonlySet<number>, tope: number | null): number {
  const fin = tope ?? (usados.size === 0 ? 1 : Math.max(...usados) + 2);
  for (let plaza = 0; plaza < fin; plaza += 1) {
    if (!usados.has(plaza)) return plaza;
  }
  return -1;
}
