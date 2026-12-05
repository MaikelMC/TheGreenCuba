# La Verde 🌿

> Plataforma de descubrimiento de lugares en Cuba con inteligencia artificial.

La Verde ayuda a residentes y viajeros a encontrar los mejores lugares en Cuba usando lenguaje natural. Describe lo que buscas y la IA encuentra los lugares perfectos para ti.

## Stack

| Capa | Tecnología |
|------|-----------|
| **Framework** | Next.js 16 (App Router) |
| **Lenguaje** | TypeScript (strict) |
| **Estilos** | Tailwind CSS 3.4 + shadcn/ui |
| **Base de datos** | PostgreSQL propio (VPS) + Drizzle ORM (`node-postgres`) |
| **Autenticación** | Better Auth autoalojado |
| **Mapas** | Leaflet + React-Leaflet (OpenStreetMap) |
| **IA** | OpenAI gpt-4o-mini + pgvector |
| **Storage** | Almacén de objetos compatible con S3 (hoy, Neon Object Storage) |
| **Deploy** | Docker en VPS |

## Estructura del proyecto

```
src/
├── app/                    # Next.js App Router pages
│   ├── (auth)/            # Auth routes (login, register)
│   ├── (main)/            # App routes (home, place, business)
│   ├── api/               # API routes (search, places, ai, auth, upload)
│   ├── layout.tsx         # Root layout con fonts + providers
│   ├── page.tsx           # Landing page
│   └── globals.css        # Design tokens + Tailwind base
├── components/
│   ├── ui/                # shadcn/ui components
│   ├── layout/            # Header, Footer, BottomSheet
│   ├── map/               # MapView, MapMarker, MapControls
│   ├── search/            # AISearch, SearchSuggestions, SearchResults
│   ├── place/             # PlaceCard, PlaceDetail, PhotoCarousel, etc.
│   ├── business/          # PanelShell, DashboardStats, FormSection, etc.
│   ├── landing/           # Hero, HowItWorks, CTASection
│   └── onboarding/        # OnboardingShell, PreferenceChip, LocationPicker
├── config/
│   └── site.ts            # Site config + AI config
├── hooks/                 # Custom React hooks
├── lib/
│   ├── ai/                # OpenAI integration, embeddings, NL parser
│   ├── db/
│   │   ├── schema/        # Drizzle schema definitions
│   │   ├── migrations/    # Auto-generated migrations
│   │   └── index.ts       # DB client
│   ├── storage/            # Cloudflare R2 client
│   ├── auth.ts            # Clerk auth helpers
│   ├── constants.ts       # Categories, cities, currencies, moods
│   └── utils.ts           # cn(), formatters, slugify, generateId
├── providers/              # React context providers (ThemeProvider)
├── types/                  # TypeScript types + Zod schemas
└── middleware.ts           # Clerk middleware
```

## Setup rápido

### 1. Clonar e instalar

```bash
git clone <repo-url> la-verde
cd la-verde
npm install
```

### 2. Variables de entorno

```bash
cp .env.example .env.local
```

Edita `.env.local` con tus credenciales:

| Variable | Descripción |
|----------|-------------|
| `DATABASE_URL` | Cadena de conexión del Postgres del VPS |
| `BETTER_AUTH_SECRET` | Firma las cookies de sesión. Mínimo 32 caracteres |
| `BETTER_AUTH_URL` | Origen público de la app |
| `OPENAI_API_KEY` | OpenAI API key |
| `AWS_ENDPOINT_URL_S3` | Endpoint de la rama, en Branch → Storage de la consola de Neon |
| `AWS_ACCESS_KEY_ID` | `token_id` de una credencial de Neon con `storage:read` y `storage:write` |
| `AWS_SECRET_ACCESS_KEY` | `s3_secret_access_key`, que solo se devuelve al crear la credencial |
| `AWS_REGION` | Región real de la rama. `auto` no vale |
| `S3_BUCKET_NAME` | Bucket de las fotos. Por defecto `la-verde-images` |

El bucket tiene que estar en `public_read`. Se cambia en la consola o en la API
de Neon, no por S3: `PutBucketAcl` devuelve `501 Not Implemented`. Con un bucket
privado, las fotos se suben pero la ficha pública no las puede leer.

### 3. Base de datos

```bash
# Generar migraciones desde el schema
npm run db:generate

# Aplicar migraciones a la base
npm run db:migrate

# (Opcional) Hacer push directo del schema
npm run db:push

# Abrir Drizzle Studio para inspeccionar datos
npm run db:studio
```

### 4. Sembrar datos de prueba

```bash
npm run db:seed
```

### 5. Desarrollo

```bash
npm run dev
# → http://localhost:3000
```

## Schema de base de datos

| Tabla | Propósito |
|-------|-----------|
| `users` | Usuarios sincronizados con Clerk |
| `categories` | Categorías de lugares (Cafetería, Restaurante, etc.) |
| `places` | Lugares con coordenadas, horarios, monedas, ambiente |
| `place_images` | Fotos de cada lugar (una cover + galería) |
| `place_hours` | Horarios por día de la semana |
| `place_menu_items` | Items de menú con precio y moneda |
| `reviews` | Reseñas de usuarios (rating 1-5) |
| `saved_places` | Lugares guardados/favoritos por usuario |
| `business_owners` | Relación dueño/manager → lugar |
| `user_search_history` | Historial de búsquedas del usuario |

## Comandos disponibles

```bash
npm run dev          # Desarrollo
npm run build        # Build producción
npm run lint         # ESLint
npm run typecheck    # TypeScript check
npm run db:generate  # Generar migraciones Drizzle
npm run db:migrate   # Aplicar migraciones
npm run db:push      # Push schema directo
npm run db:studio    # Drizzle Studio UI
npm run db:seed      # Sembrar datos de prueba
```

## Tareas programadas (crons)

Los crons viven en el **crontab del VPS**, no en `vercel.json`: el sitio ya no
se sirve desde Vercel y los crons de ese archivo no corren en ningún sitio.
`vercel.json` solo conserva `git.deploymentEnabled: false`.

Cada endpoint exige `Authorization: Bearer $CRON_SECRET` (o `x-admin-key` /
sesión de administrador para lanzarlo a mano). El secreto **nunca** va en la
URL: el crontab lo lee de un archivo de cabecera con permisos `600`.

| Endpoint | Método | Frecuencia (UTC) | Qué hace |
|---|---|---|---|
| `/api/cron/recordatorios-pedidos` | `POST` | cada minuto | Avisa por Telegram de los pedidos programados |
| `/api/cron/analytics` | `GET` | diario, 03:00 | Recalcula los agregados de 3 días y limpia eventos viejos |
| `/api/cron/recordatorios` | `GET` | diario, 14:00 | Recordatorios de pago de suscripciones y packs a medida |
| `/api/cron/ranking` | `GET` | diario, 04:15 | Recalcula el «Top del mes» del mes anterior (idempotente) |

Todos son idempotentes: relanzarlos no duplica avisos ni datos.

Preparación en el VPS (una vez):

```bash
sudo install -d -m 700 /etc/laverde
# Una sola línea, con el mismo valor que CRON_SECRET en el .env del VPS:
#   Authorization: Bearer <CRON_SECRET>
sudoedit /etc/laverde/cron.header
sudo chmod 600 /etc/laverde/cron.header
sudo chown "$USER" /etc/laverde/cron.header
```

Crontab (`crontab -e` con el usuario dueño del archivo de cabecera). Las horas
asumen el VPS en UTC; compruébalo con `timedatectl`:

```cron
LV=https://laverde.kynari.dev
H=/etc/laverde/cron.header

* * * * *  curl -fsS -m 55  -X POST -H @"$H" "$LV/api/cron/recordatorios-pedidos" -o /dev/null 2>>/var/log/laverde-cron.log
0 3 * * *  curl -fsS -m 120 -H @"$H" "$LV/api/cron/analytics"     >>/var/log/laverde-cron.log 2>&1
0 14 * * * curl -fsS -m 120 -H @"$H" "$LV/api/cron/recordatorios" >>/var/log/laverde-cron.log 2>&1
15 4 * * * curl -fsS -m 120 -H @"$H" "$LV/api/cron/ranking"       >>/var/log/laverde-cron.log 2>&1
```

El de ranking corre **a diario** a propósito: siempre recalcula el mes ya
cerrado y es idempotente, así un fallo del día 1 se corrige solo al día
siguiente en vez de dejar la insignia congelada un mes entero.

## Logs del contenedor en el VPS

Los errores de usuario ya se guardan en la base (`diagnosticos`) y se ven en
`/admin/diagnostico`. El log del contenedor sigue siendo el sitio donde mirar
arranques, caídas y avisos de Next. El contenedor es el de `Dockerfile`
(`node server.js`, puerto 3000); el nombre lo pone quien lo crea, así que se
busca en vez de suponerlo.

### Ver

```bash
# Nombre, imagen y estado
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}'

# Las últimas 200 líneas, siguiendo en vivo
docker logs -f --tail=200 --timestamps <contenedor>

# Un rango concreto, sin seguir
docker logs --since 30m <contenedor>
docker logs --since 2026-12-04T08:00:00 --until 2026-12-04T12:00:00 <contenedor>

# Los errores que registra el servidor (onRequestError)
docker logs --tail=500 <contenedor> 2>&1 | grep '\[servidor\]'
```

`stdout` y `stderr` van al mismo flujo; `2>&1` hace que los errores de Next y
los `console.error` aparezcan juntos, en orden.

### Qué build está sirviendo producción

`/api/salud` responde `{ ok: true, version: { buildId, builtAt, commit, entorno } }`.
El `buildId` es el `.next/BUILD_ID` de la imagen: cambia en cada `next build`, así
que al terminar un despliegue se consulta y se compara con el build anterior
antes de dar por bueno un arreglo. Un `buildId` repetido significa que sigue la
imagen vieja, aunque el contenedor se haya recreado.

```bash
curl -s https://laverde.kynari.dev/api/salud
```

`builtAt` sale de la fecha de ese archivo y `commit` del `GIT_COMMIT_SHA` con el
que se construyó la imagen. Como la imagen no lleva `.git`, el commit hay que
pasarlo al construir:

```bash
docker build -t laverde \
  --build-arg GIT_COMMIT_SHA="$(git rev-parse --short HEAD)" .
```

Si no se pasa, `commit` sale `null`; el `buildId` sigue distinguiendo un
despliegue de otro. Las imágenes ya construidas sin ese argumento no se pueden
rellenar a posteriori: hace falta un build nuevo. La respuesta va con
`Cache-Control: no-store`, para que nginx no repita la versión anterior.

### Que no llenen el disco ni se pierdan al recrear

Por defecto Docker usa el driver `json-file` sin tope: el archivo crece y
desaparece al borrar el contenedor. Dos niveles:

1. **Rotación en el host.** En `/etc/docker/daemon.json`:

   ```json
   {
     "log-driver": "local",
     "log-opts": { "max-size": "20m", "max-file": "10" }
   }
   ```

   `local` rota solo. Después `sudo systemctl restart docker` —reinicia los
   contenedores— y **recrea** el de La Verde: la configuración no se aplica a
   contenedores ya creados. También se puede fijar por contenedor al arrancarlo,
   con `--log-opt max-size=20m --log-opt max-file=10`.

2. **Conservarlos fuera del contenedor.** Si hace falta el log después de un
   `docker rm`, `journald` es la vía sin añadir dependencias: arrancar con
   `--log-driver journald` y leer con
   `journalctl CONTAINER_NAME=<contenedor>`. Rota según
   `/etc/systemd/journald.conf` (por ejemplo `SystemMaxUse=1G`). Si el VPS usa
   Compose, se fija en el servicio con `logging: { driver: journald }`.

   Con `json-file`, el archivo está en la ruta que da
   `docker inspect --format '{{.LogPath}}' <contenedor>` (bajo
   `/var/lib/docker/containers/...`), pero solo existe mientras viva el
   contenedor.

### Lo que no está en ese log

- **Errores de usuario**: `diagnosticos` en Postgres, retención de 30 días y
  pantalla `/admin/diagnostico`. Incluye errores de JS, peticiones fallidas
  (5xx, 429 y acceso/registro), errores de render y los no capturados del
  servidor, agrupados con rutas, pila y `digest`.
- **Crons**: `/var/log/laverde-cron.log` (ver la sección anterior). Conviene
  rotarlo:

  ```bash
  sudo tee /etc/logrotate.d/laverde >/dev/null <<'EOF'
  /var/log/laverde-cron.log {
    weekly
    rotate 8
    compress
    missingok
    notifempty
    copytruncate
  }
  EOF
  ```

- **Nginx**: `/var/log/nginx/access.log` y `error.log`; el paquete ya los rota.
  `tail -f` para el presente y `zgrep` para los archivos `.gz`.

El log del contenedor no sustituye al registro en base: una excepción que Next
captura y devuelve como `500` puede no imprimirse, y por eso los errores no
capturados se guardan en `diagnosticos`. Para una incidencia de un usuario,
empieza por `/admin/diagnostico` y usa el `digest` para cruzarla con el log del
contenedor.

## Convenciones

- **Rutas:** Next.js App Router con route groups `(auth)`, `(main)`
- **Importaciones:** `@/` alias apunta a `src/`
- **Componentes:** shadcn/ui en `components/ui/`, componentes de negocio en `components/*/`
- **Estilos:** Tailwind CSS con tokens personalizados `lv-*`
- **BD:** Drizzle ORM con schema en `lib/db/schema/`
- **Tipos:** TypeScript estricto con `noUncheckedIndexedAccess`
- **IA:** Integración OpenAI en `lib/ai/`, streaming via `ai` SDK
