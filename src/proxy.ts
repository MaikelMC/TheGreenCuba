import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { forcePublicRedirect } from "@/lib/auth/public-origin";
import {
  AUTH_SIGNATURE_HEADER,
  firmarIdentidad,
} from "@/lib/auth/proxy-identity";
import { auth } from "@/lib/auth/server";
import { destinoDeFichaAntigua } from "@/lib/ficha-url-server";
import { idDeFichaAntigua } from "@/lib/structured-data";
import {
  DEV_COOKIE,
  DEV_IDENTITY,
  devAccessEnabled,
  isDevCookie,
} from "@/lib/dev-access";
import {
  REFERRAL_COOKIE,
  REFERRAL_COOKIE_OPTIONS,
  REFERRAL_PARAM,
} from "@/lib/referral";
import { AUTH_USER_HEADER, isProtected, needsAppUser } from "@/lib/session";

/**
 * Puerta de entrada del sitio.
 *
 * Se llamaba `middleware.ts` hasta Next 16, que renombró la convención a
 * `proxy` —el nombre nuevo dice mejor lo que hace: está en el borde de la red,
 * no dentro del render—. El runtime también cambió: el proxy corre sobre Node,
 * no sobre Edge. Aquí da igual, porque ya no hay criptografía propia.
 *
 * Aquí también se resuelve **quién eres** y se reenvía al render en una
 * cabecera: el render no puede llamar a `auth.getSession()` sin arriesgarse a
 * tumbar la página. Está contado entero en `AUTH_USER_HEADER`
 * (`src/lib/session.ts`).
 *
 * **El rol no se mira aquí, y es a propósito:** vive en la tabla `users`, así
 * que comprobarlo costaría una consulta a la base en cada petición, incluidas las
 * de estáticos. Lo comprueban los layouts de `/admin` y `/business`, que ya
 * están consultando la base de todos modos.
 *
 * El matcher excluye `api` a propósito. Las rutas de API no pueden depender de
 * esto —un `rewrite` o un `fetch` interno no siempre lo atraviesan— así que se
 * protegen solas: las de administración con `isAdminRequest`, y `/api/me`
 * devolviendo `authenticated: false`.
 *
 * Lo público es la landing, la ficha de lugar y el mapa (`/home`). La ficha se
 * queda fuera de las reglas porque los enlaces se comparten: pedir cuenta para
 * abrir un enlace rompe el enlace. El mapa se abre sin sesión para que
 * cualquiera explore el catálogo; lo único cerrado es la búsqueda con IA, que
 * se comprueba en `/api/ai/search`, no aquí.
 *
 * Y una cosa que no es una puerta sino un recado: `?ref=` —el código de un
 * afiliado— se copia a una cookie. Va aquí porque este es el único sitio que
 * puede escribir cookies antes del render, y se copia tal cual, sin resolverlo
 * contra la base: quien lo resuelve es el alta, y así un código retirado por el
 * camino deja de valer. Está contado en `src/lib/referral.ts`.
 */
export async function proxy(request: NextRequest) {
  const antigua = await redirigirFichaAntigua(request);
  if (antigua) return antigua;
  const response = forcePublicRedirect(await handle(request), request);
  dropDevAccess(response, request);
  return carryReferralCode(response, request);
}

/**
 * `/place/<id>` → `/<provincia>/<slug>` con un 301.
 *
 * Los enlaces antiguos se compartieron por WhatsApp e Instagram y tienen que
 * abrir para siempre. Va aquí y no en la página porque `permanentRedirect` de
 * Next responde 308, y un 301 es lo que entiende todo el mundo. Solo la ficha en
 * sí: `/place/<id>/carta` sigue donde está. La consulta conserva el resto de la
 * URL (`?foto=2`). Si la base no contesta, la ficha antigua se sirve igual.
 */
async function redirigirFichaAntigua(
  request: NextRequest,
): Promise<NextResponse | null> {
  const id = idDeFichaAntigua(request.nextUrl.pathname);
  if (!id) return null;
  /* Solo las cargas de documento —el enlace que llega de WhatsApp, Google o
     Instagram—. Las navegaciones internas de la app (peticiones RSC del router)
     siguen en `/place/<id>`, que pinta la misma ficha con el canonical bueno:
     así el mapa y la PWA no pagan una consulta y un salto por toque, y el
     service worker sigue guardando la ficha para verla sin red. */
  const h = request.headers;
  if (
    (request.method !== "GET" && request.method !== "HEAD") ||
    h.get("RSC") ||
    h.get("Next-Router-Prefetch") ||
    h.get("Next-Router-State-Tree") ||
    request.nextUrl.searchParams.has("_rsc")
  ) {
    return null;
  }
  const destino = await destinoDeFichaAntigua(id).catch(() => null);
  if (!destino) return null;
  const url = request.nextUrl.clone();
  url.pathname = destino;
  return forcePublicRedirect(NextResponse.redirect(url, 301), request);
}

/**
 * La puerta de atrás se retira al pasar por `/login` o `/register`.
 *
 * Abrir el formulario de acceso —o el de alta— es querer una cuenta de verdad, y
 * mientras la cookie de desarrollo esté puesta el proxy contesta con la
 * identidad local pase lo que pase: se escribía la contraseña de la cuenta de
 * administración y se seguía dentro como `dev@local`, porque la cookie gana a la
 * sesión real y nada la borraba en treinta días. Ahora se borra al salir de
 * esas dos rutas y, para que el propio formulario no se pinte como «ya has
 * entrado», en `handle` se salta el atajo cuando la ruta es `/login`.
 *
 * Va aquí, envolviendo, y no en cada `return` de `handle`: las salidas son
 * varias y `handle` ni siquiera se molesta con `/register`, que no pregunta por
 * el usuario.
 */
function dropDevAccess(
  response: NextResponse,
  request: NextRequest,
): NextResponse {
  const { pathname } = request.nextUrl;
  if (
    (pathname === "/login" || pathname === "/register") &&
    devAccessEnabled() &&
    isDevCookie(request.cookies.get(DEV_COOKIE)?.value)
  ) {
    response.cookies.delete(DEV_COOKIE);
  }
  return response;
}

/**
 * La cookie del afiliado, si el enlace la trae.
 *
 * Se envuelve el manejo entero en vez de sembrar la escritura en cada `return`
 * de abajo: las salidas son cinco y todas devuelven lo mismo o una redirección,
 * así que un solo punto de salida ahorra cinco sitios donde acordarse.
 */
function carryReferralCode(
  response: NextResponse,
  request: NextRequest,
): NextResponse {
  const code = request.nextUrl.searchParams.get(REFERRAL_PARAM);
  if (code) {
    response.cookies.set(REFERRAL_COOKIE, code, REFERRAL_COOKIE_OPTIONS);
  }
  return response;
}

async function handle(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const wantsUser = needsAppUser(pathname);

  /* Nadie más que este archivo puede poner la cabecera de identidad. Se corta
     aquí, antes de que la lea nadie: si viene del cliente y la ruta no es de
     las que la reciben, se tira. */
  if (!wantsUser && !request.headers.has(AUTH_USER_HEADER)) {
    return NextResponse.next();
  }

  /* Se reenvían las cabeceras **enteras**. El proxy no añade la suya a las que
     ya hay: las reemplaza en bloque por la lista que viaja en
     `x-middleware-override-headers`, y lo que no esté en esa lista desaparece
     de la petición —la cookie, para empezar—. */
  const headers = new Headers(request.headers);
  headers.delete(AUTH_USER_HEADER);
  headers.delete(AUTH_SIGNATURE_HEADER);

  if (!wantsUser) return NextResponse.next({ request: { headers } });

  /* Puerta de atrás del desarrollo (`/dev-login`): se salta la consulta de sesión
     y se da por buena la identidad local. Va **antes** del `getSession` a
     propósito —de nada sirve ahorrarse el login si se sigue pagando el viaje a
     la base en cada recarga—. En producción `devAccessEnabled()` es falso y esto
     no se ejecuta nunca; el porqué del doble cierre está en
     `src/lib/dev-access.ts`.

     En `/login` no se aplica: ese formulario existe justo para entrar con otra
     cuenta, y con el atajo puesto la pantalla contestaba con la identidad local
     —hasta en el aviso de rol, «has entrado como usuario con dev@local»—. Ahí se
     sigue de largo hacia la sesión real, y la cookie se borra al salir (ver
     `dropDevAccess`). */
  if (
    devAccessEnabled() &&
    pathname !== "/login" &&
    isDevCookie(request.cookies.get(DEV_COOKIE)?.value)
  ) {
    const valor = encodeUser(DEV_IDENTITY);
    headers.set(AUTH_USER_HEADER, valor);
    const firma = firmarIdentidad(valor);
    if (firma) headers.set(AUTH_SIGNATURE_HEADER, firma);
    return NextResponse.next({ request: { headers } });
  }

  /* La sesión se resuelve aquí y no dentro del render, que no puede escribir
     cookies. Ver `AUTH_USER_HEADER` en `src/lib/session.ts`.

     Si el servidor de sesión falla, se sigue como anónimo en vez de reventar:
     la portada y el mapa son públicos y tienen que abrirse aunque la
     autenticación esté de mal humor. Lo cerrado cae igual al acceso, que es
     exactamente lo que ya hace quien no tiene sesión. */
  /* El tipo sale de la propia sesión: `emailVerified` y lo que añada el SDK
     tienen que seguir llegando aquí sin copiar la forma a mano. */
  type SessionUser = NonNullable<
    Awaited<ReturnType<typeof auth.api.getSession>>
  >["user"];
  let user: SessionUser | null = null;
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    user = session?.user ?? null;
  } catch (error) {
    console.error("[proxy] no se pudo resolver la sesión:", error);
  }
  if (user) {
    const valor = encodeUser(user);
    headers.set(AUTH_USER_HEADER, valor);
    const firma = firmarIdentidad(valor);
    if (firma) headers.set(AUTH_SIGNATURE_HEADER, firma);
  } else {
    headers.set(AUTH_USER_HEADER, "");
  }

  if (!isProtected(pathname)) return NextResponse.next({ request: { headers } });

  /* Sesión abierta pero correo sin verificar. El alta emite sesión aunque el
     correo esté pendiente, así que sin esta comprobación el registro no tendría
     puerta —la sesión ya existe y las rutas privadas se abrirían antes de que
     nadie demuestre que el correo es suyo—.

     Va aquí, sobre la sesión que se acaba de resolver, y no en el layout de cada
     zona: es la misma pregunta que la de arriba y cuesta una línea. Quien entró
     con Google no pasa por esto —`emailVerified` lo pone el proveedor—. */
  if (user && !user.emailVerified) {
    const url = request.nextUrl.clone();
    url.pathname = "/verify-email";
    url.search = "";
    url.searchParams.set("email", user.email ?? "");
    /* El destino se guarda para no perderlo: quien acaba de registrarse tiene
       que caer en `/onboarding` después del código, no en el inicio. */
    url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  if (user) return NextResponse.next({ request: { headers } });

  /* Se guarda también la consulta: `/place/abc?foto=2` tiene que volver entero.
     No se emite `motivo=rol` desde aquí: quien llega sin sesión no tiene rol
     del que hablar, y el aviso de `/login` es para quien ya está dentro. */
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(url);
}

/** Id, correo y nombre: el id solo no basta, al crear la fila hacen falta los tres. */
function encodeUser(user: {
  id: string;
  email?: string | null;
  name?: string | null;
}) {
  return encodeURIComponent(
    JSON.stringify({
      id: user.id,
      email: user.email ?? "",
      name: user.name ?? "",
    }),
  );
}

/**
 * El matcher deja fuera lo que no debe pasar por aquí. `_next/static`,
 * `_next/image` y `favicon.ico` son estáticos, y `.*\\..*` cubre el resto de
 * ficheros con extensión —incluido `next.svg` y las imágenes públicas—, que no
 * necesitan comprobar una sesión para servirse.
 */
export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
