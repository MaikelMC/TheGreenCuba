"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { nombreArchivoEstado } from "@/components/estados/compartir";
import { trackClientEvent } from "@/lib/analytics/client";
import { encolar } from "@/lib/offline/cola";
import { PantallaEstilos } from "@/components/estados/pantalla-estilos";
import { PantallaFrase } from "@/components/estados/pantalla-frase";
import { PantallaListo } from "@/components/estados/pantalla-listo";
import {
  APOYO_POR_PLANTILLA,
  CHIPS_POR_PLANTILLA,
  FRASE_POR_DEFECTO,
  FRASES_ESTADO,
  MAX_CHIPS,
  type EstiloEstado,
  type FraseEstado,
  type PlantillaEstado,
} from "@/lib/estados/frases";
import {
  limpiarFrase,
  palabraClaveDe,
  type TurnoDia,
} from "@/lib/estados/validar";
import { diaLargoCuba, hoyCuba } from "@/lib/estados/dia";
import {
  proximoDiaConCupo,
  type CupoReservas,
  type DatosV2,
} from "@/lib/estados/datos-negocio";
import type { CamposV2 } from "@/components/estados/pantalla-frase";
import {
  MONEDAS_POR_DEFECTO,
  PAISES_POR_DEFECTO,
} from "@/lib/poster-engine/v2/remesas";
import type { PosterBrand, PosterContenido } from "@/lib/poster-engine";

type Paso = "frase" | "estilo" | "listo";

/**
 * Los chips de la plantilla en `MAX_CHIPS` huecos (los que faltan, vacíos), o
 * ninguno si la plantilla no pinta chips.
 */
function chipsDe(
  plantilla: PlantillaEstado,
  propuestas?: readonly string[],
): string[] {
  if (!CHIPS_POR_PLANTILLA[plantilla]) return [];
  const base = propuestas?.length ? propuestas : CHIPS_POR_PLANTILLA[plantilla]!;
  return Array.from({ length: MAX_CHIPS }, (_, i) => base[i] ?? "");
}

interface PngListo {
  blob: Blob;
  /** Object URL del mismo blob, para la miniatura de la pantalla 3. */
  url: string;
}

/**
 * El borrador del estado y las dos primeras pantallas del flujo.
 *
 * Todo lo que el dueño escribe vive aquí —frase, día, horas, estilo y el
 * interruptor del QR— para que volver del paso 2 al 1 no borre nada. El
 * servidor solo resuelve lo que no cambia: el negocio, el tope de la semana y
 * la frase con la que se abre el flujo.
 *
 * «Crear estado» genera el PNG del canvas real, lo guarda en el servidor y abre
 * la pantalla 3. El alta es la que descuenta la plaza de la semana: la vista
 * previa no cuenta, y si el servidor rechaza el alta no se avanza ni se pierde
 * la imagen que el dueño ya tenía delante.
 */
export function EstadosCliente({
  negocio,
  placeId,
  fraseInicial,
  hoy: hoyServidor,
  tope,
  usadas,
  reservas,
  productos,
  v2 = false,
  fase2 = false,
  bloqueados,
  datosV2,
}: {
  negocio: PosterBrand;
  /** Negocio de la sesión; el servidor lo vuelve a comprobar en el alta. */
  placeId: string;
  fraseInicial: FraseEstado;
  /** «YYYY-MM-DD» del día de Cuba, resuelto en el servidor. */
  hoy: string;
  tope: number | null;
  usadas: number;
  /** Cupo de Reservas, si el negocio lo tiene. Solo propone el día. */
  reservas: CupoReservas | null;
  /** Productos disponibles de la carta, para «Hoy hay». */
  productos: readonly string[];
  /** Plantillas v2 (`places.estados_plantillas_v2`). */
  v2?: boolean;
  /** Fase 2 (`places.estados_fase2`): acceso al kit de marca. */
  fase2?: boolean;
  /** Tipos de la fase 2 cerrados para el plan. */
  bloqueados?: readonly string[];
  /** Lo que la v2 toma del negocio: categorías, moneda, hora de apertura. */
  datosV2?: DatosV2;
}) {
  const inicial = fraseInicial ?? FRASE_POR_DEFECTO;
  /* El estilo con el que abre una frase. «Tu marca» sin color cae al verde;
     con la v2, «Remesas» abre en «Bosque», que es como se diseñó. */
  const estiloDe = (frase: FraseEstado): EstiloEstado =>
    v2 && frase.plantilla === "remesas"
      ? "bosque"
      : frase.estilo === "marca" && !negocio.colorMarca
        ? "verde"
        : frase.estilo;
  /* Con la v2, «Llegó mercancía» propone las categorías recientes del
     catálogo, y «Cerrado» cambia «Gracias por entender» por el motivo de la
     pausa de cocina si lo hay. Son valores por defecto: el dueño los edita. */
  const chipsPorDefecto = (p: PlantillaEstado) =>
    chipsDe(p, v2 && p === "mercancia" ? datosV2?.categoriasRecientes : undefined);
  const apoyoPorDefecto = (p: PlantillaEstado): string[] =>
    v2 && p === "cerrado" && datosV2?.motivoCierre
      ? [APOYO_POR_PLANTILLA.cerrado[0] ?? "", datosV2.motivoCierre]
      : [...APOYO_POR_PLANTILLA[p]];
  const camposIniciales = (): CamposV2 => ({
    paises: [...PAISES_POR_DEFECTO],
    monedas: [...MONEDAS_POR_DEFECTO],
    cupos: true,
    cuando: "solo hoy",
    horaVuelta: datosV2?.horaApertura ?? "9:00 am",
  });
  /* Abierta sin red, la página es la copia guardada del service worker y su
     «hoy» puede ser de otro día. Tras hidratar se corrige con el reloj del
     móvil (en hora de Cuba); con red coinciden y no cambia nada. */
  const [hoy, setHoy] = useState(hoyServidor);

  const [paso, setPaso] = useState<Paso>("frase");
  const [texto, setTexto] = useState(inicial.texto);
  const [plantilla, setPlantilla] = useState<PlantillaEstado>(inicial.plantilla);
  const [elegida, setElegida] = useState<string | null>(inicial.id);
  /* Las líneas de apoyo arrancan con las de la plantilla y se reponen al
     cambiar de composición; escribir la frase a mano no las toca. */
  const [apoyo, setApoyo] = useState<string[]>(() => apoyoPorDefecto(inicial.plantilla));
  /* Los chips siguen la misma regla que el apoyo. */
  const [chips, setChips] = useState<string[]>(() => chipsPorDefecto(inicial.plantilla));
  /* Los campos que solo existen en la v2 (países, monedas, cupos…). */
  const [campos, setCampos] = useState<CamposV2>(camposIniciales);
  const [estilo, setEstilo] = useState<EstiloEstado>(() => estiloDe(inicial));
  const [conQr, setConQr] = useState(true);
  /* Con Reservas se propone el primer día con cupo; sin él, hoy. Cambiar el día
     no toca las horas: se conservan para no perder lo ya escrito. */
  const [turnos, setTurnos] = useState<TurnoDia[]>(() => [
    {
      dia: reservas ? (proximoDiaConCupo(reservas, hoy) ?? hoy) : hoy,
      horas: [],
    },
  ]);
  const [creando, setCreando] = useState(false);
  const [png, setPng] = useState<PngListo | null>(null);
  /* El uso que enseña la chapita. Arranca con el del servidor y sube al
     confirmar; la próxima carga lo vuelve a leer de la base. */
  const [usadasActuales, setUsadasActuales] = useState(usadas);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  /* El primer paso no roba el foco: al cargar la página manda el navegador. */
  const primerPaso = useRef(true);

  /* Cambiar de pantalla devuelve arriba y pone el foco en el título nuevo.
     Sin esto, «Elegir estilo» se abría con el scroll del paso anterior y quien
     navega con teclado seguía en el botón que ya no existía. */
  /* Recuerda el negocio para los accesos sin `?negocio=` (ver `negocioConEstados`). */
  useEffect(() => {
    document.cookie = `lv_estados_negocio=${encodeURIComponent(placeId)}; path=/estados; max-age=31536000; samesite=lax`;
  }, [placeId]);

  useEffect(() => {
    if (primerPaso.current) {
      primerPaso.current = false;
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    document
      .querySelector<HTMLElement>("[data-estado-titulo]")
      ?.focus({ preventScroll: true });
  }, [paso]);

  useEffect(() => {
    const real = hoyCuba();
    if (real <= hoyServidor) return;
    setHoy(real);
    /* Los días ya pasados no se pueden anunciar: se quitan, y si no queda
       ninguno, el primero pasa a hoy. */
    setTurnos((actual) => {
      const vigentes = actual.filter((t) => t.dia >= real);
      return vigentes.length > 0
        ? vigentes
        : [{ dia: real, horas: actual[0]?.horas ?? [] }];
    });
  }, [hoyServidor]);

  /* Un solo sitio libera la URL del blob: cuando la imagen se reemplaza o el
     dueño pulsa «Crear otro», el efecto anterior limpia la suya. */
  useEffect(() => {
    if (!png) return;
    const url = png.url;
    return () => URL.revokeObjectURL(url);
  }, [png]);

  const contenido: PosterContenido = useMemo(() => {
    /* Las frases de siempre resaltan una palabra elegida —«Domicilio gratis
       hoy» resalta GRATIS, no la más larga—; al escribir a mano se calcula. */
    const preset = FRASES_ESTADO.find((f) => f.id === elegida);
    return {
      frase: limpiarFrase(texto),
      palabraClave: preset?.palabraClave ?? palabraClaveDe(texto),
      dia: plantilla === "turnos" ? diaLargoCuba(turnos[0]?.dia ?? "") : undefined,
      horas: plantilla === "turnos" ? turnos[0]?.horas : undefined,
      dias:
        plantilla === "turnos" && turnos.length > 1
          ? turnos.map((t) => ({ dia: diaLargoCuba(t.dia), horas: t.horas }))
          : undefined,
      productos: plantilla === "hoy_hay" ? productos : undefined,
      apoyo: apoyo.map(limpiarFrase),
      etiquetas: CHIPS_POR_PLANTILLA[plantilla]
        ? chips.map(limpiarFrase).filter(Boolean)
        : undefined,
      /* Con la v2 apagada no se añade nada: el póster sale igual que hoy. */
      ...(v2
        ? {
            paises: campos.paises.map(limpiarFrase).filter(Boolean),
            monedas: campos.monedas,
            cuposLimitados: campos.cupos,
            cuando: limpiarFrase(campos.cuando),
            moneda: datosV2?.moneda,
            horaVuelta: limpiarFrase(campos.horaVuelta),
            categoriasProductos: datosV2?.categoriasProductos,
          }
        : {}),
    };
  }, [texto, elegida, plantilla, turnos, productos, apoyo, chips, v2, campos, datosV2]);

  function elegirFrase(frase: FraseEstado) {
    setTexto(frase.texto);
    if (frase.plantilla !== plantilla) {
      setApoyo(apoyoPorDefecto(frase.plantilla));
      setChips(chipsPorDefecto(frase.plantilla));
    }
    setPlantilla(frase.plantilla);
    setElegida(frase.id);
    setEstilo(estiloDe(frase));
  }

  function escribirFrase(valor: string) {
    setTexto(valor);
    /* El chip deja de estar elegido, pero la composición se mantiene: cambiar
       «Turnos disponibles» por «Turnos de mañana» no debe tirar las horas. */
    const preset = FRASES_ESTADO.find((f) => f.id === elegida) ?? null;
    if (!preset || valor !== preset.texto) setElegida(null);
  }

  async function crearEstado() {
    const canvas = canvasRef.current;
    if (!canvas || creando) return;

    setCreando(true);
    try {
      const blob = await new Promise<Blob | null>((resolver) =>
        canvas.toBlob(resolver, "image/png"),
      );
      if (!blob) {
        toast.error("No se pudo generar el PNG. Prueba a cambiar de estilo.");
        return;
      }

      /* El id lo pone el cliente: si la cola reenvía el alta, el servidor
         reconoce la fila y no gasta otra plaza. */
      const id = crypto.randomUUID();
      const cuerpo = JSON.stringify({
        id,
        placeId,
        plantilla,
        estilo,
        frase: contenido.frase,
        palabraClave: contenido.palabraClave,
        origen: "panel",
        ...(plantilla === "turnos" ? { dias: turnos } : {}),
      });

      /* Sin red: el PNG ya está hecho en el móvil, así que se entrega igual y
         el alta espera en la cola. Con el tope lleno no se encola: el servidor
         lo rechazaría después de que el dueño ya lo compartiera. */
      const guardarSinRed = async (): Promise<boolean> => {
        if (tope !== null && usadasActuales >= tope) {
          toast.error("Ya usaste los estados de esta semana.");
          return false;
        }
        const encolado = await encolar({
          id,
          tipo: "estado",
          ruta: "/api/business/estados",
          metodo: "POST",
          cuerpo,
        });
        if (!encolado) {
          toast.error("Sin conexión y no se pudo guardar. Inténtalo con red.");
          return false;
        }
        toast("Sin conexión: el estado se registrará cuando vuelva la red.", {
          duration: 5000,
        });
        setUsadasActuales((total) => total + 1);
        setPng({ blob, url: URL.createObjectURL(blob) });
        setPaso("listo");
        return true;
      };

      if (!navigator.onLine) {
        await guardarSinRed();
        return;
      }

      let respuesta: Response;
      try {
        respuesta = await fetch("/api/business/estados", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: cuerpo,
        });
      } catch {
        await guardarSinRed();
        return;
      }

      if (!respuesta.ok) {
        const cuerpo = (await respuesta.json().catch(() => null)) as {
          error?: string;
        } | null;
        toast.error(cuerpo?.error ?? "No se pudo crear el estado.");
        return;
      }

      setUsadasActuales((total) => total + 1);
      setPng({ blob, url: URL.createObjectURL(blob) });
      setPaso("listo");
    } catch {
      toast.error("No hubo respuesta del servidor. Inténtalo de nuevo.");
    } finally {
      setCreando(false);
    }
  }

  function crearOtro() {
    setPng(null);
    setPaso("frase");
    setTexto(inicial.texto);
    setPlantilla(inicial.plantilla);
    setApoyo(apoyoPorDefecto(inicial.plantilla));
    setChips(chipsPorDefecto(inicial.plantilla));
    setCampos(camposIniciales());
    setElegida(inicial.id);
    setEstilo(estiloDe(inicial));
    setConQr(true);
    /* Se queda el primer día, sin horas. */
    setTurnos((actual) => [{ dia: actual[0]?.dia ?? hoy, horas: [] }]);
  }

  if (paso === "listo" && png) {
    return (
      <PantallaListo
        blob={png.blob}
        urlMiniatura={png.url}
        nombreArchivo={nombreArchivoEstado(negocio.nombre)}
        descripcion={contenido.frase}
        restantes={
          tope === null ? null : Math.max(0, tope - usadasActuales)
        }
        onOtro={crearOtro}
        onSalida={(via) =>
          trackClientEvent("estado_compartido", {
            businessId: placeId,
            metadata: { via, plantilla, estilo },
          })
        }
      />
    );
  }

  if (paso === "estilo") {
    return (
      <PantallaEstilos
        negocio={negocio}
        contenido={contenido}
        plantilla={plantilla}
        estilo={estilo}
        conQr={conQr}
        onEstilo={setEstilo}
        onConQr={setConQr}
        marcaAgua={tope !== null}
        canvasRef={canvasRef}
        creando={creando}
        onCrear={crearEstado}
        onVolver={() => setPaso("frase")}
        v2={v2}
      />
    );
  }

  return (
    <PantallaFrase
      texto={texto}
      plantilla={plantilla}
      fraseElegida={elegida}
      turnos={turnos}
      hoy={hoy}
      reservas={reservas}
      usadas={usadasActuales}
      tope={tope}
      onTexto={escribirFrase}
      onFrase={elegirFrase}
      onTurnos={setTurnos}
      apoyo={apoyo}
      apoyoPorDefecto={apoyoPorDefecto(plantilla)}
      onApoyo={setApoyo}
      chips={chips}
      chipsPorDefecto={chipsPorDefecto(plantilla)}
      onChips={setChips}
      v2={v2}
      fase2={fase2}
      bloqueados={bloqueados}
      campos={campos}
      camposPorDefecto={camposIniciales()}
      onCampos={setCampos}
      placeId={placeId}
      onIdea={(idea) => {
        setTexto(idea);
        setPlantilla("libre");
        setApoyo([]);
        setChips([]);
        setElegida(null);
      }}
      onSiguiente={() => {
        trackClientEvent("estado_estilo_abierto", {
          businessId: placeId,
          metadata: { plantilla },
        });
        setPaso("estilo");
      }}
    />
  );
}
