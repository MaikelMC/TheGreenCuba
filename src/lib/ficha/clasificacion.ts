/**
 * Las reglas de la clasificación: qué combinación de tipo y categorías es
 * válida, qué sabe hacer un negocio a partir de sus datos y qué cambiaría la
 * migración del modelo viejo al nuevo.
 *
 * Puro: sin base, sin React. Lo usan el `PATCH` del negocio, el admin, el
 * script de migración y las pruebas, y así no pueden discrepar.
 */

import type { EntregaConfig } from "./entrega";
import {
  TIPOS,
  arquetipoDe,
  categoriaVigente,
  esCategoria,
  esTipoNegocio,
  type Categoria,
  type ComoAtiende,
  type ComoComprar,
  type TipoNegocio,
} from "./tipos";

/* ── Validación ─────────────────────────────────────────────────────────── */

export interface Clasificacion {
  tipo: TipoNegocio;
  principal: Categoria;
  secundaria: Categoria | null;
}

export type ResultadoClasificacion =
  | { ok: true; valor: Clasificacion }
  | { ok: false; error: string };

/** ¿Puede este tipo llevar esta secundaria con esta principal? */
export function secundariaPermitida(
  tipo: TipoNegocio,
  principal: Categoria,
  secundaria: Categoria,
): boolean {
  if (secundaria === principal) return false;
  const permitidas = TIPOS[tipo].secundarias;
  return permitidas === "todas" || permitidas.includes(secundaria);
}

/**
 * Valida lo que llega del cliente y devuelve la clasificación que se guarda.
 *
 * Fuera de «otro», la principal es **siempre** la del tipo: si el cliente
 * manda otra, se corrige en vez de rechazar, porque el formulario no deja
 * elegirla y lo único que puede llegar distinto es un dato viejo.
 */
export function validarClasificacion(entrada: {
  tipo: unknown;
  principal?: unknown;
  secundaria?: unknown;
}): ResultadoClasificacion {
  if (!esTipoNegocio(entrada.tipo)) {
    return { ok: false, error: "Elige cómo vende tu negocio." };
  }
  const tipo = entrada.tipo;
  const fija = TIPOS[tipo].categoria;
  const principal = fija ?? (esCategoria(entrada.principal) ? entrada.principal : null);
  if (!principal) {
    return { ok: false, error: "Elige la categoría principal." };
  }

  const crudo = entrada.secundaria;
  if (crudo === undefined || crudo === null || crudo === "") {
    return { ok: true, valor: { tipo, principal, secundaria: null } };
  }
  if (!esCategoria(crudo) || !secundariaPermitida(tipo, principal, crudo)) {
    return {
      ok: false,
      error: "Esa segunda categoría no encaja con tu tipo de negocio.",
    };
  }
  return { ok: true, valor: { tipo, principal, secundaria: crudo } };
}

/* ── Etiquetas (especialidades) ─────────────────────────────────────────── */

export const MAX_ETIQUETAS = 5;

/**
 * La lista curada de partida. El admin la amplía (fase 6); hasta entonces es
 * esta. Son especialidades que busca la gente, no categorías ni chips.
 */
export const ETIQUETAS_BASE = [
  "pizza",
  "tacos",
  "hamburguesas",
  "sushi",
  "comida criolla",
  "dulces",
  "panadería",
  "helados",
  "jugos",
  "cócteles",
  "barbería",
  "peluquería",
  "uñas",
  "pestañas",
  "maquillaje",
  "aseo",
  "alimentos",
  "electrónica",
  "móviles",
  "electrodomésticos",
  "calzado",
  "accesorios",
] as const;

/** Minúsculas, sin espacios sobrantes, sin repetidas, como mucho cinco. */
export function normalizarEtiquetas(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const vistas = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const limpia = item.trim().toLowerCase().replace(/\s+/g, " ");
    if (limpia && limpia.length <= 40) vistas.add(limpia);
    if (vistas.size === MAX_ETIQUETAS) break;
  }
  return [...vistas];
}

/**
 * `@type` de schema.org. Belleza afina por etiqueta: schema.org no tiene
 * `BarberShop`, así que barbería y peluquería van a `HairSalon` y uñas a
 * `NailSalon`.
 */
export function schemaDe(tipo: TipoNegocio, etiquetas: readonly string[] = []): string {
  if (tipo === "belleza") {
    if (etiquetas.some((e) => e === "barbería" || e === "peluquería")) return "HairSalon";
    if (etiquetas.includes("uñas")) return "NailSalon";
  }
  return TIPOS[tipo].schema;
}

/* ── Capacidades derivadas ──────────────────────────────────────────────── */

export interface DatosCapacidades {
  tipo: TipoNegocio | null;
  entrega: EntregaConfig | null;
  comoAtiende: ComoAtiende | null;
  comoComprar: ComoComprar | null;
  energiaRespaldo: string | null;
  payments: readonly string[];
  /** Ya resuelto en el servidor contra el plan (`reservaHabilitada`). */
  reservaHabilitada: boolean;
}

export interface Capacidades {
  aDomicilio: boolean;
  aceptaCup: boolean;
  aceptaUsd: boolean;
  aceptaTransferencia: boolean;
  tienePlanta: boolean;
  haceReservas: boolean;
  conCita: boolean;
  sinCita: boolean;
  vaADomicilio: boolean;
  recogerEnTienda: boolean;
}

/**
 * Lo que el negocio sabe hacer, leído de sus datos. Nada se marca a mano: si
 * el dato no está, la capacidad es `false` y la ficha no la anuncia.
 *
 * `tienePlanta` es planta de verdad (`planta` o `ambas`): un inversor aguanta
 * luces y ventilador, no una cocina ni un aire, y la ficha dice «Tiene planta».
 */
export function capacidadesDe(d: DatosCapacidades): Capacidades {
  const arquetipo = arquetipoDe(d.tipo);
  const atiende = arquetipo === "cita" || arquetipo === "presupuesto";
  return {
    aDomicilio: d.entrega?.domicilio === true,
    aceptaCup: d.payments.includes("CUP"),
    aceptaUsd: d.payments.includes("USD"),
    aceptaTransferencia: d.payments.includes("transfer"),
    tienePlanta: d.energiaRespaldo === "planta" || d.energiaRespaldo === "ambas",
    haceReservas: d.reservaHabilitada,
    conCita: arquetipo === "cita" && d.comoAtiende?.conCita === true,
    sinCita: arquetipo === "cita" && d.comoAtiende?.sinCita === true,
    vaADomicilio: atiende && d.comoAtiende?.aDomicilio === true,
    recogerEnTienda:
      arquetipo === "comprar" &&
      (d.comoComprar?.recoger === true || d.entrega?.recogida === true),
  };
}

/* ── Categorías visibles ────────────────────────────────────────────────── */

export interface CategoriaAdmin {
  clave: string;
  visible: boolean;
  orden: number;
}

/**
 * Las categorías que se enseñan (chips, filtros, sitemap, páginas SEO): las
 * que el admin deja visibles **y** tienen al menos un negocio visible, en el
 * orden del admin. Una categoría vacía aparece sola con su primer negocio.
 */
export function categoriasVisibles<C extends CategoriaAdmin>(
  categorias: readonly C[],
  negociosPorCategoria: ReadonlyMap<string, number>,
): C[] {
  return categorias
    .filter((c) => c.visible && (negociosPorCategoria.get(c.clave) ?? 0) > 0)
    .sort((a, b) => a.orden - b.orden);
}

/** Lo mínimo de un negocio para saber en qué categorías sale. */
export interface NegocioEnCategorias {
  categoria?: string;
  categoriaSecundaria?: string | null;
  tipoNegocio?: TipoNegocio | null;
  capacidades?: Pick<Capacidades, "aDomicilio">;
}

/**
 * ¿Sale este negocio en esta categoría? En la de su principal y en la de su
 * secundaria. Además, «Comida a domicilio» recoge las cafeterías y los
 * restaurantes que reparten: quien busca domicilio quiere verlos.
 */
export function enCategoria(negocio: NegocioEnCategorias, clave: string): boolean {
  if (negocio.categoria === clave || negocio.categoriaSecundaria === clave) return true;
  return (
    clave === "comida-a-domicilio" &&
    (negocio.tipoNegocio === "cafeteria" || negocio.tipoNegocio === "restaurante") &&
    negocio.capacidades?.aDomicilio === true
  );
}

/** Cuántos negocios salen en cada categoría (un negocio cuenta en todas las suyas). */
export function conteoPorCategoria(
  negocios: readonly NegocioEnCategorias[],
  claves: readonly string[],
): Map<string, number> {
  return new Map(
    claves.map((clave) => [clave, negocios.filter((n) => enCategoria(n, clave)).length]),
  );
}

/* ── Búsqueda ───────────────────────────────────────────────────────────── */

/** Palabras con las que la gente pide cada capacidad. */
const PALABRAS_CAPACIDAD: Readonly<Record<keyof Capacidades, string>> = {
  aDomicilio: "a domicilio mensajeria delivery entrega",
  aceptaCup: "cup pesos",
  aceptaUsd: "usd dolares",
  aceptaTransferencia: "transferencia transfermovil enzona",
  tienePlanta: "planta corriente apagon",
  haceReservas: "reserva reservas reservar",
  conCita: "cita turno",
  sinCita: "sin cita",
  vaADomicilio: "a domicilio va a casa",
  recogerEnTienda: "recoger",
};

/**
 * Lo que la clasificación aporta al texto en que se busca: tipo, categorías,
 * etiquetas y capacidades en palabras. Así «pizza a domicilio» encuentra un
 * negocio con la etiqueta pizza que reparte, sea cual sea su categoría. Lo
 * usan la búsqueda local y la de IA, para que encuentren lo mismo.
 */
export function textoDeClasificacion(negocio: {
  tipoNegocio?: TipoNegocio | null;
  categoria?: string;
  categoriaSecundaria?: string | null;
  etiquetas?: readonly string[];
  capacidades?: Capacidades;
}): string {
  const partes: string[] = [];
  if (negocio.tipoNegocio) partes.push(TIPOS[negocio.tipoNegocio].label);
  for (const clave of [negocio.categoria, negocio.categoriaSecundaria]) {
    if (clave) partes.push(clave.replace(/-/g, " "));
  }
  partes.push(...(negocio.etiquetas ?? []));
  const capacidades = negocio.capacidades;
  if (capacidades) {
    for (const [clave, palabras] of Object.entries(PALABRAS_CAPACIDAD)) {
      if (capacidades[clave as keyof Capacidades]) partes.push(palabras);
    }
  }
  return partes.join(" ");
}

/* ── Migración del modelo viejo ─────────────────────────────────────────── */

export interface FilaClasificacion {
  id: string;
  nombre: string;
  tipo: string | null;
  principal: string;
  secundaria: string | null;
}

/** Lo que se decide a mano para un negocio (respuestas a las PREGUNTAS). */
export type Decision =
  | { pendiente: string }
  | { tipo: TipoNegocio; principal?: Categoria; secundaria?: Categoria | null };

export interface CambioClasificacion {
  negocioId: string;
  nombre: string;
  antes: { tipo: string | null; principal: string; secundaria: string | null };
  despues: { tipo: string | null; principal: string; secundaria: string | null };
  motivo: string;
}

export interface PlanMigracion {
  cambios: CambioClasificacion[];
  /** Negocios que esperan respuesta, con el motivo. Solo se les aplica la fusión de claves. */
  pendientes: { negocioId: string; nombre: string; motivo: string }[];
}

/**
 * Qué cambiaría en cada negocio. Idempotente: aplicado sobre su propio
 * resultado no propone nada.
 *
 * Orden de las reglas:
 * 1. Claves fusionadas (`mercado` → `tienda`, `discoteca` → `vida-nocturna`).
 *    No admiten duda y se aplican también a los pendientes.
 * 2. Decisión a mano, si la hay: manda sobre todo lo demás.
 * 3. Sin tipo, o tipo «otro» sin decisión: pendiente.
 * 4. Con tipo: la principal pasa a ser la del tipo. La vieja, si está
 *    permitida, queda de secundaria; si no, se pierde y el motivo lo dice
 *    (`clasificacion_cambios` guarda el antes para deshacer).
 */
export function planearMigracion(
  filas: readonly FilaClasificacion[],
  decisiones: Readonly<Record<string, Decision>> = {},
): PlanMigracion {
  const cambios: CambioClasificacion[] = [];
  const pendientes: PlanMigracion["pendientes"] = [];

  for (const fila of filas) {
    const antes = { tipo: fila.tipo, principal: fila.principal, secundaria: fila.secundaria };
    const motivos: string[] = [];
    let principal = categoriaVigente(fila.principal) ?? fila.principal;
    let secundaria = fila.secundaria ? (categoriaVigente(fila.secundaria) ?? null) : null;
    if (principal !== fila.principal) motivos.push(`«${fila.principal}» se unió a «${principal}»`);
    if (secundaria !== fila.secundaria && fila.secundaria) {
      motivos.push(`secundaria «${fila.secundaria}» se unió a «${secundaria ?? "—"}»`);
    }

    let tipo: string | null = fila.tipo;
    const decision = decisiones[fila.id];

    if (decision && "pendiente" in decision) {
      pendientes.push({ negocioId: fila.id, nombre: fila.nombre, motivo: decision.pendiente });
    } else if (decision) {
      tipo = decision.tipo;
      const fija = TIPOS[decision.tipo].categoria;
      principal = fija ?? decision.principal ?? principal;
      if (decision.secundaria !== undefined) secundaria = decision.secundaria;
      motivos.push("decidido a mano");
    } else if (!esTipoNegocio(tipo)) {
      pendientes.push({ negocioId: fila.id, nombre: fila.nombre, motivo: "sin tipo" });
    } else if (tipo === "otro") {
      pendientes.push({ negocioId: fila.id, nombre: fila.nombre, motivo: "tipo «otro»: proponer tipo" });
    } else {
      const fija = TIPOS[tipo].categoria!;
      if (principal !== fija) {
        const vieja = principal;
        principal = fija;
        motivos.push(`la principal de «${tipo}» es «${fija}»`);
        if (!secundaria && esCategoria(vieja) && secundariaPermitida(tipo, fija, vieja)) {
          secundaria = vieja;
          motivos.push(`«${vieja}» pasa a secundaria`);
        } else if (vieja !== secundaria) {
          motivos.push(`«${vieja}» no se permite como secundaria: se descarta`);
        }
      }
    }

    /* Una secundaria que no encaja con el tipo final se descarta. */
    if (
      secundaria &&
      esTipoNegocio(tipo) &&
      esCategoria(principal) &&
      !secundariaPermitida(tipo, principal, secundaria)
    ) {
      motivos.push(`secundaria «${secundaria}» no encaja con «${tipo}»: se descarta`);
      secundaria = null;
    }

    const despues = { tipo, principal, secundaria };
    if (
      despues.tipo !== antes.tipo ||
      despues.principal !== antes.principal ||
      despues.secundaria !== antes.secundaria
    ) {
      cambios.push({ negocioId: fila.id, nombre: fila.nombre, antes, despues, motivo: motivos.join("; ") });
    }
  }

  return { cambios, pendientes };
}
