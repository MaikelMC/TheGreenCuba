import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * La firma de la cabecera de identidad que pone el proxy.
 *
 * El proxy resuelve la sesión y le pasa al render quién eres en
 * `AUTH_USER_HEADER`. Pero las rutas de API **no pasan por el proxy** (su
 * `matcher` excluye `/api`), así que una petición a `/api/...` puede traer esa
 * cabecera escrita a mano por el cliente. `getAppUser` la leía sin más, y con
 * eso cualquiera podía mandar el id de otra cuenta y actuar como ella: bastaba
 * un `fetch` con la cabecera puesta.
 *
 * La cerradura es una firma HMAC con el secreto que ya existe para Better Auth.
 * El proxy firma el valor que escribe; `getAppUser` solo acepta la cabecera si
 * la firma cuadra. El cliente no puede fabricarla sin el secreto, y una ruta de
 * API sin cabecera firmada cae al camino de siempre (`auth.api.getSession`).
 *
 * Se usa `BETTER_AUTH_SECRET` y no una variable nueva a propósito: el servidor
 * de autenticación ya no arranca sin ella, así que aquí siempre hay clave.
 */

export const AUTH_SIGNATURE_HEADER = "x-lv-auth-signature";

function clave(): string | null {
  const secreto = process.env.BETTER_AUTH_SECRET?.trim();
  return secreto && secreto.length > 0 ? secreto : null;
}

/** Firma un valor de identidad. `null` si no hay secreto configurado. */
export function firmarIdentidad(valor: string): string | null {
  const secreto = clave();
  if (!secreto) return null;
  return createHmac("sha256", secreto).update(valor).digest("base64url");
}

/**
 * ¿La firma corresponde a este valor?
 *
 * Se comparan los buffers y no las cadenas para no filtrar por tiempo cuántos
 * caracteres de la firma son correctos. Una firma de longitud distinta se
 * descarta antes de `timingSafeEqual`, que exige buffers del mismo tamaño.
 */
export function firmaValida(
  valor: string,
  firma: string | null | undefined,
): boolean {
  const secreto = clave();
  if (!secreto || !firma) return false;

  let recibida: Buffer;
  try {
    recibida = Buffer.from(firma, "base64url");
  } catch {
    return false;
  }

  const esperada = createHmac("sha256", secreto).update(valor).digest();
  return recibida.length === esperada.length && timingSafeEqual(recibida, esperada);
}
