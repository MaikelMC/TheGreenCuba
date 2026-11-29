/**
 * Decisiones editoriales de la portada, para cambiarlas sin tocar componentes.
 *
 * `destacadoDomicilio` es el slug del negocio que abre la sección «A domicilio».
 * La etiqueta la pone el dato, no esta línea: si de verdad es el que más
 * interacciones tiene entre los de domicilio, sale como «Top a domicilio»; si
 * no, como «Recomendado por La Verde». Así la portada nunca afirma un primer
 * puesto que no tiene. Vacío = sin destacado, manda el orden por interacciones.
 */
export const PORTADA = {
  destacadoDomicilio: "yoyi-sabor",
} as const;
