/**
 * Las horas, para leer: en 12 horas con AM/PM («2:30 PM»), que es como las
 * muestran los teléfonos.
 *
 * Solo es lo que se **pinta**. Lo que se guarda, se compara y se parsea sigue
 * siendo `HH:MM` de 24 horas —el horario, las franjas, el marcado para los
 * buscadores—: cambiarlo ahí rompería la lógica sin que nadie lo notara.
 *
 * Módulo puro y sin dependencias a propósito: lo leen la ficha, la carta, el
 * bot de Telegram y el panel, y ninguno debería arrastrar al otro para formatear
 * una hora.
 */

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * 870 → `"2:30 PM"`. Medianoche es `"12:00 AM"` y mediodía `"12:00 PM"`.
 *
 * Acepta más de 1440 minutos (un cierre pasada la medianoche, como las 25:00 de
 * un local que cierra a la una) y da la hora del día que toca.
 */
export function horaAmPm(minutos: number): string {
  const dia = ((Math.round(minutos) % 1440) + 1440) % 1440;
  const h = Math.floor(dia / 60);
  const m = dia % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** `"14:30"` → `"2:30 PM"`. Vacío si el texto no es una hora `HH:MM` válida. */
export function horaAmPmDeTexto(hora: string): string {
  const m = HHMM.exec(hora.trim());
  return m ? horaAmPm(Number(m[1]) * 60 + Number(m[2])) : "";
}

/**
 * Un tramo de horas, sin repetir el AM/PM cuando es el mismo en las dos puntas:
 * `"10:00 – 10:30 AM"`, y `"11:30 AM – 12:00 PM"` cuando cruza el mediodía. Cabe
 * en un botón de móvil, que es donde se enseñan las franjas de entrega.
 */
export function rangoAmPm(inicioMin: number, finMin: number): string {
  const inicio = horaAmPm(inicioMin);
  const fin = horaAmPm(finMin);
  return inicio.slice(-2) === fin.slice(-2)
    ? `${inicio.slice(0, -3)} – ${fin}`
    : `${inicio} – ${fin}`;
}

/** 14 → `"2 PM"`: la hora en punto, para las etiquetas de una gráfica por hora. */
export function horaEnPuntoAmPm(hora: number): string {
  const h = ((Math.round(hora) % 24) + 24) % 24;
  return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
}

/* `H:MM` o `HH:MM` suelto en un texto, sin am/pm detrás. Sin `lookbehind`: este
   módulo viaja al navegador y Safari anterior al 16.4 no lo entiende y rompe el
   archivo entero. El carácter anterior se captura y se devuelve. */
const HORA_SUELTA = /(^|[^\d:])(\d{1,2}):([0-5]\d)(?!\d)(?!\s*[ap]\.?\s*m)/gi;

/**
 * Un horario escrito a mano por el dueño, con sus horas pasadas a 12 horas:
 * `"9:00 - 18:00"` → `"9:00 AM - 6:00 PM"`.
 *
 * Es texto libre y no se puede adivinar: solo se convierte cuando **delata que
 * está en 24 horas** —alguna hora de 13 en adelante, un cero delante («09:00»)
 * o las «00:00»/«24:00»—. «9:00 - 6:00» o «9:00 - 12:00» no dicen si son de la
 * mañana o de la noche y se dejan como están, igual que el lector de horarios
 * (`estadoDesdeTexto`) se niega a interpretarlos. Lo que ya lleva AM/PM y todo
 * lo que no es una hora con minutos («de 9 a 18», «Cerrado el 14») no se toca.
 */
export function horarioTextoAmPm(texto: string): string {
  const horas = [...texto.matchAll(HORA_SUELTA)].map(([, , hora = "", minutos = ""]) => ({
    hora,
    h: Number(hora),
    minutos,
  }));
  /* «24:30» no es una hora (solo valen las 24:00, como medianoche): si algo del
     texto no cuadra, no se toca nada en vez de convertir la mitad. */
  if (horas.some(({ h, minutos }) => h > 24 || (h === 24 && minutos !== "00"))) return texto;

  const lo24 = horas.some(
    ({ hora, h }) => (hora.length === 2 && hora.startsWith("0")) || h >= 13 || h === 0,
  );
  if (!lo24) return texto;

  return texto.replace(
    HORA_SUELTA,
    (_todo, previo: string, hora: string, minutos: string) =>
      previo + horaAmPm(Number(hora) * 60 + Number(minutos)),
  );
}
