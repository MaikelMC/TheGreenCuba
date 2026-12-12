import { and, desc, eq, sql } from "drizzle-orm";

import { ESTADOS_FASE2 } from "@/config/estados-fase2";
import { trackEvent } from "@/lib/analytics/events";
import { db } from "@/lib/db";
import {
  ORIGENES_ESTADO,
  estadosIdeasUso,
  estadosPublicados,
  places,
  stickers,
  type OrigenEstado,
} from "@/lib/db/schema";
import {
  esEstiloEstado,
  esPlantillaEstado,
  type EstiloEstado,
  type PlantillaEstado,
} from "@/lib/estados/frases";
import { esHoraPasadaHoy, hoyCuba } from "@/lib/estados/dia";
import { plazaLibre } from "@/lib/estados/plaza";
import { BLOQUE_DE_USO } from "@/config/estados-fase2";
import { bloqueDeEstadosCerrado } from "@/lib/estados-entitlements-server";
import { TEXTO_DESBLOQUEO } from "@/lib/estados/entitlements";
import { validarPayloadDinamica } from "@/lib/estados/dinamica";
import { validarPayloadOferta } from "@/lib/estados/oferta";
import { validarFase2, type KindFase2 } from "@/lib/estados/validar-fase2";
import { semanaCubaDe } from "@/lib/estados/semana";
import {
  palabraClaveDe,
  validarFrase,
  validarPayloadTurnos,
} from "@/lib/estados/validar";
import { limiteDe } from "@/lib/plans";
import { funcionesDeNegocio } from "@/lib/plans-server";
import { generateId } from "@/lib/utils";

/**
 * El alta y el recuento de los estados, del lado del servidor.
 *
 * La ruta solo decide **quién** llama; lo que se puede guardar y cuántos caben
 * se decide aquí, para que una petición manipulada no cuele una plantilla
 * inventada, una frase de 400 caracteres, horas duplicadas ni un alta de más.
 *
 * El tope no es un contador: es la plaza `(negocio_id, semana, orden)` con su
 * índice único. Este módulo lee qué plazas están ocupadas para elegir una y el
 * `unique` cierra la carrera de dos altas simultáneas; si choca, se responde
 * 409 y el cliente reintenta.
 */

/** Lo que el panel sabe de una semana del negocio. */
export interface UsoSemana {
  /** Clave ISO en hora de Cuba, «2026-W50». */
  semana: string;
  usadas: number;
  /** `null` = el plan no tiene tope (complemento «Estados»). */
  tope: number | null;
  /** Si el servicio está encendido para este negocio. */
  activo: boolean;
  /** Si el PNG lleva «Hecho con La Verde». */
  marcaAgua: boolean;
}

/** Las plazas del piloto mientras el catálogo no anuncie la función. */
export const TOPE_PILOTO = 3;

export interface ServicioEstados {
  activo: boolean;
  tope: number | null;
  marcaAgua: boolean;
}

/**
 * Si el negocio tiene los estados y con qué reglas.
 *
 * Hay **dos capas** y las dos cuentan:
 *   1. `places.estados_whatsapp_activo`, el interruptor de despliegue que
 *      enciende administración negocio a negocio. Apagado no hay nada.
 *   2. El catálogo de planes. Si trae `estados_ilimitados`, no hay tope ni
 *      marca; si trae `estados_whatsapp`, se aplica el tope de Gratis.
 *
 * Mientras el catálogo no anuncie la función —hoy sigue en «Próximamente»—, el
 * interruptor **es** la concesión del piloto: el negocio prueba con las reglas
 * de Gratis (3 por semana y marca de agua). Así se puede enseñar el servicio a
 * un negocio concreto sin publicarlo ni cobrarlo. El día que el catálogo lo
 * abra, el plan manda y el interruptor solo decide dónde se despliega.
 */
export async function estadoDelServicio(
  negocioId: string,
): Promise<ServicioEstados> {
  const [fila] = await db
    .select({ activo: places.estadosWhatsappActivo })
    .from(places)
    .where(eq(places.id, negocioId))
    .limit(1);

  if (!fila?.activo) return { activo: false, tope: 0, marcaAgua: true };

  const funciones = await funcionesDeNegocio(negocioId);
  if (funciones.has("estados_ilimitados")) {
    return { activo: true, tope: null, marcaAgua: false };
  }
  if (funciones.has("estados_whatsapp")) {
    return {
      activo: true,
      tope: limiteDe(funciones, "estados_semana"),
      marcaAgua: true,
    };
  }

  return { activo: true, tope: TOPE_PILOTO, marcaAgua: true };
}

export type EstadoPublicado = typeof estadosPublicados.$inferSelect;

/**
 * Cuántos estados lleva creados el negocio esta semana y cuál es su tope.
 *
 * Se cuenta por la clave de la semana y no por fechas: un estado creado el
 * domingo a las 23:00 de Cuba pertenece a la semana que está terminando y no
 * debe aparecer en la nueva.
 */
export async function usoDeLaSemana(
  negocioId: string,
  ahora: Date = new Date(),
): Promise<UsoSemana> {
  const semana = semanaCubaDe(ahora);
  const [fila] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(estadosPublicados)
    .where(
      and(
        eq(estadosPublicados.negocioId, negocioId),
        eq(estadosPublicados.semana, semana),
      ),
    );

  const servicio = await estadoDelServicio(negocioId);

  return {
    semana,
    usadas: fila?.total ?? 0,
    tope: servicio.tope,
    activo: servicio.activo,
    marcaAgua: servicio.marcaAgua,
  };
}

/** Los últimos estados de un negocio, del más nuevo al más viejo. */
export async function listarEstados(
  negocioId: string,
  maximo = 20,
): Promise<EstadoPublicado[]> {
  return db
    .select()
    .from(estadosPublicados)
    .where(eq(estadosPublicados.negocioId, negocioId))
    .orderBy(desc(estadosPublicados.createdAt))
    .limit(maximo);
}

/** Peticiones de «Dame ideas» por negocio y día de Cuba. */
export const IDEAS_POR_DIA = 10;

/**
 * Gasta una petición de ideas del día y dice si cabía.
 *
 * Suma y lee en la misma sentencia (`ON CONFLICT … DO UPDATE … RETURNING`): dos
 * toques a la vez no pueden leer los dos el 9 y pasar. Una vez lleno, la cuenta
 * sigue subiendo, pero no importa: solo se compara con el tope.
 */
export async function tomarIdeaDelDia(negocioId: string): Promise<boolean> {
  const [fila] = await db
    .insert(estadosIdeasUso)
    .values({ negocioId, fecha: hoyCuba(), conteo: 1 })
    .onConflictDoUpdate({
      target: [estadosIdeasUso.negocioId, estadosIdeasUso.fecha],
      set: { conteo: sql`${estadosIdeasUso.conteo} + 1` },
    })
    .returning({ conteo: estadosIdeasUso.conteo });
  return (fila?.conteo ?? IDEAS_POR_DIA + 1) <= IDEAS_POR_DIA;
}

/**
 * Gasta una petición de «Otra versión» del día y dice si cabía.
 *
 * Reutiliza `estados_ideas_uso` con la fecha prefijada («diseno:YYYY-MM-DD»):
 * es otra cuenta con la misma forma y no hace falta una tabla ni una migración.
 */
export async function tomarDisenoDelDia(negocioId: string): Promise<boolean> {
  const [fila] = await db
    .insert(estadosIdeasUso)
    .values({ negocioId, fecha: `diseno:${hoyCuba()}`, conteo: 1 })
    .onConflictDoUpdate({
      target: [estadosIdeasUso.negocioId, estadosIdeasUso.fecha],
      set: { conteo: sql`${estadosIdeasUso.conteo} + 1` },
    })
    .returning({ conteo: estadosIdeasUso.conteo });
  return (fila?.conteo ?? ESTADOS_FASE2.disenosPorDia + 1) <= ESTADOS_FASE2.disenosPorDia;
}

export interface EntradaEstado {
  /** Id que genera el cliente, para que un reenvío no cree otra fila. */
  id?: unknown;
  negocioId: string;
  /** La cuenta de la sesión; `null` si se guarda desde una llave de admin. */
  creadoPor?: string | null;
  plantilla: unknown;
  estilo: unknown;
  frase: unknown;
  /** Palabra que se resalta. Si falta o no vale, se calcula de la frase. */
  palabraClave?: unknown;
  /** «Turnos»: `[{ dia: "YYYY-MM-DD", horas: ["HH:MM"] }]`. */
  dias?: unknown;
  /** «Turnos», forma antigua de un solo día (cola sin conexión). */
  dia?: unknown;
  horas?: unknown;
  origen?: unknown;
  /** Fase 2: `menu`, `destacado`, `oferta` o `dinamica`. Sin él, es una frase. */
  kind?: unknown;
  pages?: unknown;
  imageSource?: unknown;
  stickerId?: unknown;
  payload?: unknown;
}

export type ResultadoCrearEstado =
  | { ok: true; estado: EstadoPublicado }
  | { ok: false; error: string; status: number; code?: string };

/**
 * Guarda un estado nuevo, con el plan, el tope y la plaza ya comprobados.
 *
 * El orden importa: primero el servicio y la forma del dato, después la plaza.
 * Así un cuerpo inválido no gasta una lectura del recuento, y cuando el tope
 * está lleno el mensaje habla del tope y no de un campo mal escrito.
 */
export async function crearEstado(
  entrada: EntradaEstado,
): Promise<ResultadoCrearEstado> {
  const { negocioId } = entrada;

  /* Fase 2: el tipo manda; plantilla y estilo de frase no aplican. */
  const esFase2 = entrada.kind !== undefined && entrada.kind !== "frase";
  let fase2: Extract<ReturnType<typeof validarFase2>, { ok: true }> | null = null;
  if (esFase2) {
    const v = validarFase2({ ...entrada, kind: entrada.kind, frase: entrada.frase });
    if (!v.ok) return { ok: false, error: v.error, status: 400 };
    fase2 = v;
    const [fila] = await db
      .select({ fase2: places.estadosFase2, menu: places.menu })
      .from(places)
      .where(eq(places.id, negocioId))
      .limit(1);
    if (!fila?.fase2) {
      return { ok: false, error: "La fase 2 de los estados no está activa.", status: 403 };
    }
    /* Oferta: el precio rebajado se vuelve a comprobar contra la carta; el
       cliente no manda. */
    /* Mismos ids que `/api/estados/catalogo`: sin ocultos ni sin nombre, y
       «menu-N» para los que no traen id. */
    const carta = (fila.menu ?? [])
      .filter((p) => !p.oculto && p.name.trim())
      .map((p, i) => ({ id: p.id ?? `menu-${i}`, precio: p.price }));
    if (v.kind === "oferta") {
      const productoId =
        typeof v.payload?.productoId === "string" ? v.payload.productoId : "";
      const producto = carta.find((p) => p.id === productoId);
      const error = validarPayloadOferta(v.payload, producto && { precio: producto.precio });
      if (error) return { ok: false, error, status: 400 };
    }
    if (v.kind === "dinamica") {
      const error = validarPayloadDinamica(v.payload, carta);
      if (error) return { ok: false, error, status: 400 };
    }
    /* Premium: lo que usa datos del catálogo. La dinámica solo si el premio
       es un producto; con texto libre, sticker o foto propia es gratis. */
    const usaCatalogo =
      v.kind === "dinamica"
        ? (v.payload?.premio as { tipo?: unknown } | undefined)?.tipo === "catalogo"
        : true;
    if (usaCatalogo && (await bloqueDeEstadosCerrado(negocioId, BLOQUE_DE_USO[v.kind]))) {
      return {
        ok: false,
        error: TEXTO_DESBLOQUEO,
        status: 403,
        code: "ESTADOS_PREMIUM_REQUIRED",
      };
    }
    if (v.stickerId) {
      const [sticker] = await db
        .select({ id: stickers.id })
        .from(stickers)
        .where(and(eq(stickers.id, v.stickerId), eq(stickers.activo, true)))
        .limit(1);
      if (!sticker) return { ok: false, error: "Sticker no válido", status: 400 };
    }
  } else if (!esPlantillaEstado(entrada.plantilla)) {
    return { ok: false, error: "Plantilla no válida", status: 400 };
  }
  const plantilla: PlantillaEstado | KindFase2 = fase2
    ? fase2.kind
    : (entrada.plantilla as PlantillaEstado);

  if (!fase2 && !esEstiloEstado(entrada.estilo)) {
    return { ok: false, error: "Estilo no válido", status: 400 };
  }
  const estilo: EstiloEstado | "fase2" = fase2 ? "fase2" : (entrada.estilo as EstiloEstado);

  /* «Bosque» solo existe con las plantillas v2: con el interruptor apagado el
     negocio no lo ve, y el servidor no acepta lo que el cliente no ofrece. */
  if (estilo === "bosque") {
    const [fila] = await db
      .select({ v2: places.estadosPlantillasV2 })
      .from(places)
      .where(eq(places.id, negocioId))
      .limit(1);
    if (!fila?.v2) {
      return { ok: false, error: "Estilo no válido", status: 400 };
    }
  }

  const frase = fase2
    ? { ok: true as const, frase: fase2.frase }
    : validarFrase(entrada.frase);
  if (!frase.ok) return { ok: false, error: frase.error, status: 400 };

  let payload: Record<string, unknown> | null = fase2 ? fase2.payload : null;
  if (plantilla === "turnos") {
    const turnos = validarPayloadTurnos({
      dias: entrada.dias,
      dia: entrada.dia,
      horas: entrada.horas,
    });
    if (!turnos.ok) return { ok: false, error: turnos.error, status: 400 };
    /* El selector ya lo impide, pero el cliente no manda: se repite con el
       reloj de Cuba del servidor. */
    const hoy = hoyCuba();
    for (const { dia, horas } of turnos.payload.dias) {
      if (dia < hoy) {
        return { ok: false, error: "Ese día ya pasó. Elige hoy o uno siguiente.", status: 400 };
      }
      if (horas.some((hora) => esHoraPasadaHoy(dia, hora))) {
        return { ok: false, error: "Hay una hora que ya pasó. Quítala para seguir.", status: 400 };
      }
    }
    payload = { ...turnos.payload };
  }

  const origen: OrigenEstado =
    typeof entrada.origen === "string" &&
    (ORIGENES_ESTADO as readonly string[]).includes(entrada.origen)
      ? (entrada.origen as OrigenEstado)
      : "panel";

  /* Idempotencia: el cliente manda su propio id y la cola sin conexión puede
     reenviar la misma alta si se perdió la respuesta. Si ya está guardada, se
     devuelve la misma fila y no se gasta otra plaza. */
  const id =
    typeof entrada.id === "string" && /^[A-Za-z0-9_-]{10,64}$/.test(entrada.id)
      ? entrada.id
      : generateId();
  const [previo] = await db
    .select()
    .from(estadosPublicados)
    .where(eq(estadosPublicados.id, id))
    .limit(1);
  if (previo) {
    return previo.negocioId === negocioId
      ? { ok: true, estado: previo }
      : { ok: false, error: "Identificador de estado no válido", status: 400 };
  }

  const uso = await usoDeLaSemana(negocioId);
  const { semana, tope, marcaAgua } = uso;

  if (!uso.activo) {
    return {
      ok: false,
      error: "Los estados de WhatsApp no están activos para este negocio.",
      status: 403,
    };
  }

  if (tope !== null && uso.usadas >= tope) {
    return {
      ok: false,
      error:
        tope === 1
          ? "El plan permite 1 estado por semana y ya lo usaste. Espera al lunes o quita el tope."
          : `El plan permite ${tope} estados por semana y ya los usaste. Espera al lunes o quita el tope.`,
      status: 403,
    };
  }

  /* Plazas ocupadas de esta semana. La lectura solo explica cuál toca; quien
     impone el tope sigue siendo el índice único de la tabla. */
  const usados = new Set(
    (
      await db
        .select({ orden: estadosPublicados.orden })
        .from(estadosPublicados)
        .where(
          and(
            eq(estadosPublicados.negocioId, negocioId),
            eq(estadosPublicados.semana, semana),
          ),
        )
    ).map((fila) => fila.orden),
  );

  const orden = plazaLibre(usados, tope);
  if (orden < 0) {
    return {
      ok: false,
      error: "No queda plaza esta semana.",
      status: 403,
    };
  }

  const [estado] = await db
    .insert(estadosPublicados)
    .values({
      id,
      negocioId,
      creadoPor: entrada.creadoPor ?? null,
      plantilla,
      estilo,
      frase: frase.frase,
      palabraClave: fase2 ? null : limpiarPalabraClave(entrada.palabraClave, frase.frase),
      payload,
      ...(fase2
        ? { kind: fase2.kind, pages: fase2.pages, imageSource: fase2.imageSource, stickerId: fase2.stickerId }
        : {}),
      /* La marca se guarda con el estado, no se recalcula al leer: si el plan
         cambia después, lo que se compartió aquel día no se reescribe. */
      marcaAgua,
      origen,
      semana,
      orden,
    })
    .onConflictDoNothing({
      target: [
        estadosPublicados.negocioId,
        estadosPublicados.semana,
        estadosPublicados.orden,
      ],
    })
    .returning();

  if (!estado) {
    /* Había plaza, así que el alta no entró porque otra petición se llevó esa
       misma plaza entre la lectura y el INSERT. Dos clics a la vez. */
    return {
      ok: false,
      error: "Otra alta ocupó la plaza a la vez. Inténtalo de nuevo.",
      status: 409,
    };
  }

  /* Aquí y no en la ruta: un reenvío de la cola devuelve la fila anterior
     antes de llegar, así que cada estado se cuenta una sola vez. */
  trackEvent({
    type: "estado_creado",
    userId: entrada.creadoPor ?? null,
    businessId: negocioId,
    /* `metadata` solo guarda textos. */
    metadata: {
      plantilla,
      estilo,
      origen,
      marcaAgua: String(marcaAgua),
      kind: fase2?.kind ?? "frase",
    },
  });

  /* Métricas de la fase 2: se cuentan aquí, una vez por estado (un reenvío de
     la cola devuelve la fila anterior antes de llegar). */
  if (fase2) {
    const base = { userId: entrada.creadoPor ?? null, businessId: negocioId };
    trackEvent({ ...base, type: "estado_tipo_elegido", metadata: { kind: fase2.kind } });
    if (fase2.imageSource !== "ninguno") {
      trackEvent({
        ...base,
        type: "estado_imagen_elegida",
        metadata: { kind: fase2.kind, fuente: fase2.imageSource, stickerId: fase2.stickerId ?? "" },
      });
    }
    if (fase2.kind === "menu") {
      trackEvent({ ...base, type: "estado_menu_paginas", metadata: { paginas: String(fase2.pages) } });
    }
  }

  return { ok: true, estado };
}

/**
 * La palabra que se resalta, en mayúsculas y sin espacios sobrantes.
 *
 * Se acepta la del cliente porque las frases de siempre resaltan una palabra
 * concreta —«Domicilio gratis hoy» resalta `GRATIS`, no la más larga— y eso no
 * se puede adivinar del texto. El tope de 40 y el respaldo a la palabra más
 * larga evitan que un cuerpo manipulado guarde una etiqueta sin sentido.
 */
function limpiarPalabraClave(valor: unknown, frase: string): string {
  if (typeof valor !== "string") return palabraClaveDe(frase);
  const limpia = valor.trim().toUpperCase().slice(0, 40);
  return limpia || palabraClaveDe(frase);
}
