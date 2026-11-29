import { cookies, headers } from "next/headers";
import { eq, sql } from "drizzle-orm";
import { trackEvent } from "@/lib/analytics/events";
import {
  AUTH_SIGNATURE_HEADER,
  firmaValida,
} from "@/lib/auth/proxy-identity";
import { auth } from "@/lib/auth/server";
import { ensureContact } from "@/lib/contacts";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { notificarBienvenida } from "@/lib/notificaciones-server";
import { DEV_COOKIE, DEV_IDENTITY, devAccessEnabled, isDevCookie } from "@/lib/dev-access";
import { REFERRAL_COOKIE, referrerIdFor } from "@/lib/referral";
import { generateId } from "@/lib/utils";
import { AUTH_USER_HEADER, type Role } from "@/lib/session";

/**
 * Puente entre la cuenta de acceso y el perfil del proyecto.
 *
 * Son dos cosas distintas y conviene no mezclarlas. Better Auth guarda
 * **quién eres** —correo y contraseña, en el esquema `neon_auth`— y esta tabla
 * guarda **lo que haces en la app**: tu ciudad, tus preferencias, tu rol y las
 * relaciones con `saved_places`, `reviews` y `business_owners`.
 *
 * Este módulo es el único sitio que conoce a los dos. Todo lo demás —layouts,
 * rutas de API, componentes de servidor— pregunta aquí y recibe un `AppUser`
 * con el vocabulario de la app.
 *
 * La identidad llega del proxy, no de preguntar la sesión desde aquí. El motivo
 * está entero en `AUTH_USER_HEADER` (`src/lib/session.ts`): dentro del render
 * `auth.getSession()` revienta en cuanto tiene que escribir una cookie (al
 * renovar la sesión), y Next no deja escribirlas en el render. El proxy sí
 * puede escribir cookies, así que resuelve la sesión allí y aquí se lee.
 *
 * En el navegador el estado de sesión se lee con `authClient.useSession()`, que
 * no sabe nada del rol (por eso existe `/api/me`).
 */

export interface AppUser {
  /** Clave primaria de la tabla `users`. Es la que usan las claves foráneas. */
  id: string;
  /** El id en `neon_auth`. Hace falta para leer de allí lo que la app no
      guarda —hoy, si la cuenta viene de Google—. No sale de este proceso. */
  authUserId: string | null;
  email: string;
  name: string;
  /** Opcional. Lo recoge el alta; el perfil lo deja cambiar después. */
  phone: string | null;
  /** Qué versión de los términos aceptó al darse de alta. `null` en las cuentas
      anteriores a que existiera la casilla. */
  termsVersion: string | null;
  role: Role;
  locationCity: string | null;
  onboardingCompleted: boolean;
  /** El código del programa de afiliados. `null` es «no es afiliado»: con él se
      abre la sección «Enlaces» y sin él no existe. */
  referralCode: string | null;
  preferences: {
    interests?: string[];
    moods?: string[];
    currencies?: string[];
  } | null;
}

const ROLES: readonly Role[] = ["user", "owner", "admin"];

/** La columna es `text` a secas, así que el tipo no basta: hay que comprobarlo. */
function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/**
 * Rol de arranque, por correo:
 *
 *   AUTH_BOOTSTRAP_ROLES="admin@laverde.cu=admin,negocio@laverde.cu=owner"
 *
 * Hace falta un punto de entrada. El rol no vive en la configuración de
 * autenticación sino en `users`, así que sin esto no habría forma de que existiera un
 * administrador y `/admin` y `/business` quedarían cerrados para siempre.
 *
 * Se aplica **solo al crear la fila**, la primera vez que esa persona entra.
 * A partir de ahí el rol es un dato más de la tabla y se cambia ahí, no aquí:
 * si esto se releyera en cada arranque, quitarle el rol a alguien en la base no
 * serviría de nada.
 *
 * Es una lista y no dos variables sueltas porque no debe crecer: no es un
 * sistema de permisos, es la cerradura que alguien tiene que abrir la primera
 * vez. Un `ponytail:` de manual — el día que haga falta invitar gente desde el
 * panel, esto sobra.
 */
function bootstrapRole(email: string): Role {
  const table = process.env.AUTH_BOOTSTRAP_ROLES ?? "";
  const wanted = email.trim().toLowerCase();

  for (const entry of table.split(",")) {
    const [mail, role] = entry.split("=").map((part) => part.trim().toLowerCase());
    if (mail && mail === wanted && isRole(role)) return role;
  }
  return "user";
}

interface AuthIdentity {
  id: string;
  email: string;
  name: string;
}

/**
 * Quién dice Better Auth que eres, o `null`.
 *
 * La cabecera la pone el proxy y siempre está en las rutas que pasan por él
 * —vacía cuando no hay sesión, que es distinto de que no haya cabecera—. Si no
 * está, la petición no pasó por el proxy: son las rutas de API, excluidas del
 * matcher, y esas sí pueden preguntar por la sesión desde aquí.
 *
 * **La cabecera solo vale con su firma.** Las rutas de API aceptan cabeceras
 * del cliente, así que una petición podría traer `AUTH_USER_HEADER` escrita a
 * mano con el id de otra cuenta. El proxy firma el valor con
 * `BETTER_AUTH_SECRET` y aquí se comprueba la firma antes de creérselo; sin
 * firma válida se sigue al camino de la sesión, como si no hubiera cabecera.
 * Ver `src/lib/auth/proxy-identity.ts`.
 */
async function readAuthIdentity(): Promise<AuthIdentity | null> {
  const incoming = await headers();
  const fromProxy = incoming.get(AUTH_USER_HEADER);
  if (fromProxy !== null) {
    if (!fromProxy) return null;

    /* Solo se cree la cabecera si viene firmada por el proxy. Es el único que
       conoce el secreto, y las rutas de API —que no pasan por él— aceptan
       cabeceras escritas por el cliente: sin esta comprobación, un `fetch` con
       el id de otra cuenta se hacía pasar por ella. Si la firma no cuadra se
       sigue al camino normal de la sesión, que es el que usan esas rutas. */
    if (firmaValida(fromProxy, incoming.get(AUTH_SIGNATURE_HEADER))) {
      try {
        return JSON.parse(decodeURIComponent(fromProxy)) as AuthIdentity;
      } catch {
        /* Cabecera legible por la firma pero con JSON roto: mejor quedarse sin
           sesión que fiarse de un valor a medio parsear. */
        return null;
      }
    }
  }

  /* Sin cabecera fiable: o la petición no pasó por el proxy —las rutas de API
     están fuera de su matcher—, o traía una cabecera sin firma válida, o es una
     que no pregunta por el usuario. Antes de
     preguntar la sesión, la puerta de atrás del desarrollo: si no, entrar con
     `/dev-login` valdría para ver las páginas pero no para las rutas de API,
     que seguirían viendo a nadie y es justo lo que hace que la mitad de la
     interfaz parezca rota. Ver `src/lib/dev-access.ts`. */
  if (devAccessEnabled() && isDevCookie((await cookies()).get(DEV_COOKIE)?.value)) {
    return DEV_IDENTITY;
  }

  /* `getSession` pide `Headers`; la variante de solo lectura de Next no es
     asignable sin copiarla. */
  let session: Awaited<ReturnType<typeof auth.api.getSession>> | null = null;
  try {
    session = await auth.api.getSession({
      headers: new Headers(incoming as unknown as HeadersInit),
    });
  } catch (error) {
    /* Una avería del servidor de sesión no puede tumbar una página pública que
       solo quería saber si había alguien dentro: se sigue como anónimo. Antes,
       este `throw` subía hasta el render y la portada devolvía «Failed to get
       session» a todo el mundo, con sesión o sin ella. Las rutas cerradas
       siguen a salvo: sin identidad, el proxy manda al acceso. */
    console.error("[auth] no se pudo resolver la sesión:", error);
    return null;
  }
  const user = session?.user;
  if (!user) return null;
  return { id: user.id, email: user.email ?? "", name: user.name ?? "" };
}

/**
 * El padrino, si el alta llegó con un enlace de afiliado.
 *
 * La cookie la puso el proxy al abrir el enlace y sigue viva treinta días, así
 * que aquí puede estar perfectamente aunque hayan pasado la verificación, el
 * salto a Google y una recarga entera. Sin cookie no hay consulta: la mayoría de
 * las filas se crean sin padrino, y preguntar por el vacío sería un viaje a la base
 * por cada alta normal.
 */
async function referrerFromCookie(): Promise<string | null> {
  const code = (await cookies()).get(REFERRAL_COOKIE)?.value;
  return code ? referrerIdFor(code) : null;
}

function toAppUser(row: typeof users.$inferSelect): AppUser {
  return {
    id: row.id,
    authUserId: row.authUserId ?? null,
    email: row.email,
    /* `users.name` es opcional en la tabla; el menú lo pinta tal cual y un
       `null` dejaría el hueco en blanco. El correo sin dominio es un nombre
       pobre, pero es un nombre. */
    name: row.name?.trim() || row.email.split("@")[0] || row.email,
    phone: row.phone ?? null,
    termsVersion: row.termsVersion ?? null,
    role: isRole(row.role) ? row.role : "user",
    locationCity: row.locationCity ?? null,
    onboardingCompleted: row.onboardingCompleted,
    referralCode: row.referralCode ?? null,
    preferences: row.preferences ?? null,
  };
}

/**
 * El usuario de la app, o `null` si no hay sesión.
 *
 * La primera vez que alguien entra crea su fila. Es un `insert` en una lectura,
 * que normalmente sería un mal negocio, pero la alternativa es un paso de alta
 * aparte que hay que acordarse de llamar en cada sitio nuevo — y el día que se
 * olvide, el fallo es un usuario sin perfil, no un error. Con `onConflictDoNothing`
 * más una relectura, dos peticiones a la vez no se pisan: la segunda encuentra
 * la fila que escribió la primera.
 *
 * No lleva `cache()` de React, aunque parezca el sitio. Esta función se llama
 * tanto desde componentes de servidor —donde `cache()` deduplicaría el layout y
 * su página— como desde rutas de API, que corren **fuera** de un render. Una
 * optimización de una consulta no compensa arriesgarse a que `cache()` se queje
 * justo ahí, porque lo que se caería entonces son todas las rutas de
 * administración a la vez, que pasan por `isAdminRequest`.
 */
export async function getAppUser(): Promise<AppUser | null> {
  const identity = await readAuthIdentity();
  if (!identity) return null;

  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.authUserId, identity.id))
    .limit(1);

  if (existing) {
    const desiredRole = bootstrapRole(identity.email);
    /* La fila puede existir desde antes de que este correo estuviera en
       `AUTH_BOOTSTRAP_ROLES` o antes de que alguien cambiara la configuración.
       Cuando la configuración dice que este correo debe ser `owner` o `admin`,
       el perfil debe corregirse hasta ese valor sin tener que borrar la fila.
       Eso cubre el caso real en que alguien quedó como `owner` pero la
       interfaz de administración le exige `admin`. */
    if (desiredRole !== "user" && existing.role !== desiredRole) {
      const [updated] = await db
        .update(users)
        .set({ role: desiredRole, updatedAt: new Date() })
        .where(eq(users.id, existing.id))
        .returning();

      return updated ? toAppUser(updated) : toAppUser(existing);
    }

    return toAppUser(existing);
  }

  /* Si la cuenta de acceso ya no existe, esta sesión no debería existir: borrar
     la cuenta borra sus sesiones en cascada. La guarda se queda por si una
     sesión sobrevive al borrado (una carrera entre el borrado y una petición
     en vuelo desde otro dispositivo).

     Sin esta comprobación esa sesión resucitaba el perfil: se creaba una fila
     nueva para alguien que acababa de pedir que lo borraran, con su correo, y
     podía seguir usando la app como si nada. Se pregunta solo aquí, en la rama
     que crea la fila, o sea una vez por persona y no en cada petición.

     La sesión de desarrollo no tiene fila en `neon_auth` porque es local a
     propósito (ver `src/lib/dev-access.ts`), y excluirla es lo que impide que
     esta guarda cierre también esa puerta. */
  if (identity.id !== DEV_IDENTITY.id) {
    const account = await db.execute<{ ok: number }>(sql`
      SELECT 1 AS ok
      FROM neon_auth.user
      WHERE id = ${identity.id}::uuid
      LIMIT 1
    `);
    if ((account.rows ?? []).length === 0) return null;
  }

  const email = identity.email;
  /* Se atribuye **aquí**, en la rama que crea la fila, y no en cada camino de
     alta. Esta función es el único sitio por el que pasa todo el mundo la primera
     vez, así que esto cubre por igual el alta con contraseña, la de Google y la
     puerta de atrás del desarrollo, sin tocar ninguna de las tres. Ver
     `src/lib/referral.ts` para de dónde sale el código y por qué se resuelve
     ahora y no cuando llegó. */
  const referredBy = await referrerFromCookie();

  const [created] = await db
    .insert(users)
    .values({
      id: generateId(),
      authUserId: identity.id,
      email,
      name: identity.name || null,
      role: bootstrapRole(email),
      referredBy,
    })
    .onConflictDoNothing()
    .returning();

  if (created) {
    /* La fila de `contacts` nace aquí, sin novedades, y no más tarde: es el
       único punto por el que pasa todo el mundo la primera vez —también quien
       entra con Google, que no tiene contraseña—. Quien marque la casilla del
       alta la sube a `true` un segundo después. Y no se deja que un fallo aquí
       tumbe el alta: lo que se pierde es la constancia de una decisión, no la
       cuenta. */
    try {
      await ensureContact(created.id, email);
    } catch (error) {
      console.error("No se pudo crear la fila de contacts:", error);
    }

    /* El saludo de la primera vez, y aquí y no en un paso aparte por el mismo
       motivo que `contacts` y `user_registered`: esta rama corre una vez y solo
       una. Best-effort — perder la bienvenida no puede costar el alta. */
    try {
      await notificarBienvenida(created.id);
    } catch (error) {
      console.error("No se pudo crear la notificación de bienvenida:", error);
    }

    /* El alta real. Se registra aquí y no en el formulario porque este es el
       único punto por el que pasa todo el mundo la primera vez —también quien
       entra con Google o por el login de desarrollo—. `after()` no existe
       dentro de un render de servidor, así que `trackEvent` cae al registro
       inmediato: es un alta, no un bucle, y no pasa por cada página. */
    trackEvent({ type: "user_registered", userId: created.id });

    return toAppUser(created);
  }

  /* Se adelantó otra petición entre el `select` y el `insert`. La fila ya está
     escrita; se lee la que ganó. */
  const [raced] = await db
    .select()
    .from(users)
    .where(eq(users.authUserId, identity.id))
    .limit(1);

  return raced ? toAppUser(raced) : null;
}
