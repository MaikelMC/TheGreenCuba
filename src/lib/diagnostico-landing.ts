import {
  CATEGORIAS_DIAGNOSTICO,
  MOTIVOS,
  type CategoriaDiagnostico,
  type ClaveMotivo,
} from "@/content/diagnostico-landing";
import { normalizarTelefono } from "@/lib/telefono";

/**
 * La validación del diagnóstico del landing, separada de la ruta para poder
 * probarla sola.
 *
 * Lo que entra puede venir de un formulario público, así que no se acepta nada
 * que no esté en la lista: categoría y motivos se contrastan contra el
 * contenido, y el WhatsApp se normaliza con la misma utilidad que usa el resto
 * del sitio. El consentimiento es explícito: sin él no se guarda nada.
 */

export interface DiagnosticoValido {
  categoriaSlug: CategoriaDiagnostico;
  categoria: string;
  motivos: ClaveMotivo[];
  /** Frase para la IA, armada con los motivos y el detalle opcional. */
  problemas: string;
  negocio: string;
  detalle: string | null;
  whatsapp: string;
}

export type ResultadoDiagnostico =
  | { ok: true; datos: DiagnosticoValido; trampa: boolean }
  | { ok: false; error: string };

function textoOpcional(valor: unknown, max: number): string {
  return typeof valor === "string" ? valor.trim().slice(0, max) : "";
}

/**
 * Un móvil cubano: los nacionales empiezan por 5.
 *
 * `normalizarTelefono` acepta cualquier fijo de ocho dígitos; el diagnóstico
 * promete responder por WhatsApp, y a un fijo no se le puede escribir. Por eso
 * se exige además el prefijo móvil.
 */
export function esMovilCubano(valor: string): boolean {
  const normalizado = normalizarTelefono(valor);
  return normalizado !== null && normalizado.charAt(3) === "5";
}

export function validarDiagnostico(cuerpo: unknown): ResultadoDiagnostico {
  if (!cuerpo || typeof cuerpo !== "object") {
    return { ok: false, error: "Faltan datos." };
  }
  const body = cuerpo as Record<string, unknown>;

  const categoria = CATEGORIAS_DIAGNOSTICO.find(
    (c) => c.slug === body.categoriaSlug,
  );
  if (!categoria) {
    return { ok: false, error: "Elige el tipo de negocio." };
  }

  if (!Array.isArray(body.motivos)) {
    return { ok: false, error: "Marca qué quieres resolver." };
  }
  const motivos: ClaveMotivo[] = [];
  for (const valor of body.motivos) {
    const motivo = MOTIVOS.find((m) => m.clave === valor);
    if (motivo && !motivos.includes(motivo.clave)) motivos.push(motivo.clave);
  }
  if (motivos.length === 0) {
    return { ok: false, error: "Marca qué quieres resolver." };
  }

  if (body.consentimiento !== true) {
    return { ok: false, error: "Necesitamos tu permiso para escribirte." };
  }

  if (typeof body.whatsapp !== "string" || !body.whatsapp.trim()) {
    return { ok: false, error: "Falta el WhatsApp." };
  }
  if (!esMovilCubano(body.whatsapp)) {
    return { ok: false, error: "Escribe un móvil cubano, por ejemplo 5 123 4567." };
  }
  const whatsapp = normalizarTelefono(body.whatsapp);
  if (!whatsapp) {
    return { ok: false, error: "Escribe un móvil cubano, por ejemplo 5 123 4567." };
  }

  const detalle = textoOpcional(body.detalle, 500) || null;
  const negocio = textoOpcional(body.negocio, 120);

  const contexto = motivos
    .map((clave) => MOTIVOS.find((m) => m.clave === clave)?.contexto ?? "")
    .filter(Boolean)
    .join("; ");
  const problemas = detalle ? `${contexto}. Además: ${detalle}` : contexto;

  return {
    ok: true,
    datos: {
      categoriaSlug: categoria.slug,
      categoria: categoria.label,
      motivos,
      problemas,
      negocio,
      detalle,
      whatsapp,
    },
    /* El campo trampa va vacío siempre; si trae algo lo rellenó un bot. */
    trampa: typeof body.trampa === "string" && body.trampa.trim() !== "",
  };
}
