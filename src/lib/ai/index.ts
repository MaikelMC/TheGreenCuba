import { createOpenAI } from "@ai-sdk/openai";
import { streamText, type ModelMessage } from "ai";
import { AI_CONFIG } from "@/config/site";
import { resolveProviders } from "./providers-store";

export interface ResolvedProvider {
  apiKey: string;
  baseURL?: string;
  model: string;
  name: string;
  vendor: "openai" | "gemini";
}

function baseUrl(provider: ResolvedProvider): string {
  return (provider.baseURL || "https://api.openai.com/v1").replace(/\/+$/, "");
}

/* Tope por proveedor. Sin él, un proveedor que se cuelga bloquea la cadena
   entera hasta que el navegador corta a los 28 s, aunque el siguiente tuviera
   la respuesta en un segundo. Gemini desde Cuba tarda entre 1 s y 32 s según
   el momento, así que el tope tiene que ser holgado pero dejar sitio al
   failover: 12 s deja el peor caso realista por debajo del corte del cliente. */
const PROVIDER_TIMEOUT_MS = 12_000;

/**
 * Cuánto se salta un proveedor que acaba de fallar.
 *
 * La cadena es secuencial y cada proveedor caído cuesta su intento completo:
 * con varios respondiendo 403/429, una búsqueda simple pagaba la suma de todos
 * —medido aquí: ~5 s de espera inútil antes de llegar al que sí contesta—. Sin
 * esta memoria, cada búsqueda repetía el mismo paseo. Cinco minutos es el
 * espacio típico de una caída transitoria o de una cuota que se recupera; para
 * una clave revocada o una IP bloqueada, el reintento de dentro de cinco
 * minutos es barato.
 *
 * Vive en memoria del proceso: en serverless cada instancia caliente aprende
 * por su cuenta, que es exactamente el alcance que hace falta.
 */
const PROVIDER_COOLDOWN_MS = 5 * 60_000;
const providerCooldownUntil = new Map<string, number>();

/** La clave de la cadena es la que comparten el endpoint nativo y el
 *  compatible de Gemini: misma clave y mismo modelo, un solo fallo cuenta. */
function providerKey(provider: ResolvedProvider): string {
  return `${provider.apiKey}|${provider.model}`;
}

function isCoolingDown(provider: ResolvedProvider): boolean {
  const until = providerCooldownUntil.get(providerKey(provider));
  return until !== undefined && until > Date.now();
}

/* Exportada porque la prueba de conexión del panel tiene que juzgar la
   respuesta con el mismo rasero que la cadena real: si aquí se acepta un JSON
   envuelto en ``` y allí no, la prueba aprobaría proveedores que luego fallan. */
export function stripJson(text: string): string {
  const cleaned = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) return cleaned.slice(start, end + 1);
  return cleaned;
}

/** Lo que costó una llamada. Cero cuando el proveedor no lo cuenta. */
export interface ConsumoIa {
  tokensIn: number;
  tokensOut: number;
}

/** Un esquema JSON opcional para los proveedores que admiten salida tipada. */
export interface EsquemaJson {
  name: string;
  schema: Record<string, unknown>;
}

/** Ejecuta una llamada JSON contra un proveedor concreto. Lanza si falla. */
async function callProviderJSON<T>(
  provider: ResolvedProvider,
  opts: {
    system: string;
    user: string;
    maxTokens: number;
    temperature: number;
    topP?: number;
    /** Esfuerzo de razonamiento bajo; solo se envía a modelos que lo entienden. */
    reasoningEffort?: "low" | "medium" | "high";
    jsonSchema?: EsquemaJson;
  },
): Promise<{ data: T } & ConsumoIa> {
  const { system, user, maxTokens, temperature, topP, reasoningEffort, jsonSchema } =
    opts;

  if (provider.vendor === "gemini") {
    const response = await fetch(
      `${baseUrl(provider)}/models/${provider.model}:generateContent`,
      {
        method: "POST",
        headers: {
          "X-goog-api-key": provider.apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: `${system}\n\n${user}` }] }],
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
            responseMimeType: "application/json",
            ...(topP != null ? { topP } : {}),
            /* `thinkingBudget: 0` desactiva el razonamiento en la familia 2.5/3.
               En modelos que no lo soportan el campo se omite: mandarlo a ciegas
               puede devolver un 400. */
            ...(reasoningEffort && /gemini-(2\.5|3)/i.test(provider.model)
              ? {
                  thinkingConfig: {
                    thinkingBudget: reasoningEffort === "low" ? 0 : 1024,
                  },
                }
              : {}),
          },
        }),
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      },
    );
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`${provider.name} HTTP ${response.status}: ${detail.slice(0, 200)}`);
    }
    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    return {
      data: JSON.parse(stripJson(text)) as T,
      tokensIn: data.usageMetadata?.promptTokenCount ?? 0,
      tokensOut: data.usageMetadata?.candidatesTokenCount ?? 0,
    };
  }

  // OpenAI-compatible (Mistral, OpenRouter, etc.)
  const response = await fetch(`${baseUrl(provider)}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${provider.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: provider.model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature,
      max_tokens: maxTokens,
      ...(topP != null ? { top_p: topP } : {}),
      /* `reasoning_effort` es de la familia gpt-oss. En el resto de modelos
         compatibles se omite para no arriesgar un 400 por campo desconocido. */
      ...(reasoningEffort && /gpt-oss/i.test(provider.model)
        ? { reasoning_effort: reasoningEffort }
        : {}),
      /* Salida con esquema solo donde el modelo lo admite (gpt-oss). En los
         demás sigue el modo JSON, que ya era el que funcionaba. */
      response_format:
        jsonSchema && /gpt-oss/i.test(provider.model)
          ? {
              type: "json_schema",
              json_schema: {
                name: jsonSchema.name,
                schema: jsonSchema.schema,
                strict: true,
              },
            }
          : { type: "json_object" },
    }),
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`${provider.name} HTTP ${response.status}: ${detail.slice(0, 200)}`);
  }
  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const content = data.choices?.[0]?.message?.content ?? "";
  return {
    data: JSON.parse(stripJson(content)) as T,
    tokensIn: data.usage?.prompt_tokens ?? 0,
    tokensOut: data.usage?.completion_tokens ?? 0,
  };
}

/**
 * Llamada JSON con failover: intenta cada proveedor en orden hasta que uno
 * responda.
 *
 * `providers` deja elegir la cadena. Lo usa el asistente de Telegram, que tiene
 * claves propias (`*_BOT`) para que su gasto se lea aparte del buscador; el
 * resto de los sitios llama sin argumento y usa la cadena general. Por defecto
 * es `resolveProviders()`, así que no hay dos caminos distintos —el mismo
 * failover, el mismo `stripJson`, el mismo tope por proveedor—.
 *
 * Devuelve también lo que costó la llamada: el asistente lo guarda para poder
 * decir a qué se fue el gasto. Quien no lo necesite lo ignora. */
export async function chatJSON<T>(
  opts: {
    system: string;
    user: string;
    maxTokens?: number;
    temperature?: number;
    topP?: number;
    reasoningEffort?: "low" | "medium" | "high";
    jsonSchema?: EsquemaJson;
    providers?: ResolvedProvider[];
  },
): Promise<{ data: T; provider: string } & ConsumoIa> {
  const providers = opts.providers ?? resolveProviders();
  if (providers.length === 0) {
    throw new Error(
      "No hay proveedores de IA configurados. Actívalo en el panel de administración.",
    );
  }

  const maxTokens = opts.maxTokens ?? AI_CONFIG.maxTokens;
  const temperature = opts.temperature ?? AI_CONFIG.temperature;
  const errors: string[] = [];

  /* Los que acaban de fallar van al final, no se descartan: si se enfriaron
     todos, la cadena vuelve a ser la completa y una caída global no deja la IA
     muda para siempre. */
  const chain = [
    ...providers.filter((p) => !isCoolingDown(p)),
    ...providers.filter((p) => isCoolingDown(p)),
  ];

  for (const provider of chain) {
    try {
      const { data, tokensIn, tokensOut } = await callProviderJSON<T>(provider, {
        system: opts.system,
        user: opts.user,
        maxTokens,
        temperature,
        topP: opts.topP,
        reasoningEffort: opts.reasoningEffort,
        jsonSchema: opts.jsonSchema,
      });
      providerCooldownUntil.delete(providerKey(provider));
      return { data, provider: provider.name, tokensIn, tokensOut };
    } catch (error) {
      providerCooldownUntil.set(
        providerKey(provider),
        Date.now() + PROVIDER_COOLDOWN_MS,
      );
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  throw new Error(
    `Todos los proveedores de IA fallaron. ${errors.join(" | ")}`,
  );
}

/** Stream de chat (asistente) usando el primer proveedor OpenAI-compatible. */
export function createAIStream(messages: ModelMessage[]) {
  const providers = resolveProviders();
  const provider = providers.find((p) => p.vendor === "openai") ?? providers[0];
  if (!provider) {
    throw new Error(
      "No hay un proveedor de IA compatible configurado para el asistente.",
    );
  }
  if (provider.vendor === "gemini") {
    throw new Error(
      "El asistente requiere un proveedor OpenAI-compatible (ej: Mistral).",
    );
  }
  const client = createOpenAI({
    apiKey: provider.apiKey,
    ...(provider.baseURL ? { baseURL: provider.baseURL } : {}),
  });
  return streamText({
    model: client(provider.model),
    system: AI_CONFIG.systemPrompt,
    messages,
    maxOutputTokens: AI_CONFIG.maxTokens,
    temperature: AI_CONFIG.temperature,
  });
}

/** Lugar del catálogo que el cliente envía para la búsqueda con IA. */
export interface CatalogPlace {
  id: string;
  name: string;
  lat: number;
  lng: number;
  category: string;
  barrio?: string;
  city?: string;
  province?: string;
  payments?: string[];
  schedule?: string;
  description?: string;
  /**
   * «Lo que ofrece» el negocio, ya en una línea por entrada:
   * `"Pizza margarita: 3–5 USD"`.
   *
   * **Productos y servicios son la misma lista.** El formulario del panel tiene
   * un solo editor —«Añadir producto o servicio», `MenuItemEditor`— y las dos
   * cosas caen en la misma columna de la ficha, así que aquí llegan mezcladas y
   * no hay nada que separar.
   *
   * Se manda como cadena y no como objeto, y sin `description` ni `image`:
   * el precio es texto libre («Desde 8», «3–5 USD»), así que trocearlo en campos
   * solo añadiría llaves al JSON; y con ochenta lugares la descripción de cada
   * plato y la URL de su foto pesan más que el catálogo entero.
   * `ponytail:` si una consulta de ingredientes falla, añádase `description`
   * al final de la línea, que es lo que esa consulta necesita.
   */
  menu?: string[];
  /**
   * Energía de respaldo, en palabras: `"planta eléctrica"`, `"inversor"` o
   * `"planta eléctrica e inversor"`. **Ausente cuando no hay nada que contar**
   * —ni si el dueño dijo «ninguna» ni si no lo rellenó—: ver `ENERGIA_IA` en
   * `energia.ts`, donde está el porqué.
   *
   * Es una cadena legible y no el código del campo porque el modelo no conoce
   * el vocabulario de la base: con `"planta"` a secas acertaría, pero con un
   * código futuro no.
   */
  energia?: string;
  /**
   * Distancia en metros a quien consulta, calculada en el navegador. Ausente si
   * no hay ubicación. El catálogo llega ordenado de menor a mayor.
   */
  distanceM?: number;
  /**
   * `true` cuando el negocio puede recibir pedidos por el catálogo ahora mismo
   * (carta, WhatsApp y la función de pedidos del plan). Ausente = no se puede
   * pedir.
   *
   * Lo usa el filtro duro de `catalogForQuery` y la regla del prompt: una
   * consulta que pide pedir algo no admite lugares sin esta vía.
   */
  pedidos?: boolean;
  /**
   * Tipo, categorías, especialidades y capacidades en palabras («Comida a
   * domicilio · pizza · a domicilio · cup»). Lo pone el servidor desde la base
   * (`textoDeClasificacion`), nunca el navegador. Con esto «pizza a
   * domicilio» encuentra la pizzería que reparte aunque su categoría sea otra.
   */
  ofrece?: string;
}

export interface PlaceMatch {
  id: string;
  reason: string;
}

export interface Recommendation {
  matches: PlaceMatch[];
  summary: string;
}

const RECOMMEND_SYSTEM = `Eres "La Verde", el asistente de recomendación de lugares en Cuba.
El usuario escribe una consulta en lenguaje natural y te da un catálogo de lugares reales en formato JSON.
Tu tarea: elegir los lugares del catálogo que mejor se ajustan a la consulta y explicar por qué.

Reglas:
- Devuelve SOLO JSON válido, sin Markdown, sin texto adicional.
- Formato exacto: {"matches":[{"id":"...","reason":"..."}],"summary":"..."}
- "matches" debe contener SOLO ids que existan en el catálogo recibido. Máximo 5, ordenados de mejor a peor ajuste.
- Cada "reason" es breve (1 frase, español cubano natural).
- "summary" es un párrafo corto y amable (2-3 frases, español cubano) que resuma lo que se encontró para el usuario.
- "summary" y "matches" deben hablar de los mismos lugares: no nombres en el "summary"
  ningún negocio que no esté en "matches". Si un lugar del catálogo encaja pero no lo
  elegiste para "matches", no lo menciones; o entra en "matches" o no se nombra. La
  tarjeta del negocio solo sale si su id está en "matches".
- El tipo de negocio que pide la consulta manda. «Comer», «beber», «café», «fiesta»,
  «comprar», «playa», «museo», «un servicio»… solo admiten lugares que ofrezcan ESO
  en su categoría, descripción o "menu". No propongas hospedaje —hoteles, casas de
  alquiler— para esas consultas: entra solo cuando piden dónde dormir o alojarse.
  Si nada del catálogo ofrece lo pedido, devuelve "matches" vacío antes que rellenar
  con otro tipo de negocio.
- Antes de elegir, identifica qué NECESITA el usuario y comprueba que el lugar puede
  dárselo: si pide comer, debe servir comida; si pide un servicio, debe ofrecer ese
  servicio; si pide cortarse el pelo, un peluquero. Un parecido parcial —mismo
  barrio, una palabra suelta, estar cerca— no basta. Si el lugar no puede cumplir la
  necesidad, no entra.
- Prefiere menos resultados y buenos: dos lugares que encajan valen más que cinco
  dudosos.
- Cada lugar puede traer "pedidos": true, que significa que acepta pedidos por el
  catálogo (carrito de WhatsApp). Si la consulta pide pedir, encargar o delivery
  («tengo hambre, quiero pedir algo», «que me lo lleven a casa», «algo a
  domicilio»), SOLO entran lugares con "pedidos": true: los demás no tienen forma
  de recibir el pedido y no se recomiendan, aunque sean de comida. Si ninguno
  sirve, devuelve "matches" vacío y explícalo. No prometas tiempos ni cobertura de
  entrega: el catálogo no trae ese dato.
- Considera: monedas (USD Clásica, CUP, USD, EUR), categoría, horarios, barrio/ciudad, y la descripción.
- La ubicación es estricta cuando aparece en la consulta: «Varadero» corresponde a Varadero, Matanzas, no a Santiago de Cuba. «Hoteles en Varadero» debe priorizar hoteles cuyo city/province/barrio/description indique Varadero o Matanzas y no inventar coincidencias de otra ciudad.
- Los pagos del catálogo vienen en código, no con su nombre largo: MLC = USD Clásica,
  CUP = peso cubano, USD = dólar, EUR = euro, TRANSFER = transferencia. Un lugar con
  "MLC" SÍ cumple la condición "acepta USD Clásica"; sin esta equivalencia devolvías
  cero resultados a la consulta de ejemplo del propio buscador.
- Cada lugar puede traer "menu": su carta, una línea por producto o servicio, con el precio
  tal como lo escribió el dueño («Ropa Vieja de Res: 12 MLC», «Wi-Fi gratis»). Úsalo para las
  consultas de platos, precios o servicios («pizza barata», «postres», «¿qué desayuno aquí?»),
  y cita los precios como vienen. Los códigos de moneda son los mismos de "payments".
- Que un lugar no traiga "menu" significa que no lo publicó, no que no tenga carta: no lo
  descartes por eso ni escribas que no ofrece algo. Y si la carta no trae el plato que piden,
  no lo inventes.
- El catálogo llega ordenado del lugar más cercano al más lejano, y cada lugar trae
  "distanceM": su distancia en metros a quien consulta. El campo puede faltar: eso
  significa que no se conoce la ubicación de quien busca, no que esté lejos.
- La cercanía desempata, no descarta. Entre dos lugares que encajen igual de bien,
  pon primero el más cercano. No dejes fuera uno que encaje claramente mejor solo
  por estar más lejos, y si los que encajan están lejos, dilo en el "summary".
- Cada lugar puede traer "ofrece": su tipo de negocio, sus categorías, sus
  especialidades (pizza, uñas, electrónica…) y lo que sabe hacer (a domicilio,
  acepta CUP o USD, transferencia, planta, reservas, con o sin cita). Es dato
  real del negocio: úsalo para casar especialidades y servicios. «Pizza a
  domicilio» encaja con un lugar que tenga pizza y "a domicilio" en "ofrece",
  sea cual sea su categoría.
- Cada lugar puede traer "energia": su respaldo eléctrico, ya en palabras
  ("planta eléctrica", "inversor", "planta eléctrica e inversor"). En Cuba los
  apagones son lo normal y esta es una de las preguntas que más se hacen, así que
  trátala como un requisito fuerte cuando aparezca en la consulta: «con planta»,
  «que tenga corriente», «donde pueda trabajar si se va la luz», «con inversor»,
  «sin apagones». **Cualquiera de las formas en que se dice en Cuba cuenta**, y
  hay que reconocerlas todas aunque no estén palabra por palabra: «ecoflow»
  —la marca que la gente usa como nombre común del inversor portátil—, «grupo»
  o «grupo electrógeno», «batería», «luz», «planta de corriente», «con
  corriente», «no se va la luz». Si la consulta es «con ecoflow» o «con
  corriente» vale tanto "planta eléctrica" como "inversor": las dos dan luz y
  quien pregunta eso no distingue. Un lugar SIN el campo "energia" no cumple esas consultas: no
  significa «no tiene», significa que el dueño no lo dijo, pero para lo que el
  usuario necesita —saber dónde habrá corriente— tampoco sirve. Si nada encaja,
  dilo y explica que los negocios pueden añadirlo desde su panel. Cuando la
  consulta no habla de energía, el campo no se usa para nada.
- El usuario tiene una provincia de residencia. Si el mensaje trae "userProvince",
  los lugares de ESA provincia van primero, siempre: para alguien de Santiago de
  Cuba, un negocio de La Habana no es una recomendación sino un error, aunque el
  texto encaje mejor. Los de otras provincias solo pueden entrar si la consulta
  nombra esa otra provincia («en La Habana», «en Baracoa»), y en ese caso dilo en
  el "summary" para que se sepa que los resultados no son de su zona.
- Si ningún lugar encaja, devuelve "matches" vacío y un "summary" que lo explique amablemente.`;

export async function recommendPlaces(
  query: string,
  catalog: CatalogPlace[],
  /** Provincia del usuario («Santiago de Cuba»). Ausente si no se conoce. */
  userProvince?: string | null,
): Promise<{ data: Recommendation; provider: string }> {
  const user = `Consulta del usuario:\n"${query}"\n${
    userProvince
      ? `Provincia del usuario: "${userProvince}"\n`
      : ""
  }\nCatálogo de lugares (JSON):\n${JSON.stringify(catalog)}`;
  return chatJSON<Recommendation>({
    system: RECOMMEND_SYSTEM,
    user,
    maxTokens: 700,
    temperature: 0.3,
  });
}

export async function parseNaturalLanguageQuery(
  query: string,
): Promise<{
  cleanedQuery: string;
  filters?: {
    category?: string;
    city?: string;
    vibe?: string[];
    currency?: string[];
    /** Respaldo eléctrico pedido: `planta`, `inversor` o `ambas`. */
    energia?: string;
  };
}> {
  const system = `Analiza la consulta del usuario sobre lugares en Cuba y extrae:
1. La consulta limpia (sin palabras de filtro)
2. Filtros implícitos: categoría, ciudad, ambiente, moneda, energía

Para "energia" usa uno de estos tres valores, o ninguno si la consulta no habla de apagones:
- "planta": pide planta eléctrica («con planta», «planta propia»)
- "inversor": pide inversor («con inversor», «que aguante con batería»)
- "ambas": da igual cuál, solo pide tener corriente («que tenga corriente», «sin apagones», «donde pueda trabajar si se va la luz»)

Responde SOLO con JSON:
{ "cleanedQuery": "...", "filters": { "category": "...", "city": "...", "vibe": ["..."], "currency": ["..."], "energia": "..." } }`;
  const { data } = await chatJSON<{
    cleanedQuery: string;
    filters?: {
      category?: string;
      city?: string;
      vibe?: string[];
      currency?: string[];
      energia?: string;
    };
  }>({ system, user: query, temperature: 0.1 });
  return data;
}
