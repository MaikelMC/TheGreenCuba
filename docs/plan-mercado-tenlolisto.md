# Plan de mercado — qué tomar de TenloListo y qué no

### Motor comercial, transacción de servicios y confianza

> **Fuentes:** `ANALISIS-TENLOLISTO.md` (20/11/2026), `ANALISIS-BETA-TENLOLISTO.md` (20/11/2026) y `AUDITORIA-LEGAL-TENLOLISTO.md` (20/11/2026), en `C:/Users/maike/OneDrive/Desktop/REA/`.
> **Contraste:** código actual de La Verde en `src/` (27/11/2026), incluidos `plans.ts`, `suscripciones.ts`, `pagos.ts`, `reservas.ts`, `eventos.ts`, `legal.ts` y `terminos/page.tsx`.
> **Alcance:** superficie pública de TenloListo y lectura del repositorio de La Verde. No se accedió a paneles privados de TenloListo, no se extrajeron datos personales y no se probaron escrituras.
> **Límite:** el análisis de TenloListo es estático y fechado el 20/11. Algunos datos pueden haber cambiado; lo que sigue se apoya en lo observado y se marca como inferencia cuando corresponde.
> **Relación con el plan de El Yerro:** `docs/plan-mercado-elyerro.md` cubre la capa de descubrimiento producto-céntrica (slug, página pública de producto, JSON-LD `Product`, sitemap, búsqueda global). Este documento **no la repite**: se concentra en lo que TenloListo aporta y El Yerro no: **cobrar mejor, reservar mejor y operar mejor**.

---

## 0. Resumen ejecutivo

TenloListo no compite por el mapa. Compite por **lo que pasa después de que el usuario encuentra el negocio**: el pedido, la cita, la entrada y la suscripción modular que cobra por todo eso.

La Verde ya tiene la parte difícil y defendible: búsqueda en lenguaje natural, fichas curadas, SEO por categoría y ciudad, pedidos persistidos, cocina, zonas de entrega, fidelización, roles, afiliados, Telegram con IA y PWA offline. En producto base no está por detrás.

Donde TenloListo gana es en **profundidad transaccional** y en **ingeniería comercial**:

1. Convierte el catálogo en un marketplace indexable: 1.001 fichas de producto, 50 de servicio y 42 negocios en el sitemap.
2. Vende **módulos con nivel básico/pro y cuotas incrementales**, no solo candados binarios.
3. Calcula **packs que completan lo que ya tienes** y muestra el ahorro.
4. Ofrece **anualidad con 20 % de descuento**, billetera y tickets manuales con QR/WhatsApp.
5. Tiene **reservas de servicios con calendario** y **eventos con entradas y QR**.
6. Alimenta el hábito con feed, historias, colecciones y señales de actividad.

Pero su ejecución es frágil: 42 negocios, 3.740 productos y **0 nuevos esta semana**; más de 100 categorías duplicadas; 1.098 URL en el sitemap con `/products`, `/services` y `/events` devolviendo 404; reseñas casi vacías; un negocio de prueba verificado en trending; y una exposición anónima de 929 pedidos y 291 clientes con datos personales.

**Tesis para La Verde:** no copies su catálogo ni su seguridad. Copia su **motor de ingresos** y su **transacción de servicios**, y hazlo sobre la curaduría y la IA que TenloListo no tiene.

**Prioridad recomendada:**

1. **Verdad y confianza (P0, urgente):** los términos de La Verde dicen que no hay pagos ni rastreadores, y ambas cosas son falsas hoy. Eso se corrige antes de vender una feature más.
2. **Motor comercial (P1):** ahorro real de packs y anualidad de renovación. Son días, no meses.
3. **Citas por franja (P2):** el hueco transaccional más grande frente a TenloListo. La Verde solo reserva cupo por día, no hora ni profesional.
4. **Eventos con RSVP y QR (P3):** primero gratis o con pago en el local; entradas pagadas solo cuando exista política de reembolso y control de fraude.
5. **CRM y retención (P4):** historial por teléfono, reseña post-pedido y señales de actividad. Barato y acumulativo.
6. **Cuotas incrementales:** **no implementar todavía**. Choca con la regla actual de “cualquier plan pagado = productos ilimitados”. Cambiarla es una decisión de precios, no un add-on.

---

## 1. Qué se observó y con qué confianza

| Documento | Qué aporta | Fecha | Límite |
|---|---|---|---|
| `ANALISIS-TENLOLISTO.md` | Modelo de negocio, rutas, datos, matriz de paridad y plan inicial | 20/11/2026 | Análisis estático; precios de módulos no visibles completos |
| `ANALISIS-BETA-TENLOLISTO.md` | Cambios de beta: ficha, rating falso, reseñas, JSON-LD, tasas de cambio | 20/11/2026 | Beta podía cambiar; compara con producción de esa fecha |
| `AUDITORIA-LEGAL-TENLOLISTO.md` | Términos, privacidad, consentimiento, exposición de datos, confianza | 20/11/2026 | No es asesoría legal; no se extrajeron filas |

**Lo que sigue siendo evidencia sólida:** la estructura de planes y módulos, la existencia de cuotas, anualidad, billetera y tickets manuales; las rutas y los 404; el rating 4.5 inventado en beta; la exposición anónima de pedidos y clientes; y las contradicciones legales.

**Lo que puede haber cambiado:** el número de negocios, productos y URL del sitemap; los precios exactos en CUP; y la publicación de beta. No se hizo un crawl nuevo el 27/11.

**Lo que este documento no afirma:** que TenloListo siga expuesto hoy, que sus precios sean los mismos, ni que La Verde tenga una vulnerabilidad equivalente. La auditoría de La Verde es otra tarea; aquí solo se marca qué probar.

---

## 2. TenloListo en una página

| Dimensión | Observado | Lectura |
|---|---|---|
| Producto | Marketplace y gestión para negocios en Cuba | Compite por la transacción, no por el directorio |
| Stack | Next.js App Router + React 19 + Supabase + Vercel | Rápido de iterar; seguridad delegada a RLS |
| Escala | 42 negocios, 3.740 productos, 0 nuevos esa semana | Catálogo profundo en pocos comercios |
| Sitemap | 1.098 URL; 1.001 productos, 50 servicios, 42 negocios, 2 eventos | Buen volumen; índices rotos |
| Rutas | `/products`, `/services`, `/events` → 404 | 1.053 fichas existen, pero no se pueden explorar |
| Categorías | Más de 100, con duplicados (`Cafe`/`Café`, `Bebidas` dos veces) | Taxonomía generada por usuarios, sin curación |
| Planes | Base 0; Catálogo 900/1.800; Reservas 1.350/2.250; Eventos 2.700/5.400 CUP | Nivel básico/pro por familia |
| Packs | Suite desde 9.000 CUP/mes; 20 % anual | Precio combinado con ahorro |
| Cobro | QvaPay, billetera, ticket manual con QR/WhatsApp, multi-moneda | Cubre al negocio sin tarjeta |
| Reservas | Servicios con duración, calendario, empleados, no-show | Profundidad real |
| Eventos | Tipos de entrada, QR, asistentes, validadores | Módulo completo, con riesgo de fraude |
| Confianza | `is_verified`, `recently_active`, reseñas, follows, historias | Señales baratas de densidad |
| Legal | Términos y privacidad genéricos; sin reembolsos, cookies ni verificación | Documento no acompaña al acto de cobrar |
| Seguridad | Lectura anónima de pedidos y clientes con la clave pública | Riesgo crítico, no detalle técnico |
| Beta | Rating 4.5 falso en todos los productos; sin reseñas; sin JSON-LD | Empeora la confianza mientras mejora la estética |

**Lo genuinamente bueno:**

- La separación **plan / familia / nivel / cuota / pack / add-on**. Es un modelo comercial más fino que el de La Verde.
- El **cálculo de ahorro** al contratar y la noción de “completar” lo que ya tienes.
- La **anualidad** como palanca de caja.
- El **pago manual con QR + WhatsApp**, que en Cuba no es un fallback: es el canal principal para muchos negocios.
- La **cita con profesional y franja**, no solo cupo por día.
- La **entrada con QR y escaneo**, aunque su ejecución de pagos sea opaca.
- Las **señales de actividad** (`recently_active`, `is_verified`, `trustSignals`), que La Verde puede hacer mejor porque tiene datos reales.

**Lo que está roto:**

- El catálogo no se puede explorar: los índices que el sitemap anuncia devuelven 404.
- La taxonomía no está curada.
- Las reseñas están vacías o desaparecen en beta.
- El rating de beta es inventado.
- El sello de verificado no tiene criterio público.
- La seguridad de datos personales es crítica.
- Los términos no cubren suscripciones, entradas, reembolsos ni verificación.
- El negocio de prueba está verificado y en trending.

---

## 3. Qué tiene La Verde hoy (contrastado con el código)

| Capacidad | Estado | Dónde vive | Comentario |
|---|---|---|---|
| Ficha de negocio | ✅ | `src/app/lugar/[slug]`, `places` | Curada, con horario, mapa, monedas y reseñas |
| Catálogo por negocio | ✅ | `productos`, `productos-server.ts`, `/m/[slug]` | Precio, stock, ofertas, importación CSV |
| Pedidos persistidos | ✅ | `pedidos`, `/api/pedidos`, cocina | Estado, código, zonas, programación |
| Reservas por cupo diario | 🟡 | `reservas_dias`, `places.aforo_diario_personas` | Suma personas por fecha; no hay hora ni profesional |
| Planes, módulos y packs | ✅ | `plans.ts`, `suscripciones` | $3,5 / $6 / $10; módulos $1–$3 |
| Trial y primer pago | ✅ | 30 días de Pro; 60 días al primer pago | El 2×1 inicial es más fuerte que un 20 % anual |
| QvaPay | ✅ | `/api/pagos/qvapay` | Precio calculado en servidor |
| Pago manual | 🟡 | `pagos.metodo = manual/cortesia` | Confirmación desde panel; no es autoservicio con QR |
| Billetera | ❌ | — | No hay saldo ni movimientos |
| Anualidad | ❌ | — | Solo se cobra mes a mes |
| Ahorro de pack calculado | ❌ | `plans-section.tsx` | Muestra precio, no “te faltan $X” ni ahorro real |
| Cuotas incrementales | ❌ | `limiteDe` | Cualquier plan pagado = productos ilimitados |
| Citas por franja/profesional | ❌ | — | Solo cupo por día |
| Eventos públicos con entradas | ❌ | `eventos.ts` es analítica | No hay evento, entrada ni QR de asistencia |
| CRM por cliente | 🟡 | `clientes_frecuentes` | Solo fidelización; no historial general |
| Señal de frescura | 🟡 | `catalogoActualizadoEn`, carta | “Actualizado hace X” dentro de la carta; no en tarjetas/buscador |
| Reseñas | ✅ | Ficha | Con umbral mínimo de nota |
| Roles y permisos | ✅ | `business_owners` | Ya existe la base para equipos |
| Afiliados | ✅ | `afiliados` | Ventaja que TenloListo no tiene |
| IA conversacional | ✅ | `/api/ai/search` | Diferenciador principal |
| PWA offline | ✅ | `sw.js`, `offline.html` | Mejor que la PWA de TenloListo |
| Términos alineados con el cobro | ❌ | `/terminos` | Dice “no hay pagos” y “no hay rastreadores”; ambas falsas |
| Responsable de datos | ❌ | `DATA_CONTROLLER` | Sigue siendo `[razón social y domicilio]` |
| Catálogo global indexable | ❌ | — | Cubierto por el plan de El Yerro, no por este |

**Conclusión:** La Verde no necesita copiar el producto base de TenloListo. Necesita cerrar tres huecos concretos: **cobrar con más palancas**, **reservar por franja** y **decir la verdad legal**. El resto es disciplina de ejecución.

---

## 4. Matriz de brechas por área

Leyenda: ✅ existe · 🟡 parcial · ❌ no existe · 💡 oportunidad · ⚠️ riesgo si se copia mal.

| Área | TenloListo | La Verde | Veredicto |
|---|---|---|---|
| Motor de planes | Nivel, cuota, pack, add-on | Plan, módulo, pack | 💡 Copiar la palanca, no la complejidad |
| Ahorro de pack | Calculado y visible | No calculado | 💡 Quick win |
| Anualidad | 20 % | No existe | 💡 Copiar en renovación, no en primer pago |
| Billetera | Sí | No | 🟡 Útil, pero después del ticket manual |
| Ticket manual | QR + WhatsApp | Confirmación desde panel | 💡 Autoservicio, con control |
| Reservas | Franja, profesional, no-show | Cupo por día | 💡 Gap más grande |
| Eventos | Entradas + QR | Solo analítica | 💡 Empezar por RSVP gratis |
| CRM | `business_customers` | Solo sellos | 🟡 Oportunidad barata |
| Feed/historias | Sí | Novedades | ⚠️ No copiar sin métrica de pedidos |
| Descubrimiento | Índices 404 | Hubs que funcionan | ✅ La Verde ya gana; ampliar con El Yerro |
| Confianza | Sello sin criterio; prueba en trending | Reseñas y curaduría | ✅ La Verde ya gana; no copiar el sello vacío |
| Seguridad | Clave pública + RLS dudoso | API Next.js + Neon | ✅ No copiar el modelo |
| Legal | Genérico e incompleto | Texto claro, pero desactualizado | ⚠️ Corregir ya |

---

## 5. Principios para no repetir los errores de TenloListo

1. **Cobrar por valor visible, no por candado.** Si una función no está lista, no se vende ni se incluye en un pack. El “Próximamente” cobrado es deuda de confianza.
2. **El ahorro tiene que ser real.** Un pack no puede compararse contra un precio inflado ni contra módulos que el cliente nunca iba a contratar.
3. **La anualidad no puede canibalizar el 2×1.** La Verde ya regala 30 días en el primer pago. El descuento anual va en la **renovación**, no encima del trial.
4. **Las cuotas solo tienen sentido si cambias el empaquetado.** Hoy cualquier plan pagado da productos ilimitados. Un “+50 productos por $1” sería irrelevante. O se repackaging, o no se implementa.
5. **La cita no es un cupo.** Una reserva por día no dice a qué hora ni con quién. Si se vende como reserva, tiene que haber franja y responsable.
6. **Eventos gratis primero.** Sin política de reembolso, conciliación de QvaPay y control de fraude, vender entradas es trasladar el riesgo al comprador.
7. **La confianza es un dato, no un sello.** Verificado, actualizado y responde se ganan con hechos y se explican públicamente.
8. **El cliente no es tu base de datos.** Nada de claves públicas con acceso directo; toda lectura pasa por API y autorización de servidor.
9. **La ley se escribe después del código, pero se corrige antes de cobrar.** Los términos tienen que describir el producto que existe.
10. **No duplicar el plan de El Yerro.** Descubrimiento y transacción son dos frentes; se secuencian, no se mezclan.

---

## 6. Plan de implementación

### Fase 0 — Verdad y confianza (1 semana, P0)

No es una fase competitiva; es un bloqueante. La Verde ya cobra y ya usa analítica de terceros, pero su página legal dice lo contrario.

| # | Acción | Archivos | Criterio de aceptación | Viabilidad |
|---|---|---|---|---|
| 0.1 | Alinear términos con el producto real: suscripciones, renovación, cancelación, reembolsos, prorrateo, QvaPay y packs | `src/app/(main)/terminos/page.tsx`, `src/lib/legal.ts` | El texto menciona planes, módulos, packs, cobro y cancelación; sube `TERMS_VERSION` | Alta; revisión legal recomendada |
| 0.2 | Sustituir `DATA_CONTROLLER` por una persona o entidad real, con domicilio y canal de reclamación | `src/lib/legal.ts`, `/terminos` | No queda ningún placeholder visible; hay responsable identificable | Alta; decisión de negocio |
| 0.3 | Resolver la contradicción de cookies y analítica: PostHog usa `localStorage+cookie`, y la página dice que solo hay cookie de sesión y ningún rastreador | `src/lib/analytics.ts`, `/terminos` | O se cambia a `persistence: "memory"` y se ajusta el texto, o se añade consentimiento y política de cookies | Alta; elegir una de las dos |
| 0.4 | Enlazar términos y privacidad en el alta de negocio, el checkout de planes y el pie | `onboarding`, `plans-section`, `footer` | Un negocio no puede pagar sin ver el documento | Alta |
| 0.5 | Probar autorización de API con sesión ajena: pedidos, productos, clientes frecuentes, fidelidad y reservas | tests de API | Cada endpoint devuelve 401/403 sin sesión y con otro negocio; nunca datos | Media; requiere montar el arnés |
| 0.6 | Añadir `/.well-known/security.txt`, página de estado o canal de soporte visible | `public/.well-known`, pie | Un investigador sabe a dónde reportar | Baja; 1 día |

**Por qué primero:** el análisis legal de TenloListo encontró que su documento no cubría suscripciones ni reembolsos. La Verde tiene el mismo hueco, agravado por afirmar que no cobra. Eso no se arregla con una feature.

**Métrica:** cero afirmaciones legales falsas; 100 % de los endpoints sensibles con prueba de autorización.

---

### Fase 1 — Motor comercial (2–3 semanas, P1)

#### 1.1 Ahorro real del pack y “completa tu pack” (3–5 días)

**Qué copiar:** la idea de comparar lo que el negocio ya paga contra lo que pagaría con un pack, y decirle cuánto le falta, no solo el precio final.

**Cómo aterrizarlo:**

- `src/lib/plans.ts`: función pura `mejorPackPara(planActual, modulosActuales, catalogo)` que devuelva `{ pack, ahorroUsd, faltaUsd, funcionesNuevas }`.
- Tests en `src/lib/plans.test.ts` con los tres packs y los módulos sueltos.
- `src/components/business/plans-section.tsx`: tarjeta “Con lo que ya pagas, este pack te sale $X menos” y “te faltan $Y”.
- `src/components/landing/pricing.tsx`: “Este pack ahorra $X frente a contratar por separado”.

**Cuidado:** los packs de La Verde incluyen funciones, no módulos. El cálculo tiene que comparar contra el **módulo más barato que cubre cada función**, no contra la suma de todos los módulos. Si no, el “ahorro” es un número de marketing.

**Viabilidad:** alta. No requiere migración ni pagos.

#### 1.2 Anualidad en la renovación (1 semana)

**Qué copiar:** un ciclo anual con descuento, precio calculado en servidor y vencimiento a 365 días.

**Cómo aterrizarlo:**

- `pagos`: añadir `ciclo` (`mensual`/`anual`) y guardar el monto total cobrado en `montoCentavos`.
- `suscripciones`: añadir `ciclo` para poder mostrar qué contrató, además de `venceEn`.
- `src/lib/plans.ts`: `precioPeriodo(usd, ciclo)`; anual = 12 meses con 15–20 % de descuento, o “12 meses por 10”.
- `/api/pagos/qvapay`: aceptar `ciclo` y recalcular en servidor; nunca confiar en el monto del cliente.
- `plans-section.tsx`: toggle “Mensual / Anual”; dejar claro que **no se renueva solo** si QvaPay no permite recurrencia.

**Decisión importante:** La Verde ya da **60 días al primer pago**. Un 20 % anual encima sería menos generoso que el 2×1. Por eso el anual va en la **renovación** o después del trial, no en la primera compra. Si se ofrece en la primera compra, el descuento tiene que ser menor o el 2×1 desaparece.

**Viabilidad:** alta; bajo riesgo si no se promete recurrencia automática.

#### 1.3 Ticket manual autoservicio (1 semana)

**Qué copiar:** el ticket con método, monto, referencia, QR y confirmación por WhatsApp, sin billetera todavía.

**Cómo aterrizarlo:**

- `pagos.metodo` ya tiene `manual`; falta el flujo de autoservicio.
- Nueva ruta `POST /api/pagos/manual`: crea un pago `pendiente`, genera referencia y devuelve deep link de WhatsApp.
- `src/app/admin/pagos`: el admin confirma y aplica el derecho; reutilizar la lógica de `pagos-server.ts`.
- `plans-section.tsx`: “Transferir por CUP” junto a QvaPay, con instrucciones y estado pendiente.

**Cuidado:** no marcar como pagado por un clic del cliente; la confirmación es del admin. Guardar comprobante solo si hay un lugar privado; no meter imágenes de transferencias en un bucket público.

**Viabilidad:** media; el riesgo es operativo, no técnico.

#### 1.4 Upsell contextual (3 días)

**Qué copiar:** el error de límite que dice qué falta y cuánto cuesta, en vez de un “no puedes”.

**Cómo aterrizarlo:**

- `src/lib/productos-escritura.ts` y `/api/places/[id]/productos`: devolver `403 { code: "limite_productos", feature, limite, usado, upgrade }`.
- `catalogo-view.tsx`: barra “12 de 15” solo si se decide mantener un límite; si no, no mostrar una cuota falsa.
- `plans-section.tsx`: abrir el módulo o pack que desbloquea, en el mismo sitio.

**Viabilidad:** alta, pero depende de la decisión de cuotas.

#### 1.5 Cuotas incrementales: no todavía (decisión, no implementación)

**El problema:** `src/lib/plans.ts` hoy resuelve `productos_max` como `null` (ilimitado) en cuanto el negocio tiene cualquier función pagada. Un add-on de “+50 productos por $1” no le sirve a nadie que ya tenga un plan pagado.

**Para que funcione habría que cambiar el producto:**

- Gratis: 15 productos.
- Menú Pro: 100 productos.
- +50 productos: $1.
- Packs: 500 o ilimitado.

Eso es un **repackaging**, no una integración. Sube el ARPU, pero también el riesgo de churn y de comparación con TenloListo. Si se hace, hay que **respetar a los suscriptores actuales** y no quitarles el ilimitado que ya compraron.

**Recomendación:** posponer. La Verde puede diferenciarse con “ilimitado en cualquier plan pagado” mientras su catálogo medio sea pequeño. Revisar cuando haya negocios con más de 100 productos.

---

### Fase 2 — Citas por franja y profesional (4–6 semanas, P2)

**El hueco:** La Verde ya reserva cupo por día (`reservas_dias`), pero no guarda hora, servicio ni profesional. Para una peluquería, un consultorio o una clase, eso no es una reserva: es un contador.

**Qué copiar:** la cita con servicio, duración, profesional, inicio, fin y estado; el calendario de disponibilidad; y el panel de agenda.

**Cómo aterrizarlo:**

- Nuevas tablas: `profesionales`, `horarios_servicio`, `citas`.
  - `citas`: negocio, servicio, profesional, cliente (nombre/teléfono), inicio, fin, estado (`pendiente`, `confirmada`, `cancelada`, `no_show`), notas.
  - `horarios_servicio`: negocio, profesional, día de semana, desde, hasta, duración de franja.
- `src/lib/disponibilidad.ts`: calcular franjas libres a partir de horario, duración, buffer y citas existentes; zona horaria de Cuba.
- `src/components/place/ficha/catalogo.tsx`: selector de día y hora; no mostrar franjas ocupadas.
- `src/components/business/agenda-view.tsx`: vista día/semana; confirmar, cancelar, marcar no-show; crear cita manual.
- `src/app/api/citas/route.ts`: validar solapamiento en servidor; no confiar en el cliente.
- Recordatorios: reutilizar push/WhatsApp 24 h y 1 h antes; no crear un canal nuevo.

**Viabilidad:** media-alta. No requiere cobro: la cita se paga en el local. Es la integración con mejor relación valor/esfuerzo después del motor comercial.

**Riesgo:** solapamientos por concurrencia. La tabla necesita una restricción única por profesional e inicio, o una transacción con bloqueo. No basta con comprobar en el navegador.

**Métrica:** citas por semana, ocupación de franjas, no-show, tiempo de confirmación.

---

### Fase 3 — Eventos con RSVP y QR (3–5 semanas, P3)

**Qué copiar:** la entrada con QR y el escaneo; **no** el cobro de entradas sin infraestructura de reembolso.

**Cómo aterrizarlo en dos pasos:**

**Paso A — RSVP gratis (3 semanas):**

- Tablas: `eventos_publicos`, `tipos_entrada`, `entradas`, `asistentes`, `validaciones`.
- Página pública `/eventos/[slug]`: fecha, lugar, aforo, tipos, instrucciones.
- Entrada con código QR y página de confirmación.
- Escáner PWA `/negocio/eventos/escaner`: validar offline-first, marcar usado, evitar doble entrada.
- Panel: asistentes, cupo, validaciones.

**Paso B — entrada pagada (solo si se cumplen las condiciones):**

- QvaPay conciliado por `remote_id`, no por lo que diga el navegador.
- Política de reembolso y cancelación publicada.
- Control de overbooking y de transferencia de entradas.
- Datos de identidad minimizados; si se piden, cifrados y borrados después del evento.
- Comisión o liquidación solo si La Verde procesa el dinero; si no, no cobrar por ello.

**Decisión de producto urgente:** hoy `FUNCIONES.eventos.disponible` es `false`, pero el pack Publicidad Máx incluye “Crear o promocionar eventos”. Se está vendiendo algo que no existe. O se implementa el RSVP, o se quita del pack y se ajusta el precio/copy. No se puede mantener el “Próximamente” cobrado.

**Viabilidad:** alta para RSVP; baja para entradas pagadas hasta que existan reembolsos y antifraude.

**Métrica:** RSVP por evento, tasa de asistencia, escaneos válidos, doble escaneo rechazado.

---

### Fase 4 — CRM ligero y retención (2–3 semanas, P2/P3)

**Qué copiar:** el cliente del negocio con historial, no solo el sello de fidelidad.

**Cómo aterrizarlo:**

- Nueva tabla `clientes_negocio`: negocio, teléfono, nombre, consentimiento, última compra, total gastado, notas.
- Origen: pedidos confirmados y citas; no importar contactos sin consentimiento.
- `src/components/business/clientes-view.tsx`: búsqueda por teléfono, historial, etiquetas simples.
- Reseña post-pedido: enlace con token de un solo uso; marcar “compra verificada”.
- Señales de actividad en tarjetas y buscador: usar `catalogoActualizadoEn` para “Actualizado hoy/semana”; “Responde por WhatsApp”; “Delivery”.
- Contador de densidad (“X negocios · Y productos”) solo si sale de la base y no se hincha.

**Qué no copiar:** las historias y el feed como fin en sí mismo. TenloListo las tiene, pero no hay evidencia de que vendan más que un pedido bien cerrado. Si se hacen, que sea una colección curada (“Lo nuevo en Santiago”, “Abierto ahora”) con medición de clics a pedido.

**Viabilidad:** alta; el riesgo es privacidad. El consentimiento y el borrado tienen que estar en el modelo desde el primer día.

**Métrica:** clientes recurrentes, frecuencia, ticket medio, reseñas verificadas.

---

### Fase 5 — Descubrimiento (referencia cruzada, P1 separado)

No se implementa aquí. El plan de El Yerro ya define:

- `productos.slug` único por negocio.
- `/p/[placeSlug]/[productSlug]` con JSON-LD `Product`/`Offer`.
- Búsqueda global de productos y sitemap por producto.
- `Menu`/`MenuItem` y canonical por producto.

**Lo que TenloListo aporta a ese plan:** la confirmación de que las fichas de producto indexables son una ventaja, y el ejemplo de lo que **no** hay que hacer: anunciar 1.098 URL y dejar los índices en 404.

**Lo que se añade desde este documento:** medir la densidad (“X negocios · Y productos”) y la frescura (“Actualizado esta semana”) en los hubs, porque son señales baratas que TenloListo usa bien.

---

## 7. Backlog priorizado

| # | Acción | Impacto | Esfuerzo | Viabilidad | Depende de |
|---|---|---|---|---|---|
| 0.1 | Términos alineados con cobros y reembolsos | Alto | 2–3 días | Alta | Decisión legal |
| 0.2 | Responsable de datos real | Alto | 1 día + decisión | Alta | Entidad/persona |
| 0.3 | Cookies/PostHog coherentes | Alto | 1–2 días | Alta | Decisión de analítica |
| 0.4 | Enlaces legales en alta y checkout | Medio | 1 día | Alta | — |
| 0.5 | Pruebas de autorización de API | Alto | 3–5 días | Media | Arnés de tests |
| 1.1 | Ahorro real de packs | Alto | 3–5 días | Alta | — |
| 1.2 | Anualidad en renovación | Alto | 1 semana | Alta | `ciclo` en pagos |
| 1.3 | Ticket manual autoservicio | Medio | 1 semana | Media | Admin de pagos |
| 1.4 | Upsell contextual | Medio | 3 días | Alta | Límites definidos |
| 2.1 | Modelo de citas y horarios | Alto | 1–2 semanas | Alta | — |
| 2.2 | Slots públicos | Alto | 1–2 semanas | Media | 2.1 |
| 2.3 | Agenda del negocio | Alto | 1 semana | Alta | 2.1 |
| 2.4 | Recordatorios | Medio | 3–5 días | Alta | Push existente |
| 3.1 | Eventos + RSVP + QR | Alto | 2–3 semanas | Alta | — |
| 3.2 | Escáner offline | Medio | 1 semana | Media | 3.1 |
| 3.3 | Entradas pagadas | Alto | 2–3 semanas | Baja | Reembolsos y antifraude |
| 4.1 | CRM por teléfono | Medio | 1–2 semanas | Alta | Consentimiento |
| 4.2 | Reseña post-pedido | Medio | 3–5 días | Alta | Pedidos |
| 4.3 | Señales de actividad en tarjetas | Medio | 2–3 días | Alta | `catalogoActualizadoEn` |
| 5.1 | Cuotas incrementales | Medio | 2 semanas | Baja | Repackaging |
| 5.2 | Billetera | Medio | 2 semanas | Media | Ticket manual |

---

## 8. Cambios de datos necesarios

| Tabla | Cambio | Para qué | Riesgo |
|---|---|---|---|
| `pagos` | `ciclo` (`mensual`/`anual`) | Saber qué periodo se cobró | Bajo |
| `suscripciones` | `ciclo` | Mostrar y renovar correctamente | Bajo |
| `limites_modulo` (nueva) | módulo, clave, incluido, incremento, precio | Solo si se repackaging | Medio |
| `limites_negocio` (nueva) | negocio, módulo, clave, valor | Cuota efectiva | Medio |
| `profesionales` (nueva) | negocio, nombre, activo | Citas con responsable | Bajo |
| `horarios_servicio` (nueva) | profesional, día, desde, hasta, franja | Disponibilidad | Bajo |
| `citas` (nueva) | negocio, servicio, profesional, cliente, inicio, fin, estado | Reserva real | Medio |
| `eventos_publicos` (nueva) | negocio, slug, fecha, lugar, aforo, estado | Evento | Bajo |
| `tipos_entrada` (nueva) | evento, nombre, precio, cupo | Tipos | Bajo |
| `entradas` (nueva) | evento, tipo, código, estado | QR | Medio |
| `asistentes` (nueva) | entrada, nombre, teléfono | Control de acceso | Privacidad |
| `validaciones` (nueva) | entrada, validador, fecha | Evitar doble escaneo | Bajo |
| `clientes_negocio` (nueva) | negocio, teléfono, nombre, consentimiento | CRM | Privacidad |
| `saldo_movimientos` (nueva) | negocio, tipo, monto, referencia | Billetera | Medio |
| `pagos.metodo` | añadir `saldo` | Pago con billetera | Bajo |

**Regla:** toda tabla con teléfono o nombre de cliente necesita política de retención, consentimiento y borrado. No se copia el modelo de TenloListo, donde los pedidos y clientes quedaron legibles sin sesión.

---

## 9. Decisiones de precio

| Palanca | TenloListo | La Verde hoy | Recomendación |
|---|---|---|---|
| Entrada | Plan Base 0 | Gratis con 15 productos | Mantener; es el embudo |
| Catálogo | 900 / 1.800 CUP | Incluido / ilimitado con plan | No copiar la cuota todavía |
| Pedidos | 1.350 / 2.250 CUP | $1,5 aprox. | Mantener; es el núcleo |
| Reservas | 1.350 / 2.250 CUP | $1,5 aprox. | Subir a básico/pro cuando existan franjas |
| Eventos | 2.700 / 5.400 CUP | $3, “Próximamente” | No cobrar hasta que exista RSVP |
| Suite | 9.000 CUP | $10 | Mantener; mostrar ahorro real |
| Anual | −20 % | No existe | 12 meses por 10 en renovación, sin recurrencia automática |
| Cuota | +100 productos por $1 | Ilimitado con plan | No implementar sin repackaging |
| Billetera | Recarga mínima | No existe | Después del ticket manual |

**Sobre el 20 % anual:** no es automáticamente bueno para La Verde. Su 2×1 del primer pago ya es un 50 % efectivo en el primer ciclo. Copiar el 20 % encima sería regalar margen dos veces. La anualidad sirve para **renovaciones** y para clientes que ya pasaron el trial.

**Sobre la moneda:** TenloListo muestra CUP y convierte a USD con tasas inconsistentes (tres tasas distintas para el mismo CUP en producción/beta). La Verde ya tiene tasa CUP y precio USD. La regla debe ser una sola tasa visible y un solo redondeo; no copiar la ambigüedad.

---

## 10. Qué NO copiar

1. **El catálogo de más de 100 categorías duplicadas.** La curaduría es una ventaja de La Verde.
2. **Los índices que devuelven 404.** Un sitemap que anuncia 1.098 URL y portadas rotas es peor que no tener sitemap.
3. **Las fichas de producto sin contenido propio.** Si se hacen, con precio, negocio, ciudad, reseñas y JSON-LD; si no, son contenido delgado.
4. **El rating 4.5 inventado de beta.** Una nota falsa repetida en todos los productos es el peor atajo de confianza.
5. **Quitar las reseñas para “limpiar” la ficha.** La prueba social es escasa; eliminarla empeora la decisión.
6. **El negocio de prueba verificado y en trending.** La producción no es un entorno de demostración.
7. **El sello “verificado” sin criterios públicos, caducidad ni retirada.** Un sello sin reglas es decoración.
8. **El “Próximamente” cobrado.** La Verde ya lo hace con Eventos; hay que corregirlo.
9. **La lectura directa a la base con clave pública.** Aunque La Verde use Neon + API, la regla es la misma: autorización en servidor y pruebas de acceso ajeno.
10. **El browsewrap y la versión de consentimiento en el cliente.** La Verde ya guarda versión; falta que el documento diga la verdad.
11. **Las historias/feed como objetivo.** Sin métrica de pedidos, son teatro de engagement.
12. **Las entradas pagadas sin reembolso, conciliación y antifraude.** Es trasladar el riesgo al comprador.

---

## 11. Métricas

| Área | Métrica | Meta inicial |
|---|---|---|
| Comercial | ARPU | +15 % en 90 días |
| Comercial | % de negocios en pack vs módulos sueltos | +10 puntos |
| Comercial | % de renovaciones anuales | 20 % de las renovaciones |
| Comercial | % de pagos manuales confirmados | Medir; no forzar |
| Servicios | Citas por semana | 10 por negocio activo |
| Servicios | No-show | < 15 % |
| Eventos | RSVP por evento | 30 |
| Eventos | Tasa de asistencia | > 60 % |
| Retención | Clientes recurrentes | +20 % |
| Confianza | Reseñas verificadas | 1 por cada 10 pedidos |
| Legal | Endpoints sensibles con test de autorización | 100 % |
| Legal | Afirmaciones legales falsas | 0 |

---

## 12. Riesgos

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Cambiar cuotas y perder suscriptores | Media | Alto | No hacerlo ahora; si se hace, grandfathering |
| Anualidad canibaliza el 2×1 | Media | Medio | Aplicar solo en renovación |
| Citas con solapamiento | Media | Alto | Restricción única y transacción en servidor |
| Eventos pagados sin reembolso | Media | Alto | RSVP gratis primero; pagado después |
| Datos de clientes sin consentimiento | Media | Alto | Consentimiento, retención y borrado |
| Términos desactualizados | Alta | Alto | Fase 0 antes de vender |
| PostHog sin consentimiento | Alta | Medio | Memoria o banner; decidir |
| Duplicar el plan de El Yerro | Media | Medio | Un solo dueño por frente |
| “Próximamente” cobrado | Alta | Medio | Quitar del pack o implementar |
| Complejidad de niveles | Media | Medio | No copiar niveles hasta tener volumen |

---

## 13. Secuencia de 90 días (combinando ambos planes)

| Semanas | Frente | Entregable |
|---|---|---|
| 1 | Confianza | Términos alineados, responsable de datos, cookies/PostHog, enlaces legales |
| 2 | Comercial | Ahorro real de packs + anualidad en renovación |
| 3–4 | Descubrimiento | MVP del plan de El Yerro: slug, página de producto, JSON-LD, sitemap |
| 5–8 | Servicios | Citas con franja, profesional, agenda y recordatorios |
| 9–10 | Eventos | RSVP gratis con QR y escáner |
| 11–12 | Retención | CRM por teléfono, reseña post-pedido y señales de actividad |
| Después | Comercial | Evaluar ticket manual, billetera y cuotas según demanda |

**Por qué este orden:** la confianza es un bloqueante; el motor comercial es barato y sube ingresos; el descubrimiento trae tráfico; las citas convierten ese tráfico en transacciones; los eventos y el CRM necesitan que las dos cosas anteriores existan.

---

## 14. Decisiones pendientes

1. **Entidad legal y responsable de datos.** Sin esto, `DATA_CONTROLLER` sigue siendo un placeholder y los términos no pueden cerrarse.
2. **PostHog: memoria o consentimiento.** Si se elige memoria, se pierde atribución entre sesiones; si se elige consentimiento, hace falta banner y política de cookies.
3. **Cuotas: mantener ilimitado o repackaging.** La recomendación es mantener ilimitado mientras el catálogo medio sea pequeño; revisar con datos.
4. **Eventos: RSVP gratis o entradas pagadas.** La recomendación es RSVP gratis primero; pagadas solo con reembolso y antifraude.
5. **Reservas: cupo diario o franja.** La recomendación es franja para servicios que la necesiten, manteniendo el cupo diario para locales de capacidad.

---

## 15. Definición de “hecho”

Este plan se considera ejecutado cuando:

- `/terminos` describe los cobros, las suscripciones, los reembolsos y la analítica que el código realmente usa.
- No queda ningún placeholder de responsable de datos.
- Un negocio puede ver el ahorro real de un pack y contratar anual en renovación.
- Un cliente puede reservar una cita con hora y profesional, y el negocio la ve en una agenda.
- Un evento puede publicarse con RSVP y QR, y el escáner rechaza el doble uso.
- Un negocio puede ver el historial de un cliente por teléfono con consentimiento.
- Las pruebas de autorización de API pasan para pedidos, productos, clientes y reservas.
- Eventos no se cobra como “Próximamente” sin una fecha o una versión funcional.

---

**Cierre.** TenloListo es útil porque muestra el camino que La Verde aún no ha recorrido: **cobrar por uso, cerrar la cita y convertir el catálogo en inventario indexable**. Pero su ejecución es frágil: catálogo pequeño, taxonomía caótica, índices rotos, reseñas vacías, rating inventado y datos personales expuestos. La Verde no necesita imitarlo. Necesita quedarse con su **motor comercial** y su **profundidad transaccional**, y ganar en lo que ya hace mejor: IA, curaduría local, fidelización, pedidos reales y cercanía.
