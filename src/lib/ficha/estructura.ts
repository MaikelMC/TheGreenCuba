/**
 * La estructura común de la ficha: qué pestañas lleva, cuál está abierta y qué
 * dice la barra de acción flotante. Igual en las 7 plantillas; lo que cambia
 * es la receta del arquetipo (`RECETAS` en `tipos.ts`).
 *
 * Puro: lo usa la ficha y lo prueban los tests sin montar React.
 */

import { listaY } from "@/lib/ficha/bloques";
import { DIA_SEMANA_LABEL, DIAS_SEMANA, sumarDias, type Horario } from "@/lib/ficha/horario";
import { RECETAS, type Arquetipo, type Pestana } from "@/lib/ficha/tipos";

/* ── Pestañas ───────────────────────────────────────────────────────────── */

export const PESTANA_LABEL: Readonly<Record<Pestana, string>> = {
  todo: "Todo",
  menu: "Menú",
  carta: "Carta",
  productos: "Productos",
  servicios: "Servicios",
  precios: "Precios",
  trabajos: "Trabajos",
  ambiente: "Ambiente",
  fotos: "Fotos",
  resenas: "Reseñas",
  info: "Información",
};

/** Lo que hace falta para que una pestaña tenga algo que enseñar. */
export interface DatosPestanas {
  /** Productos, carta, servicios o precios publicados. */
  catalogo: boolean;
  /** Fotos del local (o del ambiente). */
  fotos: boolean;
  /** Fotos de trabajos realizados o pares antes y después. */
  trabajos: boolean;
}

/**
 * Las pestañas del arquetipo que tienen contenido. «Todo», «Reseñas» (que
 * siempre ofrece opinar) e «Información» van siempre.
 */
export function pestanasDe(
  arquetipo: Arquetipo,
  datos: DatosPestanas,
): { clave: Pestana; label: string }[] {
  return RECETAS[arquetipo].pestanas
    .filter((p) => {
      if (p === "fotos" || p === "ambiente") return datos.fotos;
      if (p === "trabajos") return datos.trabajos;
      if (p === "menu" || p === "carta" || p === "productos" || p === "servicios" || p === "precios") {
        return datos.catalogo;
      }
      return true;
    })
    .map((clave) => ({ clave, label: PESTANA_LABEL[clave] }));
}

/** La pestaña de la URL (`?pestana=menu`) si existe en esta ficha; si no, «Todo». */
export function pestanaDeUrl(
  valor: string | null | undefined,
  disponibles: readonly { clave: Pestana }[],
): Pestana {
  return disponibles.find((p) => p.clave === valor)?.clave ?? "todo";
}

/** La pestaña del catálogo de la receta (Menú, Carta, Productos…), si tiene. */
export function pestanaCatalogo(arquetipo: Arquetipo): Pestana | null {
  return (
    RECETAS[arquetipo].pestanas.find(
      (p) => p === "menu" || p === "carta" || p === "productos" || p === "servicios" || p === "precios",
    ) ?? null
  );
}

/* ── Barra de acción ────────────────────────────────────────────────────── */

export type AccionBarraFicha =
  | { tipo: "pestana"; pestana: Pestana }
  | { tipo: "hoja"; hoja: "reservar" | "presupuesto" }
  /** Abre el resumen del pedido del carrito. */
  | { tipo: "ver_pedido" }
  /** Manda lo elegido (apartar, cita) por el canal del negocio. */
  | { tipo: "enviar" }
  /** Abre el canal sin nada elegido (WhatsApp o llamada). */
  | { tipo: "contactar" }
  | { tipo: "como_llegar" };

export interface Barra {
  /** La línea pequeña de arriba. */
  dato: string;
  /** La línea en negrita. */
  linea: string;
  boton: string;
  accion: AccionBarraFicha;
}

export interface ContextoBarra {
  arquetipo: Arquetipo;
  /** WhatsApp o teléfono. Sin canal no se ofrece nada que haya que enviar. */
  canal: "whatsapp" | "telefono" | null;
  /** Se puede abrir la ruta (hay coordenadas). */
  ubicacion: boolean;
  /** Hay catálogo publicado (la pestaña existe). */
  catalogo: boolean;
  /** El negocio recibe pedidos con carrito. `false` = la carta es solo para leer. Por defecto, sí. */
  pedidos?: boolean;
  /** «Abierto · cierra a las 18:00», «Abre hoy a las 22:00»… */
  estado?: string | null;
  tiempoEntrega?: { min: number; max: number } | null;
  aDomicilio?: boolean;
  recoger?: boolean;
  conCita?: boolean;
  sinCita?: boolean;
  respondeEn?: string | null;
  /** El especial de hoy publicado. */
  especial?: { titulo: string; desde?: string | null } | null;
  entrada?: string | null;
  /** «Vie y sáb», para la vida nocturna sin especial. */
  diasQueAbre?: string | null;
  seleccion: {
    cuenta: number;
    /** Total ya formateado («4,900 CUP»), en el pedido. */
    total?: string | null;
    /** Nombres de los servicios elegidos, en la cita. */
    nombres?: readonly string[];
    minutos?: number;
    /** «Hoy por la tarde», en la cita. */
    cuando?: string;
  };
}

const contactar = (c: ContextoBarra): AccionBarraFicha | null =>
  c.canal ? { tipo: "contactar" } : null;

/**
 * Lo que dice la barra: antes de elegir invita, después resume. `null` si no
 * hay ninguna acción que funcione para este negocio (entonces no se pinta).
 */
export function barraDe(c: ContextoBarra): Barra | null {
  const n = c.seleccion.cuenta;
  const llegar: Barra | null = c.ubicacion
    ? { dato: c.estado ?? "Cómo llegar", linea: "Ve cuando quieras", boton: "Cómo llegar", accion: { tipo: "como_llegar" } }
    : null;

  switch (c.arquetipo) {
    case "pedir_comida": {
      if (n > 0) {
        return {
          dato: n === 1 ? "1 producto" : `${n} productos`,
          linea: c.seleccion.total ?? "Tu pedido",
          boton: "Ver pedido",
          accion: { tipo: "ver_pedido" },
        };
      }
      /* Sin pedidos (o sin carta) se pide por el canal, sin carrito. */
      if (!c.catalogo || c.pedidos === false) {
        return conCanal(c, "Pide por WhatsApp", "Escríbeles tu pedido") ?? llegar;
      }
      const t = c.tiempoEntrega;
      return {
        dato: c.aDomicilio
          ? t ? `A domicilio · ${t.min}–${t.max} min` : "A domicilio"
          : "Para recoger",
        linea: "Elige del menú",
        boton: "Ver menú",
        accion: { tipo: "pestana", pestana: "menu" },
      };
    }
    case "comer_local":
    case "plan": {
      const reservar = c.canal
        ? { boton: "Reservar", accion: { tipo: "hoja", hoja: "reservar" } as const }
        : null;
      const noche = c.arquetipo === "plan";
      const dato = noche && c.especial
        ? `Esta noche${c.especial.desde ? ` · desde las ${c.especial.desde}` : ""}`
        : c.estado ?? (noche ? "Vida nocturna" : "En el local");
      const linea = noche
        ? c.especial
          ? c.entrada ? `Entrada ${c.entrada}` : c.especial.titulo
          : c.diasQueAbre ?? "Reserva tu mesa"
        : c.especial ? "Especial de hoy" : "Reserva tu mesa";
      if (reservar) return { dato, linea, ...reservar };
      return llegar;
    }
    case "comprar": {
      if (n > 0 && c.canal) {
        return {
          dato: n === 1 ? "1 producto apartado" : `${n} productos apartados`,
          linea: "Pregunta y aparta",
          boton: "Enviar",
          accion: { tipo: "enviar" },
        };
      }
      const como =
        c.recoger && c.aDomicilio
          ? "Recoger en tienda o a domicilio"
          : c.aDomicilio
            ? "A domicilio"
            : "Recoger en tienda";
      if (!c.catalogo) return conCanal(c, como, "Pregunta qué tienen") ?? llegar;
      return {
        dato: como,
        linea: c.canal ? "Aparta lo que quieras" : "Mira lo que hay",
        boton: "Ver productos",
        accion: { tipo: "pestana", pestana: "productos" },
      };
    }
    case "cita": {
      if (n > 0 && c.canal) {
        const minutos = c.seleccion.minutos ?? 0;
        return {
          dato: `${(c.seleccion.nombres ?? []).join(" + ")}${minutos > 0 ? ` · ${minutos} min` : ""}`,
          linea: c.seleccion.cuando ?? "Elige el día",
          boton: "Pedir cita",
          accion: { tipo: "enviar" },
        };
      }
      const dato =
        c.conCita && c.sinCita
          ? "Con cita o sin cita"
          : c.sinCita
            ? "Sin cita"
            : "Con cita";
      if (!c.catalogo) return conCanal(c, dato, "Pide tu cita") ?? llegar;
      return {
        dato,
        linea: "Elige un servicio",
        boton: "Ver servicios",
        accion: { tipo: "pestana", pestana: "servicios" },
      };
    }
    case "presupuesto": {
      if (!c.canal) return llegar;
      return {
        dato: c.respondeEn ? `Sin compromiso · responde en ${c.respondeEn}` : "Sin compromiso",
        linea: "Cuéntales qué le pasa",
        boton: "Presupuesto",
        accion: { tipo: "hoja", hoja: "presupuesto" },
      };
    }
    case "basica":
      return conCanal(c, null, "Escríbele y pregunta") ?? llegar;
  }
}

/** La barra que solo abre el canal: «Responde por WhatsApp / … → Escribir». */
function conCanal(c: ContextoBarra, dato: string | null, linea: string): Barra | null {
  const accion = contactar(c);
  if (!accion) return null;
  const tel = c.canal === "telefono";
  return {
    dato: dato ?? (tel ? "Atiende por teléfono" : "Responde por WhatsApp"),
    linea: tel ? "Llama y pregunta" : linea,
    boton: tel ? "Llamar" : "Escribir",
    accion,
  };
}

/* ── Días ───────────────────────────────────────────────────────────────── */

const DIA_CORTO = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"] as const;

const conMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const abreEse = (horario: Horario | null, dia: number) =>
  Boolean(horario?.semana[DIAS_SEMANA[dia]!]?.length);

/** «Vie y sáb», «Todos los días» o `null` si no hay horario por días. */
export function diasQueAbre(horario: Horario | null): string | null {
  /* De lunes a domingo, que es como se lee una semana. */
  const dias = [1, 2, 3, 4, 5, 6, 0].filter((d) => abreEse(horario, d));
  if (dias.length === 0) return null;
  if (dias.length === 7) return "Todos los días";
  return conMayuscula(listaY(dias.map((d) => DIA_CORTO[d]!)));
}

export interface OpcionDia {
  label: string;
  /** `YYYY-MM-DD`. `null` = «Otro día», que elige la fecha a mano. */
  fecha: string | null;
}

/**
 * Los días que ofrece la hoja de reservar. Normalmente Hoy, Mañana y Otro día;
 * en vida nocturna, los próximos tres días que abre (si el horario lo dice).
 */
export function diasParaReservar(
  horario: Horario | null,
  hoy: { dia: number; fecha: string },
  nocturna: boolean,
): OpcionDia[] {
  const nombre = (i: number) =>
    i === 0 ? "Hoy" : i === 1 ? "Mañana" : conMayuscula(DIA_SEMANA_LABEL[DIAS_SEMANA[(hoy.dia + i) % 7]!]);
  if (nocturna) {
    const abiertos: OpcionDia[] = [];
    for (let i = 0; i < 7 && abiertos.length < 3; i++) {
      if (abreEse(horario, (hoy.dia + i) % 7)) {
        abiertos.push({ label: nombre(i), fecha: sumarDias(hoy.fecha, i) });
      }
    }
    if (abiertos.length > 0) return abiertos;
  }
  return [
    { label: "Hoy", fecha: hoy.fecha },
    { label: "Mañana", fecha: sumarDias(hoy.fecha, 1) },
    { label: "Otro día", fecha: null },
  ];
}

/** La hora como preferencia del cliente, no como cita exacta. */
export function horasParaReservar(nocturna: boolean): readonly string[] {
  return nocturna
    ? ["Al abrir", "Medianoche", "Más tarde"]
    : ["En 1 hora", "Al mediodía", "Esta tarde", "Esta noche"];
}

/* ── Categoría secundaria en el subtítulo ───────────────────────────────── */

/** La categoría en minúsculas, para unirla a la principal («cafetería y bar»). */
const CATEGORIA_EN_FRASE: Readonly<Record<string, string>> = {
  "comida-a-domicilio": "comida a domicilio",
  cafeteria: "cafetería",
  restaurante: "restaurante",
  bar: "bar",
  "vida-nocturna": "vida nocturna",
  belleza: "belleza",
  tienda: "tienda",
  servicio: "servicios",
  hospedaje: "hospedaje",
  cultura: "cultura",
  naturaleza: "naturaleza",
  playa: "playa",
};

/**
 * «Cafetería y bar»: la categoría con su secundaria, solo si aporta. No aporta
 * si no hay, si es la misma, si es «otro» o si el nombre ya la dice. Solo es
 * texto: la plantilla la decide siempre el tipo.
 */
export function categoriaConSecundaria(
  nombre: string,
  principal: string | null | undefined,
  secundaria: string | null | undefined,
): string {
  if (!secundaria || secundaria === principal) return nombre;
  const extra = CATEGORIA_EN_FRASE[secundaria];
  if (!extra || nombre.toLowerCase().includes(extra)) return nombre;
  return `${nombre} y ${extra}`;
}
