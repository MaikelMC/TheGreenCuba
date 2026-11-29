import { NextRequest, NextResponse } from "next/server";
import { ACCION, registrarActividad } from "@/lib/admin-actividad";
import { trackEvent } from "@/lib/analytics/events";
import { validarDiagnostico } from "@/lib/diagnostico-landing";
import { chatJSON } from "@/lib/ai";
import { db } from "@/lib/db";
import { solicitudesLanding } from "@/lib/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import { SERVICIOS } from "@/content/servicios";
import { CATEGORIAS } from "@/content/servicios-categorias";
import { MODULOS, type ClaveModulo } from "@/lib/plans";
import { generateId } from "@/lib/utils";

export const runtime = "nodejs";
export const maxDuration = 30;

const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60 * 1000;

// ── Tipos de respuesta ────────────────────────────────────────────────────────

/** Servicio que ya existe en La Verde (con precio y ficha). */
export type ServicioRecomendadoYa = {
  esProximo: false;
  slug: string;
  ficha: string | null;
  nombre: string;
  descripcionCorta: string;
  explicacion: string;
  precioUsd: number;
  claveModulo: string;
  nombreModulo: string;
  /**
   * true cuando el servicio no tiene precio propio: viene incluido dentro de
   * otro módulo que el pack ya contiene. Las tarjetas lo muestran como
   * "Incluido en X" para que el total del pack no sorprenda al usuario.
   */
  esIncluido: boolean;
};

/** Servicio próximo: todavía no existe, se contacta al equipo. */
export type ServicioRecomendadoProximo = {
  esProximo: true;
  nombre: string;
  explicacion: string;
};

export type ServicioRecomendado = ServicioRecomendadoYa | ServicioRecomendadoProximo;

export type RespuestaRecomendacion = {
  servicios: ServicioRecomendado[];
  /** Suma de módulos únicos ya disponibles. Los próximos no suman. */
  totalUsd: number;
  /** `true` cuando la solicitud quedó guardada para administración. */
  guardada?: boolean;
};

// ── Catálogo para el prompt ───────────────────────────────────────────────────

/** Resumen de los servicios que ya existen, para el prompt de la IA. */
const CATALOGO_YA = SERVICIOS.map((s) => {
  const precioUsd =
    s.precio.tipo === "modulo" ? MODULOS[s.precio.clave].usd : MODULOS[s.precio.en].usd;
  return `  ya:"${s.slug}" nombre:"${s.nombre}" precio:$${precioUsd}/mes desc:"${s.descripcionCorta}"`;
}).join("\n");

/**
 * Genera el bloque de servicios próximos para el prompt, filtrando por la
 * categoría del usuario. Incluye siempre los de "cualquier-negocio" porque son
 * transversales, y añade los específicos de la categoría elegida.
 */
function catalogoProximo(categoriaSlug: string): string {
  const slugs = new Set([categoriaSlug, "cualquier-negocio"]);
  const nombres = new Set<string>();
  const lineas: string[] = [];

  for (const cat of CATEGORIAS) {
    if (!slugs.has(cat.slug)) continue;
    for (const s of cat.servicios) {
      if (s.estado !== "proximo" || nombres.has(s.nombre)) continue;
      nombres.add(s.nombre);
      lineas.push(`  proximo:"${s.nombre}" nombre:"${s.nombre}"`);
    }
  }
  return lineas.join("\n");
}

/** La recomendación vacía: la solicitud se guarda aunque la IA no conteste. */
const SIN_RECOMENDACION: RespuestaRecomendacion = { servicios: [], totalUsd: 0 };

/**
 * Le pide la recomendación a la IA y la convierte en la respuesta pública.
 *
 * Devuelve la recomendación vacía en vez de lanzar: un fallo del modelo no puede
 * hacer que se pierda el WhatsApp de un dueño que ya nos lo dio. La solicitud se
 * guarda igual y administración la atiende a mano.
 */
async function recomendar(
  categoriaSlug: string,
  categoriaLabel: string,
  problemas: string,
): Promise<RespuestaRecomendacion> {
  const proximo = catalogoProximo(categoriaSlug);
  const system = `Eres un consultor de La Verde, una app cubana para negocios locales.
Recomienda entre 3 y 5 servicios que mejor encajen con el negocio descrito.

Servicios disponibles (ya existen en La Verde):
${CATALOGO_YA}

Servicios próximos para esta categoría (en desarrollo, el negocio los puede solicitar):
${proximo || "  (ninguno específico para esta categoría)"}

Responde SOLO con JSON válido, con esta forma exacta:
{
  "servicios": [
    { "id": "...", "explicacion": "..." }
  ]
}

Reglas:
- Para servicios existentes: usa el valor del campo ya:"..." como id (ej. "carta-y-qr").
- Para servicios próximos: usa el valor del campo proximo:"..." como id (ej. "Sistema de gestión: inventario, caja y reportes"). El id DEBE ser exactamente el texto del campo proximo:"...".
- La explicación: 1–2 frases concretas sobre por qué ayuda A ESTE negocio, mencionando sus problemas o su forma de trabajar.
- No repitas el nombre del servicio en la explicación.
- Ordena de mayor a menor impacto esperado para ese negocio.
- Devuelve entre 3 y 5 servicios, ni más ni menos.
- Mezcla servicios existentes y próximos cuando tenga sentido.`;

  const user = `Tipo de negocio: ${categoriaLabel}
Lo que quiere resolver: ${problemas.slice(0, 800)}`;

  const { data } = await chatJSON<{ servicios: { id: string; explicacion: string }[] }>({
    system,
    user,
    maxTokens: 700,
    temperature: 0.4,
  });

  if (!Array.isArray(data?.servicios)) return SIN_RECOMENDACION;

  // Recopila los ids de servicios próximos de la categoría para validar
  const idsProximos = new Set(
    proximo.match(/proximo:"([^"]+)"/g)?.map((m) => m.slice(9, -1)) ?? [],
  );

  const slugsVistos = new Set<string>();
  const modulosUsados = new Set<ClaveModulo>();
  const servicios: ServicioRecomendado[] = [];

  /*
   * El filtro de `item` no es paranoia: `JSON.parse` acepta `null` dentro de
   * un array, y los modelos lo meten cuando se quedan sin presupuesto de
   * tokens a mitad de la lista. Sin esta comprobación, `item.id` sobre un
   * `null` lanza un `TypeError` que cae en el `catch` de abajo y el usuario
   * recibe un 502 como si la IA entera estuviera caída, cuando la respuesta
   * traía servicios válidos al lado. Se ve solo en producción porque allí
   * responde primero un proveedor distinto al de desarrollo.
   */
  for (const item of data.servicios.slice(0, 5)) {
    if (!item || typeof item !== "object") continue;
    if (!item.id || typeof item.id !== "string") continue;

    const explicacion = String(item.explicacion ?? "").slice(0, 300);

    // ── Servicio ya existente ──
    const servicioYa = SERVICIOS.find((s) => s.slug === item.id);
    if (servicioYa) {
      if (slugsVistos.has(servicioYa.slug)) continue;
      slugsVistos.add(servicioYa.slug);

      const esIncluido = servicioYa.precio.tipo === "incluido";
      const claveModulo: ClaveModulo =
        servicioYa.precio.tipo === "incluido"
          ? servicioYa.precio.en
          : servicioYa.precio.clave;
      /* Una clave que ya no esté en `MODULOS` —un servicio huérfano tras
         retirar un módulo— tumbaría la recomendación entera al leer `.usd`.
         Se salta ese servicio y el resto de la lista se sigue devolviendo. */
      if (!MODULOS[claveModulo]) continue;
      modulosUsados.add(claveModulo);

      // Busca la ficha en CATEGORIAS (cualquier entrada que tenga ese slug)
      let fichaSlug: string | null = null;
      for (const cat of CATEGORIAS) {
        const encontrado = cat.servicios.find((s) => s.ficha === servicioYa.slug);
        if (encontrado?.ficha) {
          fichaSlug = encontrado.ficha;
          break;
        }
      }

      servicios.push({
        esProximo: false,
        slug: servicioYa.slug,
        ficha: fichaSlug,
        nombre: servicioYa.nombre,
        descripcionCorta: servicioYa.descripcionCorta,
        explicacion,
        precioUsd: MODULOS[claveModulo].usd,
        claveModulo,
        nombreModulo: MODULOS[claveModulo].nombre,
        esIncluido,
      });
      continue;
    }

    // ── Servicio próximo ──
    if (idsProximos.has(item.id)) {
      if (slugsVistos.has(item.id)) continue;
      slugsVistos.add(item.id);
      servicios.push({
        esProximo: true,
        nombre: item.id,
        explicacion,
      });
    }
  }

  // totalUsd: suma de módulos únicos de servicios ya disponibles
  const totalUsd = [...modulosUsados].reduce((acc, clave) => acc + MODULOS[clave].usd, 0);

  return { servicios, totalUsd };
}

// ── Ruta POST ─────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, RATE_LIMIT, RATE_WINDOW_MS);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Demasiadas solicitudes. Intenta en un momento." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds ?? 60) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const validado = validarDiagnostico(body);
  if (!validado.ok) {
    return NextResponse.json({ error: validado.error }, { status: 400 });
  }

  /* El campo trampa ya venía relleno: se responde como si todo fuera bien para
     no darle al bot una señal de que lo detectamos, y no se guarda nada. */
  if (validado.trampa) {
    return NextResponse.json({ ...SIN_RECOMENDACION, guardada: false });
  }

  const { categoriaSlug, categoria, problemas, negocio, detalle, whatsapp } =
    validado.datos;

  let respuesta: RespuestaRecomendacion;
  try {
    respuesta = await recomendar(categoriaSlug, categoria, problemas);
  } catch (err) {
    console.error("[api/recomendar-servicios]", err);
    respuesta = SIN_RECOMENDACION;
  }

  /* La solicitud se guarda aunque la IA falle: lo que el dueño dejó es su
     WhatsApp, y eso es lo que no se puede perder. */
  try {
    const id = generateId();
    await db.insert(solicitudesLanding).values({
      id,
      negocio,
      categoriaSlug,
      categoria,
      problemas,
      detalle,
      whatsapp,
      recomendacion: respuesta.servicios.length > 0 ? respuesta : null,
    });

    await registrarActividad({
      accion: ACCION.solicitudLanding,
      objetoTipo: "solicitud_landing",
      objetoId: id,
      resumen: `Nueva solicitud de pack desde la landing: ${
        negocio || categoria
      } · ${whatsapp}`,
      datos: {
        categoria: categoriaSlug,
        servicios: respuesta.servicios.map((s) => s.nombre),
      },
      /* No hay administrador detrás: la escribió el formulario público. */
      adminId: null,
      adminNombre: "Landing",
    });

    /* Etapa «enviado» del embudo de /negocios. Solo la categoría: ni el
       WhatsApp ni el nombre del negocio entran en analytics. */
    trackEvent({
      type: "diagnostico_sent",
      metadata: { categoria: categoriaSlug },
    });
  } catch (err) {
    console.error("[api/recomendar-servicios] no se pudo guardar", err);
    return NextResponse.json(
      { error: "No se pudo guardar la solicitud. Inténtalo de nuevo." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ...respuesta, guardada: true } satisfies RespuestaRecomendacion);
}
