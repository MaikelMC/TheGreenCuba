/**
 * La pila de rutas que ha recorrido el usuario en esta pestaña.
 *
 * Next.js no expone cuántas páginas de la app hay detrás: `history.length`
 * incluye también lo que había antes de entrar (otra web, un buscador) y
 * `document.referrer` no cambia con la navegación de cliente. Sin esa pista,
 * la flecha de las secciones no puede saber si «atrás» lleva a una página de
 * La Verde o saca al usuario del sitio.
 *
 * `RegistroNavegacion` llama a `registrarRuta` en cada cambio de ruta y aquí
 * se guarda la pila en `sessionStorage`. Al retroceder, la ruta destino vuelve
 * a ser la penúltima y se desapila; al avanzar, se apila. Así la flecha solo
 * usa `router.back()` cuando de verdad hay una página propia a la que volver.
 */

const CLAVE = "lv_rutas_pila";
/* Tope defensivo: una sesión muy larga no necesita más para «volver». */
const MAXIMO = 40;

function leerPila(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const crudo = window.sessionStorage.getItem(CLAVE);
    if (!crudo) return [];
    const valor: unknown = JSON.parse(crudo);
    if (!Array.isArray(valor)) return [];
    return valor.filter((ruta): ruta is string => typeof ruta === "string");
  } catch {
    return [];
  }
}

function guardarPila(pila: string[]): void {
  try {
    window.sessionStorage.setItem(CLAVE, JSON.stringify(pila.slice(-MAXIMO)));
  } catch {
    /* Modo privado o almacenamiento lleno: la flecha cae al inicio. */
  }
}

/**
 * Anota la ruta actual. Si es la penúltima, fue un «atrás» del navegador y se
 * desapila; si no, es una página nueva y se apila.
 */
export function registrarRuta(ruta: string): void {
  if (typeof window === "undefined" || !ruta) return;

  const pila = leerPila();
  const ultima = pila[pila.length - 1];
  if (ultima === ruta) return;

  if (pila.length >= 2 && pila[pila.length - 2] === ruta) {
    pila.pop();
  } else {
    pila.push(ruta);
  }
  guardarPila(pila);
}

/** ¿Hay una página de La Verde a la que volver en esta pestaña? */
export function puedeVolverAtras(): boolean {
  return leerPila().length > 1;
}
