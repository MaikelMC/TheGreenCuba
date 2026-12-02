/**
 * Un aviso que solo se manda una vez al día por clave —el `chat_id`—.
 *
 * Existe para los mensajes que el bot no lee: una nota de voz o un sticker se
 * contestan con la misma frase («por ahora solo leo texto»), y repetirla en
 * cada intento es ruido. La ventana es deslizante de veinticuatro horas, sin
 * temporizadores: cada consulta mira cuándo se mandó el último aviso.
 *
 * Vive aparte y con el reloj por parámetro para poder probarlo sin esperar un
 * día, igual que `vinculacion-limite.ts`.
 */

/** Lo que dura el silencio después de un aviso. */
export const VENTANA_AVISO_MS = 24 * 60 * 60_000;

/** A partir de cuántas claves se poda la tabla por dentro. */
const PODA_A_PARTIR_DE = 1_000;

export interface AvisoDiario {
  /** ¿Toca mandarlo ahora? Si toca, lo anota para que el siguiente no salga. */
  toca(clave: string, ahora?: number): boolean;
}

/**
 * Un aviso por clave, en memoria del proceso.
 *
 * Mismo reparto que `rate-limit.ts` y `vinculacion-limite.ts`: con varias
 * instancias, cada una tiene su propia memoria y el aviso puede salir más de
 * una vez al día. Para una frase que solo se manda si el dueño insiste, la
 * diferencia no importa; si algún día importa, esto es `SET NX EX` en Redis.
 */
export function crearAvisoDiario({
  ventanaMs = VENTANA_AVISO_MS,
}: {
  ventanaMs?: number;
} = {}): AvisoDiario {
  const ultimo = new Map<string, number>();

  /** Quita las claves viejas: sin esto la tabla crece con cada chat que probó
   * una nota de voz una vez en toda su vida. */
  function podar(ahora: number): void {
    for (const [clave, instante] of ultimo) {
      if (ahora - instante >= ventanaMs) ultimo.delete(clave);
    }
  }

  return {
    toca(clave, ahora = Date.now()) {
      const anterior = ultimo.get(clave);
      if (anterior !== undefined && ahora - anterior < ventanaMs) return false;

      if (ultimo.size >= PODA_A_PARTIR_DE) podar(ahora);
      ultimo.set(clave, ahora);
      return true;
    },
  };
}
