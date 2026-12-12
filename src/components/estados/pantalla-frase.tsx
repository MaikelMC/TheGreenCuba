"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Palette,
  Sparkles,
  Star,
  Tag,
  Gem,
  Gift,
  UtensilsCrossed,
} from "lucide-react";

import { ChipsFrase } from "@/components/estados/chips-frase";
import { AvisoLimite, EtiquetaLimite } from "@/components/estados/etiqueta-limite";
import { TarjetaDetalles } from "@/components/estados/tarjeta-detalles";
import type { CupoReservas } from "@/lib/estados/datos-negocio";
import type { FraseEstado, PlantillaEstado } from "@/lib/estados/frases";
import {
  LARGO_MAX_APOYO,
  LARGO_MAX_CHIP,
  LARGO_MAX_FRASE,
  palabraClaveDe,
  type TurnoDia,
} from "@/lib/estados/validar";
import { cn } from "@/lib/utils";
import {
  MONEDAS_REMESAS,
  PAISES_POR_DEFECTO,
} from "@/lib/poster-engine/v2/remesas";

/** Los campos que solo pide la v2 de las plantillas. */
export interface CamposV2 {
  /** «Remesas»: hasta 3 países (hueco vacío = no sale). */
  paises: string[];
  /** «Remesas»: de 1 a 4 monedas. */
  monedas: string[];
  /** «Turnos»: la etiqueta «Cupos limitados». */
  cupos: boolean;
  /** «Domicilio»: «solo hoy». */
  cuando: string;
  /** «Cerrado»: la hora de vuelta. */
  horaVuelta: string;
}

const MAX_MONEDAS = 4;

/* Cristal solo donde flota: el botón de volver. Las tarjetas de contenido van
   en superficie sólida, que se lee mejor y no apila desenfoques. */
const CRISTAL =
  "border border-estado-borde bg-estado-superficie shadow-[var(--estado-sombra)] backdrop-blur-[18px]";

const SUPERFICIE =
  "rounded-2xl border border-estado-borde-control bg-estado-superficie-opaca";

const FOCO =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo";

/**
 * Pantalla 1: escribir el estado antes de elegir cómo se ve.
 *
 * La frase manda: elegir un chip fija el texto y la composición del póster, y
 * escribir a mano lo desmarca del chip pero conserva la composición para no
 * perder las horas ya capturadas. El botón no avanza hasta que hay frase y —en
 * «Turnos»— al menos una hora, con el mismo criterio que aplicará el servidor.
 *
 * «Dame ideas» trae hasta seis frases pensadas para el negocio. Elegir una la
 * pone en «Tu frase» con composición libre, como si se hubiera escrito a mano.
 */
export function PantallaFrase({
  texto,
  plantilla,
  fraseElegida,
  turnos,
  hoy,
  reservas,
  usadas,
  tope,
  onTexto,
  onFrase,
  onTurnos,
  onIdea,
  placeId,
  apoyo,
  apoyoPorDefecto,
  onApoyo,
  chips,
  chipsPorDefecto,
  onChips,
  onSiguiente,
  v2 = false,
  fase2 = false,
  bloqueados = [],
  campos,
  camposPorDefecto,
  onCampos,
}: {
  /** Plantillas v2: añade sus campos y quita lo que la v2 no pinta. */
  v2?: boolean;
  /** Fase 2: enseña el acceso al kit de marca. */
  fase2?: boolean;
  /** Tipos de la fase 2 cerrados para el plan (`menu`, `destacado`, `oferta`). */
  bloqueados?: readonly string[];
  campos: CamposV2;
  camposPorDefecto: CamposV2;
  onCampos: (campos: CamposV2) => void;
  /** Etiquetas del póster, en huecos fijos (vacío = no sale). */
  chips: readonly string[];
  /** Huecos de la plantilla; vacío si la plantilla no pinta chips. */
  chipsPorDefecto: readonly string[];
  onChips: (chips: string[]) => void;
  /** Líneas de apoyo tal como las escribe el dueño (vacía = no se pinta). */
  apoyo: readonly string[];
  /** Las de la plantilla: hacen de ejemplo y de valor para restaurar. */
  apoyoPorDefecto: readonly string[];
  onApoyo: (apoyo: string[]) => void;
  /** Negocio de la sesión; la ruta de ideas lo vuelve a comprobar. */
  placeId: string;
  /** Usar una idea: frase a mano, composición libre. */
  onIdea: (texto: string) => void;
  texto: string;
  plantilla: PlantillaEstado;
  fraseElegida: string | null;
  /** «Turnos»: los días con sus horas. */
  turnos: readonly TurnoDia[];
  hoy: string;
  reservas: CupoReservas | null;
  usadas: number;
  tope: number | null;
  onTexto: (texto: string) => void;
  onFrase: (frase: FraseEstado) => void;
  onTurnos: (turnos: TurnoDia[]) => void;
  onSiguiente: () => void;
}) {
  const [ideas, setIdeas] = useState<string[]>([]);
  const [pidiendo, setPidiendo] = useState(false);

  /* El servidor siempre devuelve ideas usables, también en el 429 (las de
     respaldo); el aviso solo explica por qué no son nuevas. */
  async function pedirIdeas() {
    setPidiendo(true);
    try {
      const respuesta = await fetch("/api/business/estados/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId }),
      });
      const cuerpo = (await respuesta.json().catch(() => null)) as {
        ideas?: string[];
        error?: string;
      } | null;
      if (cuerpo?.ideas?.length) setIdeas(cuerpo.ideas);
      if (!respuesta.ok) toast(cuerpo?.error ?? "No se pudieron traer ideas.");
    } catch {
      toast.error("Sin conexión. Prueba con las frases de arriba.");
    } finally {
      setPidiendo(false);
    }
  }

  const palabra = palabraClaveDe(texto);
  const sinFrase = texto.trim().length === 0;
  /* El servidor exige al menos una hora en cada día: aquí, lo mismo. */
  const faltanHoras =
    plantilla === "turnos" && turnos.some((t) => t.horas.length === 0);
  const listo = !sinFrase && !faltanHoras;

  const ayuda = sinFrase
    ? "Escribe una frase para continuar"
    : faltanHoras
      ? turnos.length > 1
        ? "Añade al menos una hora en cada día"
        : "Añade al menos una hora"
      : "";

  return (
    <div className="estados-flow relative min-h-dvh overflow-x-hidden bg-estado-fondo px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))] text-estado-tinta">
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <span className="estados-mancha-verde absolute -left-28 -top-32 size-[420px]" />
        <span className="estados-mancha-amarilla absolute -right-32 top-16 size-[400px]" />
      </div>

      <header className="relative mx-auto flex max-w-[420px] items-center gap-3">
        <Link
          href="/business"
          aria-label="Volver al panel"
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-full text-estado-tinta transition-colors hover:bg-estado-superficie-opaca",
            FOCO,
            CRISTAL,
          )}
        >
          <ArrowLeft size={18} aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="font-lv-display text-[11px] font-bold uppercase tracking-[0.18em] text-estado-accion">
            Paso 1 de 3
          </p>
          <h1
            data-estado-titulo
            tabIndex={-1}
            className="text-balance font-lv-display text-[22px] font-extrabold leading-tight tracking-[-0.03em] outline-none"
          >
            Nuevo estado
          </h1>
        </div>
        {fase2 && (
          <Link
            href={`/estados/marca?negocio=${encodeURIComponent(placeId)}`}
            aria-label="Tu marca"
            className={cn(
              "grid size-11 shrink-0 place-items-center rounded-full text-estado-accion transition-colors hover:bg-estado-superficie-opaca",
              FOCO,
              CRISTAL,
            )}
          >
            <Palette size={18} aria-hidden />
          </Link>
        )}
        <EtiquetaLimite usadas={usadas} tope={tope} />
      </header>

      <main className="relative mx-auto mt-5 max-w-[420px]">
        <AvisoLimite usadas={usadas} tope={tope} />

        {fase2 && (
          <div className="mt-4 space-y-3">
          <Link
            href={`/estados/menu?negocio=${encodeURIComponent(placeId)}`}
            className={cn(
              "mt-4 flex min-h-[64px] items-center gap-3 p-4 transition-colors hover:border-estado-accion",
              SUPERFICIE,
              FOCO,
            )}
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-estado-verde-suave text-estado-accion">
              <UtensilsCrossed size={19} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-lv-display text-[14px] font-bold">
                Menú de hoy
              </span>
              <span className="block text-[12px] text-estado-tinta-suave">
                Tus productos disponibles, con precios y en varias páginas si
                hace falta.
              </span>
            </span>
            {bloqueados.includes("menu") && (
              <span role="img" aria-label="Bloqueado: se activa con Menú Pro, Reservas, Pedidos o un pack" className="shrink-0 text-estado-accion">
                <Gem size={17} aria-hidden />
              </span>
            )}
            <ArrowRight size={17} aria-hidden className="shrink-0 text-estado-accion" />
          </Link>

          <Link
            href={`/estados/destacado?negocio=${encodeURIComponent(placeId)}`}
            className={cn(
              "flex min-h-[64px] items-center gap-3 p-4 transition-colors hover:border-estado-accion",
              SUPERFICIE,
              FOCO,
            )}
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-estado-verde-suave text-estado-accion">
              <Star size={19} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-lv-display text-[14px] font-bold">
                Producto destacado
              </span>
              <span className="block text-[12px] text-estado-tinta-suave">
                El favorito de la casa, con su precio y tu foto o un sticker.
              </span>
            </span>
            {bloqueados.includes("destacado") && (
              <span role="img" aria-label="Bloqueado: se activa con Menú Pro, Reservas, Pedidos o un pack" className="shrink-0 text-estado-accion">
                <Gem size={17} aria-hidden />
              </span>
            )}
            <ArrowRight size={17} aria-hidden className="shrink-0 text-estado-accion" />
          </Link>

          <Link
            href={`/estados/oferta?negocio=${encodeURIComponent(placeId)}`}
            className={cn(
              "flex min-h-[64px] items-center gap-3 p-4 transition-colors hover:border-estado-accion",
              SUPERFICIE,
              FOCO,
            )}
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-estado-verde-suave text-estado-accion">
              <Tag size={19} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-lv-display text-[14px] font-bold">
                Oferta
              </span>
              <span className="block text-[12px] text-estado-tinta-suave">
                Un producto con precio rebajado, lo que ahorras y hasta cuándo.
              </span>
            </span>
            {bloqueados.includes("oferta") && (
              <span role="img" aria-label="Bloqueado: se activa con Menú Pro, Reservas, Pedidos o un pack" className="shrink-0 text-estado-accion">
                <Gem size={17} aria-hidden />
              </span>
            )}
            <ArrowRight size={17} aria-hidden className="shrink-0 text-estado-accion" />
          </Link>

          <Link
            href={`/estados/dinamica?negocio=${encodeURIComponent(placeId)}`}
            className={cn(
              "flex min-h-[64px] items-center gap-3 p-4 transition-colors hover:border-estado-accion",
              SUPERFICIE,
              FOCO,
            )}
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-estado-verde-suave text-estado-accion">
              <Gift size={19} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-lv-display text-[14px] font-bold">
                Dinámica
              </span>
              <span className="block text-[12px] text-estado-tinta-suave">
                Sorteo, reto, encuesta o 2x1, con premio y fecha del resultado.
              </span>
            </span>
            <ArrowRight size={17} aria-hidden className="shrink-0 text-estado-accion" />
          </Link>
          </div>
        )}

        <section className={cn("mt-4 p-4", SUPERFICIE)}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-lv-display text-[15px] font-bold">
              Frases para tu negocio
            </h2>
            <button
              type="button"
              onClick={() => void pedirIdeas()}
              disabled={pidiendo}
              aria-busy={pidiendo}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 font-lv-display text-[13px] font-semibold text-estado-accion transition-colors hover:bg-estado-verde-suave disabled:opacity-60",
                FOCO,
              )}
            >
              <Sparkles
                size={15}
                aria-hidden
                className={pidiendo ? "motion-safe:animate-pulse" : undefined}
              />
              {pidiendo ? "Pensando…" : "Dame ideas"}
            </button>
          </div>

          {/* La región vive siempre: si se monta junto con las ideas, los
              lectores de pantalla no anuncian el cambio. */}
          <div role="status" aria-live="polite" className="sr-only">
            {pidiendo
              ? "Buscando ideas…"
              : ideas.length > 0
                ? ideas.length === 1
                  ? "1 idea nueva para tu estado."
                  : `${ideas.length} ideas nuevas para tu estado.`
                : ""}
          </div>

          <ChipsFrase elegida={fraseElegida} onElegir={onFrase} />

          {ideas.length > 0 && (
            <div className="mt-4">
              <p className="font-lv-display text-[12px] font-semibold text-estado-tinta-suave">
                Ideas para ti
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {ideas.map((idea) => (
                  <li key={idea}>
                    <button
                      type="button"
                      onClick={() => onIdea(idea)}
                      aria-pressed={texto === idea}
                      className={cn(
                        "min-h-11 rounded-full px-3.5 font-lv-display text-[13px] font-semibold transition duration-200 ease-outquint",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo",
                        texto === idea
                          ? "bg-estado-fuerte text-estado-accion-texto"
                          : "border border-dashed border-estado-accion-borde bg-estado-superficie-opaca text-estado-tinta hover:bg-estado-fondo active:scale-[0.98]",
                      )}
                    >
                      {idea}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className={cn("mt-4 p-4", SUPERFICIE)}>
          <label
            htmlFor="frase-estado"
            className="font-lv-display text-[13px] font-semibold text-estado-tinta-suave"
          >
            Tu frase
          </label>
          <div className="mt-1 flex items-baseline gap-2">
            <input
              id="frase-estado"
              value={texto}
              maxLength={LARGO_MAX_FRASE}
              autoComplete="off"
              placeholder="Escribe tu frase"
              onChange={(evento) => onTexto(evento.target.value)}
              aria-describedby="frase-ayuda"
              className="h-12 min-w-0 flex-1 border-0 bg-transparent p-0 font-lv-display text-[22px] font-extrabold tracking-[-0.02em] text-estado-tinta placeholder:text-estado-tinta-suave focus-visible:outline-none"
            />
            <span className="shrink-0 font-lv-display text-[11px] font-semibold tabular-nums text-estado-tinta-suave">
              {texto.length}/{LARGO_MAX_FRASE}
            </span>
          </div>
          <p id="frase-ayuda" className="mt-1 text-[12px] leading-snug text-estado-tinta-suave">
            {palabra ? (
              <>
                Se resaltará la palabra clave:{" "}
                <strong className="font-bold text-estado-accion">{palabra}</strong>
              </>
            ) : (
              "La palabra más larga será la que se resalte en el póster."
            )}
          </p>
        </section>

        {/* La v2 de «Remesas» no lleva línea de apoyo ni etiquetas: lleva
            países y monedas. */}
        {apoyoPorDefecto.length > 0 && !(v2 && plantilla === "remesas") && (
          <TextosEditables
            id="apoyo"
            titulo={apoyoPorDefecto.length === 1 ? "Frase de apoyo" : "Frases de apoyo"}
            nombreCampo="Frase de apoyo"
            valores={apoyo}
            porDefecto={apoyoPorDefecto}
            largoMax={LARGO_MAX_APOYO}
            ayuda="Va debajo de tu frase. Déjala vacía si no la quieres en el póster."
            onCambio={onApoyo}
          />
        )}

        {chipsPorDefecto.length > 0 && !(v2 && plantilla === "remesas") && (
          <TextosEditables
            id="chips"
            titulo={v2 && plantilla === "mercancia" ? "Categorías" : "Etiquetas"}
            nombreCampo="Etiqueta"
            valores={chips}
            porDefecto={chipsPorDefecto}
            largoMax={LARGO_MAX_CHIP}
            ejemplos={["Ej.: Entrega a domicilio", "Ej.: Pago rápido", "Ej.: Envíos a toda Cuba"]}
            ayuda="Salen como pastillas en el póster. Pon solo lo que ofreces; las vacías no salen."
            onCambio={onChips}
          />
        )}

        {v2 && (
          <CamposPlantillaV2
            plantilla={plantilla}
            campos={campos}
            porDefecto={camposPorDefecto}
            onCampos={onCampos}
          />
        )}

        <TarjetaDetalles
          plantilla={plantilla}
          turnos={turnos}
          hoy={hoy}
          reservas={reservas}
          onTurnos={onTurnos}
          maxHoras={v2 ? 4 : undefined}
        />

        <p
          aria-live="polite"
          className="mt-4 min-h-[18px] text-center text-[12px] font-semibold text-estado-tinta-suave"
        >
          {ayuda}
        </p>

        <button
          type="button"
          onClick={onSiguiente}
          disabled={!listo}
          className={cn(
            "inline-flex h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-estado-accion font-lv-display text-[17px] font-bold text-estado-accion-texto shadow-primary-halo transition duration-300 ease-outquint hover:bg-estado-accion-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
            FOCO,
          )}
        >
          Elegir estilo
          <ArrowRight size={18} aria-hidden />
        </button>
      </main>
    </div>
  );
}

/**
 * Una tarjeta con varios textos cortos del póster que el dueño puede cambiar:
 * las frases de apoyo y las etiquetas. Arrancan con los de la plantilla, un
 * hueco vacío no se pinta y «Restaurar» aparece en cuanto algo difiere.
 */
function TextosEditables({
  id,
  titulo,
  nombreCampo,
  valores,
  porDefecto,
  largoMax,
  ejemplos = [],
  ayuda,
  onCambio,
}: {
  id: string;
  titulo: string;
  /** Nombre accesible de cada campo; a partir del segundo lleva su número. */
  nombreCampo: string;
  valores: readonly string[];
  porDefecto: readonly string[];
  largoMax: number;
  /** Placeholder de cada hueco; sin él, avisa de que vacío no sale. */
  ejemplos?: readonly string[];
  ayuda: string;
  onCambio: (valores: string[]) => void;
}) {
  const cambiado = porDefecto.some((valor, i) => (valores[i] ?? "") !== valor);

  return (
    <section className={cn("mt-4 p-4", SUPERFICIE)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-lv-display text-[13px] font-semibold text-estado-tinta-suave">
          {titulo}
        </h2>
        {cambiado && (
          <button
            type="button"
            onClick={() => onCambio([...porDefecto])}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full px-2 font-lv-display text-[13px] font-semibold text-estado-accion transition-colors hover:bg-estado-verde-suave",
              FOCO,
            )}
          >
            Restaurar
          </button>
        )}
      </div>
      {porDefecto.map((_, i) => (
        <div key={i} className="mt-1 flex items-baseline gap-2">
          <input
            value={valores[i] ?? ""}
            maxLength={largoMax}
            autoComplete="off"
            /* Un campo vacío no sale: el texto por defecto en gris haría creer
               lo contrario. */
            placeholder={ejemplos[i] ?? "Sin texto: no sale en el póster"}
            aria-label={i === 0 ? nombreCampo : `${nombreCampo} ${i + 1}`}
            aria-describedby={`${id}-ayuda`}
            onChange={(evento) => {
              const siguiente = porDefecto.map((_, j) => valores[j] ?? "");
              siguiente[i] = evento.target.value;
              onCambio(siguiente);
            }}
            className="h-11 min-w-0 flex-1 border-0 bg-transparent p-0 font-lv-display text-[16px] font-bold text-estado-tinta placeholder:text-estado-tinta-suave focus-visible:outline-none"
          />
          <span className="shrink-0 font-lv-display text-[11px] font-semibold tabular-nums text-estado-tinta-suave">
            {(valores[i] ?? "").length}/{largoMax}
          </span>
        </div>
      ))}
      <p id={`${id}-ayuda`} className="mt-1 text-[12px] leading-snug text-estado-tinta-suave">
        {ayuda}
      </p>
    </section>
  );
}

/**
 * Los campos propios de la v2, con las mismas piezas que el resto de la
 * pantalla: textos editables con «Restaurar», pastillas y el interruptor.
 */
function CamposPlantillaV2({
  plantilla,
  campos,
  porDefecto,
  onCampos,
}: {
  plantilla: PlantillaEstado;
  campos: CamposV2;
  porDefecto: CamposV2;
  onCampos: (campos: CamposV2) => void;
}) {
  if (plantilla === "remesas") {
    const alternar = (moneda: string) => {
      const elegida = campos.monedas.includes(moneda);
      if (elegida && campos.monedas.length === 1) return;
      if (!elegida && campos.monedas.length >= MAX_MONEDAS) return;
      /* Se guardan en el orden del catálogo, no en el de los toques. */
      const siguiente = MONEDAS_REMESAS.filter((m) =>
        m === moneda ? !elegida : campos.monedas.includes(m),
      );
      onCampos({ ...campos, monedas: siguiente });
    };
    return (
      <>
        <TextosEditables
          id="paises"
          titulo="Países de origen"
          nombreCampo="País"
          valores={campos.paises}
          porDefecto={porDefecto.paises}
          largoMax={LARGO_MAX_CHIP}
          ejemplos={PAISES_POR_DEFECTO.map((p) => `Ej.: ${p}`)}
          ayuda="Salen tras «Desde». Deja vacíos los que no uses; sin ninguno, la línea no sale."
          onCambio={(paises) => onCampos({ ...campos, paises })}
        />
        <section className={cn("mt-4 p-4", SUPERFICIE)}>
          <h2
            id="monedas-titulo"
            className="font-lv-display text-[13px] font-semibold text-estado-tinta-suave"
          >
            Monedas que entregas
          </h2>
          <ul
            role="group"
            aria-labelledby="monedas-titulo"
            aria-describedby="monedas-ayuda"
            className="mt-2 flex flex-wrap gap-2"
          >
            {MONEDAS_REMESAS.map((moneda) => {
              const elegida = campos.monedas.includes(moneda);
              return (
                <li key={moneda}>
                  <button
                    type="button"
                    aria-pressed={elegida}
                    onClick={() => alternar(moneda)}
                    className={cn(
                      "min-h-11 rounded-full px-4 font-lv-display text-[13px] font-semibold tabular-nums transition duration-200 ease-outquint",
                      FOCO,
                      elegida
                        ? "bg-estado-fuerte text-estado-accion-texto"
                        : "border border-dashed border-estado-accion-borde bg-estado-superficie-opaca text-estado-tinta hover:bg-estado-fondo active:scale-[0.98]",
                    )}
                  >
                    {moneda}
                  </button>
                </li>
              );
            })}
          </ul>
          <p id="monedas-ayuda" className="mt-2 text-[12px] leading-snug text-estado-tinta-suave">
            De 1 a {MAX_MONEDAS}. Salen bajo «Recibe en».
          </p>
        </section>
      </>
    );
  }

  if (plantilla === "turnos") {
    return (
      <div className={cn("mt-4 px-4 py-2", SUPERFICIE)}>
        <button
          type="button"
          role="switch"
          aria-checked={campos.cupos}
          onClick={() => onCampos({ ...campos, cupos: !campos.cupos })}
          className={cn("flex min-h-11 w-full items-center justify-between gap-4 text-left", FOCO)}
        >
          <span className="min-w-0">
            <span className="block font-lv-display text-[15px] font-bold">Cupos limitados</span>
            <span className="mt-0.5 block text-[12px] leading-snug text-estado-tinta-suave">
              Pone la etiqueta bajo la agenda.
            </span>
          </span>
          <span
            aria-hidden
            className={cn(
              "relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300",
              campos.cupos ? "bg-estado-accion" : "bg-estado-apagado",
            )}
          >
            <span
              className={cn(
                "panel-switch-thumb absolute top-1 size-5 rounded-full bg-white shadow-sm transition-transform duration-300",
                campos.cupos ? "translate-x-6" : "translate-x-1",
              )}
            />
          </span>
        </button>
      </div>
    );
  }

  if (plantilla === "domicilio") {
    return (
      <TextosEditables
        id="cuando"
        titulo="Cuándo"
        nombreCampo="Cuándo"
        valores={[campos.cuando]}
        porDefecto={[porDefecto.cuando]}
        largoMax={LARGO_MAX_APOYO}
        ejemplos={["Ej.: este fin de semana"]}
        ayuda="Va bajo «GRATIS». Déjalo vacío si no quieres ponerlo."
        onCambio={([cuando = ""]) => onCampos({ ...campos, cuando })}
      />
    );
  }

  if (plantilla === "cerrado") {
    return (
      <TextosEditables
        id="hora-vuelta"
        titulo="Hora de vuelta"
        nombreCampo="Hora de vuelta"
        valores={[campos.horaVuelta]}
        porDefecto={[porDefecto.horaVuelta]}
        largoMax={12}
        ejemplos={["Ej.: 9:00 am"]}
        ayuda="Sale en la tarjeta, bajo «Volvemos mañana». Viene del horario de tu ficha."
        onCambio={([horaVuelta = ""]) => onCampos({ ...campos, horaVuelta })}
      />
    );
  }

  return null;
}
