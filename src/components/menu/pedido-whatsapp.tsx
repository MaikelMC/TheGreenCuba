"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ChefHat,
  Check,
  ChevronDown,
  Clock,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Stamp,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import Image from "next/image";
import { cn, formatMenuPrice } from "@/lib/utils";
import { encolar } from "@/lib/offline/cola";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  generarCodigoPedido,
  hrefPedido,
  claveLinea,
  mensajePedido,
  precioUnitario,
  totalDePedido,
  type EntregaPedido,
  type LineaPedido,
} from "@/lib/pedido";
import { agregoDePedido, type AgregoPedido, type OpcionAgrego } from "@/lib/agregos";
import { iconoDeProducto } from "@/lib/ficha/iconos-producto";
import { aplicarTasa, formatCup, type ConfigTasa } from "@/lib/precios";
import { calcularEntrega } from "@/lib/entrega-calculo";
import type { EntregaConfig, ZonaEntrega } from "@/lib/ficha/entrega";
import { normalizarTelefono } from "@/lib/telefono";

/**
 * El carrito del menú público, y el enlace que lo convierte en un pedido.
 *
 * El pedido sigue siendo un mensaje: el carrito vive en el navegador —en
 * `localStorage`, pero solo mientras se está en la carta: recargarla no borra
 * lo elegido, salir sí— y lo que abre WhatsApp es la URL de `wa.me` con el
 * pedido escrito dentro. La Verde no lo cobra ni lo sirve.
 *
 * Lo que cambió es que **también deja una copia**: al confirmar se manda el
 * mismo carrito a `/api/pedidos`, y el negocio lo ve en el historial de su
 * panel. Es una copia best-effort y no bloquea el gesto de WhatsApp: si la red
 * falla, el pedido sale igual y solo se pierde el registro. Ver `guardarPedido`.
 *
 * Por eso el carrito **solo existe si el plan lo incluye** (`whatsapp_pedido`:
 * módulo Pedidos y reservas, o un pack). La decisión se toma en el servidor, en
 * la página del menú, y aquí
 * solo se pinta lo que llega: el candado del cliente no cierra nada.
 */

/** Lo que hace falta de un producto de la carta para poder pedirlo. */
export interface ProductoPedible {
  id: string;
  name: string;
  price: string;
  currency: string;
  /** Puede llevar agregos: tocarlo abre el modal para elegirlos. */
  admiteAgregos?: boolean;
  /** Solo para el modal de agregos. No viaja al pedido. */
  description?: string;
  image?: string | null;
}

interface Carrito {
  lineas: LineaPedido[];
  /** Añade una unidad del producto, con los agregos elegidos si los hay. */
  agregar: (producto: ProductoPedible, agregos?: AgregoPedido[]) => void;
  /**
   * El gesto de «añadir» de la carta y la ficha: si el producto admite agregos
   * y hay agregos que ofrecerle, abre el modal para elegirlos; si no, lo añade.
   */
  elegir: (producto: ProductoPedible) => void;
  /** Sube o baja una línea. `clave` es la de `claveLinea` (producto + agregos). */
  sumar: (clave: string, delta: number) => void;
  quitar: (clave: string) => void;
  vaciar: () => void;
}

const CarritoCtx = createContext<Carrito | null>(null);

/** Lo guardado en `localStorage`, o `[]` si no hay nada legible. */
function leerGuardado(clave: string): LineaPedido[] {
  try {
    const crudo = window.localStorage.getItem(clave);
    if (!crudo) return [];
    const datos: unknown = JSON.parse(crudo);
    if (!Array.isArray(datos)) return [];
    return datos.filter(
      (linea): linea is LineaPedido =>
        typeof linea === "object" &&
        linea !== null &&
        typeof (linea as LineaPedido).id === "string" &&
        typeof (linea as LineaPedido).qty === "number" &&
        (linea as LineaPedido).qty > 0,
    );
  } catch {
    /* Sin `localStorage` —o con algo ilegible dentro— el carrito funciona
       igual durante esta visita; solo no sobrevive a recargar. */
    return [];
  }
}

/**
 * Si esta carga del documento es un refresco de la misma página.
 *
 * El carrito sobrevive al refresco —quien recarga la carta por un corte de red
 * no debería perder lo que ya eligió— y a nada más: al salir y volver, la
 * selección empieza vacía. El tipo sigue siendo el de la carga original del
 * documento aunque la vuelta a la carta sea una navegación interna de Next, así
 * que vale también para ese caso.
 */
function esRecarga(): boolean {
  try {
    const entrada = performance.getEntriesByType("navigation")[0];
    return (
      (entrada as PerformanceNavigationTiming | undefined)?.type === "reload"
    );
  } catch {
    /* Sin la API se empieza vacío: es el lado seguro de la regla. */
    return false;
  }
}

/**
 * Las cartas con su proveedor montado. React en modo estricto monta, desmonta
 * y vuelve a montar los efectos seguidos; sin esta marca, el desmontaje de
 * prueba borraría la selección nada más abrir la carta.
 */
const carritosVivos = new Set<string>();

/**
 * El carrito guardado, puesto al día con la carta de hoy.
 *
 * Lo que vive en `localStorage` es una foto del día que se llenó, y el precio
 * de un producto puede haber cambiado desde entonces. La foto viaja entera al
 * mensaje de WhatsApp, así que sin esto el negocio recibiría un precio viejo y
 * el cliente creería que le cobran de más: se refresca nombre y precio con lo
 * que hay ahora, y la cantidad se respeta.
 *
 * Una línea que ya no esté en la carta se deja como está, no se borra. Las
 * entradas viejas del menú no tienen `id` y su clave sale del nombre con su
 * posición, así que reordenar la carta la cambiaría: borrar por «no lo
 * encuentro» vaciaría el carrito de quien solo había movido una entrada de
 * sitio. Lo que falta es detectar el producto retirado; hará falta un `id`
 * estable en las entradas viejas, y hasta entonces es preferible dejar pasar
 * una línea que ya no existe a borrar las que sí.
 */
function alDia(
  lineas: LineaPedido[],
  productos: readonly ProductoPedible[],
  agregos: readonly AgregoPedido[] = [],
): LineaPedido[] {
  if (lineas.length === 0 || productos.length === 0) return lineas;
  const hoy = new Map(productos.map((p) => [p.id, p]));
  const agregosHoy = new Map(agregos.map((a) => [a.id, agregoDePedido(a)]));
  return lineas.map((linea) => {
    const actual = hoy.get(linea.id);
    if (!actual) return linea;
    /* Los agregos igual: su precio también pudo cambiar desde que se guardó.
       Uno que ya no se ofrece se deja, el servidor lo marca para revisar. */
    const agregosAlDia = linea.agregos?.map((a) => agregosHoy.get(a.id) ?? a);
    const agregosIguales =
      !linea.agregos ||
      linea.agregos.every(
        (a, i) =>
          agregosAlDia?.[i]?.name === a.name &&
          agregosAlDia?.[i]?.price === a.price &&
          agregosAlDia?.[i]?.currency === a.currency,
      );
    if (
      actual.name === linea.name &&
      actual.price === linea.price &&
      actual.currency === linea.currency &&
      agregosIguales
    ) {
      return linea;
    }
    return {
      ...linea,
      name: actual.name,
      price: actual.price,
      currency: actual.currency,
      ...(agregosAlDia ? { agregos: agregosAlDia } : {}),
    };
  });
}

/**
 * El id del intento de pedido.
 *
 * Lo manda el navegador para que un reintento del mismo clic —o un `keepalive`
 * que se repite— no deje dos filas en el historial. `randomUUID` existe en
 * todos los navegadores modernos, pero solo en contexto seguro (HTTPS o
 * localhost); el respaldo mantiene el pedido funcionando en una IP por HTTP.
 */
function nuevoIdPedido(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return crypto.randomUUID();
    }
  } catch {
    /* Sin `crypto` se cae al respaldo, que no necesita nada. */
  }
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

interface FranjaJson {
  inicio: string;  // ISO UTC
  fin: string;     // ISO UTC
  llena: boolean;
  etiqueta: string;
}

interface DiaJson {
  fecha: string;
  etiqueta: string;
  franjas: FranjaJson[];
}

export function PedidoProvider({
  placeId,
  negocio,
  whatsapp,
  productos,
  configTasa,
  configEntrega,
  tieneProgramados = false,
  fidelidad = null,
  pastilla = false,
  agregos = [],
  children,
}: {
  placeId: string;
  negocio: string;
  /** El número del negocio, ya resuelto. Sin él no se pinta el carrito. */
  whatsapp: string;
  /** La carta de hoy, para refrescar lo que el navegador guardó. Ver `alDia`. */
  productos: readonly ProductoPedible[];
  configTasa?: ConfigTasa;
  /** Config de entrega resuelta en el servidor. `null` = sin zonas. */
  configEntrega?: EntregaConfig | null;
  /** `true` si el plan incluye pedidos programados. */
  tieneProgramados?: boolean;
  /** La tarjeta de sellos, ya resuelta en el servidor. `null` = no se pide teléfono. */
  fidelidad?: { nombre: string; metaSellos: number; premio: string } | null;
  /**
   * La barra recogida como una sola pastilla flotante «Ver pedido · N
   * productos», como la demo de la ficha. Al tocarla se despliega la barra de
   * siempre, con la lista y «Realizar pedido».
   */
  pastilla?: boolean;
  /** Los agregos que se pueden elegir hoy (de la categoría «Agregos»), con su precio. */
  agregos?: readonly OpcionAgrego[];
  children: React.ReactNode;
}) {
  const clave = `la-verde:pedido:${placeId}`;
  const claveDir = `la-verde:pedido-direccion:${placeId}`;
  const claveTel = `la-verde:tarjeta-telefono:${placeId}`;
  const [lineas, setLineas] = useState<LineaPedido[]>([]);
  const [direccion, setDireccion] = useState("");
  /* El teléfono de la tarjeta. Se recuerda entre pedidos del mismo negocio
     —a diferencia del carrito—, así que no se borra al salir de la carta. */
  const [telefono, setTelefono] = useState("");

  /* ── Entrega ─────────────────────────────────────────────────────────── */
  const tieneZonas =
    configEntrega?.costo.modo === "zonas" &&
    (configEntrega.recogida || configEntrega.domicilio);
  const zonasActivas: ZonaEntrega[] =
    configEntrega?.costo.modo === "zonas"
      ? configEntrega.costo.zonas.filter((z) => z.activa)
      : [];
  const soloRecogida = configEntrega?.recogida && !configEntrega.domicilio;
  const soloDomicilio = !configEntrega?.recogida && configEntrega?.domicilio;
  const modoInicial: "recogida" | "domicilio" =
    soloRecogida ? "recogida" : soloDomicilio ? "domicilio" : "recogida";
  const [modoEntrega, setModoEntrega] = useState<"recogida" | "domicilio">(modoInicial);
  const [zonaId, setZonaId] = useState<string>("");
  const [hidratado, setHidratado] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [pidiendo, setPidiendo] = useState(false);
  /* Estado de cocina: se consulta al abrir el diálogo. `null` = no consultado. */
  const [cocina, setCocina] = useState<{ abierta: boolean; texto: string } | null>(null);
  /* El id de este intento. Se renueva al abrir la ventana de confirmación, no
     en cada clic: dos clics seguidos son el mismo pedido y no dos. */
  const idPedido = useRef<string | null>(null);
  /* El código corto del pedido. Se genera junto con el id. */
  const codigoPedido = useRef<string | null>(null);
  /* Franjas disponibles: se cargan al abrir el diálogo si tieneProgramados. */
  const [diasProg, setDiasProg] = useState<DiaJson[]>([]);
  const [diaElegido, setDiaElegido] = useState<string>("");
  const [franjaElegida, setFranjaElegida] = useState<FranjaJson | null>(null);
  /* Valor crudo del input de hora: vive independiente de franjaElegida para
     que el usuario pueda seguir escribiendo aunque la hora no coincida aún. */
  const [horaInput, setHoraInput] = useState<string>("");
  /* Lo que se acaba de quitar, junto con la foto del carrito de antes de
     quitarlo. Una sola a la vez: cualquier gesto nuevo la reemplaza, y a los
     ocho segundos se va sola. */
  const [deshacer, setDeshacer] = useState<{
    lineas: LineaPedido[];
    texto: string;
  } | null>(null);
  /* La barra se aparta sola al bajar por la carta y vuelve al subir. Antes se
     quedaba fija desde el primer producto y se comía el pie de la pantalla
     justo mientras se está leyendo el menú, que es cuando molesta. */
  const [visible, setVisible] = useState(true);
  /** Si hay barra que apartar. Sin nada pedido no se escucha el desplazamiento. */
  const hay = lineas.length > 0;

  /* Se lee después de montar y no en el `useState` inicial: el HTML llega
     cacheado del servidor y el primer render tiene que coincidir con él.

     El `alDia` va aquí, una sola vez al cargar: es el momento en que el carrito
     guardado se cruza con la carta que acaba de llegar del servidor. */
  useEffect(() => {
    /* Solo un refresco conserva la selección. Cualquier otra entrada —cerrar
       la pestaña y volver, o salir del sitio— empieza con el carrito vacío. */
    const recarga = esRecarga();
    setLineas(alDia(recarga ? leerGuardado(clave) : [], productos, agregos));
    try {
      setDireccion(
        recarga ? (window.localStorage.getItem(claveDir) ?? "") : "",
      );
      /* El teléfono sí se recuerda aunque no sea una recarga: es el gesto de
         «ya te lo di la vez pasada» que el cliente espera. */
      setTelefono(window.localStorage.getItem(claveTel) ?? "");
    } catch {
      /* Sin `localStorage` la dirección se escribe igual, solo no persiste. */
    }
    setHidratado(true);
    /* `productos` a propósito fuera: es un array nuevo en cada render del
       servidor, así que tenerlo aquí volvería a leer `localStorage` y a pisar
       el carrito que el cliente lleva a medias cada vez que la carta se
       refresca. Al montar ya se cruzó con la carta de ese momento, que es lo
       que hace falta. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, claveDir, claveTel]);

  useEffect(() => {
    if (!hidratado) return;
    try {
      window.localStorage.setItem(clave, JSON.stringify(lineas));
      window.localStorage.setItem(claveDir, direccion);
      if (telefono.trim()) {
        window.localStorage.setItem(claveTel, telefono.trim());
      } else {
        window.localStorage.removeItem(claveTel);
      }
    } catch {
      /* Cuota llena o modo privado: el carrito sigue, solo no persiste. */
    }
  }, [clave, claveDir, claveTel, lineas, direccion, telefono, hidratado]);

  /* Salir de la carta se lleva la selección. El desmontaje cubre la navegación
     interna y la comprobación de `esRecarga` al montar cubre cerrar la pestaña
     o salir del sitio, donde no hay desmontaje que valga. `queueMicrotask` deja
     que el remontaje del modo estricto vuelva a marcar la carta como viva
     antes de borrar nada. */
  useEffect(() => {
    carritosVivos.add(clave);
    return () => {
      carritosVivos.delete(clave);
      queueMicrotask(() => {
        if (carritosVivos.has(clave)) return;
        try {
          window.localStorage.removeItem(clave);
          window.localStorage.removeItem(claveDir);
        } catch {
          /* Sin almacenamiento —o bloqueado— no queda nada que limpiar. */
        }
      });
    };
  }, [clave, claveDir]);

  /* Una página restaurada desde la caché del navegador no vuelve a montar
     React: la selección de antes sigue en memoria y el desmontaje no llegó a
     correr, así que se limpia aquí. */
  useEffect(() => {
    const alVolver = (evento: PageTransitionEvent) => {
      if (!evento.persisted) return;
      setLineas([]);
      setDeshacer(null);
      try {
        window.localStorage.removeItem(clave);
        window.localStorage.removeItem(claveDir);
      } catch {
        /* Sin almacenamiento no hay nada que limpiar. */
      }
    };
    window.addEventListener("pageshow", alVolver);
    return () => window.removeEventListener("pageshow", alVolver);
  }, [clave, claveDir]);

  const agregar = useCallback((producto: ProductoPedible, elegidos: AgregoPedido[] = []) => {
    /* Solo lo que es del pedido: el producto trae también descripción y foto
       para el modal, y no deben acabar en el carrito guardado ni en el envío. */
    const nueva: LineaPedido = {
      id: producto.id,
      name: producto.name,
      price: producto.price,
      currency: producto.currency,
      qty: 1,
      ...(elegidos.length > 0 ? { agregos: elegidos } : {}),
    };
    const claveNueva = claveLinea(nueva);
    setLineas((prev) => {
      const i = prev.findIndex((linea) => claveLinea(linea) === claveNueva);
      if (i === -1) return [...prev, nueva];
      const copia = [...prev];
      const actual = copia[i]!;
      copia[i] = { ...actual, qty: actual.qty + 1 };
      return copia;
    });
    /* Añadir también mueve el carrito: el «volver atrás» pendiente apuntaría a
       uno sin lo que se acaba de añadir. */
    setDeshacer(null);
    /* Y trae la barra de vuelta: acaba de cambiar lo que cuenta, así que el
       gesto de comprobarlo tiene que estar a un toque. */
    setVisible(true);
  }, []);

  /* Bajar la esconde, subir la trae, y cerca del final vuelve sola: quien ha
     llegado al fondo de la carta ya no está leyendo, está decidiendo, y ahí el
     botón de pedir tiene que estar. Con `rAF` porque el `scroll` dispara mucho
     más de lo que la pantalla puede repintar, y con un umbral de 8 px porque
     sin él el rebote del dedo la haría parpadear. */
  useEffect(() => {
    if (!hay) return;
    let ultimo = window.scrollY;
    let pedido = false;
    const mirar = () => {
      pedido = false;
      const y = window.scrollY;
      const fondo = document.documentElement.scrollHeight - window.innerHeight;
      if (Math.abs(y - ultimo) >= 8) {
        setVisible(y < ultimo || y >= fondo - 120);
        ultimo = y;
      }
    };
    const alScroll = () => {
      if (pedido) return;
      pedido = true;
      requestAnimationFrame(mirar);
    };
    window.addEventListener("scroll", alScroll, { passive: true });
    return () => window.removeEventListener("scroll", alScroll);
  }, [hay]);

  /* A los ocho segundos la oferta de volver atrás se retira sola: el carrito
     cambia mucho en poco rato y una tira de «Deshacer» que se queda pegada
     acaba pareciendo parte del pedido. */
  useEffect(() => {
    if (!deshacer) return;
    const t = setTimeout(() => setDeshacer(null), 8000);
    return () => clearTimeout(t);
  }, [deshacer]);

  const volverAtras = useCallback(() => {
    if (!deshacer) return;
    setLineas(deshacer.lineas);
    setDeshacer(null);
  }, [deshacer]);

  /* Cada gesto que quita algo del carrito deja la foto de antes. Va fuera del
     actualizador de estado y no dentro: ahí React puede ejecutarlo dos veces
     —modo estricto— y quedarse con la foto equivocada. */
  const sumar = useCallback(
    (id: string, delta: number) => {
      const linea = lineas.find((l) => claveLinea(l) === id);
      setLineas((prev) =>
        prev
          .map((l) => (claveLinea(l) === id ? { ...l, qty: l.qty + delta } : l))
          .filter((l) => l.qty > 0),
      );
      if (linea && linea.qty + delta <= 0) {
        setDeshacer({ lineas, texto: `«${linea.name}» fuera del pedido` });
      } else {
        /* Bajar o subir cantidades no deshace nada, pero invalida el «volver
           atrás» pendiente: apuntaría a un carrito que ya no es este. */
        setDeshacer(null);
      }
    },
    [lineas],
  );

  const quitar = useCallback(
    (id: string) => {
      const linea = lineas.find((l) => claveLinea(l) === id);
      if (!linea) return;
      setLineas((prev) => prev.filter((l) => claveLinea(l) !== id));
      setDeshacer({ lineas, texto: `«${linea.name}» fuera del pedido` });
    },
    [lineas],
  );

  const vaciar = useCallback(() => {
    if (lineas.length === 0) return;
    setLineas([]);
    setDeshacer({ lineas, texto: "Pedido vaciado" });
  }, [lineas]);

  /* El producto cuyo modal de agregos está abierto. */
  const [eligiendo, setEligiendo] = useState<ProductoPedible | null>(null);
  const elegir = useCallback(
    (producto: ProductoPedible) => {
      const hay = producto.admiteAgregos
        ? agregos.some((a) => a.currency === producto.currency)
        : false;
      if (hay) setEligiendo(producto);
      else agregar(producto);
    },
    [agregos, agregar],
  );

  const valor = useMemo<Carrito>(
    () => ({ lineas, agregar, elegir, sumar, quitar, vaciar }),
    [lineas, agregar, elegir, sumar, quitar, vaciar],
  );

  /** Abre la confirmación con un id y código nuevos. */
  const abrirPedido = useCallback(() => {
    idPedido.current = nuevoIdPedido();
    codigoPedido.current = generarCodigoPedido();
    setCocina(null);
    setDiasProg([]);
    setDiaElegido("");
    setFranjaElegida(null);
    setHoraInput("");
    setPidiendo(true);
  }, []);

  /* Consulta el estado de la cocina cada vez que se abre el diálogo. */
  useEffect(() => {
    if (!pidiendo) return;
    void fetch(`/api/pedidos/cocina?negocioId=${encodeURIComponent(placeId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: unknown) => {
        if (data && typeof data === "object" && "abierta" in data) {
          const d = data as { abierta: boolean; texto: string };
          setCocina(d);
        }
      })
      .catch(() => {/* Sin red: `cocina` queda null = no se muestra aviso. */});
  }, [pidiendo, placeId]);

  /* Carga las franjas si tieneProgramados y se abre el diálogo. */
  useEffect(() => {
    if (!pidiendo || !tieneProgramados) return;
    void fetch(`/api/pedidos/franjas?negocioId=${encodeURIComponent(placeId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: unknown) => {
        if (data && typeof data === "object" && "dias" in data) {
          const d = data as { dias: DiaJson[] };
          setDiasProg(d.dias);
          if (d.dias.length > 0) {
            setDiaElegido(d.dias[0]!.fecha);
          }
        }
      })
      .catch(() => {/* Sin red: diasProg queda [] = no se ofrece programar. */});
  }, [pidiendo, placeId, tieneProgramados]);

  /**
   * Guarda una copia del pedido en el panel del negocio.
   *
   * **No se espera la respuesta**: el clic tiene que abrir WhatsApp en el mismo
   * gesto o el navegador lo bloquea como ventana emergente. `keepalive` deja que
   * la petición siga viva aunque la pestaña se vaya a WhatsApp; si falla —sin
   * datos, servidor caído— el pedido sale igual y lo único que no queda es la
   * copia. Por eso aquí no hay aviso de error: no hay nada que el cliente pueda
   * hacer, y decirle que «no se guardó» cuando el pedido sí salió sería peor.
   */
  const guardarPedido = useCallback(() => {
    if (lineas.length === 0) return;
    const id = idPedido.current ?? nuevoIdPedido();
    idPedido.current = id;

    const cuerpo = JSON.stringify({
      id,
      codigo: codigoPedido.current ?? undefined,
      negocioId: placeId,
      lineas,
      direccion: direccion.trim(),
      tasaUsada: configTasa?.tasaUsdCup ?? null,
      ...(tieneZonas ? { modoEntrega, zonaId: zonaId || undefined } : {}),
      ...(franjaElegida ? { programadoPara: franjaElegida.inicio } : {}),
      /* Solo viaja si el negocio tiene la tarjeta: el servidor lo vuelve a
         validar y lo normaliza. */
      ...(fidelidad && telefono.trim()
        ? { telefonoCliente: telefono.trim() }
        : {}),
    });

    if (!navigator.onLine) {
      /* Sin red: encolar y avisar. WhatsApp ya se abrió en el mismo gesto. */
      void encolar({ id, tipo: "pedido", ruta: "/api/pedidos", metodo: "POST", cuerpo });
      toast("Guardaremos tu pedido en La Verde cuando vuelva la conexión.", {
        duration: 5000,
      });
      return;
    }

    try {
      void fetch("/api/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: cuerpo,
        keepalive: true,
      }).then((res) => {
        /* Respuesta no-ok (rate limit, validación): encolar para reintento. */
        if (!res.ok) {
          void encolar({ id, tipo: "pedido", ruta: "/api/pedidos", metodo: "POST", cuerpo });
        }
      }).catch(() => {
        /* Fallo de red después de salir: encolar silenciosamente. */
        void encolar({ id, tipo: "pedido", ruta: "/api/pedidos", metodo: "POST", cuerpo });
      });
    } catch {
      void encolar({ id, tipo: "pedido", ruta: "/api/pedidos", metodo: "POST", cuerpo });
    }
  }, [lineas, direccion, placeId, configTasa, tieneZonas, modoEntrega, zonaId, franjaElegida, fidelidad, telefono]);

  /* Desplegada manda ella: el desplazamiento no decide mientras se mira el
     pedido. */
  const barraVisible = visible || abierto;
  const unidades = lineas.reduce((total, linea) => total + linea.qty, 0);
  const total = totalDePedido(lineas);
  /* Total en CUP: si la tasa está activa y el total es en USD, se convierte. */
  const totalCup =
    configTasa && total && (total.currency === "USD" || total.currency === "MLC")
      ? formatCup(aplicarTasa(total.total, configTasa.tasaUsdCup, configTasa.tasaRedondeo))
      : null;

  /* Entrega calculada para el mensaje y el guardado. */
  const entregaCalc: EntregaPedido | null = tieneZonas && configEntrega
    ? (() => {
        const r = calcularEntrega({
          subtotal: total?.total ?? 0,
          subtotalMoneda: total?.currency ?? "CUP",
          modo: modoEntrega,
          zonaId: zonaId || undefined,
          entrega: configEntrega,
          configTasa,
        });
        return {
          modo: modoEntrega,
          zonaNombre: r.zonaNombre ?? undefined,
          costoEnvio: r.costoEnvio,
          costoEnvioMoneda: r.costoEnvioMoneda,
        };
      })()
    : null;

  /* «¿Dónde te lo llevamos?» solo cuando se sabe que va a domicilio: con
     «Recoger» elegido, o en un negocio sin zonas (que puede ser solo para
     recoger), la pregunta no cuadraba. */
  const tituloPedido =
    tieneZonas && modoEntrega === "domicilio"
      ? "¿Dónde te lo llevamos?"
      : "Confirma tu pedido";

  const href = hrefPedido(
    whatsapp,
    mensajePedido({
      negocio,
      lineas,
      direccion,
      configTasa,
      entrega: entregaCalc,
      codigo: codigoPedido.current ?? undefined,
      programadoPara: franjaElegida ? new Date(franjaElegida.inicio) : null,
      programadoFin: franjaElegida ? new Date(franjaElegida.fin) : null,
      tarjetaSellos: Boolean(fidelidad && normalizarTelefono(telefono)),
    }),
  );

  const recogida = pastilla && !abierto;

  return (
    <CarritoCtx.Provider value={valor}>
      {children}

      {eligiendo && (
        <ModalAgregos
          key={eligiendo.id}
          producto={eligiendo}
          opciones={agregos.filter((a) => a.currency === eligiendo.currency)}
          onCerrar={() => setEligiendo(null)}
          onConfirmar={(elegidos) => {
            agregar(eligiendo, elegidos);
            setEligiendo(null);
          }}
        />
      )}

      {unidades > 0 && (
        <>
          {/* Deja hueco para la barra fija, que si no tapa el final de la carta. */}
          <div aria-hidden className="h-[104px]" />

          <div
            /* Con el pedido desplegado no se aparta nunca: quien está mirando
               lo que lleva no quiere que se le vaya. Y apartada va `inert`,
               que si no seguiría en el orden del tabulador y el foco podía
               saltar a un botón fuera de la pantalla. */
            inert={!barraVisible}
            className={cn(
              /* `transform-gpu` fuerza una capa 3D (translate3d en vez de translateY):
                 en iOS Safari PWA, position:fixed sin GPU layer puede "pegarse" al
                 documento y seguir el scroll en vez de quedar fija en el viewport. */
              "fixed inset-x-0 bottom-0 z-40 transform-gpu transition-transform duration-300 ease-outquint motion-reduce:transition-none",
              !recogida && "border-t border-ink/10 bg-white/95 backdrop-blur",
              barraVisible ? "translate-y-0" : "translate-y-full",
            )}
          >
            {/* `px-gap-xs` en el teléfono y no `px-gutter`: la barra va pegada al
                borde de la pantalla y cada píxel que se le quita al margen es
                ancho que se le da a los dos botones, que tienen que caber en la
                misma fila. De `sm` en adelante vuelve a alinearse con la carta. */}
            <div
              className="mx-auto w-full max-w-[680px] px-gap-xs pt-gap-xs sm:px-gutter"
              /* gap-sm (12px) + indicador de inicio iOS: sin safe-area el home
                 indicator tapa los botones en la app instalada. */
              style={{ paddingBottom: "calc(12px + env(safe-area-inset-bottom, 0px))" }}
            >
              {abierto && (
                <div className="mb-gap-xs border-b border-ink/5 pb-gap-xs">
                  {/* Vaciar sin preguntar: el aviso con «Deshacer» sale al
                      pulsarlo, así que el gesto se puede permitir suelto. Va
                      fuera del `ul` y por encima para que no se lo lleve por
                      delante el desplazamiento de una lista larga. */}
                  <div className="flex justify-end pb-gap-xs">
                    <button
                      type="button"
                      onClick={vaciar}
                      className="inline-flex h-11 cursor-pointer items-center gap-[5px] rounded-full px-gap-xs font-lv-display text-meta font-semibold text-ink-soft/75 transition-colors duration-500 ease-outquint hover:bg-sand-deep hover:text-ink"
                    >
                      <Trash2
                        size={14}
                        strokeWidth={1.8}
                        className="shrink-0"
                      />
                      Vaciar el pedido
                    </button>
                  </div>

                  {/* Volver atrás en el sitio donde se hizo el gesto y no en un
                      aviso flotante: el flotante del proyecto se posa a 80 px
                      del borde inferior y la barra del carrito abierta pasa de
                      ahí, así que taparía justo lo que se acaba de tocar. */}
                  {deshacer && (
                    <div className="mb-gap-xs flex items-center justify-between gap-gap-sm rounded-full bg-sand-deep py-[2px] pl-gap-sm pr-[2px]">
                      <span className="min-w-0 truncate text-meta text-ink-soft">
                        {deshacer.texto}
                      </span>
                      <button
                        type="button"
                        onClick={volverAtras}
                        className="inline-flex h-11 shrink-0 cursor-pointer items-center rounded-full px-gap-sm font-lv-display text-meta font-semibold text-verde-700 transition-colors duration-500 ease-outquint hover:bg-white hover:text-verde-600"
                      >
                        Deshacer
                      </button>
                    </div>
                  )}

                  <ul className="max-h-[45vh] overflow-y-auto">
                    {lineas.map((linea) => (
                      <li
                        key={claveLinea(linea)}
                        className="flex items-center gap-gap-sm py-[6px]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-lv-display text-small font-semibold text-ink">
                            {linea.name}
                          </div>
                          {/* Los agregos, como subpuntos del producto. */}
                          {linea.agregos?.map((agrego) => (
                            <div
                              key={agrego.id}
                              className="truncate text-meta text-ink-soft/75"
                            >
                              + {agrego.name}
                            </div>
                          ))}
                          <div className="text-meta text-ink-soft/75">
                            {linea.agregos?.length
                              ? [precioUnitario(linea)?.toFixed(2) ?? linea.price, linea.currency]
                                  .filter(Boolean)
                                  .join(" ")
                              : [linea.price, linea.currency].filter(Boolean).join(" ")}
                          </div>
                        </div>

                        {/* 40 px por botón y 6 px entre ellos. El hueco es lo que
                            separa «quitar uno» de «añadir uno», que son gestos
                            opuestos con el mismo aspecto: pegados, un toque que
                            resbala al lado contrario no se nota hasta mirar el
                            total. */}
                        <div className="flex items-center gap-[6px]">
                          <BotonCantidad
                            etiqueta={`Quitar uno de ${linea.name}`}
                            onClick={() => sumar(claveLinea(linea), -1)}
                          >
                            <Minus size={16} strokeWidth={2} />
                          </BotonCantidad>
                          <span className="w-[24px] text-center font-lv-display text-small font-semibold text-ink">
                            {linea.qty}
                          </span>
                          <BotonCantidad
                            etiqueta={`Añadir uno de ${linea.name}`}
                            onClick={() => sumar(claveLinea(linea), 1)}
                          >
                            <Plus size={16} strokeWidth={2} />
                          </BotonCantidad>
                        </div>

                        <button
                          type="button"
                          aria-label={`Quitar ${linea.name} del pedido`}
                          onClick={() => quitar(claveLinea(linea))}
                          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft/75 transition-colors duration-500 ease-outquint hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 size={16} strokeWidth={1.8} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Mismo nivel: el resumen y la acción en una fila. El ancho
                  sobrante que hacía falta para que entre «Realizar pedido» sale
                  del relleno —el resumen y la acción van a `px-gap-xs` en el
                  teléfono, y la barra también—, no de quitar nada de dentro: el
                  resumen conserva icono, «productos», total y flecha.
                  El texto va sin partir: `h-11` / `h-12` son altos fijos, así
                  que una etiqueta de dos líneas no estira la pastilla, se sale
                  por abajo. */}
              {recogida && (
                <button
                  type="button"
                  aria-expanded={false}
                  onClick={() => setAbierto(true)}
                  className="mx-auto flex h-14 w-full max-w-[416px] cursor-pointer items-center justify-between rounded-full bg-verde-400 pl-gap-md pr-gap-xs font-lv-display text-small font-semibold text-verde-950 shadow-primary-halo transition-colors duration-500 ease-outquint hover:bg-verde-300"
                >
                  <span>
                    Ver pedido · {unidades} {unidades === 1 ? "producto" : "productos"}
                  </span>
                  {total && (
                    <span className="flex h-10 items-center rounded-full bg-verde-950/10 px-[14px]">
                      {total.total.toFixed(2)} {total.currency}
                    </span>
                  )}
                </button>
              )}
              <div className={cn("flex items-center justify-between gap-gap-xs", recogida && "hidden")}>
                <button
                  type="button"
                  aria-expanded={abierto}
                  onClick={() => setAbierto((prev) => !prev)}
                  className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-gap-xs whitespace-nowrap rounded-full border border-ink/10 bg-white px-gap-xs font-lv-display text-meta font-semibold text-ink transition-colors duration-500 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-600 sm:px-gap-sm sm:text-small"
                >
                  <ShoppingBag
                    size={16}
                    strokeWidth={1.8}
                    className="shrink-0"
                  />
                  {unidades} {unidades === 1 ? "producto" : "productos"}
                  {total && (
                    <span className="flex flex-col items-end leading-none">
                      <span className="text-ink-soft/75">
                        {total.total.toFixed(2)} {total.currency}
                      </span>
                      {totalCup && (
                        <span className="tabular-nums text-meta text-muted-foreground">
                          {totalCup}
                        </span>
                      )}
                    </span>
                  )}
                  <ChevronDown
                    size={15}
                    strokeWidth={2}
                    className={cn(
                      "shrink-0 transition-transform duration-500 ease-outquint",
                      abierto && "rotate-180",
                    )}
                  />
                </button>

                <button
                  type="button"
                  onClick={abrirPedido}
                  className="inline-flex h-12 flex-1 cursor-pointer items-center justify-center gap-gap-xs whitespace-nowrap rounded-full bg-verde-400 px-gap-xs font-lv-display text-body font-semibold text-verde-950 shadow-primary-halo transition-colors duration-500 ease-outquint hover:bg-verde-300 sm:h-11 sm:px-gap-md sm:text-small"
                >
                  <MessageCircle
                    size={17}
                    strokeWidth={1.8}
                    className="shrink-0"
                  />
                  Realizar pedido
                </button>
              </div>
            </div>
          </div>

          {/* La dirección se pide aquí, al confirmar el pedido, y no dentro del
              carrito: el carrito es elegir productos y esta es la última
              decisión antes de salir. La ventana sale **siempre**, también con
              la dirección ya escrita, para poder corregirla o dejarla en blanco
              —el negocio que sirve para recoger no necesita ninguna—. */}
          <Dialog open={pidiendo} onOpenChange={setPidiendo}>
            {/* `flex flex-col` enciende el `gap-gap-md` que la ventana ya trae
                escrito: sin una disposición de flex, ese hueco no se aplica a
                nada —una caja de bloque no reparte `gap`— y el título, el campo
                y los botones salían pegados unos a otros. */}
            {/* Altura acotada, el cuerpo con scroll y el pie fijo. Con zona,
                envío, dirección, teléfono de sellos, cocina cerrada y franjas a
                la vez, la ventana pasaba del alto de un móvil: se cortaba por
                arriba y por abajo sin poder desplazarse, y «Enviar el pedido»
                quedaba fuera de alcance. */}
            <DialogContent className="flex max-h-[calc(100dvh-32px)] flex-col">
              <DialogHeader className="shrink-0 pr-gap-lg">
                <DialogTitle>{tituloPedido}</DialogTitle>
                <DialogDescription>
                  {modoEntrega === "recogida" && tieneZonas
                    ? "Lo preparan para que pases a buscarlo. El pedido también queda en el historial del negocio."
                    : "La dirección va dentro del mensaje. El pedido también queda en el historial del negocio."}
                </DialogDescription>
              </DialogHeader>

              <div className="-mx-gap-lg flex min-h-0 flex-1 flex-col gap-gap-md overflow-y-auto overscroll-contain px-gap-lg pb-gap-2xs">

              {/* ── Selector Recoger / A domicilio ──────────────────────── */}
              {tieneZonas && configEntrega && (configEntrega.recogida || configEntrega.domicilio) && (
                <div className="flex flex-col gap-gap-sm">
                  {/* Chips segmentados */}
                  {configEntrega.recogida && configEntrega.domicilio && (
                    <div className="flex gap-gap-xs">
                      {(["recogida", "domicilio"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setModoEntrega(m)}
                          className={cn(
                            "h-11 flex-1 rounded-full border font-lv-display text-meta font-semibold transition-colors duration-300 ease-outquint",
                            modoEntrega === m
                              ? "border-verde-400 bg-verde-400 text-verde-950"
                              : "border-ink/10 bg-white text-ink hover:border-verde-300 hover:bg-verde-50",
                          )}
                        >
                          {m === "recogida" ? "Recoger" : "A domicilio"}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Selector de zona */}
                  {modoEntrega === "domicilio" && zonasActivas.length > 0 && (
                    <label className="block">
                      <span className="mb-[6px] block text-meta font-semibold text-ink">
                        ¿En qué zona estás?
                      </span>
                      <select
                        value={zonaId}
                        onChange={(e) => setZonaId(e.target.value)}
                        className="h-12 w-full rounded-2xl border border-ink/10 bg-white px-gap-sm text-body text-ink outline-none focus:border-verde-400 focus:ring-2 focus:ring-verde-400/30"
                      >
                        <option value="">Elige tu zona…</option>
                        {zonasActivas.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.nombre} — {z.monto === 0 ? "Gratis" : `${z.monto} ${z.moneda}`}
                          </option>
                        ))}
                      </select>
                      {/* Zona no listada */}
                      <a
                        href={`https://wa.me/${whatsapp}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-[6px] block text-meta text-verde-700 hover:underline"
                      >
                        ¿Tu zona no está? Pregunta por WhatsApp
                      </a>
                    </label>
                  )}

                  {/* Resumen del envío */}
                  {entregaCalc && modoEntrega === "domicilio" && entregaCalc.costoEnvio !== null && (
                    <div className="flex items-center justify-between rounded-xl bg-sand px-gap-sm py-[10px] font-lv-display text-small">
                      <span className="text-ink-soft">Envío</span>
                      <span className="font-semibold tabular-nums text-ink">
                        {entregaCalc.costoEnvio === 0
                          ? "Gratis"
                          : `${entregaCalc.costoEnvio.toFixed(2)} ${entregaCalc.costoEnvioMoneda ?? ""}`}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* ── Dirección ────────────────────────────────────────────── */}
              {(!tieneZonas || modoEntrega === "domicilio") && (
                <label className="block">
                  <span className="mb-[6px] block text-meta font-semibold text-ink">
                    Dirección de entrega
                    {/* Sin zonas no se sabe si el negocio lleva o solo se
                        recoge: la dirección puede quedar en blanco. */}
                    {!tieneZonas && (
                      <span className="font-normal text-ink-soft/75"> (si es a domicilio)</span>
                    )}
                  </span>
                  <input
                    type="text"
                    value={direccion}
                    onChange={(evento) => setDireccion(evento.target.value)}
                    placeholder="Calle, número, entre calles…"
                    maxLength={200}
                    className="h-12 w-full rounded-2xl border border-ink/10 bg-white px-gap-sm text-body text-ink outline-none placeholder:text-ink-soft focus:border-verde-400 focus:ring-2 focus:ring-verde-400/30"
                  />
                </label>
              )}

              {/* ── Tarjeta de sellos ───────────────────────────────────────
                  Solo cuando el negocio la tiene activa: el resto de cartas no
                  cambia en nada. Es opcional y nunca bloquea el pedido; si el
                  número no cuadra se avisa, pero el botón sigue vivo. */}
              {fidelidad && (
                <label className="block">
                  <span className="mb-[6px] flex items-center gap-[5px] text-meta font-semibold text-ink">
                    <Stamp
                      size={13}
                      strokeWidth={2}
                      className="shrink-0 text-verde-600"
                    />
                    Pon tu teléfono y gana sellos
                  </span>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={telefono}
                    onChange={(evento) => setTelefono(evento.target.value)}
                    placeholder="+53 5 123 4567"
                    maxLength={20}
                    aria-describedby="tarjeta-ayuda"
                    className="h-12 w-full rounded-2xl border border-ink/10 bg-white px-gap-sm text-body text-ink outline-none placeholder:text-ink-soft focus:border-verde-400 focus:ring-2 focus:ring-verde-400/30"
                  />
                  <span
                    id="tarjeta-ayuda"
                    className={cn(
                      "mt-[6px] block text-meta",
                      telefono.trim() && !normalizarTelefono(telefono)
                        ? "font-medium text-destructive/80"
                        : "text-ink-soft/70",
                    )}
                  >
                    {telefono.trim() && !normalizarTelefono(telefono)
                      ? "Ese número no parece cubano. Revísalo o déjalo en blanco."
                      : `${fidelidad.metaSellos} ${fidelidad.metaSellos === 1 ? "pedido" : "pedidos"} = ${fidelidad.premio}. Opcional: sin teléfono el pedido sale igual.`}
                  </span>
                </label>
              )}

              {/* Los dos botones en una fila también en el teléfono, y a la
                  misma altura.

                  El pie nace como columna en móvil —así lo trae `DialogFooter`—
                  y con dos pastillas apiladas la ventana crecía de alto por lo
                  que no valía: mirar la carta desde un QR es un gesto de una
                  vez y la ventana se comía la pantalla. En fila se resuelve en
                  una franja.

                  `grid-cols-[auto_1fr]` y no dos mitades iguales: «Volver» mide
                  lo que mide su palabra y «Enviar el pedido» se queda con el
                  resto, que es el reparto que dice cuál de los dos importa.
                  Repartir al 50 % obligaba a recortar el texto del principal.
                  El `sm:flex` devuelve la fila de escritorio que ya traía el
                  componente; `sm:space-x-0` quita el margen suelto de la base
                  para que el hueco lo ponga solo `gap-gap-xs` en los dos
                  anchos. */}
              {/* Banner de cocina cerrada */}
              {cocina && !cocina.abierta && (
                <div className="flex items-center gap-gap-xs rounded-2xl border border-amber-200 bg-amber-50 px-gap-sm py-[10px] text-small text-amber-800">
                  <ChefHat size={15} strokeWidth={1.8} className="shrink-0" />
                  {cocina.texto}
                </div>
              )}

              {/* ¿Para cuándo? — solo cuando cocina cerrada + tieneProgramados + hay franjas */}
              {cocina && !cocina.abierta && tieneProgramados && diasProg.length > 0 && (
                <div className="flex flex-col gap-gap-xs">
                  <p className="font-lv-display text-meta font-semibold text-ink">
                    ¿Para cuándo lo quieres?
                  </p>
                  {/* Chips de día */}
                  <div className="flex flex-wrap gap-gap-xs">
                    {diasProg.map((dia) => (
                      <button
                        key={dia.fecha}
                        type="button"
                        onClick={() => {
                          setDiaElegido(dia.fecha);
                          setFranjaElegida(null);
                          setHoraInput("");
                        }}
                        className={cn(
                          "inline-flex h-11 items-center rounded-full border px-gap-sm font-lv-display text-meta font-semibold transition-colors duration-300 ease-outquint",
                          diaElegido === dia.fecha
                            ? "border-verde-400 bg-verde-400 text-verde-950"
                            : "border-ink/10 bg-white text-ink hover:border-verde-300",
                        )}
                      >
                        {dia.etiqueta}
                      </button>
                    ))}
                  </div>
                  {/* Selector de franja — input de hora nativo */}
                  {diaElegido && (() => {
                    const franjasDia = diasProg.find((d) => d.fecha === diaElegido)?.franjas ?? [];
                    /* Extrae "HH:MM" del inicio de la etiqueta ("10:00 – 10:30" → "10:00"). */
                    const horaDeEtiqueta = (f: FranjaJson) => f.etiqueta.split(" – ")[0] ?? "";
                    const disponibles = franjasDia.filter((f) => !f.llena);
                    const listId = `franjas-${diaElegido}`;
                    return (
                      <div className="flex min-w-0 flex-col gap-[6px]">
                        <datalist id={listId}>
                          {disponibles.map((f) => (
                            <option key={f.inicio} value={horaDeEtiqueta(f)} />
                          ))}
                        </datalist>
                        <div className="flex items-baseline justify-between">
                          <span className="invisible text-meta">·</span>
                          {franjaElegida && (
                            <span className="font-lv-display text-meta font-semibold text-verde-700">
                              {franjaElegida.etiqueta}
                            </span>
                          )}
                        </div>
                        <div className="relative min-w-0">
                          <Clock
                            size={16}
                            strokeWidth={1.8}
                            className="pointer-events-none absolute left-gap-sm top-1/2 -translate-y-1/2 text-ink-soft"
                          />
                          <input
                            type="time"
                            list={listId}
                            value={horaInput}
                            onChange={(e) => {
                              const val = e.target.value;
                              setHoraInput(val);
                              const match = val
                                ? (franjasDia.find((f) => !f.llena && horaDeEtiqueta(f) === val) ?? null)
                                : null;
                              setFranjaElegida(match);
                            }}
                            className={cn(
                              /* `appearance-none`, `min-w-0` y `max-w-full`: el campo de hora
                                 del móvil (Safari de iPhone sobre todo) trae un ancho mínimo
                                 propio que ignora `w-full` y se salía de la ventana por la
                                 derecha. La hora se alinea a la izquierda, junto al reloj. */
                              "block h-12 w-full min-w-0 max-w-full appearance-none rounded-2xl border bg-white pl-10 pr-gap-sm text-left text-body text-ink outline-none transition-colors duration-300 [&::-webkit-date-and-time-value]:text-left",
                              franjaElegida
                                ? "border-verde-400 ring-2 ring-verde-400/30"
                                : "border-ink/10 focus:border-verde-400 focus:ring-2 focus:ring-verde-400/30",
                            )}
                          />
                        </div>
                        {horaInput && !franjaElegida && disponibles.length > 0 && (
                          <p className="text-meta text-amber-700">
                            {/* `amber-700` y no 600: el 600 daba 3,2:1 sobre
                                blanco y no tenía versión oscura; el 700 sí. */}
                            No disponible. Rango:{" "}
                            {horaDeEtiqueta(disponibles[0]!)} – {horaDeEtiqueta(disponibles[disponibles.length - 1]!)}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
              </div>

              <DialogFooter className="grid shrink-0 grid-cols-[auto_1fr] gap-gap-xs border-t border-ink/5 pt-gap-sm sm:flex sm:justify-end sm:space-x-0">
                <DialogClose asChild>
                  <button
                    type="button"
                    className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-ink/10 bg-white px-gap-sm font-lv-display text-meta font-semibold text-ink transition-colors duration-500 ease-outquint hover:border-verde-300 hover:bg-verde-50 hover:text-verde-600 sm:px-gap-md sm:text-small"
                  >
                    Volver
                  </button>
                </DialogClose>

                {/* Un enlace y no un `router.push`: quien habla con WhatsApp es
                    el navegador. Se cierra la ventana al pulsarlo para no
                    dejarla abierta encima de la pestaña que acaba de abrirse.

                    Sin `flex-1`: mientras el pie fue una columna en el
                    teléfono, ese `flex-1` repartía por el eje vertical y el
                    botón dejaba de medir su alto. Ahora el ancho lo da la
                    columna de la rejilla y el alto, `h-11` (44 px, el mínimo
                    táctil del proyecto). */}
                {cocina && !cocina.abierta && !franjaElegida ? (
                  /* Cocina cerrada y sin franja elegida: botón deshabilitado. */
                  <button
                    type="button"
                    disabled
                    className="inline-flex h-11 min-w-0 cursor-not-allowed items-center justify-center gap-gap-xs whitespace-nowrap rounded-full bg-ink/10 px-gap-sm font-lv-display text-meta font-semibold text-ink-soft sm:px-gap-md sm:text-small"
                  >
                    <ChefHat size={15} strokeWidth={1.8} className="shrink-0" />
                    {tieneProgramados && diasProg.length > 0
                      ? "Elige una franja"
                      : tieneProgramados
                        ? "Sin franjas disponibles"
                        : "Cocina cerrada"}
                  </button>
                ) : (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      guardarPedido();
                      setPidiendo(false);
                      setLineas([]);
                      setDeshacer(null);
                      setAbierto(false);
                      setFranjaElegida(null);
                    }}
                    className="inline-flex h-11 min-w-0 items-center justify-center gap-gap-xs whitespace-nowrap rounded-full bg-verde-400 px-gap-sm font-lv-display text-meta font-semibold text-verde-950 shadow-primary-halo transition-colors duration-500 ease-outquint hover:bg-verde-300 sm:px-gap-md sm:text-small"
                  >
                    <MessageCircle
                      size={15}
                      strokeWidth={1.8}
                      className="shrink-0"
                    />
                    {franjaElegida ? "Programar por WhatsApp" : "Enviar el pedido"}
                  </a>
                )}
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </CarritoCtx.Provider>
  );
}

/**
 * El carrito de la carta, para quien pinta sus propios botones (la ficha).
 * `null` fuera de `PedidoProvider`: ahí no se puede pedir.
 */
export function useCarritoPedido(): Carrito | null {
  return useContext(CarritoCtx);
}

/**
 * El botón «añadir» que va en cada entrada de la carta.
 *
 * Es también donde el carrito se ve desde la carta: en cuanto el producto lleva
 * una unidad encima, el botón se rellena en verde y enseña cuántas van. Antes
 * solo estaba en la barra de abajo, así que para saber si algo ya estaba pedido
 * había que desplegar el pedido entero —o volver a añadirlo, y quedaban dos—.
 *
 * Sigue añadiendo de uno en uno; lo que cambia es que ahora el número dice
 * cuántos llevas. El `data-en-pedido` no pinta nada aquí: lo lee la tarjeta que
 * envuelve al botón desde `page.tsx`, con `:has()`, para marcarse el borde. El
 * carrito vive en el cliente y la tarjeta se sirve desde el servidor, así que
 * ese atributo es el único hilo entre los dos.
 */
export function BotonAgregar({ producto }: { producto: ProductoPedible }) {
  const carrito = useContext(CarritoCtx);
  if (!carrito) return null;

  /* Con agregos puede haber varias líneas del mismo producto: el número es el
     total de unidades. */
  const qty = carrito.lineas
    .filter((linea) => linea.id === producto.id)
    .reduce((suma, linea) => suma + linea.qty, 0);

  return (
    <button
      type="button"
      data-en-pedido={qty > 0 ? "" : undefined}
      aria-label={
        qty > 0
          ? `Añadir otro ${producto.name} al pedido: llevas ${qty}`
          : `Añadir ${producto.name} al pedido`
      }
      onClick={() => carrito.elegir(producto)}
      /* Carrito y «Añadir», no un «+» suelto: el «+» no decía a dónde iba el
         producto. Con algo dentro enseña cuántos lleva, con el carrito al lado. */
      className={cn(
        "inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-[5px] rounded-full border px-[12px] font-lv-display text-meta font-semibold transition-colors duration-500 ease-outquint active:scale-95",
        qty > 0
          ? "border-verde-400 bg-verde-400 font-bold text-verde-950 hover:bg-verde-300"
          : "border-verde-300 bg-verde-50 text-verde-700 hover:bg-verde-400 hover:text-verde-950",
      )}
    >
      <ShoppingCart size={16} strokeWidth={2} className="shrink-0" />
      {qty > 0 ? qty : "Añadir"}
    </button>
  );
}

/**
 * El modal de un producto con agregos: sus detalles, los agregos que se pueden
 * elegir y el precio de una unidad con lo elegido. Confirmar lo añade al
 * pedido como una línea con sus agregos; elegir otros agregos del mismo
 * producto da otra línea.
 */
function ModalAgregos({
  producto,
  opciones,
  onCerrar,
  onConfirmar,
}: {
  producto: ProductoPedible;
  opciones: readonly OpcionAgrego[];
  onCerrar: () => void;
  onConfirmar: (agregos: AgregoPedido[]) => void;
}) {
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(new Set());
  const marcados = opciones.filter((o) => elegidos.has(o.id));
  const unidad = precioUnitario({ price: producto.price, agregos: marcados });
  const textoUnidad =
    unidad !== null
      ? formatMenuPrice(String(Math.round(unidad * 100) / 100), producto.currency)
      : formatMenuPrice(producto.price, producto.currency);

  function alternar(id: string) {
    setElegidos((prev) => {
      const sig = new Set(prev);
      if (sig.has(id)) sig.delete(id);
      else sig.add(id);
      return sig;
    });
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="flex max-h-[calc(100dvh-32px)] flex-col">
        <DialogHeader className="shrink-0 pr-gap-lg">
          <DialogTitle>{producto.name}</DialogTitle>
          <DialogDescription>
            {producto.description?.trim() || "Elige los agregos que quieras."}
          </DialogDescription>
        </DialogHeader>

        {producto.image && (
          <div className="relative h-[140px] w-full shrink-0 overflow-hidden rounded-2xl bg-sand-deep">
            <Image
              src={producto.image}
              alt={producto.name}
              fill
              sizes="(min-width: 640px) 440px, 100vw"
              className="object-cover"
            />
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">
          <p className="mb-gap-xs font-lv-display text-meta font-semibold uppercase tracking-[0.08em] text-ink-soft/60">
            Agregos
          </p>
          {/* Tarjetas que se tocan enteras: foto pequeña (o el icono del
              producto si el dueño no subió foto), nombre y precio. Elegida, se
              resalta en verde y lleva la marca de check. */}
          <ul className="grid grid-cols-1 gap-gap-xs sm:grid-cols-2">
            {opciones.map((opcion) => {
              const activo = elegidos.has(opcion.id);
              const Icono = iconoDeProducto(opcion.name);
              return (
                <li key={opcion.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={activo}
                    onClick={() => alternar(opcion.id)}
                    className={cn(
                      "relative flex w-full cursor-pointer items-center gap-gap-sm rounded-2xl border p-[6px] pr-gap-sm text-left transition-colors duration-300 ease-outquint active:scale-[0.99]",
                      activo
                        ? "border-verde-400 bg-verde-50 ring-1 ring-inset ring-verde-400"
                        : "border-ink/10 bg-white hover:border-verde-300",
                    )}
                  >
                    <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-sand-deep text-verde-600">
                      {opcion.image ? (
                        <Image
                          src={opcion.image}
                          alt=""
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      ) : (
                        <Icono size={22} strokeWidth={1.5} aria-hidden className="opacity-70" />
                      )}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-small font-semibold text-ink">
                        {opcion.name}
                      </span>
                      <span className="font-lv-display text-meta font-semibold text-verde-700">
                        +{formatMenuPrice(opcion.price, opcion.currency)}
                      </span>
                    </span>
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-6 shrink-0 place-items-center rounded-full border transition-colors duration-300",
                        activo
                          ? "border-verde-400 bg-verde-400 text-verde-950"
                          : "border-ink/15 bg-white text-transparent",
                      )}
                    >
                      <Check size={14} strokeWidth={2.4} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <DialogFooter className="shrink-0">
          <button
            type="button"
            onClick={() => onConfirmar(marcados.map(agregoDePedido))}
            className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-gap-xs rounded-full bg-verde-400 px-gap-md font-lv-display text-small font-semibold text-verde-950 shadow-primary-halo transition-colors duration-500 ease-outquint hover:bg-verde-300 active:scale-[0.98]"
          >
            <ShoppingCart size={17} strokeWidth={2} className="shrink-0" />
            Añadir al pedido · {textoUnidad}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BotonCantidad({
  etiqueta,
  onClick,
  children,
}: {
  etiqueta: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      onClick={onClick}
      className="grid size-11 cursor-pointer place-items-center rounded-full border border-ink/10 bg-white text-ink transition-colors duration-500 ease-outquint hover:border-verde-300 hover:text-verde-700"
    >
      {children}
    </button>
  );
}
