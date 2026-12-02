/**
 * Las reglas fijas de la fase 4, comprobables sobre una pantalla ya montada.
 *
 * El vigilante de `textos-bot.test.ts` mira el código fuente: encuentra los
 * símbolos de formato y mide las cadenas escritas a mano. Esto mira lo que el
 * dueño **ve**, después de unir textos, líneas de datos y botones. Una pantalla
 * que crece con la carta o con los resultados no rompe ninguna cadena del
 * código y, sin embargo, puede pasarse de cinco líneas o quedarse sin salida.
 *
 * Vive fuera del servidor para poder probarlo sin base de datos ni Telegram.
 */

/** Un botón tal como lo pinta el bot: vuelve con un callback o abre un enlace. */
export interface BotonPantalla {
  text: string;
  callback_data?: string;
  url?: string;
}

/** Lo que se manda en un mensaje: su texto y sus filas de botones. */
export interface Pantalla {
  nombre: string;
  texto: string;
  botones: readonly (readonly BotonPantalla[])[];
}

/** Las líneas que caben antes del primer botón. */
export const MAX_LINEAS_PANTALLA = 5;

const FLECHA = /[←↑→↓⟵⟶]/;
const SUELTO = /^(s[ií]|no)$/i;
const FORMATO = /[*`_]/;
const EMOJI = /^\p{Extended_Pictographic}/u;

/**
 * Las reglas que esta pantalla rompe, en frases cortas. Lista vacía = cumple.
 *
 * Se comprueban solo las que se pueden decidir mirando el mensaje: una acción
 * destructiva en su propia fila o «verbo y objeto» en un botón necesitan saber
 * qué hace cada callback, y eso se revisa en el código, no aquí.
 *
 * `maxLineas` existe para las pantallas de datos —la carta, la ficha, la
 * plantilla—, que hoy pasan del tope y lo van a dejar de hacer con la 2.7 y la
 * 4.7; sus demás reglas sí se comprueban.
 *
 * El emoji del titular no es adorno: es lo que distingue de un vistazo «te
 * entendí» de «no te entendí» sin leer la frase. Va delante y uno solo.
 */
export function revisarPantalla(
  pantalla: Pantalla,
  { maxLineas = MAX_LINEAS_PANTALLA }: { maxLineas?: number } = {},
): string[] {
  const fallos: string[] = [];
  const texto = pantalla.texto.trim();

  const lineas = texto === "" ? 0 : texto.split("\n").length;
  if (lineas > maxLineas) {
    fallos.push(
      `«${pantalla.nombre}» tiene ${lineas} líneas antes del primer botón (máximo ${maxLineas}).`,
    );
  }
  if (FORMATO.test(texto)) {
    fallos.push(
      `«${pantalla.nombre}» lleva un símbolo de formato en el texto.`,
    );
  }

  /* La cara del bot: cada pantalla abre con el emoji de su tipo. La lista de
     comandos de un grupo de ayuda es la única que abre con `/`, porque cada
     línea empieza por el comando y un emoji delante lo escondería. */
  if (!EMOJI.test(texto) && !texto.startsWith("/")) {
    fallos.push(
      `«${pantalla.nombre}» no abre con un emoji ni es una lista de comandos.`,
    );
  }

  if (pantalla.botones.length === 0) {
    fallos.push(`«${pantalla.nombre}» no tiene ningún botón: no hay salida.`);
  }

  for (const fila of pantalla.botones) {
    for (const boton of fila) {
      if (!boton.text.trim()) {
        fallos.push(`«${pantalla.nombre}» tiene un botón sin texto.`);
      }
      if (FLECHA.test(boton.text)) {
        fallos.push(
          `«${pantalla.nombre}» tiene una flecha en el botón «${boton.text}».`,
        );
      }
      if (SUELTO.test(boton.text.trim())) {
        fallos.push(
          `«${pantalla.nombre}» tiene un botón «${boton.text}» a secas.`,
        );
      }
      if (FORMATO.test(boton.text)) {
        fallos.push(
          `«${pantalla.nombre}» tiene un símbolo de formato en el botón «${boton.text}».`,
        );
      }
    }
  }

  return fallos;
}
