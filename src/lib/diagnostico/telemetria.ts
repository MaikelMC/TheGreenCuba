/**
 * Telemetría de cliente. Sin dependencias de React.
 *
 * Los eventos se encolan en `localStorage` y se envían con `fetch`. Al ocultar
 * la página se vuelca la cola con `sendBeacon`, que sí sobrevive al cierre.
 */

import {
  detectarPlataforma,
  navegadorFamilia,
  navegadorVersion,
} from "./plataforma";
import {
  aplicarAccionMapa,
  ESTADO_MAPA_INICIAL,
  type AccionMapa,
  type EstadoMapa,
} from "./mapa";
import type { MotivoMapa, TipoDiagnostico } from "./eventos";
import { falloApi } from "./api";

const URL_ENDPOINT = "/api/diagnostico";
const CLAVE_SESION = "lv_diag_sesion";
const CLAVE_COLA = "lv_diag_cola";
const MAX_COLA = 20;

interface EventoPendiente {
  id: string;
  tipo: TipoDiagnostico;
  datos: Record<string, unknown>;
}

let vaciando = false;
let vaciadoProgramado = false;

function nuevoId(): string {
  return `diag_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function sesionDiagnostico(): string {
  if (typeof window === "undefined") return "sin-sesion";
  try {
    const existente = sessionStorage.getItem(CLAVE_SESION);
    if (existente) return existente;
    const nueva = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(CLAVE_SESION, nueva);
    return nueva;
  } catch {
    return "sin-sesion";
  }
}

function leerCola(): EventoPendiente[] {
  try {
    const raw = localStorage.getItem(CLAVE_COLA);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as EventoPendiente[]) : [];
  } catch {
    return [];
  }
}

function escribirCola(cola: EventoPendiente[]): void {
  try {
    localStorage.setItem(CLAVE_COLA, JSON.stringify(cola.slice(-MAX_COLA)));
  } catch {
    /* Sin localStorage se pierde el evento; la app sigue. */
  }
}

function encolar(evento: EventoPendiente): void {
  const cola = leerCola();
  cola.push(evento);
  escribirCola(cola);
}

function datosConContexto(datos: Record<string, unknown>): Record<string, unknown> {
  const plataforma =
    datos.plataforma ??
    detectarPlataforma({
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      maxTouchPoints: navigator.maxTouchPoints,
    }).plataforma;

  return {
    ...datos,
    sesion: sesionDiagnostico(),
    plataforma,
    ruta:
      typeof window !== "undefined"
        ? window.location.pathname.slice(0, 160)
        : "/",
  };
}

/** Registra un fallo de almacenamiento sin guardar el mensaje completo. */
export function registrarFalloAlmacen(
  nombre: string,
  operacion: string,
): void {
  enviarDiagnostico("error", {
    mensaje: `IndexedDB ${nombre}`,
    errorNombre: nombre,
    operacion,
  });
}

/**
 * Encola y programa el envío. Nunca lanza.
 *
 * El envío va con retraso a propósito: los primeros eventos del mapa coinciden
 * con la petición del estilo y las teselas, y en una conexión lenta una
 * telemetría de más competía por el ancho de banda con lo que el usuario está
 * esperando. `pagehide` y `visibilitychange` vacían la cola con `sendBeacon`,
 * así que un evento no se pierde por cerrar la app.
 */
export function enviarDiagnostico(
  tipo: TipoDiagnostico,
  datos: Record<string, unknown>,
): void {
  if (typeof window === "undefined") return;
  encolar({ id: nuevoId(), tipo, datos: datosConContexto(datos) });
  if (vaciadoProgramado) return;
  vaciadoProgramado = true;
  window.setTimeout(() => {
    vaciadoProgramado = false;
    void vaciarCola();
  }, 1500);
}

/** Vuelca la cola con `sendBeacon`, para `pagehide` y `visibilitychange`. */
export function volcarColaConBeacon(): void {
  if (typeof navigator === "undefined" || !("sendBeacon" in navigator)) return;
  const cola = leerCola();
  if (cola.length === 0) return;
  const restantes: EventoPendiente[] = [];
  for (const evento of cola) {
    const enviado = navigator.sendBeacon(
      URL_ENDPOINT,
      JSON.stringify(evento),
    );
    if (!enviado) restantes.push(evento);
  }
  escribirCola(restantes);
}

/** Envía lo pendiente. Si falla la red, deja la cola intacta. */
export async function vaciarCola(): Promise<void> {
  if (vaciando || typeof window === "undefined") return;
  const cola = leerCola();
  if (cola.length === 0) return;
  vaciando = true;
  const enviados = new Set<string>();

  for (const evento of cola) {
    try {
      const res = await fetch(URL_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(evento),
        keepalive: true,
      });
      if (res.ok) enviados.add(evento.id);
    } catch {
      /* Sin red: se conserva para la próxima vuelta. */
    }
  }

  /* Se relee la cola: mientras se enviaba pudieron entrar eventos nuevos. */
  escribirCola(leerCola().filter((evento) => !enviados.has(evento.id)));
  vaciando = false;
}

export interface SoporteWebgl {
  webgl1: boolean;
  webgl2: boolean;
  webglSoftware: boolean;
}

/**
 * El resultado se calcula una vez y se guarda: lo piden el mapa y la
 * telemetría, y cada sonda crea contextos WebGL reales. En un teléfono con
 * pocos recursos, crear seis contextos antes de que MapLibre cree el suyo
 * ralentizaba el mapa o lo dejaba sin contexto.
 */
let soporteWebglCache: SoporteWebgl | null = null;

/** Suelta el contexto de la sonda y deja el canvas listo para recolectarse. */
function soltarContexto(
  canvas: HTMLCanvasElement,
  contexto: RenderingContext | null,
): void {
  try {
    (contexto as WebGLRenderingContext | null)
      ?.getExtension("WEBGL_lose_context")
      ?.loseContext();
  } catch {
    /* Sin la extensión, el contexto lo libera el recolector al soltar el canvas. */
  }
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Comprueba WebGL con canvases distintos. Reutilizar el canvas devolvía el
 * contexto anterior e ignoraba `failIfMajorPerformanceCaveat`, que es lo que
 * hacía que «WebGL por software» fuera siempre cero.
 *
 * Cada contexto se suelta en el acto: la sonda no puede robarle el contexto a
 * MapLibre, que es el que de verdad pinta el mapa.
 */
export function detectarWebgl(): SoporteWebgl {
  if (typeof document === "undefined") {
    return { webgl1: false, webgl2: false, webglSoftware: false };
  }
  if (soporteWebglCache) return soporteWebglCache;

  let webgl1 = false;
  let webgl2 = false;
  let webglSoftware = false;

  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  let contexto1: RenderingContext | null = null;
  try {
    contexto1 = canvas.getContext("webgl");
    webgl1 = Boolean(contexto1);
  } catch {
    webgl1 = false;
  }

  if (webgl1) {
    const canvasDuro = document.createElement("canvas");
    canvasDuro.width = 1;
    canvasDuro.height = 1;
    let duro: RenderingContext | null = null;
    try {
      duro = canvasDuro.getContext("webgl", {
        failIfMajorPerformanceCaveat: true,
      });
      webglSoftware = !duro;
    } catch {
      webglSoftware = false;
    }
    soltarContexto(canvasDuro, duro);
  }

  const canvas2 = document.createElement("canvas");
  canvas2.width = 1;
  canvas2.height = 1;
  let contexto2: RenderingContext | null = null;
  try {
    contexto2 = canvas2.getContext("webgl2");
    webgl2 = Boolean(contexto2);
  } catch {
    webgl2 = false;
  }

  soltarContexto(canvas, contexto1);
  soltarContexto(canvas2, contexto2);

  soporteWebglCache = { webgl1, webgl2, webglSoftware };
  return soporteWebglCache;
}

async function versionPublicada(): Promise<string | null> {
  try {
    const res = await fetch(`/sw-version.js?t=${Date.now()}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    const texto = await res.text();
    return /"([^"]+)"/.exec(texto)?.[1] ?? null;
  } catch {
    return null;
  }
}

function versionActiva(): Promise<string | null> {
  if (
    typeof navigator === "undefined" ||
    !("serviceWorker" in navigator) ||
    !navigator.serviceWorker.controller
  ) {
    return Promise.resolve(null);
  }
  return new Promise((resolver) => {
    const canal = new MessageChannel();
    const tope = setTimeout(() => resolver(null), 1200);
    canal.port1.onmessage = (evento) => {
      clearTimeout(tope);
      resolver(typeof evento.data === "string" ? evento.data : null);
    };
    navigator.serviceWorker.controller?.postMessage(
      { type: "GET_VERSION" },
      [canal.port2],
    );
  });
}

/** Datos de una sesión, sin user agent completo ni identificadores personales. */
export async function recopilarDatosNavegador(): Promise<Record<string, unknown>> {
  const ua = navigator.userAgent;
  const plataforma = detectarPlataforma({
    userAgent: ua,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
  });
  const webgl = detectarWebgl();
  const conn = (
    navigator as Navigator & { connection?: { effectiveType?: string } }
  ).connection;
  const [swVersion, swPublicada] = await Promise.all([
    versionActiva(),
    versionPublicada(),
  ]);

  return {
    plataforma: plataforma.plataforma,
    plataformaDetalle: plataforma.detalle,
    bot: plataforma.bot,
    navegador: navegadorFamilia(ua),
    navegadorVersion: navegadorVersion(ua),
    pwa:
      typeof window !== "undefined" &&
      window.matchMedia("(display-mode: standalone)").matches,
    deviceMemory:
      (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null,
    hardwareConcurrency: navigator.hardwareConcurrency ?? null,
    ...webgl,
    conexion: conn?.effectiveType ?? null,
    swVersion,
    swPublicada,
  };
}

export interface VigilanteMapa {
  registrarCargado: (ms: number) => void;
  registrarError: (motivo: MotivoMapa) => void;
  registrarLento: (ms: number) => void;
  destruir: () => void;
}

/** Instrumenta una carga de mapa y emite cada evento una sola vez. */
export function crearVigilanteMapa(montadoEn: number): VigilanteMapa {
  let estado: EstadoMapa = ESTADO_MAPA_INICIAL;

  const emitir = (accion: AccionMapa) => {
    const resultado = aplicarAccionMapa(estado, accion);
    estado = resultado.estado;
    for (const evento of resultado.eventos) {
      const ms = Date.now() - montadoEn;
      enviarDiagnostico(evento.tipo, { ...evento.datos, msDesdeMontaje: ms });
    }
    return resultado;
  };

  emitir({ tipo: "inicio" });

  const alOcultar = () => {
    if (typeof document === "undefined") return;
    if (document.visibilityState !== "hidden") return;
    emitir({ tipo: "abandonado", ms: Date.now() - montadoEn });
    volcarColaConBeacon();
  };

  const alSalir = () => {
    emitir({ tipo: "abandonado", ms: Date.now() - montadoEn });
    volcarColaConBeacon();
  };

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", alOcultar);
  }
  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", alSalir);
  }

  const limpiar = () => {
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", alOcultar);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("pagehide", alSalir);
    }
  };

  return {
    registrarCargado(ms: number) {
      emitir({ tipo: "cargado", ms });
      limpiar();
    },
    registrarError(motivo: MotivoMapa) {
      emitir({ tipo: "error", motivo });
      limpiar();
    },
    registrarLento(ms: number) {
      emitir({ tipo: "lento", ms });
    },
    destruir() {
      limpiar();
    },
  };
}

/* ── Fallos de peticiones ─────────────────────────────────────────────────── */

let vigilanteInstalado = false;

/**
 * Envuelve `fetch` una sola vez para registrar las respuestas fallidas de la
 * API, aunque el componente que las pidió las haya tratado con un toast.
 *
 * Es el punto que faltaba para «carga de datos» y «login/registro»: el error
 * global solo ve lo que nadie captura, y un formulario que enseña «credenciales
 * incorrectas» no lanza nada. Se guarda la respuesta, no la promesa, así que
 * repetir la misma llamada no duplica el aviso (`yaVistos`).
 *
 * Nunca puede romper la petición: todo va en `try`, y el `fetch` original se
 * devuelve pase lo que pase.
 */
export function instalarVigilantePeticiones(): void {
  if (vigilanteInstalado || typeof window === "undefined") return;
  vigilanteInstalado = true;

  const original = window.fetch.bind(window);
  const yaVistos = new Set<string>();

  window.fetch = async (entrada, init) => {
    const respuesta = await original(entrada, init);

    try {
      const url = new URL(
        typeof entrada === "string"
          ? entrada
          : entrada instanceof URL
            ? entrada.href
            : entrada.url,
        window.location.origin,
      );
      const metodo =
        init?.method ??
        (entrada instanceof Request ? entrada.method : "GET");
      const fallo = falloApi(url.pathname, metodo, respuesta.status);
      const clave = `${metodo.toUpperCase()} ${url.pathname} ${respuesta.status}`;

      if (fallo && !yaVistos.has(clave) && yaVistos.size < 25) {
        yaVistos.add(clave);
        const detalle = await leerDetalle(respuesta);
        enviarDiagnostico("api_error", {
          mensaje: detalle ? `${fallo.mensaje}: ${detalle}` : fallo.mensaje,
          endpoint: fallo.endpoint,
          metodo: fallo.metodo,
          estado: fallo.estado,
        });
      }
    } catch {
      /* La telemetría no puede romper la petición que el usuario espera. */
    }

    return respuesta;
  };
}

/** El mensaje de error del cuerpo JSON, si lo hay. Corto y nunca bloqueante. */
async function leerDetalle(respuesta: Response): Promise<string | null> {
  try {
    if (!respuesta.headers.get("content-type")?.includes("application/json")) {
      return null;
    }
    const cuerpo = (await respuesta.clone().json()) as {
      error?: unknown;
      message?: unknown;
    };
    const texto =
      typeof cuerpo.error === "string"
        ? cuerpo.error
        : typeof cuerpo.message === "string"
          ? cuerpo.message
          : null;
    return texto ? texto.slice(0, 200) : null;
  } catch {
    return null;
  }
}
