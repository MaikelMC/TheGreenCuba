/**
 * El freno de los intentos de vinculación.
 *
 * `/start CODIGO` era lo único del bot que se podía probar sin límite: el tope
 * de veinte por minuto vive en `manejarTextoLibre`, y el alta del vínculo se
 * atiende antes. Como el código es la credencial, probar sin freno era probar
 * la puerta de otro negocio con un diccionario.
 *
 * Se cuentan **fallos, no intentos**: un código bueno no gasta cupo y además
 * limpia la cuenta, que es lo que hace que quien se equivoca dos veces y acierta
 * a la tercera no arrastre el castigo. La ventana es deslizante —cada instante
 * mira los fallos de los últimos quince minutos—, así que el bloqueo se cae solo
 * sin ningún temporizador.
 *
 * Vive en un módulo aparte y con el reloj por parámetro para poder probarlo sin
 * esperar quince minutos.
 */

/** Fallos que caben antes de bloquear. */
export const MAX_INTENTOS_VINCULACION = 5;

/** Lo que dura la memoria de un fallo. */
export const VENTANA_INTENTOS_VINCULACION_MS = 15 * 60_000;

export interface ContadorIntentos {
  /** ¿Está bloqueado ahora mismo? No anota nada. */
  bloqueado(clave: string, ahora?: number): boolean;
  /** Anota un fallo. */
  anotar(clave: string, ahora?: number): void;
  /** Borra la cuenta de esa clave: se usó un código bueno. */
  limpiar(clave: string): void;
  /** Fallos que quedan antes de bloquear. */
  restantes(clave: string, ahora?: number): number;
}

/**
 * Un contador por clave —el `chat_id`—, en memoria del proceso.
 *
 * Mismo reparto que `rate-limit.ts`: el cubo vive en el proceso, así que con
 * varias instancias el tope real se multiplica por instancias. Con un chat de
 * Telegram probando códigos de 31⁶ combinaciones, la diferencia no importa; si
 * algún día importa, esto es `INCR` con caducidad en Redis.
 */
export function crearContadorIntentos({
  max = MAX_INTENTOS_VINCULACION,
  ventanaMs = VENTANA_INTENTOS_VINCULACION_MS,
}: {
  max?: number;
  ventanaMs?: number;
} = {}): ContadorIntentos {
  const porClave = new Map<string, number[]>();

  /** Los fallos que aún cuentan, podando los que se cayeron de la ventana. */
  function vigentes(clave: string, ahora: number): number[] {
    const lista = porClave.get(clave);
    if (!lista) return [];
    const vivos = lista.filter((instante) => ahora - instante < ventanaMs);
    /* La clave se borra al quedarse sin fallos: sin esto, la tabla crecería con
       cada chat que probó un código una vez en toda su vida. */
    if (vivos.length === 0) porClave.delete(clave);
    else porClave.set(clave, vivos);
    return vivos;
  }

  return {
    bloqueado(clave, ahora = Date.now()) {
      return vigentes(clave, ahora).length >= max;
    },
    anotar(clave, ahora = Date.now()) {
      const vivos = vigentes(clave, ahora);
      vivos.push(ahora);
      porClave.set(clave, vivos);
    },
    limpiar(clave) {
      porClave.delete(clave);
    },
    restantes(clave, ahora = Date.now()) {
      return Math.max(0, max - vigentes(clave, ahora).length);
    },
  };
}
