import type { NextConfig } from "next";
import { CATEGORIAS_FUSIONADAS } from "./src/lib/ficha/tipos";

const isProd = process.env.NODE_ENV === "production";

/* `connect-src 'self'` se queda como estaba, y conviene dejar dicho por qué,
   porque es contraintuitivo.

   El cliente de auth del navegador (`src/lib/auth/client.ts`) no habla con ningún servicio
   externo. `createAuthClient()` se construye sin URL, así que Better Auth usa
   el **origen actual** y todas sus llamadas van a `/api/auth/*` en este mismo
   dominio; el catch-all `[...path]` las atiende en el servidor contra el
   Postgres del VPS.

   Si algún día alguien añade algo que sí llame a un servicio externo desde el
   navegador, esto es lo primero que hay que tocar, o el navegador lo bloqueará
   en producción con un error que no menciona el CSP por ninguna parte.

   Los dos geocoders sí van aparte, y aquí está el motivo. `src/lib/map/geocode.ts`
   se escribió para llamarse desde el navegador —lo dice su cabecera— y así lo
   usa el buscador del header en cada tecla. El CSP se quedó en `'self'` y el
   navegador los bloqueaba en producción con exactamente el error que avisa el
   párrafo de arriba. Van por `connect-src` y no por un proxy propio porque el
   código ya estaba escrito así y son best-effort: si fallan o están bloqueados
   por la red, el pin manual del mapa sigue funcionando.

   Consecuencia que conviene tener presente: la consulta del usuario —incluida
   la que va al buscador de IA— sale del navegador a Photon en cada pulsación.
   Si algún día eso importa, el arreglo es mover `searchAddress` a una ruta
   propia y quitar estos dos orígenes de aquí.

   El router de OSRM es el caso contrario y sirve de ejemplo de cuándo NO
   abrir esto. También bloqueaba la ruta del mapa en producción —mismo síntoma
   exacto: el código caía a su respaldo de línea recta y nadie relacionaba una
   cosa con la otra—, pero aquí sí se puso proxy propio (`/api/route`). La
   diferencia es que las rutas no son best-effort de verdad: el respaldo es una
   recta que no sirve para nada, así que más vale que la llamada funcione. Con
   el proxy el navegador solo habla con este origen, este `connect-src` sigue
   cerrado, y el día que se cambie de proveedor de rutas —el servidor demo de
   OSRM limita a ~1 req/s— se cambia una URL en el servidor. */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  /* PostHog manda eventos y carga su UI de grabación desde los i.posthog.com
     regionales — el SDK resuelve us/eu por sí solo según el host configurado.
     Sin esta línea la producción bloquearía cada evento con CSP y nadie
     relacionaría una ficha vacía en el panel con esta directiva. */
  /* MapLibre carga el TileJSON y las teselas de OpenFreeMap con fetch() desde
     sus workers. `tiles.openfreemap.org` se quita cuando el VPS esté listo y
     las teselas salgan de nuestro propio dominio. */
  "connect-src 'self' https://photon.komoot.io https://nominatim.openstreetmap.org https://us.i.posthog.com https://eu.i.posthog.com https://us-assets.i.posthog.com https://eu-assets.i.posthog.com https://tiles.openfreemap.org",
  /* MapLibre compila sus shaders en un Web Worker instanciado con un blob URL.
     `'self'` no sobra: Chrome aplica `worker-src` también al registro del
     service worker, y con la directiva en `blob:` a secas bloquea `/sw.js`
     ("Creating a worker from ... violates the following Content Security
     Policy directive: worker-src blob:"). Sin SW no hay precaché y la PWA
     instalada enseña la página de error del navegador al abrirla sin red. Una
     pestaña que ya tenía el SW registrado sigue funcionando, así que el fallo
     solo aparece en instalaciones nuevas o tras cambiar de dominio. */
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  /* `frame-ancestors` sigue cerrado: nadie nos incrusta a nosotros.
     `frame-src` no puede ser `'none'`: el panel de administración incrusta el
     widget de tasa de CambioCUP (`src/components/admin/cambiocup-widget.tsx`).
     Con `'none'` el marco salía en blanco solo en producción —el CSP se sirve
     únicamente allí— y el resto de la tarjeta se veía normal, así que parecía
     que la fuente fallaba. CambioCUP no manda `X-Frame-Options` ni
     `frame-ancestors`, así que este es el único permiso que hacía falta. */
  "frame-src https://www.cambiocup.com",
  "upgrade-insecure-requests",
].join("; ");

// Headers aplicados en todas las respuestas.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), payment=(), geolocation=(self)",
  },
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

// HSTS y CSP solo en producción (en dev romperían localhost/HTTP).
if (isProd) {
  securityHeaders.push(
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
    { key: "Content-Security-Policy", value: CSP },
  );
}

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    /* Next 16 exige declarar aquí cualquier `quality` que no sea la de defecto
       (75) o rechaza la petición. El menú público pide 70 —es la carta que se
       abre desde un QR con datos móviles— y el resto del sitio sigue con 75, así
       que las dos tienen que estar en la lista. */
    qualities: [70, 75],
    remotePatterns: [
      /* De aquí salen las fotos de los negocios: Neon sirve los objetos de un
         bucket `public_read` desde el endpoint de la rama. Sin esta línea
         `next/image` se niega a optimizarlas y la ficha pública se queda sin
         fotos.

         El comodín es ancho a propósito. Antes había dos entradas —el endpoint
         de la API y el de lectura— y con Neon son el mismo servidor, así que
         sobra una. Y el nombre lleva dentro el id de la rama, la celda y la
         región, que cambian entre entornos: fijarlo obligaría a tocar esto cada
         vez que se mueve una rama, y no compra nada, porque las URL no las
         elige nadie de fuera — las escribe `publicUrl()` en el servidor. */
      {
        protocol: "https",
        hostname: "**.neon.tech",
      },
      /* El almacenamiento propio (MinIO en el VPS, R2…): su host sale de la
         misma variable que usa el cliente S3. Se lee al construir, así que
         cambiar de almacenamiento pide un build nuevo. La entrada de Neon de
         arriba se queda mientras haya fotos guardadas con esas URL. */
      ...(() => {
        try {
          const u = new URL(process.env.AWS_ENDPOINT_URL_S3 ?? "");
          if (u.hostname.endsWith(".neon.tech")) return [];
          return [
            {
              protocol: u.protocol.replace(":", "") as "http" | "https",
              hostname: u.hostname,
              port: u.port,
            },
          ];
        } catch {
          return [];
        }
      })(),
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  /* Aquí vivían dos cosas que se fueron con la autenticación propia:
     `img.clerk.com` en `remotePatterns` (Clerk nunca llegó a ser dependencia) y
     `experimental.serverActions.bodySizeLimit`. El límite se quitó al subir a
     Next 16 porque no recortaba nada: el proyecto no tiene ni una Server Action
     (ningún archivo lleva `use server`). Si algún día se añade una que suba
     imágenes, vuelve como `serverActions.bodySizeLimit`. */
  /* Las páginas por provincia vivían en `/lugares/provincia/...` y ahora están en
     la raíz (`/santiago-de-cuba`, `/santiago-de-cuba/cafeteria`). 301 y no 308:
     es el código que entiende cualquier rastreador y cualquier app de chat. La
     redirección de `/place/<id>` necesita la base y vive en `src/proxy.ts`. */
  async redirects() {
    return [
      {
        source: "/lugares/provincia/:provincia",
        destination: "/:provincia",
        statusCode: 301,
      },
      {
        source: "/lugares/provincia/:provincia/:categoria",
        destination: "/:provincia/:categoria",
        statusCode: 301,
      },
      /* Categorías fusionadas en la clasificación nueva (discoteca → vida-nocturna,
         mercado → tienda): sus URL viejas siguen indexadas. `/:provincia/x` no
         choca con nada porque ninguna provincia se llama `lugares`. */
      ...Object.entries(CATEGORIAS_FUSIONADAS).flatMap(([vieja, nueva]) => [
        { source: `/lugares/${vieja}`, destination: `/lugares/${nueva}`, statusCode: 301 },
        { source: `/lugares/${vieja}/:ciudad`, destination: `/lugares/${nueva}/:ciudad`, statusCode: 301 },
        { source: `/:provincia/${vieja}`, destination: `/:provincia/${nueva}`, statusCode: 301 },
      ]),
    ];
  },
  async headers() {
    /* El preview histórico de Vercel no debe competir con la producción en
       los buscadores: esta cabecera le dice a cualquier rastreador que no
       indexe nada servido desde ese host. La condición por host evita tocar
       la producción —laverde.kynari.dev— y cualquier otro despliegue.
       `has` con `host` es un match exacto de cabecera Host. */
    const previewNoIndex = [
      {
        key: "X-Robots-Tag",
        value: "noindex, nofollow",
      },
    ];
    return [
      {
        source: "/(.*)",
        has: [{ type: "host", value: "laverde-two.vercel.app" }],
        headers: previewNoIndex,
      },
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      /* Caché de los artefactos de la PWA. Sin esto, `/sw.js` hereda el
         `max-age=0, must-revalidate` de los estáticos y el navegador consulta al
         servidor en cada navegación; con él, el service worker se actualiza solo
         cuando cambia el archivo, como debe ser.

         Los iconos y el manifest sí pueden vivir una semana en caché: son
         inmutables dentro de un despliegue y pesan lo suyo en datos móviles. */
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }],
      },
      {
        /* El SW importa este archivo y el navegador lo compara para saber si hay
           versión nueva. Si un proxy lo sirviera con caché larga, los bytes
           quedarían idénticos y el aviso de actualización no llegaría nunca. */
        source: "/sw-version.js",
        headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }],
      },
      {
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800" }],
      },
      {
        source: "/icons/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800" }],
      },
      {
        /* Las pantallas de arranque de iOS solo cambian con el logo. Sin esta
           cabecera heredan `max-age=0` y Safari las revalida en cada arranque
           de la app instalada. */
        source: "/splash/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800" }],
      },
      {
        source: "/offline.html",
        headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }],
      },
    ];
  },
};

export default nextConfig;
